import type { User } from '@supabase/supabase-js';
import type {
  AppState,
  BtlProject,
  Course,
  NamedCalendar,
  SavedStudyPlan,
  SlideDeck,
  StudentUser,
  StudyMaterialItem,
  ThesisProject,
  TimetableEntry,
  TranscriptData,
  TranscriptEntry,
} from '../types';
import { HCMUT_FACULTIES, validateHcmutMssv } from '../data/hcmutFaculties';
import { supabase } from './supabaseClient';

export interface CloudUserBundle {
  profile: StudentUser | null;
  darkMode: boolean | null;
  semesterPlans: Record<string, Course[]>;
  calendars: NamedCalendar[];
  transcript: TranscriptData | null;
  studyMaterials: StudyMaterialItem[];
  studyPlan: SavedStudyPlan | null;
  thesis: ThesisProject | null;
  btlProject: BtlProject | null;
  slideDeck: SlideDeck | null;
}

interface StudentProfileRow {
  user_id: string;
  email: string;
  student_id: string;
  cohort: string;
  full_name: string;
  faculty_id: string;
  faculty_name: string;
  major: string;
  target_major: string | null;
  target_faculty_id: string | null;
  dark_mode: boolean;
  created_at: string;
}

interface SemesterPlanRow {
  plan_key: string;
  courses: Course[];
}

interface UserCalendarRow {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  entries: TimetableEntry[];
  sort_order: number;
  created_at: string;
}

interface UserTranscriptRow {
  source_name: string | null;
  entries: TranscriptEntry[];
  updated_at: string;
}

interface UserStudyMaterialRow {
  id: string;
  course_code: string;
  course_name: string;
  title: string;
  source_file_name: string;
  kind: 'summary' | 'exercises';
  payload: {
    summary?: StudyMaterialItem['summary'];
    exercises?: StudyMaterialItem['exercises'];
  };
  created_at: string;
}

interface UserStudyPlanRow {
  goal_gpa4: number;
  report: SavedStudyPlan['report'];
  updated_at: string;
}

interface UserThesisRow {
  title_vi: string;
  title_en: string;
  advisor_name: string;
  semester_label: string;
  sections: ThesisProject['sections'];
  checklist: Record<string, boolean>;
  ai_review: ThesisProject['aiReview'] | null;
  updated_at: string;
}

export function translateAuthError(rawMessage?: string): string {
  if (!rawMessage) return 'Đã có lỗi xảy ra. Vui lòng thử lại.';
  const msg = rawMessage.toLowerCase();

  if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
    return 'Email hoặc mật khẩu không đúng.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Email chưa được xác nhận. Hãy mở hộp thư @hcmut.edu.vn và bấm vào liên kết xác nhận để kích hoạt tài khoản.';
  }
  if (msg.includes('otp_expired') || msg.includes('token has expired') || msg.includes('invalid otp') || msg.includes('expired')) {
    return 'Liên kết hoặc mã xác nhận đã hết hạn hoặc không hợp lệ. Hãy bấm "Gửi lại email xác nhận".';
  }
  if (msg.includes('student_profiles_student_id_unique') || msg.includes('duplicate key value')) {
    return 'Mã số sinh viên này đã được đăng ký bởi một tài khoản khác (mỗi MSSV chỉ dùng cho 1 tài khoản).';
  }
  if (msg.includes('hcmut_email_check')) {
    return 'Chỉ chấp nhận email sinh viên chính thức có đuôi @hcmut.edu.vn.';
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Email này đã được đăng ký. Hãy chuyển sang mục Đăng nhập.';
  }
  if (msg.includes('password should be at least') || msg.includes('weak_password')) {
    return 'Mật khẩu cần tối thiểu 6 ký tự.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Bạn gửi yêu cầu quá nhanh. Vui lòng đợi một lát rồi thử lại.';
  }
  if (msg.includes('same_password') || msg.includes('different from the old password')) {
    return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  }
  if (msg.includes('network') || msg.includes('failed to fetch')) {
    return 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.';
  }

  return rawMessage;
}

function rowToStudentUser(row: StudentProfileRow): StudentUser {
  return {
    email: row.email,
    studentId: row.student_id,
    cohort: row.cohort,
    fullName: row.full_name,
    facultyId: row.faculty_id,
    facultyName: row.faculty_name,
    major: row.major,
    targetMajor: row.target_major || undefined,
    targetFacultyId: row.target_faculty_id || undefined,
    loggedInAt: Date.parse(row.created_at) || Date.now(),
  };
}

function buildProfileFromAuthMetadata(authUser: User): StudentUser | null {
  const meta = (authUser.user_metadata || {}) as Record<string, unknown>;
  const studentId = typeof meta.student_id === 'string' ? meta.student_id.trim() : '';
  const fullName = typeof meta.full_name === 'string' ? meta.full_name.trim() : '';
  const facultyId = typeof meta.faculty_id === 'string' ? meta.faculty_id.trim() : '';
  const major = typeof meta.major === 'string' ? meta.major.trim() : '';

  const { error: mssvErr, cohort } = validateHcmutMssv(studentId);
  if (mssvErr || !cohort || fullName.length < 2 || !major) {
    return null;
  }

  const faculty =
    HCMUT_FACULTIES.find((f) => f.id === facultyId) ||
    HCMUT_FACULTIES.find((f) => f.majors.includes(major)) ||
    HCMUT_FACULTIES[0];

  const facultyName =
    typeof meta.faculty_name === 'string' && meta.faculty_name.trim()
      ? meta.faculty_name.trim()
      : faculty.name;

  return {
    email: (authUser.email || '').trim().toLowerCase(),
    studentId,
    cohort,
    fullName,
    facultyId: faculty.id,
    facultyName,
    major,
    loggedInAt: Date.now(),
  };
}

export async function upsertStudentProfile(
  userId: string,
  user: StudentUser,
  darkMode: boolean
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('student_profiles').upsert(
    {
      user_id: userId,
      email: user.email.trim().toLowerCase(),
      student_id: user.studentId.trim(),
      cohort: user.cohort,
      full_name: user.fullName.trim(),
      faculty_id: user.facultyId,
      faculty_name: user.facultyName,
      major: user.major,
      target_major: user.targetMajor ?? null,
      target_faculty_id: user.targetFacultyId ?? null,
      dark_mode: darkMode,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function upsertSemesterPlan(
  userId: string,
  planKey: string,
  courses: Course[]
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('semester_plans').upsert(
    {
      user_id: userId,
      plan_key: planKey,
      courses,
    },
    { onConflict: 'user_id,plan_key' }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteSemesterPlan(
  userId: string,
  planKey: string
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase
    .from('semester_plans')
    .delete()
    .eq('user_id', userId)
    .eq('plan_key', planKey);

  if (error) {
    throw new Error(error.message);
  }
}

export async function syncUserCalendars(
  userId: string,
  calendars: NamedCalendar[]
): Promise<void> {
  if (!supabase) return;

  const { data: existingRows, error: fetchErr } = await supabase
    .from('user_calendars')
    .select('id')
    .eq('user_id', userId);

  if (fetchErr) {
    throw new Error(fetchErr.message);
  }

  const nextIds = new Set(calendars.map((c) => c.id));
  const removedIds = (existingRows || [])
    .map((r: { id: string }) => r.id)
    .filter((id) => !nextIds.has(id));

  if (removedIds.length > 0) {
    const { error: delErr } = await supabase
      .from('user_calendars')
      .delete()
      .eq('user_id', userId)
      .in('id', removedIds);

    if (delErr) {
      throw new Error(delErr.message);
    }
  }

  if (calendars.length > 0) {
    const payload = calendars.map((cal, index) => ({
      user_id: userId,
      id: cal.id,
      name: cal.name,
      color: cal.color,
      visible: cal.visible,
      entries: cal.entries,
      sort_order: index,
    }));

    const { error: upsertErr } = await supabase
      .from('user_calendars')
      .upsert(payload, { onConflict: 'user_id,id' });

    if (upsertErr) {
      throw new Error(upsertErr.message);
    }
  }
}

export async function saveUserTranscript(
  userId: string,
  transcript: TranscriptData
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('user_transcripts').upsert(
    {
      user_id: userId,
      source_name: transcript.sourceName ?? null,
      entries: transcript.entries,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function upsertStudyMaterial(
  userId: string,
  item: StudyMaterialItem
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('user_study_materials').upsert(
    {
      user_id: userId,
      id: item.id,
      course_code: item.courseCode,
      course_name: item.courseName,
      title: item.title,
      source_file_name: item.sourceFileName,
      kind: item.kind,
      payload: {
        summary: item.summary,
        exercises: item.exercises,
      },
    },
    { onConflict: 'user_id,id' }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteStudyMaterial(
  userId: string,
  materialId: string
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase
    .from('user_study_materials')
    .delete()
    .eq('user_id', userId)
    .eq('id', materialId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function saveUserStudyPlan(
  userId: string,
  plan: SavedStudyPlan
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('user_study_plans').upsert(
    {
      user_id: userId,
      goal_gpa4: plan.goalGpa4,
      report: plan.report,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function saveUserThesis(
  userId: string,
  thesis: ThesisProject
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('user_theses').upsert(
    {
      user_id: userId,
      title_vi: thesis.titleVi,
      title_en: thesis.titleEn,
      advisor_name: thesis.advisorName,
      semester_label: thesis.semesterLabel,
      sections: thesis.sections,
      checklist: thesis.checklist,
      ai_review: thesis.aiReview ?? null,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function saveUserBtlProject(
  userId: string,
  project: BtlProject
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('user_btl_projects').upsert(
    {
      user_id: userId,
      project,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function saveUserSlideDeck(
  userId: string,
  deck: SlideDeck
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.from('user_slide_decks').upsert(
    {
      user_id: userId,
      deck,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchCloudBundle(
  authUser: User,
  fallbackDarkMode: boolean
): Promise<CloudUserBundle> {
  if (!supabase) {
    return {
      profile: null,
      darkMode: null,
      semesterPlans: {},
      calendars: [],
      transcript: null,
      studyMaterials: [],
      studyPlan: null,
      thesis: null,
      btlProject: null,
      slideDeck: null,
    };
  }

  const [
    profileRes,
    plansRes,
    calendarsRes,
    transcriptRes,
    materialsRes,
    studyPlanRes,
    thesisRes,
    btlRes,
    slidesRes,
  ] = await Promise.all([
    supabase
      .from('student_profiles')
      .select(
        'user_id, email, student_id, cohort, full_name, faculty_id, faculty_name, major, target_major, target_faculty_id, dark_mode, created_at'
      )
      .eq('user_id', authUser.id)
      .maybeSingle(),
    supabase
      .from('semester_plans')
      .select('plan_key, courses')
      .eq('user_id', authUser.id),
    supabase
      .from('user_calendars')
      .select('id, name, color, visible, entries, sort_order, created_at')
      .eq('user_id', authUser.id)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('user_transcripts')
      .select('source_name, entries, updated_at')
      .eq('user_id', authUser.id)
      .maybeSingle(),
    supabase
      .from('user_study_materials')
      .select(
        'id, course_code, course_name, title, source_file_name, kind, payload, created_at'
      )
      .eq('user_id', authUser.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('user_study_plans')
      .select('goal_gpa4, report, updated_at')
      .eq('user_id', authUser.id)
      .maybeSingle(),
    supabase
      .from('user_theses')
      .select(
        'title_vi, title_en, advisor_name, semester_label, sections, checklist, ai_review, updated_at'
      )
      .eq('user_id', authUser.id)
      .maybeSingle(),
    supabase
      .from('user_btl_projects')
      .select('project')
      .eq('user_id', authUser.id)
      .maybeSingle(),
    supabase
      .from('user_slide_decks')
      .select('deck')
      .eq('user_id', authUser.id)
      .maybeSingle(),
  ]);

  if (profileRes.error) throw new Error(profileRes.error.message);
  if (plansRes.error) throw new Error(plansRes.error.message);
  if (calendarsRes.error) throw new Error(calendarsRes.error.message);
  if (transcriptRes.error) throw new Error(transcriptRes.error.message);
  if (materialsRes.error) throw new Error(materialsRes.error.message);
  if (studyPlanRes.error) throw new Error(studyPlanRes.error.message);
  if (thesisRes.error) throw new Error(thesisRes.error.message);
  if (btlRes.error) throw new Error(btlRes.error.message);
  if (slidesRes.error) throw new Error(slidesRes.error.message);

  let profile: StudentUser | null = profileRes.data
    ? rowToStudentUser(profileRes.data as StudentProfileRow)
    : null;
  let darkMode: boolean | null = profileRes.data
    ? Boolean((profileRes.data as StudentProfileRow).dark_mode)
    : null;

  // Auto-provision profile on first verified login from signUp metadata
  if (!profile) {
    const metaProfile = buildProfileFromAuthMetadata(authUser);
    if (metaProfile) {
      await upsertStudentProfile(authUser.id, metaProfile, fallbackDarkMode);
      profile = metaProfile;
      darkMode = fallbackDarkMode;
    }
  }

  const semesterPlans: Record<string, Course[]> = {};
  for (const row of (plansRes.data || []) as SemesterPlanRow[]) {
    if (row.plan_key && Array.isArray(row.courses)) {
      semesterPlans[row.plan_key] = row.courses;
    }
  }

  const calendars: NamedCalendar[] = ((calendarsRes.data || []) as UserCalendarRow[]).map(
    (row) => ({
      id: row.id,
      name: row.name,
      color: row.color || '#0B4EA2',
      visible: row.visible ?? true,
      entries: Array.isArray(row.entries) ? row.entries : [],
      createdAt: Date.parse(row.created_at) || Date.now(),
    })
  );

  const transcriptRow = transcriptRes.data as UserTranscriptRow | null;
  const transcript: TranscriptData | null =
    transcriptRow && Array.isArray(transcriptRow.entries)
      ? {
          sourceName: transcriptRow.source_name || undefined,
          entries: transcriptRow.entries,
          updatedAt: Date.parse(transcriptRow.updated_at) || Date.now(),
        }
      : null;

  const studyMaterials: StudyMaterialItem[] = (
    (materialsRes.data || []) as UserStudyMaterialRow[]
  ).map((row) => ({
    id: row.id,
    courseCode: row.course_code,
    courseName: row.course_name,
    title: row.title,
    sourceFileName: row.source_file_name,
    kind: row.kind,
    summary: row.payload?.summary,
    exercises: row.payload?.exercises,
    createdAt: Date.parse(row.created_at) || Date.now(),
  }));

  const planRow = studyPlanRes.data as UserStudyPlanRow | null;
  const studyPlan: SavedStudyPlan | null =
    planRow && planRow.report && planRow.report.headline
      ? {
          goalGpa4: Number(planRow.goal_gpa4) || 3.6,
          report: planRow.report,
          updatedAt: Date.parse(planRow.updated_at) || Date.now(),
        }
      : null;

  const thesisRow = thesisRes.data as UserThesisRow | null;
  const thesis: ThesisProject | null =
    thesisRow && Array.isArray(thesisRow.sections)
      ? {
          titleVi: thesisRow.title_vi || '',
          titleEn: thesisRow.title_en || '',
          advisorName: thesisRow.advisor_name || '',
          semesterLabel: thesisRow.semester_label || '',
          sections: thesisRow.sections,
          checklist: thesisRow.checklist || {},
          aiReview: thesisRow.ai_review || undefined,
          updatedAt: Date.parse(thesisRow.updated_at) || Date.now(),
        }
      : null;

  const btlData = (btlRes.data as { project?: BtlProject } | null)?.project;
  const btlProject: BtlProject | null =
    btlData && Array.isArray(btlData.sections) ? btlData : null;

  const slidesData = (slidesRes.data as { deck?: SlideDeck } | null)?.deck;
  const slideDeck: SlideDeck | null =
    slidesData && Array.isArray(slidesData.slides) ? slidesData : null;

  return {
    profile,
    darkMode,
    semesterPlans,
    calendars,
    transcript,
    studyMaterials,
    studyPlan,
    thesis,
    btlProject,
    slideDeck,
  };
}

export async function migrateLocalStateIfCloudEmpty(
  userId: string,
  profile: StudentUser,
  bundle: CloudUserBundle,
  localState: AppState | null
): Promise<CloudUserBundle> {
  if (!localState) return bundle;

  const cloudHasPlans = Object.keys(bundle.semesterPlans).length > 0;
  const cloudHasCalendars = bundle.calendars.length > 0;
  if (cloudHasPlans || cloudHasCalendars) return bundle;

  // Only migrate local data if it belongs to the same student (or had no email/MSSV set)
  const localEmail = localState.user?.email?.trim().toLowerCase();
  const localStudentId = localState.user?.studentId?.trim();
  const matchesOwner =
    !localState.user ||
    localEmail === profile.email.trim().toLowerCase() ||
    localStudentId === profile.studentId.trim();

  if (!matchesOwner) return bundle;

  const localPlans = localState.semesterPlans ?? {};
  const localPlanEntries = Object.entries(localPlans).filter(
    ([k, list]) => Boolean(k) && Array.isArray(list)
  );

  let localCalendars: NamedCalendar[] = [];
  if (localState.calendars && localState.calendars.length > 0) {
    localCalendars = localState.calendars;
  } else if (localState.timetable && localState.timetable.length > 0) {
    localCalendars = [
      {
        id: 'cal-primary',
        name: 'Lịch của tôi',
        color: '#0B4EA2',
        visible: true,
        entries: localState.timetable,
        createdAt: Date.now(),
      },
    ];
  }

  if (localPlanEntries.length === 0 && localCalendars.length === 0) {
    return bundle;
  }

  await Promise.all([
    ...localPlanEntries.map(([key, courses]) =>
      upsertSemesterPlan(userId, key, courses)
    ),
    localCalendars.length > 0
      ? syncUserCalendars(userId, localCalendars)
      : Promise.resolve(),
  ]);

  return {
    ...bundle,
    semesterPlans: Object.fromEntries(localPlanEntries),
    calendars: localCalendars,
  };
}
