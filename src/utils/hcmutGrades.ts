import type { SpecialGradeCode, TranscriptEntry } from '../types';

export type HcmutLetterGrade =
  | 'A+'
  | 'A'
  | 'B+'
  | 'B'
  | 'C+'
  | 'C'
  | 'D+'
  | 'D'
  | 'F';

export interface GradeScaleRow {
  letter: HcmutLetterGrade;
  min10: number;
  max10: number;
  rangeLabel: string;
  gpa4: number;
  classification: string;
  passed: boolean;
}

/**
 * Bảng quy đổi chính thức theo Quy chế học vụ & đào tạo bậc Đại học ĐHBK TP.HCM
 * (QĐ 2931/QĐ-ĐHBK & QĐ 2933/QĐ-ĐHBK áp dụng từ khóa 2021 trở về sau).
 */
export const HCMUT_GRADE_SCALE: GradeScaleRow[] = [
  {
    letter: 'A+',
    min10: 9.5,
    max10: 10.0,
    rangeLabel: '9.5 – 10.0',
    gpa4: 4.0,
    classification: 'Xuất sắc',
    passed: true,
  },
  {
    letter: 'A',
    min10: 8.5,
    max10: 9.4,
    rangeLabel: '8.5 – 9.4',
    gpa4: 4.0,
    classification: 'Giỏi',
    passed: true,
  },
  {
    letter: 'B+',
    min10: 8.0,
    max10: 8.4,
    rangeLabel: '8.0 – 8.4',
    gpa4: 3.5,
    classification: 'Khá giỏi',
    passed: true,
  },
  {
    letter: 'B',
    min10: 7.0,
    max10: 7.9,
    rangeLabel: '7.0 – 7.9',
    gpa4: 3.0,
    classification: 'Khá',
    passed: true,
  },
  {
    letter: 'C+',
    min10: 6.5,
    max10: 6.9,
    rangeLabel: '6.5 – 6.9',
    gpa4: 2.5,
    classification: 'Trung bình khá',
    passed: true,
  },
  {
    letter: 'C',
    min10: 5.5,
    max10: 6.4,
    rangeLabel: '5.5 – 6.4',
    gpa4: 2.0,
    classification: 'Trung bình',
    passed: true,
  },
  {
    letter: 'D+',
    min10: 5.0,
    max10: 5.4,
    rangeLabel: '5.0 – 5.4',
    gpa4: 1.5,
    classification: 'Trung bình yếu',
    passed: true,
  },
  {
    letter: 'D',
    min10: 4.0,
    max10: 4.9,
    rangeLabel: '4.0 – 4.9',
    gpa4: 1.0,
    classification: 'Đạt tối thiểu',
    passed: true,
  },
  {
    letter: 'F',
    min10: 0.0,
    max10: 3.9,
    rangeLabel: '< 4.0',
    gpa4: 0.0,
    classification: 'Không đạt',
    passed: false,
  },
];

export const SPECIAL_GRADE_META: Record<
  SpecialGradeCode,
  {
    label: string;
    countsInGpa: boolean;
    passed: boolean;
    zeroScore: boolean;
  }
> = {
  DT: { label: 'Đạt (không tính GPA)', countsInGpa: false, passed: true, zeroScore: false },
  MT: { label: 'Miễn học / Miễn thi', countsInGpa: false, passed: true, zeroScore: false },
  P: { label: 'Đạt (Pass)', countsInGpa: false, passed: true, zeroScore: false },
  KD: { label: 'Không đạt', countsInGpa: false, passed: false, zeroScore: false },
  RT: { label: 'Rút môn', countsInGpa: false, passed: false, zeroScore: false },
  W: { label: 'Rút môn (W)', countsInGpa: false, passed: false, zeroScore: false },
  CH: { label: 'Chưa có điểm', countsInGpa: false, passed: false, zeroScore: false },
  BL: { label: 'Bảo lưu', countsInGpa: false, passed: false, zeroScore: false },
  I: { label: 'Chưa hoàn thành (I)', countsInGpa: false, passed: false, zeroScore: false },
  VT: { label: 'Vắng thi (0.0)', countsInGpa: true, passed: false, zeroScore: true },
  CT: { label: 'Cấm thi (0.0)', countsInGpa: true, passed: false, zeroScore: true },
};

export function roundScore10(raw: number): number {
  const clamped = Math.max(0, Math.min(10, raw));
  return Math.round(clamped * 10) / 10;
}

export function convertScore10ToHcmut(score10: number): GradeScaleRow {
  const rounded = roundScore10(score10);
  for (const row of HCMUT_GRADE_SCALE) {
    if (rounded >= row.min10) return row;
  }
  return HCMUT_GRADE_SCALE[HCMUT_GRADE_SCALE.length - 1];
}

export function convertLetterToGpa4(letter: HcmutLetterGrade): number {
  const found = HCMUT_GRADE_SCALE.find((r) => r.letter === letter);
  return found ? found.gpa4 : 0;
}

/**
 * Các học phần mặc định không tính vào GPA tích lũy theo quy chế ĐHBK TP.HCM:
 * Giáo dục thể chất (PE*), Giáo dục quốc phòng (MI1003), Sinh hoạt sinh viên (SA0001),
 * Anh văn tăng cường 0 tín chỉ (LA0*), hoặc học phần có số tín chỉ = 0.
 */
export function isDefaultNonGpaCourse(courseCode: string, credits: number): boolean {
  if (credits <= 0) return true;
  const code = courseCode.trim().toUpperCase();
  return (
    /^PE\d{4}$/.test(code) ||
    /^MI100\d$/.test(code) ||
    /^SA000\d$/.test(code) ||
    /^LA0\d{3}$/.test(code)
  );
}

export function shouldDefaultIncludeInGpa(
  courseCode: string,
  credits: number,
  score10: number | null,
  specialCode?: SpecialGradeCode
): boolean {
  if (isDefaultNonGpaCourse(courseCode, credits)) return false;
  if (specialCode) {
    return SPECIAL_GRADE_META[specialCode].countsInGpa;
  }
  return score10 !== null;
}

export interface AcademicStanding {
  label: string;
  tone: 'emerald' | 'blue' | 'amber' | 'orange' | 'rose' | 'neutral';
}

export function getStandingByGpa4(gpa4: number | null): AcademicStanding {
  if (gpa4 === null) return { label: 'Chưa có dữ liệu', tone: 'neutral' };
  if (gpa4 >= 3.6) return { label: 'Xuất sắc', tone: 'emerald' };
  if (gpa4 >= 3.2) return { label: 'Giỏi', tone: 'blue' };
  if (gpa4 >= 2.5) return { label: 'Khá', tone: 'blue' };
  if (gpa4 >= 2.0) return { label: 'Trung bình', tone: 'amber' };
  if (gpa4 >= 1.0) return { label: 'Yếu', tone: 'orange' };
  return { label: 'Kém', tone: 'rose' };
}

export function getStandingByGpa10(gpa10: number | null): AcademicStanding {
  if (gpa10 === null) return { label: 'Chưa có dữ liệu', tone: 'neutral' };
  if (gpa10 >= 9.0) return { label: 'Xuất sắc', tone: 'emerald' };
  if (gpa10 >= 8.0) return { label: 'Giỏi', tone: 'blue' };
  if (gpa10 >= 7.0) return { label: 'Khá', tone: 'blue' };
  if (gpa10 >= 5.0) return { label: 'Trung bình', tone: 'amber' };
  if (gpa10 >= 4.0) return { label: 'Yếu', tone: 'orange' };
  return { label: 'Kém', tone: 'rose' };
}

export interface EvaluatedTranscriptEntry extends TranscriptEntry {
  effectiveScore10: number | null;
  letter: HcmutLetterGrade | SpecialGradeCode | '—';
  gpa4: number | null;
  passed: boolean;
  isSuperseded: boolean;
  isRetakeHighest: boolean;
}

export interface SemesterSummary {
  semesterCode: string;
  semesterLabel: string;
  entries: EvaluatedTranscriptEntry[];
  registeredCredits: number;
  gpaCredits: number;
  passedCredits: number;
  gpa10: number | null;
  gpa4: number | null;
  standing4: AcademicStanding;
}

export interface TranscriptSummary {
  semesters: SemesterSummary[];
  cumulativeGpa4: number | null;
  cumulativeGpa10: number | null;
  cumulativeGpaCredits: number;
  totalPassedCredits: number;
  totalRegisteredCredits: number;
  standing4: AcademicStanding;
  standing10: AcademicStanding;
  letterCounts: Record<HcmutLetterGrade, number>;
  activeGpaCourseCount: number;
  unpassedFailedCount: number;
  retakenCourseCount: number;
}

function evaluateSingleEntry(entry: TranscriptEntry): {
  effectiveScore10: number | null;
  letter: HcmutLetterGrade | SpecialGradeCode | '—';
  gpa4: number | null;
  passed: boolean;
} {
  if (entry.specialCode) {
    const meta = SPECIAL_GRADE_META[entry.specialCode];
    if (meta.zeroScore) {
      return {
        effectiveScore10: 0,
        letter: entry.specialCode,
        gpa4: 0,
        passed: false,
      };
    }
    return {
      effectiveScore10: null,
      letter: entry.specialCode,
      gpa4: null,
      passed: meta.passed,
    };
  }

  if (entry.score10 === null || Number.isNaN(entry.score10)) {
    return {
      effectiveScore10: null,
      letter: '—',
      gpa4: null,
      passed: false,
    };
  }

  const rounded = roundScore10(entry.score10);
  const scale = convertScore10ToHcmut(rounded);
  return {
    effectiveScore10: rounded,
    letter: scale.letter,
    gpa4: scale.gpa4,
    passed: scale.passed,
  };
}

export function calculateTranscriptSummary(
  entries: TranscriptEntry[],
  options?: { includeFailedInCumulative?: boolean }
): TranscriptSummary {
  const includeFailedInCumulative = options?.includeFailedInCumulative ?? false;

  // 1. Evaluate each entry
  const evaluatedBase = entries.map((entry) => ({
    ...entry,
    ...evaluateSingleEntry(entry),
    isSuperseded: false,
    isRetakeHighest: false,
  }));

  // 2. Deduplicate repeated course codes for cumulative GPA (HCMUT takes highest score)
  const byCourseCode = new Map<string, EvaluatedTranscriptEntry[]>();
  for (const item of evaluatedBase) {
    const key = item.courseCode.trim().toUpperCase();
    if (!key) continue;
    const list = byCourseCode.get(key) || [];
    list.push(item);
    byCourseCode.set(key, list);
  }

  let retakenCourseCount = 0;
  const bestEntries: EvaluatedTranscriptEntry[] = [];

  for (const [, attempts] of byCourseCode) {
    if (attempts.length === 1) {
      bestEntries.push(attempts[0]);
      continue;
    }

    // Sort attempts: highest effectiveScore10 wins; passed beats unpassed; later semester breaks ties
    const sorted = [...attempts].sort((a, b) => {
      const scoreA = a.effectiveScore10 ?? (a.passed ? 4 : -1);
      const scoreB = b.effectiveScore10 ?? (b.passed ? 4 : -1);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.semesterCode.localeCompare(a.semesterCode);
    });

    retakenCourseCount += 1;
    const winner = sorted[0];
    winner.isRetakeHighest = true;
    for (let i = 1; i < sorted.length; i++) {
      sorted[i].isSuperseded = true;
    }
    bestEntries.push(winner);
  }

  // Keep any entries with empty courseCode just in case
  for (const item of evaluatedBase) {
    if (!item.courseCode.trim()) bestEntries.push(item);
  }

  // 3. Group into semesters
  const semesterMap = new Map<string, EvaluatedTranscriptEntry[]>();
  const semesterLabelMap = new Map<string, string>();
  for (const item of evaluatedBase) {
    const semKey = item.semesterCode || item.semester || '00000';
    const list = semesterMap.get(semKey) || [];
    list.push(item);
    semesterMap.set(semKey, list);
    if (!semesterLabelMap.has(semKey)) {
      semesterLabelMap.set(semKey, item.semester || 'Chưa phân học kỳ');
    }
  }

  const semesters: SemesterSummary[] = Array.from(semesterMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([semCode, semEntries]) => {
      let registeredCredits = 0;
      let gpaCredits = 0;
      let passedCredits = 0;
      let sum10 = 0;
      let sum4 = 0;

      for (const e of semEntries) {
        registeredCredits += e.credits;
        if (e.passed) passedCredits += e.credits;
        if (e.includeInGpa && e.credits > 0 && e.effectiveScore10 !== null && e.gpa4 !== null) {
          gpaCredits += e.credits;
          sum10 += e.effectiveScore10 * e.credits;
          sum4 += e.gpa4 * e.credits;
        }
      }

      const gpa10 = gpaCredits > 0 ? Math.round((sum10 / gpaCredits) * 100) / 100 : null;
      const gpa4 = gpaCredits > 0 ? Math.round((sum4 / gpaCredits) * 100) / 100 : null;

      return {
        semesterCode: semCode,
        semesterLabel: semesterLabelMap.get(semCode) || semCode,
        entries: semEntries,
        registeredCredits,
        gpaCredits,
        passedCredits,
        gpa10,
        gpa4,
        standing4: getStandingByGpa4(gpa4),
      };
    });

  // 4. Compute cumulative GPA across deduplicated best attempts
  let cumulativeGpaCredits = 0;
  let totalPassedCredits = 0;
  let totalRegisteredCredits = 0;
  let cumSum10 = 0;
  let cumSum4 = 0;
  let activeGpaCourseCount = 0;
  let unpassedFailedCount = 0;

  const letterCounts: Record<HcmutLetterGrade, number> = {
    'A+': 0,
    A: 0,
    'B+': 0,
    B: 0,
    'C+': 0,
    C: 0,
    'D+': 0,
    D: 0,
    F: 0,
  };

  for (const e of evaluatedBase) {
    totalRegisteredCredits += e.credits;
  }

  for (const e of bestEntries) {
    if (e.passed) {
      totalPassedCredits += e.credits;
    }

    const isNumericGpaCourse =
      e.includeInGpa &&
      e.credits > 0 &&
      e.effectiveScore10 !== null &&
      e.gpa4 !== null;

    if (!isNumericGpaCourse) continue;

    if (!e.passed) {
      unpassedFailedCount += 1;
      letterCounts.F += 1;
      if (!includeFailedInCumulative) {
        continue;
      }
    } else if (e.letter in letterCounts) {
      letterCounts[e.letter as HcmutLetterGrade] += 1;
    }

    cumulativeGpaCredits += e.credits;
    cumSum10 += (e.effectiveScore10 ?? 0) * e.credits;
    cumSum4 += (e.gpa4 ?? 0) * e.credits;
    activeGpaCourseCount += 1;
  }

  const cumulativeGpa10 =
    cumulativeGpaCredits > 0
      ? Math.round((cumSum10 / cumulativeGpaCredits) * 100) / 100
      : null;
  const cumulativeGpa4 =
    cumulativeGpaCredits > 0
      ? Math.round((cumSum4 / cumulativeGpaCredits) * 100) / 100
      : null;

  return {
    semesters,
    cumulativeGpa4,
    cumulativeGpa10,
    cumulativeGpaCredits,
    totalPassedCredits,
    totalRegisteredCredits,
    standing4: getStandingByGpa4(cumulativeGpa4),
    standing10: getStandingByGpa10(cumulativeGpa10),
    letterCounts,
    activeGpaCourseCount,
    unpassedFailedCount,
    retakenCourseCount,
  };
}
