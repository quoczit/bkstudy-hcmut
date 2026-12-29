import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Calendar,
  Compass,
  FolderKanban,
  GraduationCap,
  Presentation,
  Sparkles,
} from 'lucide-react';
import type { AppState, NavTab } from '../types';
import { groupCoursesBySemester, type EffectiveMajorContext } from '../data/hcmutCurriculum';
import { CAMPUS_HERO_IMAGE, getMajorVisual } from '../data/majorVisuals';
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

  const majorVisual = useMemo(
    () => getMajorVisual(majorContext.facultyId, majorContext.majorName),
    [majorContext.facultyId, majorContext.majorName]
  );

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
    <div className="space-y-8">
      {/* HCMUT-Inspired Architectural Campus Hero Banner */}
      <section className="relative overflow-hidden rounded-[26px] border border-[#DFD8CA] dark:border-[#262A34] shadow-[0_14px_38px_-20px_rgba(11,35,70,0.45)] min-h-[260px] sm:min-h-[300px] flex flex-col justify-between">
        <img
          src={CAMPUS_HERO_IMAGE}
          alt="Khuôn viên Đại học Bách Khoa TP.HCM"
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01]"
        />
        {/* Layered Editorial Scrim for Crisp Typography Without Muddying the Photo */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0C1726]/92 via-[#0C1726]/52 to-[#0C1726]/22" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0C1726]/78 via-[#0C1726]/32 to-transparent" />

        {/* Top Institutional Masthead Row */}
        <div className="relative z-10 px-5 sm:px-8 pt-5 sm:pt-6 flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/14 backdrop-blur-md border border-white/20 text-[11px] font-medium text-white/95 tracking-wide">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F59E6C]" />
            <span>ĐẠI HỌC BÁCH KHOA · ĐHQG-HCM</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
            <span className="px-3 py-1 rounded-full bg-[#0C1726]/45 backdrop-blur-md border border-white/15 text-white/90">
              {formatTodayVi()}
            </span>
            {state.user && (
              <span className="px-3 py-1 rounded-full bg-[#0B4EA2]/85 backdrop-blur-md border border-white/20 font-mono font-semibold text-white">
                {state.user.studentId} · {state.user.cohort}
              </span>
            )}
          </div>
        </div>

        {/* Bottom Editorial Greeting + Quick Actions */}
        <div className="relative z-10 px-5 sm:px-8 pb-6 sm:pb-7 pt-10 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-sky-200/90">
              Cổng học tập thông minh BKStudy
            </p>
            <h1 className="font-display text-2xl sm:text-[34px] font-bold tracking-tight text-white leading-[1.18]">
              {getVietnameseGreeting()},{' '}
              <span className="text-[#F8DFC1]">
                {state.user?.fullName || state.settings.studentName}
              </span>
            </h1>
            <p className="text-xs sm:text-[13.5px] text-white/85 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{majorContext.facultyName}</span>
              <span className="text-white/40">•</span>
              <span className="font-semibold text-white">
                {majorContext.isUndeclared
                  ? `Định hướng: ${majorContext.majorName}`
                  : majorContext.majorName}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/95 hover:bg-white text-[#1C1B18] text-xs font-semibold transition-all cursor-pointer shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C95B1E]" />
              Hỏi Trợ lý AI
            </button>
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B4EA2] hover:bg-[#0D5BBF] border border-white/20 text-white text-xs font-semibold transition-all cursor-pointer shadow-sm"
            >
              Quản lý môn học
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Active Major Visual Spotlight + Curriculum Progress */}
      <section className="studio-card rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Major Editorial Photograph (HCMUT / CNCP Program Style) */}
        <div className="lg:col-span-5 relative min-h-[210px] sm:min-h-[230px] overflow-hidden group">
          <img
            src={majorVisual.image}
            alt={majorContext.majorName}
            className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D1624]/88 via-[#0D1624]/30 to-[#0D1624]/15" />

          <div className="relative z-10 h-full p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/18 backdrop-blur-md border border-white/25 text-[10.5px] font-semibold text-white tracking-wide">
                <GraduationCap className="w-3 h-3" />
                {majorVisual.category}
              </span>
              {majorContext.yearLabel && (
                <span className="px-2 py-0.5 rounded-md bg-black/35 backdrop-blur-sm text-[10.5px] font-mono text-white/90">
                  {majorContext.yearLabel}
                </span>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-medium text-sky-200/90">
                {majorContext.isUndeclared ? 'Ngành định hướng' : 'Chuyên ngành đang theo học'}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white leading-snug">
                {majorContext.majorName}
              </h2>
              <p className="text-[11.5px] text-white/80 line-clamp-2 leading-relaxed">
                {majorVisual.tagline}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Curriculum Stats & Major Explorer Action */}
        <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[#8E887B] dark:text-neutral-500">
                Tổng quan chương trình đào tạo
              </span>
              <p className="text-xs text-[#666157] dark:text-neutral-400 mt-1">
                {majorContext.facultyName}
              </p>
            </div>

            <button
              type="button"
              onClick={onChangeTargetMajor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E6E1D6] dark:border-[#2A2E38] bg-[#FAF8F4] dark:bg-[#191C22] hover:border-[#0B4EA2] text-xs font-medium text-[#0B4EA2] dark:text-sky-400 transition-colors cursor-pointer shrink-0"
            >
              <Compass className="w-3.5 h-3.5" />
              {majorContext.isUndeclared ? 'Đổi ngành định hướng' : 'Khám phá / Đổi ngành'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[#ECE7DC] dark:border-[#252830]">
            <div>
              <div className="text-[11px] text-[#7A756A] dark:text-neutral-400">Lộ trình CTĐT</div>
              <div className="text-2xl font-bold font-mono text-[#1C1B18] dark:text-white mt-1">
                {semesterGroups.length}{' '}
                <span className="text-xs font-sans font-normal text-[#8E887B]">HK</span>
              </div>
              <div className="text-[11px] text-[#8E887B] mt-0.5">Theo chuẩn BK</div>
            </div>

            <div>
              <div className="text-[11px] text-[#7A756A] dark:text-neutral-400">Tổng số môn</div>
              <div className="text-2xl font-bold font-mono text-[#1C1B18] dark:text-white mt-1">
                {state.courses.length}
              </div>
              <div className="text-[11px] text-[#8E887B] mt-0.5">
                {electiveCount > 0
                  ? `${compulsoryCourses.length} BB · ${electiveCount} TC`
                  : 'Tất cả bắt buộc'}
              </div>
            </div>

            <div>
              <div className="text-[11px] text-[#7A756A] dark:text-neutral-400">
                {majorContext.requiredCredits > 0 ? 'Tín chỉ tốt nghiệp' : 'Tín chỉ bắt buộc'}
              </div>
              <div className="text-2xl font-bold font-mono text-[#0B4EA2] dark:text-sky-400 mt-1">
                {targetCredits}{' '}
                <span className="text-xs font-sans font-normal text-[#8E887B]">TC</span>
              </div>
              <div className="text-[11px] text-[#8E887B] mt-0.5">
                {electiveCreditsNeeded > 0
                  ? `${compulsoryCredits} BB · ${electiveCreditsNeeded} tự chọn`
                  : `${compulsoryCredits} TC bắt buộc`}
              </div>
            </div>

            <div className="flex flex-col justify-between">
              <div>
                <div className="text-[11px] text-[#7A756A] dark:text-neutral-400">Kho tài liệu AI</div>
                <div className="text-2xl font-bold font-mono text-[#1C1B18] dark:text-white mt-1">
                  {studyCount}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('study')}
                className="text-[11px] font-medium text-[#0B4EA2] dark:text-sky-400 hover:underline inline-flex items-center gap-1 mt-0.5 cursor-pointer"
              >
                <BookOpenCheck className="w-3.5 h-3.5" />
                Mở kho ôn tập
              </button>
            </div>
          </div>
        </div>
      </section>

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
