import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Calendar,
  FolderKanban,
  Presentation,
  Sparkles,
} from 'lucide-react';
import type { AppState, NavTab } from '../types';
import { groupCoursesBySemester, type EffectiveMajorContext } from '../data/hcmutCurriculum';
import { calculateTranscriptSummary } from '../utils/hcmutGrades';

interface DashboardViewProps {
  state: AppState;
  majorContext: EffectiveMajorContext;
  onChangeTargetMajor: () => void;
  onNavigate: (tab: NavTab) => void;
}

function getVietnameseGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Chào buổi sáng';
  if (hour < 14) return 'Chào buổi trưa';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

function formatTodayVi(): string {
  const now = new Date();
  const days = [
    'Chủ Nhật',
    'Thứ Hai',
    'Thứ Ba',
    'Thứ Tư',
    'Thứ Năm',
    'Thứ Sáu',
    'Thứ Bảy',
  ];
  return `${days[now.getDay()]}, ngày ${now.getDate()} tháng ${
    now.getMonth() + 1
  } năm ${now.getFullYear()}`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  majorContext,
  onChangeTargetMajor,
  onNavigate,
}) => {
  const semesterGroups = useMemo(() => groupCoursesBySemester(state.courses), [state.courses]);
  const [activeSem, setActiveSem] = useState<number>(semesterGroups[0]?.semester ?? 1);

  const visibleSemGroup =
    semesterGroups.find((g) => g.semester === activeSem) || semesterGroups[0];
  const displayCourses = useMemo(() => {
    const list = visibleSemGroup?.courses || [];
    return [...list].sort((a, b) => Number(Boolean(a.elective)) - Number(Boolean(b.elective)));
  }, [visibleSemGroup]);

  const compulsoryCourses = state.courses.filter((c) => !c.elective);
  const electiveCount = state.courses.length - compulsoryCourses.length;
  const compulsoryCredits = compulsoryCourses.reduce((sum, c) => sum + c.credits, 0);
  const targetCredits =
    majorContext.requiredCredits > 0 ? majorContext.requiredCredits : compulsoryCredits;
  const electiveCreditsNeeded = Math.max(0, targetCredits - compulsoryCredits);

  const transcriptStats = useMemo(() => {
    if (!state.transcript?.entries?.length) return null;
    return calculateTranscriptSummary(state.transcript.entries);
  }, [state.transcript]);

  const totalScheduleClasses = useMemo(
    () =>
      (state.calendars || []).reduce(
        (sum, cal) => sum + (cal.entries?.length || 0),
        0
      ),
    [state.calendars]
  );

  const btlWordCount = useMemo(() => {
    if (!state.btlProject?.sections) return 0;
    return state.btlProject.sections.reduce((acc, s) => {
      const t = s.content.trim();
      return acc + (t ? t.split(/\s+/).length : 0);
    }, 0);
  }, [state.btlProject]);

  const slideCount = state.slideDeck?.slides?.length || 0;
  const studyCount = state.studyMaterials?.length || 0;

  return (
    <div className="space-y-9">
      {/* Editorial Warm Greeting Header */}
      <header className="pb-6 border-b border-[#E6E1D6] dark:border-[#24272E] flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#7A756A] dark:text-neutral-400">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white dark:bg-[#1A1D24] border border-[#E6E1D6] dark:border-[#2A2E38] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C95B1E]" />
              {formatTodayVi()}
            </span>
            {state.user && (
              <span className="font-mono text-[#0B4EA2] dark:text-sky-400 font-semibold">
                {state.user.studentId} · {state.user.cohort}
              </span>
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-[32px] font-bold tracking-tight text-[#1C1B18] dark:text-white leading-snug">
            {getVietnameseGreeting()},{' '}
            <span className="text-[#0B4EA2] dark:text-sky-400">
              {state.user?.fullName || state.settings.studentName}
            </span>
          </h1>

          <p className="text-xs sm:text-[13px] text-[#666157] dark:text-neutral-400 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span>{majorContext.facultyName}</span>
            <span>·</span>
            <span className="font-medium text-[#1C1B18] dark:text-neutral-200">
              {majorContext.isUndeclared
                ? `Định hướng ngành: ${majorContext.majorName}`
                : majorContext.majorName}
            </span>
            {majorContext.isUndeclared && (
              <button
                onClick={onChangeTargetMajor}
                className="text-[#0B4EA2] dark:text-sky-400 hover:underline ml-1 cursor-pointer font-medium"
              >
                (Đổi ngành)
              </button>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#191C22] border border-[#E6E1D6] dark:border-[#2A2E38] hover:border-[#0B4EA2] text-xs font-medium text-[#1C1B18] dark:text-neutral-200 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#C95B1E]" />
            Hỏi Trợ lý AI
          </button>
          <button
            onClick={() => onNavigate('courses')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium transition-colors cursor-pointer shadow-xs"
          >
            Quản lý môn học
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Handcrafted Desk Quick-Launch Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[#8E887B] dark:text-neutral-500">
            Bàn làm việc cá nhân
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              tab: 'btl' as NavTab,
              icon: FolderKanban,
              accent: 'text-[#0B4EA2] bg-[#0B4EA2]/8 dark:bg-sky-950/50 dark:text-sky-400',
              label: 'Bài tập lớn',
              value: state.btlProject?.topicTitle
                ? `${btlWordCount.toLocaleString('vi-VN')} từ`
                : 'Chưa tạo đề tài',
              sub: state.btlProject?.topicTitle || 'Soạn báo cáo & xuất Word chuẩn BK',
            },
            {
              tab: 'slides' as NavTab,
              icon: Presentation,
              accent: 'text-[#C95B1E] bg-[#C95B1E]/10 dark:bg-orange-950/40 dark:text-orange-400',
              label: 'Slide thuyết trình',
              value: slideCount > 0 ? `${slideCount} slide` : 'Sẵn sàng tạo',
              sub: state.slideDeck?.title || 'Up PDF BTL hoặc dùng AI dựng .pptx',
            },
            {
              tab: 'schedule' as NavTab,
              icon: Calendar,
              accent: 'text-emerald-700 bg-emerald-600/10 dark:bg-emerald-950/40 dark:text-emerald-400',
              label: 'Thời khóa biểu',
              value: totalScheduleClasses > 0 ? `${totalScheduleClasses} buổi học` : 'Chưa dán TKB',
              sub: `${state.calendars?.length || 0} bảng lịch đang quản lý`,
            },
            {
              tab: 'grades' as NavTab,
              icon: Award,
              accent: 'text-amber-700 bg-amber-600/10 dark:bg-amber-950/40 dark:text-amber-400',
              label: 'GPA tích lũy',
              value:
                transcriptStats?.cumulativeGpa4 != null
                  ? `${transcriptStats.cumulativeGpa4.toFixed(2)} / 4.0`
                  : 'Chưa tải điểm',
              sub:
                transcriptStats?.cumulativeGpa10 != null
                  ? `Thang 10: ${transcriptStats.cumulativeGpa10.toFixed(2)} · ${transcriptStats.totalPassedCredits} TC`
                  : 'Tải ảnh/PDF bảng điểm MyBK',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.tab}
                type="button"
                onClick={() => onNavigate(card.tab)}
                className="studio-card group rounded-2xl p-4 text-left hover:border-[#0B4EA2]/60 dark:hover:border-sky-500/50 hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${card.accent}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#B4AEA2] group-hover:text-[#0B4EA2] group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-[#7A756A] dark:text-neutral-400">
                    {card.label}
                  </div>
                  <div className="font-display text-lg font-bold text-[#1C1B18] dark:text-white mt-0.5 truncate">
                    {card.value}
                  </div>
                  <div className="text-[11px] text-[#8E887B] dark:text-neutral-500 mt-1 line-clamp-1">
                    {card.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Curriculum Progress Strip */}
      <section className="studio-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-5 divide-y sm:divide-y-0 sm:divide-x divide-[#ECE7DC] dark:divide-[#252830]">
        <div className="sm:pr-4">
          <div className="text-[11px] text-[#7A756A] dark:text-neutral-400">Lộ trình CTĐT</div>
          <div className="text-2xl font-bold font-mono text-[#1C1B18] dark:text-white mt-1">
            {semesterGroups.length} <span className="text-xs font-sans font-normal text-[#8E887B]">học kỳ</span>
          </div>
        </div>
        <div className="pt-4 sm:pt-0 sm:px-4">
          <div className="text-[11px] text-[#7A756A] dark:text-neutral-400">Tổng số môn học</div>
          <div className="text-2xl font-bold font-mono text-[#1C1B18] dark:text-white mt-1">
            {state.courses.length}
          </div>
          <div className="text-[11px] text-[#8E887B] mt-0.5">
            {electiveCount > 0
              ? `${compulsoryCourses.length} bắt buộc · ${electiveCount} tự chọn`
              : 'Tất cả bắt buộc'}
          </div>
        </div>
        <div className="pt-4 sm:pt-0 sm:px-4">
          <div className="text-[11px] text-[#7A756A] dark:text-neutral-400">
            {majorContext.requiredCredits > 0 ? 'Tín chỉ tốt nghiệp' : 'Tín chỉ bắt buộc'}
          </div>
          <div className="text-2xl font-bold font-mono text-[#0B4EA2] dark:text-sky-400 mt-1">
            {targetCredits} <span className="text-xs font-sans font-normal text-[#8E887B]">TC</span>
          </div>
          <div className="text-[11px] text-[#8E887B] mt-0.5">
            {electiveCreditsNeeded > 0
              ? `${compulsoryCredits} bắt buộc · ${electiveCreditsNeeded} tự chọn`
              : `${compulsoryCredits} TC bắt buộc`}
          </div>
        </div>
        <div className="pt-4 sm:pt-0 sm:pl-4 flex flex-col justify-between">
          <div>
            <div className="text-[11px] text-[#7A756A] dark:text-neutral-400">Kho tài liệu AI</div>
            <div className="text-2xl font-bold font-mono text-[#1C1B18] dark:text-white mt-1">
              {studyCount}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('study')}
            className="text-[11px] font-medium text-[#0B4EA2] dark:text-sky-400 hover:underline inline-flex items-center gap-1 mt-1 cursor-pointer"
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            Mở kho ôn tập
          </button>
        </div>
      </section>

      {/* Courses By Semester */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {semesterGroups.map((g) => (
              <button
                key={g.semester}
                onClick={() => setActiveSem(g.semester)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                  visibleSemGroup?.semester === g.semester
                    ? 'bg-[#1C1B18] dark:bg-white text-white dark:text-[#1C1B18] shadow-xs'
                    : 'bg-white/70 dark:bg-[#17191D] border border-[#E6E1D6] dark:border-[#262930] text-[#524E46] dark:text-neutral-400 hover:border-[#0B4EA2]/50'
                }`}
              >
                {g.semester === 99 ? 'Khác' : `Học kỳ ${g.semester}`}
              </button>
            ))}
          </div>

          <button
            onClick={() => onNavigate('courses')}
            className="text-xs font-medium text-[#666157] hover:text-[#0B4EA2] dark:hover:text-sky-400 inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
          >
            Chỉnh sửa danh sách môn <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {displayCourses.map((course) => (
            <div
              key={course.id}
              className="studio-card rounded-2xl p-4 hover:border-[#0B4EA2]/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-[#0B4EA2]/8 dark:bg-sky-950/50 text-[#0B4EA2] dark:text-sky-400">
                    {course.code}
                  </span>
                  {course.elective && (
                    <span className="text-[10.5px] px-1.5 py-0.5 rounded-md bg-[#F2EFE8] dark:bg-neutral-800 text-[#7A756A] dark:text-neutral-400">
                      Tự chọn
                    </span>
                  )}
                </div>
                <span className="text-xs font-mono text-[#8E887B]">{course.credits} TC</span>
              </div>
              <div className="font-semibold text-[14px] text-[#1C1B18] dark:text-white mt-2.5 leading-snug">
                {course.name}
              </div>
              {course.englishName && course.englishName !== course.name && (
                <div className="text-xs text-[#8E887B] dark:text-neutral-500 mt-1 line-clamp-1">
                  {course.englishName}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
