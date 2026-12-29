import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Loader2, Menu } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type {
  AppState,
  BtlProject,
  Course,
  NamedCalendar,
  NavTab,
  SavedStudyPlan,
  SlideDeck,
  StudentUser,
  StudyMaterialItem,
  TranscriptData,
} from './types';
import { INITIAL_APP_STATE } from './data/seedData';
import { getCoursesForMajor, resolveEffectiveMajor } from './data/hcmutCurriculum';
import { HCMUT_FACULTIES, UNDECLARED_MAJOR } from './data/hcmutFaculties';
import { clearAppState, loadAppState, saveAppState } from './utils/storage';
import { supabase } from './utils/supabaseClient';
import {
  deleteSemesterPlan,
  deleteStudyMaterial,
  fetchCloudBundle,
  migrateLocalStateIfCloudEmpty,
  saveUserBtlProject,
  saveUserSlideDeck,
  saveUserStudyPlan,
  saveUserTranscript,
  syncUserCalendars,
  upsertSemesterPlan,
  upsertStudentProfile,
  upsertStudyMaterial,
} from './utils/cloudSync';
import { createInitialSlideDeck } from './utils/slideTemplates';
import { LoginView } from './components/LoginView';
import { FutureMajorPicker } from './components/FutureMajorPicker';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { CoursesView } from './components/CoursesView';
import type { CloudSyncStatus } from './components/SettingsView';

const ScheduleView = lazy(() =>
  import('./components/ScheduleView').then((m) => ({ default: m.ScheduleView }))
);
const TranscriptView = lazy(() =>
  import('./components/TranscriptView').then((m) => ({ default: m.TranscriptView }))
);
const StudyMaterialsView = lazy(() =>
  import('./components/StudyMaterialsView').then((m) => ({
    default: m.StudyMaterialsView,
  }))
);
const BtlView = lazy(() =>
  import('./components/BtlView').then((m) => ({ default: m.BtlView }))
);
const SlidesView = lazy(() =>
  import('./components/SlidesView').then((m) => ({ default: m.SlidesView }))
);
const AssistantView = lazy(() =>
  import('./components/AssistantView').then((m) => ({ default: m.AssistantView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const DARK_MODE_LS_KEY = 'bkstudy_dark_mode';

function readInitialDarkMode(): boolean {
  try {
    return localStorage.getItem(DARK_MODE_LS_KEY) === 'true';
  } catch {
    return false;
  }
}

export function App() {
  const [state, setState] = useState<AppState>(() => ({
    ...INITIAL_APP_STATE,
    settings: {
      ...INITIAL_APP_STATE.settings,
      darkMode: readInitialDarkMode(),
    },
  }));

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [needsProfileCompletion, setNeedsProfileCompletion] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [pickingTargetMajor, setPickingTargetMajor] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const darkModeRef = useRef(state.settings.darkMode);
  darkModeRef.current = state.settings.darkMode;
  const btlSaveTimerRef = useRef<number | null>(null);
  const slidesSaveTimerRef = useRef<number | null>(null);

  // 1. Subscribe to Supabase Auth session (never run DB calls synchronously inside callback)
  useEffect(() => {
    if (!supabase) {
      setAuthChecked(true);
      setCloudLoaded(true);
      return;
    }

    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setAuthUser(data.session?.user ?? null);
      setAuthChecked(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setAuthUser(session?.user ?? null);
      setAuthChecked(true);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // 2. Load user's cloud data whenever authenticated user changes
  useEffect(() => {
    if (!authChecked) return;

    const isVerifiedHcmutUser = Boolean(
      authUser &&
        authUser.email?.toLowerCase().endsWith('@hcmut.edu.vn') &&
        authUser.email_confirmed_at
    );

    // Block any non-@hcmut.edu.vn account immediately
    if (authUser && !authUser.email?.toLowerCase().endsWith('@hcmut.edu.vn')) {
      void supabase?.auth.signOut();
      return;
    }

    if (!authUser || !isVerifiedHcmutUser) {
      setState((prev) => ({
        ...INITIAL_APP_STATE,
        settings: {
          ...INITIAL_APP_STATE.settings,
          darkMode: prev.settings.darkMode,
        },
      }));
      setNeedsProfileCompletion(false);
      setCloudLoaded(true);
      setSyncStatus('idle');
      setSyncError(null);
      return;
    }

    let active = true;
    setCloudLoaded(false);
    setSyncStatus('syncing');
    setSyncError(null);

    const hydrateFromCloud = async () => {
      try {
        const localCache = await loadAppState();
        const rawBundle = await fetchCloudBundle(authUser, darkModeRef.current);

        if (!active) return;

        if (!rawBundle.profile) {
          setNeedsProfileCompletion(true);
          setCloudLoaded(true);
          setSyncStatus('idle');
          return;
        }

        const bundle = await migrateLocalStateIfCloudEmpty(
          authUser.id,
          rawBundle.profile,
          rawBundle,
          localCache
        );

        if (!active || !bundle.profile) return;

        const nextDarkMode =
          bundle.darkMode !== null ? bundle.darkMode : darkModeRef.current;

        const nextState: AppState = {
          ...INITIAL_APP_STATE,
          user: bundle.profile,
          semesterPlans: bundle.semesterPlans,
          calendars: bundle.calendars,
          timetable: bundle.calendars[0]?.entries ?? [],
          transcript: bundle.transcript ?? undefined,
          studyMaterials: bundle.studyMaterials ?? [],
          studyPlan: bundle.studyPlan ?? undefined,
          thesis: bundle.thesis ?? undefined,
          btlProject: bundle.btlProject ?? undefined,
          slideDeck: bundle.slideDeck ?? undefined,
          settings: {
            ...INITIAL_APP_STATE.settings,
            darkMode: nextDarkMode,
            studentName: bundle.profile.fullName,
            studentId: bundle.profile.studentId,
            faculty: `${bundle.profile.facultyName} — ${bundle.profile.major}`,
          },
        };

        setState(nextState);
        void saveAppState(nextState);
        setNeedsProfileCompletion(false);
        setCloudLoaded(true);
        setSyncStatus('synced');
      } catch (err) {
        if (!active) return;
        setSyncStatus('error');
        setSyncError(
          err instanceof Error ? err.message : 'Không thể tải dữ liệu từ Supabase.'
        );
        setCloudLoaded(true);
      }
    };

    void hydrateFromCloud();

    return () => {
      active = false;
    };
  }, [authChecked, authUser?.id]);

  // Keep local dark mode synced to DOM + localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', Boolean(state.settings.darkMode));
    try {
      localStorage.setItem(DARK_MODE_LS_KEY, String(Boolean(state.settings.darkMode)));
    } catch {
      // ignore storage errors
    }
  }, [state.settings.darkMode]);

  // Keep IndexedDB cache synced for the active signed-in user
  useEffect(() => {
    if (!cloudLoaded || !authUser || !state.user) return;
    void saveAppState(state);
  }, [state, cloudLoaded, authUser]);

  const runCloudTask = useCallback(async (task: () => Promise<void>) => {
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      await task();
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('error');
      setSyncError(
        err instanceof Error ? err.message : 'Không thể đồng bộ lên Supabase.'
      );
      throw err;
    }
  }, []);

  const majorContext = useMemo(() => resolveEffectiveMajor(state.user), [state.user]);

  const planKey = useMemo(() => {
    if (!state.user || majorContext.needsTargetSelection || !majorContext.majorName) {
      return '';
    }
    return `${majorContext.facultyId}::${majorContext.majorName}`;
  }, [state.user, majorContext]);

  const isPlanCustomized = Boolean(planKey && state.semesterPlans?.[planKey]);

  const activeCourses = useMemo(() => {
    if (!planKey) return [];
    const savedPlan = state.semesterPlans?.[planKey];
    if (savedPlan) return savedPlan;
    return getCoursesForMajor(majorContext.facultyId, majorContext.majorName);
  }, [planKey, state.semesterPlans, majorContext]);

  const effectiveState: AppState = useMemo(
    () => ({
      ...state,
      courses: activeCourses,
    }),
    [state, activeCourses]
  );

  const handleAddCourse = (course: Course) => {
    if (!planKey) return;
    const base =
      state.semesterPlans?.[planKey] ??
      getCoursesForMajor(majorContext.facultyId, majorContext.majorName);
    const withoutExisting = base.filter(
      (c) => c.id !== course.id && c.code.toUpperCase() !== course.code.toUpperCase()
    );
    const nextCourses = [...withoutExisting, course];

    setState((prev) => ({
      ...prev,
      semesterPlans: {
        ...(prev.semesterPlans ?? {}),
        [planKey]: nextCourses,
      },
    }));

    if (authUser) {
      void runCloudTask(() =>
        upsertSemesterPlan(authUser.id, planKey, nextCourses)
      ).catch(() => undefined);
    }
  };

  const handleDeleteCourse = (courseId: string) => {
    if (!planKey) return;
    const base =
      state.semesterPlans?.[planKey] ??
      getCoursesForMajor(majorContext.facultyId, majorContext.majorName);
    const nextCourses = base.filter((c) => c.id !== courseId);

    setState((prev) => ({
      ...prev,
      semesterPlans: {
        ...(prev.semesterPlans ?? {}),
        [planKey]: nextCourses,
      },
    }));

    if (authUser) {
      void runCloudTask(() =>
        upsertSemesterPlan(authUser.id, planKey, nextCourses)
      ).catch(() => undefined);
    }
  };

  const handleResetSemesterPlan = () => {
    if (!planKey) return;
    setState((prev) => {
      const nextPlans = { ...(prev.semesterPlans ?? {}) };
      delete nextPlans[planKey];
      return {
        ...prev,
        semesterPlans: nextPlans,
      };
    });

    if (authUser) {
      void runCloudTask(() => deleteSemesterPlan(authUser.id, planKey)).catch(
        () => undefined
      );
    }
  };

  const handleUpdateUser = async (user: StudentUser) => {
    if (authUser) {
      await runCloudTask(() =>
        upsertStudentProfile(authUser.id, user, state.settings.darkMode)
      );
    }

    setState((prev) => ({
      ...prev,
      user,
      settings: {
        ...prev.settings,
        studentName: user.fullName,
        studentId: user.studentId,
        faculty: `${user.facultyName} — ${user.major}`,
      },
    }));
    setNeedsProfileCompletion(false);
    setPickingTargetMajor(false);
  };

  const handleSelectTargetMajor = (majorName: string, targetFacId?: string) => {
    if (!state.user) return;
    const resolvedFacId = targetFacId || state.user.facultyId;
    const resolvedFac = HCMUT_FACULTIES.find((f) => f.id === resolvedFacId);
    const isUndeclared = state.user.major === UNDECLARED_MAJOR;

    const nextUser: StudentUser = isUndeclared
      ? {
          ...state.user,
          targetMajor: majorName,
          targetFacultyId: resolvedFacId,
        }
      : {
          ...state.user,
          facultyId: resolvedFacId,
          facultyName: resolvedFac?.name || state.user.facultyName,
          major: majorName,
          targetMajor: undefined,
          targetFacultyId: undefined,
        };

    setState((prev) => ({
      ...prev,
      user: nextUser,
      settings: {
        ...prev.settings,
        faculty: `${nextUser.facultyName} — ${nextUser.major}`,
      },
    }));
    setPickingTargetMajor(false);

    if (authUser) {
      void runCloudTask(() =>
        upsertStudentProfile(authUser.id, nextUser, state.settings.darkMode)
      ).catch(() => undefined);
    }
  };

  const handleLogout = async () => {
    setPickingTargetMajor(false);
    setMobileMenuOpen(false);
    setActiveTab('dashboard');
    await clearAppState();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setState((prev) => ({
      ...INITIAL_APP_STATE,
      settings: {
        ...INITIAL_APP_STATE.settings,
        darkMode: prev.settings.darkMode,
      },
    }));
  };

  const normalizedCalendars: NamedCalendar[] = useMemo(() => {
    if (state.calendars && state.calendars.length > 0) return state.calendars;
    if (state.timetable && state.timetable.length > 0) {
      return [
        {
          id: 'cal-primary',
          name: 'Lịch của tôi',
          color: '#0B4EA2',
          visible: true,
          entries: state.timetable,
          createdAt: Date.now(),
        },
      ];
    }
    return [];
  }, [state.calendars, state.timetable]);

  const handleSaveCalendars = (nextCalendars: NamedCalendar[]) => {
    setState((prev) => ({
      ...prev,
      calendars: nextCalendars,
      timetable: nextCalendars[0]?.entries ?? [],
    }));

    if (authUser) {
      void runCloudTask(() =>
        syncUserCalendars(authUser.id, nextCalendars)
      ).catch(() => undefined);
    }
  };

  const handleSaveTranscript = (nextTranscript: TranscriptData) => {
    setState((prev) => ({
      ...prev,
      transcript: nextTranscript,
    }));

    if (authUser) {
      void runCloudTask(() =>
        saveUserTranscript(authUser.id, nextTranscript)
      ).catch(() => undefined);
    }
  };

  const handleAddStudyMaterials = (items: StudyMaterialItem[]) => {
    setState((prev) => ({
      ...prev,
      studyMaterials: [...items, ...(prev.studyMaterials ?? [])],
    }));

    if (authUser) {
      void runCloudTask(async () => {
        await Promise.all(
          items.map((item) => upsertStudyMaterial(authUser.id, item))
        );
      }).catch(() => undefined);
    }
  };

  const handleDeleteStudyMaterial = (materialId: string) => {
    setState((prev) => ({
      ...prev,
      studyMaterials: (prev.studyMaterials ?? []).filter(
        (m) => m.id !== materialId
      ),
    }));

    if (authUser) {
      void runCloudTask(() =>
        deleteStudyMaterial(authUser.id, materialId)
      ).catch(() => undefined);
    }
  };

  const handleSaveStudyPlan = (plan: SavedStudyPlan) => {
    setState((prev) => ({
      ...prev,
      studyPlan: plan,
    }));

    if (authUser) {
      void runCloudTask(() => saveUserStudyPlan(authUser.id, plan)).catch(
        () => undefined
      );
    }
  };

  const handleSaveBtl = (nextBtl: BtlProject) => {
    setState((prev) => ({
      ...prev,
      btlProject: nextBtl,
    }));

    if (authUser) {
      const uid = authUser.id;
      if (btlSaveTimerRef.current) window.clearTimeout(btlSaveTimerRef.current);
      btlSaveTimerRef.current = window.setTimeout(() => {
        void runCloudTask(() => saveUserBtlProject(uid, nextBtl)).catch(
          () => undefined
        );
      }, 700);
    }
  };

  const handleSaveSlideDeck = (nextDeck: SlideDeck) => {
    setState((prev) => ({
      ...prev,
      slideDeck: nextDeck,
    }));

    if (authUser) {
      const uid = authUser.id;
      if (slidesSaveTimerRef.current) window.clearTimeout(slidesSaveTimerRef.current);
      slidesSaveTimerRef.current = window.setTimeout(() => {
        void runCloudTask(() => saveUserSlideDeck(uid, nextDeck)).catch(
          () => undefined
        );
      }, 700);
    }
  };

  const handleCreateSlidesFromBtl = (btl: BtlProject) => {
    const baseDeck = state.slideDeck
      ? {
          ...state.slideDeck,
          title: btl.topicTitle || state.slideDeck.title,
          subjectName: btl.courseName || state.slideDeck.subjectName,
          classGroupLabel: `Lớp ${btl.classCode} – Nhóm ${btl.groupNumber}`,
          advisorName: btl.advisorName
            ? `GVHD: ${btl.advisorName}`
            : state.slideDeck.advisorName,
          members: btl.members.map((m) => ({
            fullName: m.fullName,
            studentId: m.studentId,
            contributionPct: m.contributionPct,
          })),
          updatedAt: Date.now(),
        }
      : createInitialSlideDeck(state.user, btl);

    handleSaveSlideDeck(baseDeck);
    setActiveTab('slides');
  };

  const handleToggleDarkMode = () => {
    const nextDark = !state.settings.darkMode;
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        darkMode: nextDark,
      },
    }));

    if (authUser && state.user) {
      const currentUser = state.user;
      void runCloudTask(() =>
        upsertStudentProfile(authUser.id, currentUser, nextDark)
      ).catch(() => undefined);
    }
  };

  if (!authChecked || (authUser && !cloudLoaded)) {
    return (
      <div className="min-h-screen bg-studio-paper flex items-center justify-center">
        <div className="studio-card px-5 py-3.5 rounded-2xl flex items-center gap-3 text-sm text-neutral-600 dark:text-neutral-300">
          <Loader2 className="w-4 h-4 animate-spin text-[#0B4EA2]" />
          <span>Đang mở bàn học BKStudy...</span>
        </div>
      </div>
    );
  }

  if (!authUser || !authUser.email_confirmed_at) {
    return (
      <LoginView
        darkMode={state.settings.darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        unconfirmedEmail={
          authUser && !authUser.email_confirmed_at ? authUser.email || null : null
        }
        onSignOutUnconfirmed={() => void handleLogout()}
      />
    );
  }

  if (needsProfileCompletion || !state.user) {
    return (
      <LoginView
        darkMode={state.settings.darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        completeProfileEmail={authUser.email || ''}
        onCompleteProfile={handleUpdateUser}
        onCancelCompleteProfile={() => void handleLogout()}
      />
    );
  }

  const mustPickFutureMajor =
    activeTab !== 'settings' && (majorContext.needsTargetSelection || pickingTargetMajor);

  return (
    <div className="min-h-screen flex bg-studio-paper text-[#1C1B18] dark:text-[#ECEBE7] transition-colors">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setPickingTargetMajor(false);
          setActiveTab(tab);
        }}
        user={state.user}
        onLogout={() => void handleLogout()}
        darkMode={state.settings.darkMode}
        onToggleDarkMode={handleToggleDarkMode}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile-only clean header */}
        <header className="sticky top-0 z-30 h-14 px-4 border-b border-[#E6E1D6] dark:border-[#24272E] bg-[#FAF8F4]/92 dark:bg-[#141619]/92 backdrop-blur-md flex items-center justify-between lg:hidden no-print">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 -ml-1 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-[#EFECE4] dark:hover:bg-neutral-800 cursor-pointer"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display font-bold text-[15px] text-[#1C1B18] dark:text-white tracking-tight">
              BKStudy <span className="font-sans text-[11px] text-[#C95B1E] font-semibold">HCMUT</span>
            </span>
          </div>
        </header>

        {/* Airy Main Workspace */}
        <main
          key={activeTab}
          className={`flex-1 w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-9 animate-fade-lift ${
            activeTab === 'schedule' || activeTab === 'slides' || activeTab === 'btl'
              ? 'max-w-6xl'
              : 'max-w-5xl'
          }`}
        >
          {mustPickFutureMajor ? (
            <FutureMajorPicker
              facultyId={majorContext.facultyId || state.user.facultyId}
              facultyName={majorContext.facultyName || state.user.facultyName}
              isUndeclared={majorContext.isUndeclared}
              currentTargetMajor={majorContext.majorName || state.user.targetMajor}
              onSelectTargetMajor={handleSelectTargetMajor}
              onCancel={
                !majorContext.needsTargetSelection
                  ? () => setPickingTargetMajor(false)
                  : undefined
              }
            />
          ) : (
            <Suspense
              fallback={
                <div className="py-16 flex items-center justify-center gap-2.5 text-xs text-[#7A756A]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0B4EA2]" />
                  <span>Đang mở không gian học tập...</span>
                </div>
              }
            >
              {activeTab === 'dashboard' && (
                <DashboardView
                  state={effectiveState}
                  majorContext={majorContext}
                  onChangeTargetMajor={() => setPickingTargetMajor(true)}
                  onNavigate={(tab) => {
                    setPickingTargetMajor(false);
                    setActiveTab(tab);
                  }}
                />
              )}

              {activeTab === 'courses' && (
                <CoursesView
                  state={effectiveState}
                  majorContext={majorContext}
                  isPlanCustomized={isPlanCustomized}
                  onChangeTargetMajor={() => setPickingTargetMajor(true)}
                  onAddCourse={handleAddCourse}
                  onDeleteCourse={handleDeleteCourse}
                  onResetPlan={handleResetSemesterPlan}
                />
              )}

              {activeTab === 'schedule' && (
                <ScheduleView
                  calendars={normalizedCalendars}
                  defaultOwnerName={state.user?.fullName || 'Tôi'}
                  onSaveCalendars={handleSaveCalendars}
                />
              )}

              {activeTab === 'grades' && (
                <TranscriptView
                  user={state.user}
                  majorContext={majorContext}
                  courses={activeCourses}
                  calendars={normalizedCalendars}
                  transcript={state.transcript}
                  savedStudyPlan={state.studyPlan}
                  requiredCredits={majorContext.requiredCredits}
                  onSaveTranscript={handleSaveTranscript}
                  onSaveStudyPlan={handleSaveStudyPlan}
                />
              )}

              {activeTab === 'study' && (
                <StudyMaterialsView
                  user={state.user}
                  authUserId={authUser.id}
                  courses={activeCourses}
                  materials={state.studyMaterials ?? []}
                  onAddMaterials={handleAddStudyMaterials}
                  onDeleteMaterial={handleDeleteStudyMaterial}
                />
              )}

              {activeTab === 'btl' && (
                <BtlView
                  user={state.user}
                  courses={activeCourses}
                  btlProject={state.btlProject}
                  onSaveBtl={handleSaveBtl}
                  onCreateSlidesFromBtl={handleCreateSlidesFromBtl}
                />
              )}

              {activeTab === 'slides' && (
                <SlidesView
                  user={state.user}
                  btlProject={state.btlProject}
                  slideDeck={state.slideDeck}
                  onSaveSlideDeck={handleSaveSlideDeck}
                />
              )}

              {activeTab === 'assistant' && (
                <AssistantView
                  user={state.user}
                  majorContext={majorContext}
                  courses={activeCourses}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  state={effectiveState}
                  syncStatus={syncStatus}
                  syncError={syncError}
                  onUpdateUser={handleUpdateUser}
                  onLogout={handleLogout}
                />
              )}
            </Suspense>
          )}
        </main>

        {/* Subtle Bottom-Right Author Credit */}
        <footer className="mt-auto w-full px-4 sm:px-6 lg:px-10 pb-4 pt-2 flex justify-end no-print">
          <div className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8E887B] dark:text-neutral-500 select-none">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C95B1E]/80" />
            <span>Tác giả:</span>
            <span className="font-semibold text-[#524E46] dark:text-neutral-300">
              Việt Trần
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;
