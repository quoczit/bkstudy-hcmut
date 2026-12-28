import type { ExerciseQuestion } from '../types';

/**
 * Normalize Vietnamese / mathematical text for comparison.
 */
function normalizeText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\$/g, '')
    .replace(/,/g, '.')
    .replace(/\s+/g, ' ')
    .replace(/\\cdot/g, '*')
    .replace(/\\times/g, '*')
    .replace(/×/g, '*')
    .replace(/−/g, '-');
}

/**
 * Extract the primary floating point number from a string if present.
 */
function extractNumber(str: string): number | null {
  const cleaned = str
    .replace(/\$/g, '')
    .replace(/,/g, '.')
    .replace(/\\times\s*10\^\{?(-?\d+)\}?/gi, 'e$1')
    .replace(/×\s*10\^?(-?\d+)/gi, 'e$1')
    .replace(/\*\s*10\^?(-?\d+)/gi, 'e$1');

  // If the user writes something like "v = 12.5 m/s", extract 12.5
  const match = cleaned.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/i);
  if (!match) return null;
  const val = Number.parseFloat(match[0]);
  return Number.isFinite(val) ? val : null;
}

/**
 * Check if a student's answer matches the exercise question's answer.
 * Supports:
 * - Multiple choice ('A', 'B', 'C', 'D')
 * - Accepted answer variants
 * - Numeric comparison with 2.5% relative tolerance (or 0.02 absolute)
 * - Clean string comparison
 */
export function checkAnswer(question: ExerciseQuestion, rawUserAnswer: string): boolean {
  const userAns = rawUserAnswer.trim();
  if (!userAns) return false;

  if (question.type === 'multiple-choice') {
    const cleanUser = userAns.replace(/[^a-dA-D]/g, '').toUpperCase().slice(0, 1);
    const cleanCorrect = question.correctAnswer.replace(/[^a-dA-D]/g, '').toUpperCase().slice(0, 1);
    return cleanUser.length > 0 && cleanUser === cleanCorrect;
  }

  const candidates = [question.correctAnswer, ...(question.acceptedAnswers ?? [])];
  const normUser = normalizeText(userAns);

  for (const candidate of candidates) {
    const normCand = normalizeText(candidate);
    if (!normCand) continue;

    // Exact normalized match
    if (normUser === normCand) return true;

    // Match without spaces
    if (normUser.replace(/\s+/g, '') === normCand.replace(/\s+/g, '')) return true;

    // Strip common units if candidate has unit
    if (question.unit) {
      const normUnit = normalizeText(question.unit);
      const userNoUnit = normUser.replace(normUnit, '').trim();
      const candNoUnit = normCand.replace(normUnit, '').trim();
      if (userNoUnit && userNoUnit === candNoUnit) return true;
    }

    // Numerical tolerance match for calculation problems (single primary number)
    if (question.type === 'calculation') {
      const userNums = normUser.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi);
      const candNums = normCand.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi);

      if (userNums && candNums && userNums.length === candNums.length) {
        const allClose = userNums.every((u, idx) => {
          const uVal = Number.parseFloat(u);
          const cVal = Number.parseFloat(candNums[idx]);
          if (!Number.isFinite(uVal) || !Number.isFinite(cVal)) return false;
          const diff = Math.abs(uVal - cVal);
          const tol = Math.max(Math.abs(cVal) * 0.025, 0.02);
          return diff <= tol;
        });
        if (allClose) return true;
      } else {
        const uNum = extractNumber(userAns);
        const cNum = extractNumber(candidate);
        if (uNum !== null && cNum !== null && (!candNums || candNums.length === 1)) {
          const diff = Math.abs(uNum - cNum);
          const tol = Math.max(Math.abs(cNum) * 0.025, 0.02);
          if (diff <= tol) return true;
        }
      }
    }
  }

  return false;
}

/**
 * Convert 10-point score to official HCMUT letter grade & GPA 4.0.
 */
export function getHCMUTGrade(score10: number): {
  letter: string;
  gpa4: number;
  label: string;
  colorClass: string;
} {
  if (score10 >= 9.5) return { letter: 'A+', gpa4: 4.0, label: 'Xuất sắc', colorClass: 'text-emerald-600' };
  if (score10 >= 8.5) return { letter: 'A', gpa4: 4.0, label: 'Giỏi', colorClass: 'text-emerald-600' };
  if (score10 >= 8.0) return { letter: 'B+', gpa4: 3.5, label: 'Khá Giỏi', colorClass: 'text-blue-600' };
  if (score10 >= 7.0) return { letter: 'B', gpa4: 3.0, label: 'Khá', colorClass: 'text-blue-600' };
  if (score10 >= 6.5) return { letter: 'C+', gpa4: 2.5, label: 'Trung bình Khá', colorClass: 'text-amber-600' };
  if (score10 >= 5.5) return { letter: 'C', gpa4: 2.0, label: 'Trung bình', colorClass: 'text-amber-600' };
  if (score10 >= 5.0) return { letter: 'D+', gpa4: 1.5, label: 'Trung bình Yếu', colorClass: 'text-orange-600' };
  if (score10 >= 4.0) return { letter: 'D', gpa4: 1.0, label: 'Đạt (Cần cải thiện)', colorClass: 'text-orange-600' };
  return { letter: 'F', gpa4: 0.0, label: 'Chưa đạt (Rớt môn)', colorClass: 'text-rose-600' };
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
