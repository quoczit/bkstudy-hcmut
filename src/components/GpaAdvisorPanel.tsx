import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Compass,
  Lightbulb,
  Loader2,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react';
import type {
  Course,
  NamedCalendar,
  SavedStudyPlan,
  StudentUser,
  TranscriptData,
} from '../types';
import type { EffectiveMajorContext } from '../data/hcmutCurriculum';
import { calculateTranscriptSummary } from '../utils/hcmutGrades';
import { generateGpaStudyPlanWithGemini } from '../utils/aiClient';

interface GpaAdvisorPanelProps {
  user: StudentUser;
  majorContext: EffectiveMajorContext;
  courses: Course[];
  calendars: NamedCalendar[];
  transcript: TranscriptData | undefined;
  savedStudyPlan: SavedStudyPlan | undefined;
  onSaveStudyPlan: (plan: SavedStudyPlan) => void;
}

const GOAL_PRESETS = [
  { label: 'Khá (2.50)', value: 2.5 },
  { label: 'Giỏi (3.20)', value: 3.2 },
  { label: 'Xuất sắc (3.60)', value: 3.6 },
  { label: '3.80+', value: 3.8 },
];

const PRIORITY_STYLES: Record<'cao' | 'trung-binh' | 'thap', string> = {
  cao: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
  'trung-binh':
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  thap: 'bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700',
};

const PRIORITY_LABELS: Record<'cao' | 'trung-binh' | 'thap', string> = {
  cao: 'Ưu tiên cao',
  'trung-binh': 'Ưu tiên vừa',
  thap: 'Cân nhắc',
};

export const GpaAdvisorPanel: React.FC<GpaAdvisorPanelProps> = ({
  user,
  majorContext,
  courses,
  calendars,
  transcript,
  savedStudyPlan,
  onSaveStudyPlan,
}) => {
  const [goalGpa4, setGoalGpa4] = useState<number>(savedStudyPlan?.goalGpa4 ?? 3.6);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entries = transcript?.entries ?? [];
  const summary = useMemo(() => calculateTranscriptSummary(entries), [entries]);

  const targetTotalCredits =
    majorContext.requiredCredits > 0 ? majorContext.requiredCredits : 128;

  const passedCodes = useMemo(() => {
    const set = new Set<string>();
    for (const sem of summary.semesters) {
      for (const e of sem.entries) {
        if (e.passed) set.add(e.courseCode.toUpperCase());
      }
    }
    return set;
  }, [summary]);

  const remainingCourses = useMemo(
    () =>
      courses
        .filter((c) => !passedCodes.has(c.code.toUpperCase()))
        .sort((a, b) => (a.semesterNumber ?? 9) - (b.semesterNumber ?? 9)),
    [courses, passedCodes]
  );

  // Instant deterministic GPA target math
  const mathEstimate = useMemo(() => {
    const doneCredits = summary.cumulativeGpaCredits;
    const currentGpa = summary.cumulativeGpa4 ?? 0;
    const remainingGpaCredits = Math.max(15, targetTotalCredits - doneCredits);
    const requiredAvg =
      (goalGpa4 * (doneCredits + remainingGpaCredits) - currentGpa * doneCredits) /
      remainingGpaCredits;

    return {
      doneCredits,
      remainingGpaCredits,
      requiredAvg: Math.round(requiredAvg * 100) / 100,
      achievableWithoutRetake: requiredAvg <= 4.0,
    };
  }, [summary, targetTotalCredits, goalGpa4]);

  const handleGenerateAdvice = async () => {
    setLoading(true);
    setError(null);

    try {
      // Collect active best-attempt low-score courses for retake analysis
      const allActiveCourses = summary.semesters.flatMap((s) =>
        s.entries
          .filter((e) => !e.isSuperseded && e.includeInGpa && e.credits > 0)
          .map((e) => ({
            semester: s.semesterLabel,
            courseCode: e.courseCode,
            courseName: e.courseName,
            credits: e.credits,
            score10: e.effectiveScore10,
            letter: e.letter,
            gpa4: e.gpa4,
            passed: e.passed,
          }))
      );

      const activeScheduleCourses = calendars
        .filter((c) => c.visible)
        .flatMap((c) => c.entries)
        .map((e) => `${e.courseCode} - ${e.courseName} (${e.credits} TC)`);

      const context = {
        student: {
          fullName: user.fullName,
          cohort: user.cohort,
          faculty: majorContext.facultyName,
          major: majorContext.majorName,
          requiredCredits: targetTotalCredits,
        },
        goalGpa4,
        mathEstimate,
        transcriptOverview: {
          cumulativeGpa4: summary.cumulativeGpa4,
          cumulativeGpa10: summary.cumulativeGpa10,
          cumulativeGpaCredits: summary.cumulativeGpaCredits,
          totalPassedCredits: summary.totalPassedCredits,
          standing4: summary.standing4.label,
          unpassedFailedCount: summary.unpassedFailedCount,
          letterCounts: summary.letterCounts,
          semesters: summary.semesters.map((s) => ({
            semester: s.semesterLabel,
            gpa4: s.gpa4,
            gpa10: s.gpa10,
            passedCredits: s.passedCredits,
          })),
        },
        gradedCourses: allActiveCourses,
        remainingCurriculumCourses: remainingCourses.slice(0, 35).map((c) => ({
          code: c.code,
          name: c.name,
          credits: c.credits,
          semesterNumber: c.semesterNumber,
          elective: Boolean(c.elective),
        })),
        currentScheduledCourses: Array.from(new Set(activeScheduleCourses)).slice(0, 12),
      };

      const res = await generateGpaStudyPlanWithGemini({
        model: 'gemini-helium',
        context,
      });

      onSaveStudyPlan({
        goalGpa4,
        report: res.report,
        updatedAt: Date.now(),
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tạo lộ trình tư vấn lúc này.'
      );
    } finally {
      setLoading(false);
    }
  };

  const report = savedStudyPlan?.report;

  return (
    <div className="space-y-6">
      {/* Goal & Instant Math Card */}
      <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400" />
              Mục tiêu GPA tích lũy (Hệ 4)
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Gemini phân tích trực tiếp bảng điểm, CTĐT ngành{' '}
              <strong className="text-neutral-700 dark:text-neutral-200">
                {majorContext.majorName}
              </strong>{' '}
              và thời khóa biểu hiện tại của bạn.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGenerateAdvice()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Gemini đang phân tích...
              </>
            ) : (
              <>
                {report ? (
                  <RefreshCw className="w-3.5 h-3.5" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {report ? 'Phân tích lại với Gemini' : 'Tư vấn kế hoạch & cải thiện GPA'}
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {GOAL_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => setGoalGpa4(preset.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                Math.abs(goalGpa4 - preset.value) < 0.01
                  ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-[#0B4EA2]/50'
              }`}
            >
              {preset.label}
            </button>
          ))}

          <div className="inline-flex items-center gap-2 ml-auto text-xs">
            <span className="text-neutral-500">Tùy chỉnh:</span>
            <input
              type="number"
              min={2.0}
              max={4.0}
              step={0.05}
              value={goalGpa4}
              onChange={(e) => {
                const v = Number.parseFloat(e.target.value);
                if (Number.isFinite(v)) {
                  setGoalGpa4(Math.max(2.0, Math.min(4.0, v)));
                }
              }}
              className="w-20 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-mono text-center text-neutral-900 dark:text-white"
            />
          </div>
        </div>

        {/* Instant feasibility preview */}
        <div className="rounded-xl bg-neutral-50 dark:bg-neutral-950/70 border border-neutral-200/70 dark:border-neutral-800 px-4 py-3 text-xs text-neutral-600 dark:text-neutral-300 flex flex-wrap items-center justify-between gap-2">
          {summary.cumulativeGpa4 !== null ? (
            <>
              <span>
                Hiện tại:{' '}
                <strong className="font-mono text-[#0B4EA2] dark:text-sky-400">
                  {summary.cumulativeGpa4.toFixed(2)}
                </strong>{' '}
                ({mathEstimate.doneCredits} TC tính GPA) · Dự kiến còn{' '}
                <strong className="font-mono">~{mathEstimate.remainingGpaCredits} TC</strong>
              </span>
              <span
                className={
                  mathEstimate.achievableWithoutRetake
                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                    : 'text-amber-700 dark:text-amber-400 font-medium'
                }
              >
                {mathEstimate.achievableWithoutRetake
                  ? `Cần trung bình ≥ ${Math.max(0, mathEstimate.requiredAvg).toFixed(2)}/4.00 cho các môn còn lại`
                  : `Cần học cải thiện thêm môn điểm thấp (nếu không cải thiện cần ${mathEstimate.requiredAvg.toFixed(2)}/4.00)`}
              </span>
            </>
          ) : (
            <span>
              Bạn chưa tải bảng điểm lên — Gemini vẫn có thể tư vấn lộ trình học kỳ tới dựa trên CTĐT ngành{' '}
              <strong>{majorContext.majorName}</strong> ({courses.length} môn).
            </span>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* AI Generated Report */}
      {report && (
        <div className="space-y-5">
          {/* Diagnosis */}
          <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-neutral-900 dark:text-white">
                {report.headline}
              </h3>
              <span className="text-[11px] font-mono text-neutral-400">
                Mục tiêu {savedStudyPlan?.goalGpa4.toFixed(2)}/4.00
              </span>
            </div>
            <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-line">
              {report.diagnosis}
            </p>
            {report.feasibilityNote && (
              <div className="p-3.5 rounded-xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/60 text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed">
                {report.feasibilityNote}
              </div>
            )}
          </section>

          {/* Retake / Improvement Recommendations */}
          {report.retakeRecommendations && report.retakeRecommendations.length > 0 && (
            <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-4">
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
                <ArrowUpRight className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400" />
                Môn nên ưu tiên học cải thiện / học lại
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {report.retakeRecommendations.map((item, idx) => (
                  <div
                    key={`${item.courseCode}-${idx}`}
                    className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-[#0B4EA2] dark:text-sky-400 font-semibold">
                          {item.courseCode} · {item.credits} TC
                        </div>
                        <div className="text-sm font-semibold text-neutral-900 dark:text-white">
                          {item.courseName}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium border shrink-0 ${
                          PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.thap
                        }`}
                      >
                        {PRIORITY_LABELS[item.priority] || item.priority}
                      </span>
                    </div>
                    <div className="text-xs text-neutral-500">
                      Điểm hiện tại:{' '}
                      <strong className="font-mono text-neutral-800 dark:text-neutral-200">
                        {item.currentScore10} ({item.currentLetter})
                      </strong>{' '}
                      · Dự kiến: <strong className="text-emerald-600 dark:text-emerald-400">{item.expectedGpaGain}</strong>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      {item.reason}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Next Semester Plan */}
          {report.nextSemesterPlan && report.nextSemesterPlan.length > 0 && (
            <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-4">
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400" />
                Gợi ý lộ trình học kỳ tiếp theo
              </h3>
              <div className="space-y-4">
                {report.nextSemesterPlan.map((sem, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-neutral-50/70 dark:bg-neutral-800/40 border-b border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-neutral-900 dark:text-white">
                        {sem.semesterLabel}
                      </span>
                      <span className="text-xs font-mono text-neutral-500">
                        Đề xuất ~{sem.recommendedCredits} TC
                      </span>
                    </div>
                    <div className="p-4 space-y-3">
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        {sem.focus}
                      </p>
                      <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                        {sem.courses.map((c, ci) => (
                          <div
                            key={`${c.courseCode}-${ci}`}
                            className="py-2 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                          >
                            <div>
                              <span className="font-mono font-medium text-[#0B4EA2] dark:text-sky-400 mr-2">
                                {c.courseCode}
                              </span>
                              <span className="font-medium text-neutral-900 dark:text-neutral-100">
                                {c.courseName}
                              </span>
                              <span className="text-neutral-400 ml-1.5">({c.credits} TC)</span>
                            </div>
                            <span className="text-neutral-500 dark:text-neutral-400">
                              {c.reason}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Study Strategies */}
          {report.studyStrategies && report.studyStrategies.length > 0 && (
            <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-4">
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400" />
                Chiến lược học tập & tối ưu điểm ĐHBK
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {report.studyStrategies.map((st, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-neutral-50/70 dark:bg-neutral-950/60 border border-neutral-200/60 dark:border-neutral-800 p-4 space-y-1"
                  >
                    <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                      {st.title}
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      {st.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
