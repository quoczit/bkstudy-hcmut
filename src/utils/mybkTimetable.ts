import type { TimetableEntry } from '../types';

/**
 * Standard HCMUT class periods (Tiết 1 -> Tiết 16) as fallback when Giờ học is omitted.
 */
export const HCMUT_PERIOD_TIMES: Record<number, { start: string; end: string }> = {
  1: { start: '06:00', end: '06:50' },
  2: { start: '07:00', end: '07:50' },
  3: { start: '08:00', end: '08:50' },
  4: { start: '09:00', end: '09:50' },
  5: { start: '10:00', end: '10:50' },
  6: { start: '11:00', end: '11:50' },
  7: { start: '12:00', end: '12:50' },
  8: { start: '13:00', end: '13:50' },
  9: { start: '14:00', end: '14:50' },
  10: { start: '15:00', end: '15:50' },
  11: { start: '16:00', end: '16:50' },
  12: { start: '17:00', end: '17:50' },
  13: { start: '18:00', end: '18:50' },
  14: { start: '18:50', end: '19:40' },
  15: { start: '19:40', end: '20:30' },
  16: { start: '20:30', end: '21:20' },
};

export const DAY_LABELS: Record<number, string> = {
  2: 'Thứ 2',
  3: 'Thứ 3',
  4: 'Thứ 4',
  5: 'Thứ 5',
  6: 'Thứ 6',
  7: 'Thứ 7',
  8: 'Chủ nhật',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function normalizeTime(t: string): string {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '';
  return `${pad2(Number(m[1]))}:${m[2]}`;
}

function parseTimeRange(rawTime: string, rawPeriods: string): { startTime: string; endTime: string } {
  const tm = rawTime.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
  if (tm) {
    return {
      startTime: normalizeTime(tm[1]),
      endTime: normalizeTime(tm[2]),
    };
  }
  const periodNums = extractPeriodNumbers(rawPeriods);
  if (periodNums.length > 0) {
    const pStart = Math.min(...periodNums);
    const pEnd = Math.max(...periodNums);
    const s = HCMUT_PERIOD_TIMES[pStart]?.start || '';
    const e = HCMUT_PERIOD_TIMES[pEnd]?.end || '';
    if (s && e) return { startTime: s, endTime: e };
  }
  return { startTime: '', endTime: '' };
}

function extractPeriodNumbers(rawPeriods: string): number[] {
  // Normal spaced format: "- - - - - - - 8 9 10 - - - - - -" or "7 - 9"
  const spaced = Array.from(rawPeriods.matchAll(/\b(\d{1,2})\b/g))
    .map((m) => Number(m[1]))
    .filter((n) => n >= 1 && n <= 16);
  if (spaced.length > 0) return spaced;

  // Compact unspaced format fallback: "-------89-------" (position i = period i+1)
  const compact = rawPeriods.replace(/\s+/g, '');
  if (/^[0-9-]{8,20}$/.test(compact) && /[0-9]/.test(compact)) {
    const nums: number[] = [];
    for (let i = 0; i < compact.length && i < 16; i++) {
      if (compact[i] >= '0' && compact[i] <= '9') nums.push(i + 1);
    }
    return nums;
  }
  return [];
}

function formatPeriodsRange(rawPeriods: string): string {
  const nums = extractPeriodNumbers(rawPeriods);
  if (nums.length === 0) return '';
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  return min === max ? `${min}` : `${min} - ${max}`;
}

/**
 * Official HCMUT Academic Calendar start ISO week per semester (from Biểu đồ kế hoạch học tập HCMUT).
 * 2026-2027 (QĐ 1848/QĐ-ĐHBK ngày 11/04/2026):
 *  - HK261 (20261): ISO Week 35 -> Monday 24/08/2026
 *  - HK262 (20262): ISO Week 2  -> Monday 11/01/2027 (Nghỉ Tết: ISO W5–W6 01/02–14/02; GDQP Đợt 1: ISO W7–W9 15/02–07/03)
 *  - HK263 (20263): ISO Week 24 -> Monday 14/06/2027
 */
export const HCMUT_SEMESTER_START_ISO_WEEK: Record<string, number> = {
  '20251': 35,
  '20252': 2,
  '20253': 24,
  '20261': 35,
  '20262': 2,
  '20263': 24,
  '20271': 35,
  '20272': 2,
  '20273': 24,
};

export function getSemesterStartIsoWeek(semesterCode: string): number {
  if (HCMUT_SEMESTER_START_ISO_WEEK[semesterCode] !== undefined) {
    return HCMUT_SEMESTER_START_ISO_WEEK[semesterCode];
  }
  const semDigit = semesterCode[4] || '1';
  if (semDigit === '1') return 35;
  if (semDigit === '3') return 24;
  return 2;
}

export function getSemesterStartDateLabel(semesterCode: string): string {
  const startIso = getSemesterStartIsoWeek(semesterCode);
  const mon = getDateForIsoWeek(semesterCode, startIso, 2);
  return `${pad2(mon.getUTCDate())}/${pad2(mon.getUTCMonth() + 1)}/${mon.getUTCFullYear()}`;
}

/**
 * Decodes HCMUT DKMH single-digit positional week strings into exact ISO 8601 week numbers.
 * On MyBK DKMH (dangKyMonHocForm.action), position i (0-based) is Semester Week (i + 1),
 * anchored to the official HCMUT semester start ISO week (e.g., HK262 Week 1 = ISO W2 = Mon 11/01/2027):
 *   "123-----9012-45678901-------" (HK262) -> ISO weeks [2,3,4, 10,11,12,13, 15..22]
 *   "-----678-----------------"    (HK262) -> ISO weeks [7,8,9] (GDQP-AN: 15/02 -> 07/03/2027)
 */
function decodeDkmhPositionalWeeks(rawWeekStr: string, semesterCode: string): number[] {
  const cleaned = rawWeekStr.replace(/\s+/g, '');
  if (!/^[0-9-]{8,}$/.test(cleaned)) return [];

  const startIsoWeek = getSemesterStartIsoWeek(semesterCode);
  const weeksInYear = getIsoWeeksInYear(resolveWeekYear(semesterCode, startIsoWeek));

  const weeks: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch >= '0' && ch <= '9') {
      const rawW = startIsoWeek + i;
      const isoW = rawW > weeksInYear ? ((rawW - 1) % weeksInYear) + 1 : rawW;
      if (!weeks.includes(isoW)) weeks.push(isoW);
    }
  }
  return weeks;
}

function getDefaultUpcomingSemesterCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1; // 1..12
  // Dec -> May: HK2 of (y/y+1 or y-1/y); Jun -> Jul: HK3; Aug -> Nov: HK1
  if (m === 12) return `${y}2`;
  if (m >= 1 && m <= 5) return `${y - 1}2`;
  if (m >= 6 && m <= 7) return `${y - 1}3`;
  return `${y}1`;
}

function detectSemesterCodeFromText(lines: string[], fallback?: string): string {
  for (const line of lines) {
    // Official TKB: "20261 - Học kỳ 1 Năm học 2026 - 2027"
    const m1 = line.match(/\b(20\d{2}[123])\s*[-–]\s*Học\s*kỳ/i);
    if (m1) return m1[1];
    // DKMH: "(HK262_D2)" or "HK262"
    const m2 = line.match(/\bHK(\d{2})([123])(?:_|\b)/i);
    if (m2) return `20${m2[1]}${m2[2]}`;
    // DKMH text: "học kỳ 2/2026-2027"
    const m3 = line.match(/học\s*k[ỳì]\s*([123])\s*\/\s*(20\d{2})\s*[-–]\s*20\d{2}/i);
    if (m3) return `${m3[2]}${m3[1]}`;
  }
  return fallback || getDefaultUpcomingSemesterCode();
}

function parseWeeks(rawWeeks: string): number[] {
  const nums: number[] = [];
  const matches = rawWeeks.matchAll(/\b(\d{1,2})\b/g);
  for (const m of matches) {
    const w = Number(m[1]);
    if (w >= 1 && w <= 53 && !nums.includes(w)) {
      nums.push(w);
    }
  }
  return nums;
}

function parseDayOfWeek(rawDay: string): number | null {
  const cleaned = rawDay.trim().toUpperCase();
  if (!cleaned || cleaned === '--' || cleaned === '-' || cleaned.includes('CHƯA') || cleaned.includes('CHUA')) {
    return null;
  }
  if (cleaned === 'CN' || cleaned.includes('CHỦ NHẬT') || cleaned.includes('CHU NHAT')) return 8;
  const m = cleaned.match(/(\d)/);
  if (!m) return null;
  const d = Number(m[1]);
  return d >= 2 && d <= 8 ? d : null;
}

function normalizeCampus(raw: string): string {
  const t = raw.trim();
  if (!t || t === '--') return '';
  if (t === '1') return 'BK-CS1';
  if (t === '2') return 'BK-CS2';
  return t;
}

/**
 * Ultra-resilient parser for MyBK Course Registration page (mybk.hcmut.edu.vn/dkmh/dangKyMonHocForm.action).
 * Uses anchor-slicing instead of rigid column positions so it works on ANY browser copy style
 * (single-line tabs, multi-line cells, flattened spaces, missing rooms/campus, NFD Unicode, NBSP, icons).
 */
function parseDkmhRegistrationPage(normalizedText: string, semCode: string): TimetableEntry[] {
  const entries: TimetableEntry[] = [];
  const seenKeys = new Set<string>();

  // Locate every course header anywhere:
  // Supports "GE1013 - Khoa học trái đất", "GE1013\n-\nKhoa học...", and "1\tGE1013\tKhoa học trái đất"
  // Stop rawName before any credits, Nhóm lớp, Thứ, or another course code so flattened lines never swallow schedule rows!
  const COURSE_HDR_GLOBAL =
    /\b([A-Z]{2,4}\d{3,4}[A-Z]?)(?:(?:\s*[-–—]\s*)|(?:\t+))([^\n\t]+?)(?=\s*(?:\t|\n|\d+\.\d+\b|Nhóm\s*lớp|Nhom\s*lop|Thứ\s*[2-7]|Chủ\s*nhật|Chưa\s*biết|$))/g;

  const rawMatches: { index: number; endIndex: number; code: string; rawName: string }[] = [];
  for (const m of normalizedText.matchAll(COURSE_HDR_GLOBAL)) {
    const code = m[1].toUpperCase();
    const rawName = m[2].trim();
    if (!rawName || rawName.length < 2) continue;
    // Skip room codes, URL fragments, or numeric-only tokens
    if (/^(?:BK|CS|HTTP|HTTPS)/i.test(code)) continue;
    if (/^[\d.\s/-]+$/.test(rawName)) continue;
    rawMatches.push({
      index: m.index ?? 0,
      endIndex: (m.index ?? 0) + m[0].length,
      code,
      rawName,
    });
  }

  // Keep only headers whose block actually contains DKMH schedule info
  const validHeaders = rawMatches.filter((h, idx) => {
    const nextStart =
      idx + 1 < rawMatches.length ? rawMatches[idx + 1].index : normalizedText.length;
    const slice = normalizedText.slice(h.endIndex, nextStart);
    return /(?:Thứ\s*[2-7]|Thu\s*[2-7]|Chủ\s*nhật|Chu\s*nhat|Chưa\s*biết|Nhóm\s*lớp|Nhom\s*lop)/i.test(
      slice
    );
  });

  const DAY_ANCHOR_RE = /(Thứ\s*[2-7]|Thu\s*[2-7]|Chủ\s*nhật|Chu\s*nhat|Chưa\s*biết)/gi;

  for (let idx = 0; idx < validHeaders.length; idx++) {
    const hdr = validHeaders[idx];
    const nextStart =
      idx + 1 < validHeaders.length ? validHeaders[idx + 1].index : normalizedText.length;
    const block = normalizedText.slice(hdr.endIndex, nextStart);

    // Clean course name & extract credits
    let courseName = hdr.rawName;
    let credits = 0;
    const trailingCred = courseName.match(/\s+(\d+\.\d+)$/);
    if (trailingCred) {
      credits = Number.parseFloat(trailingCred[1]);
      courseName = courseName.slice(0, trailingCred.index).trim();
    } else {
      const headCred = block.slice(0, 50).match(/^\s*(\d+\.\d+)\b/);
      if (headCred) credits = Number.parseFloat(headCred[1]);
    }

    // Collect every Day anchor inside this course block
    const dayHits = Array.from(block.matchAll(DAY_ANCHOR_RE));
    if (dayHits.length === 0) continue;

    // Extract group code (e.g., L01_L03, L12, L05_L19, A01, CC01) before the first schedule row
    const metaPart = block.slice(0, dayHits[0].index ?? 300);
    let group = '';
    const afterNhom = metaPart.split(/Nhóm\s*lớp|Nhom\s*lop/i)[1] || metaPart;
    const grpMatch = afterNhom.match(
      /(?:^|[\s\t\n#])([A-Z]{1,3}\d{1,3}[A-Z]?(?:_[A-Z]{1,3}\d{1,3}[A-Z]?)?)(?=[\s\t\n]|$)/i
    );
    if (grpMatch && !/^(?:CS[12]|DK)$/i.test(grpMatch[1])) {
      group = grpMatch[1].toUpperCase();
    }

    for (let dIdx = 0; dIdx < dayHits.length; dIdx++) {
      const dHit = dayHits[dIdx];
      const dayRaw = dHit[1];
      const sliceStart = (dHit.index ?? 0) + dHit[0].length;
      const sliceEnd =
        dIdx + 1 < dayHits.length
          ? (dayHits[dIdx + 1].index ?? block.length)
          : Math.min(block.length, sliceStart + 320);
      let rest = block.slice(sliceStart, sliceEnd);

      // Trim footer text if this is the very last slot of the page
      const footerCut = rest.search(/(?:Tổng số tín chỉ|TRANG CHÍNH|Version |Copyright )/i);
      if (footerCut !== -1) rest = rest.slice(0, footerCut);

      // 1. Extract positional week string: either contiguous [0-9-]{8,} OR spaced single-digit weeks
      // Always skip the periods string at the start before searching for weeks!
      const contiguousWeekMatches = Array.from(rest.matchAll(/([0-9-]{8,})/g));
      let rawWeeks = '';
      let weekMatchIdx = rest.length;
      if (contiguousWeekMatches.length > 0) {
        const lastWeekMatch = contiguousWeekMatches[contiguousWeekMatches.length - 1];
        rawWeeks = lastWeekMatch[1];
        weekMatchIdx = lastWeekMatch.index ?? rest.length;
      } else {
        // Fallback for spaced positional weeks like "1 2 3 - - - - - 9 0 1 2..." (must follow whitespace/tab after campus)
        const spacedWeekMatches = Array.from(rest.matchAll(/(?:^|[\t\n]| {2,})((?:[0-9-][ \t]+){8,}[0-9-])/g));
        if (spacedWeekMatches.length >= 2) {
          const lastW = spacedWeekMatches[spacedWeekMatches.length - 1];
          rawWeeks = lastW[1].replace(/\s+/g, '');
          weekMatchIdx = lastW.index ?? rest.length;
        }
      }
      if (!rawWeeks) continue;
      const beforeWeeks = rest.slice(0, weekMatchIdx).trim();

      // 2. Extract Periods string from the start of beforeWeeks
      let periodsRaw = '';
      let middle = beforeWeeks;
      const pMatch =
        beforeWeeks.match(/^((?:(?:-|\d{1,2})[ \t]+){2,}(?:-|\d{1,2}))/) ||
        beforeWeeks.match(/^(\d{1,2}\s*[-–]\s*\d{1,2})/) ||
        beforeWeeks.match(/^([0-9-]{8,20})(?=\s)/) ||
        beforeWeeks.match(/^(--+)/);
      if (pMatch) {
        periodsRaw = pMatch[1];
        middle = beforeWeeks.slice(pMatch[0].length).trim();
      }

      // 3. Parse Room, Campus, and optional BT/TN marker ("x" / "BT" / "TN") from middle tokens
      const midTokens = middle
        .split(/[\n\t]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      // If middle was flattened with spaces into 1 chunk, split trailing campus/bt markers cleanly
      const parts: string[] = [];
      for (const tok of midTokens) {
        if (midTokens.length === 1) {
          parts.push(...tok.split(/\s+/).filter(Boolean));
        } else {
          parts.push(tok);
        }
      }

      let btTnTag = '';
      let campusRaw = '';
      // Peel trailing BT/TN marker ("x", "BT", "TN", "LT", "TH")
      while (parts.length > 0 && /^(?:x|BT|TN|LT|TH)$/i.test(parts[parts.length - 1])) {
        const popped = parts.pop()!;
        btTnTag = popped.toLowerCase() === 'x' ? 'BT/TN' : popped.toUpperCase();
      }
      // Peel trailing Campus ("1", "2", "CS1", "CS2", "BK-CS1", "BK-CS2", "NGOAITRUONG")
      if (parts.length > 0 && /^(?:[12]|CS[12]|BK-CS[12]|NGOAITRUONG)$/i.test(parts[parts.length - 1])) {
        campusRaw = parts.pop()!;
      }
      // Also check if BT/TN appeared BEFORE campus
      while (parts.length > 0 && /^(?:x|BT|TN|LT|TH)$/i.test(parts[parts.length - 1])) {
        const popped = parts.pop()!;
        btTnTag = popped.toLowerCase() === 'x' ? 'BT/TN' : popped.toUpperCase();
      }

      const roomRaw = parts
        .join(' ')
        .trim()
        .replace(/^-+$/, '');

      const dayOfWeek = parseDayOfWeek(dayRaw);
      const { startTime, endTime } = parseTimeRange('', periodsRaw);
      const periods = formatPeriodsRange(periodsRaw);
      const weeks = decodeDkmhPositionalWeeks(rawWeeks, semCode);
      const campus = normalizeCampus(campusRaw);
      const groupLabel = [group, btTnTag].filter(Boolean).join(' · ');

      const dedupKey = `${semCode}:${hdr.code}:${groupLabel}:${dayOfWeek}:${startTime}:${roomRaw}:${rawWeeks}`;
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);

      entries.push({
        id: `${hdr.code.toLowerCase()}-${(group || 'g').toLowerCase()}-${dayOfWeek ?? 'na'}-${startTime.replace(':', '') || entries.length}-${entries.length}`,
        semesterCode: semCode,
        courseCode: hdr.code,
        courseName,
        credits,
        group: groupLabel,
        dayOfWeek,
        periods,
        startTime,
        endTime,
        room: roomRaw,
        campus,
        weeks,
        rawWeeks,
      });
    }
  }

  return entries;
}

/**
 * Parses raw text copied from EITHER:
 * 1. MyBK Official Timetable (mybk.hcmut.edu.vn -> Thời khóa biểu học kỳ, 12-column table)
 * 2. MyBK Course Registration page (mybk.hcmut.edu.vn/dkmh/dangKyMonHocForm.action -> Bảng đăng ký môn học)
 */
/**
 * Converts copied HTML from MyBK / ĐKMH into clean line/tab text preserving table cell structure.
 */
export function extractStructuredTextFromHtml(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return '';
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const out: string[] = [];

    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = (node.textContent || '').replace(/\s+/g, ' ');
        if (t.trim()) out.push(t);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      const tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return;

      // ONLY flatten leaf <tr> rows (never flatten outer <tr> that wraps nested <table>s!)
      if (tag === 'TR' && !el.querySelector('table') && !el.querySelector('tr')) {
        const cells = Array.from(el.children)
          .filter((c) => c.tagName === 'TD' || c.tagName === 'TH')
          .map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim());
        if (cells.some(Boolean)) {
          out.push('\n' + cells.join('\t') + '\n');
          return;
        }
      }

      const isBlock = /^(?:DIV|P|LI|H[1-6]|SECTION|ARTICLE|HEADER|FOOTER|BR|TABLE|TBODY|THEAD|HR)$/.test(
        tag
      );
      if (isBlock) out.push('\n');
      for (const child of Array.from(el.childNodes)) {
        walk(child);
      }
      if (isBlock) out.push('\n');
    };

    walk(doc.body);
    return out
      .join('')
      .replace(/[ \t]*\n[ \t]*/g, '\n')
      .replace(/\n{2,}/g, '\n')
      .trim();
  } catch {
    return '';
  }
}

export function diagnoseUnparsedPaste(rawText: string): string {
  const norm = rawText.normalize('NFC').replace(/\u00A0/g, ' ');
  const lines = norm
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const codes = Array.from(
    new Set(
      Array.from(norm.matchAll(/\b([A-Z]{2,4}\d{3,4}[A-Z]?)\b/g))
        .map((m) => m[1])
        .filter((c) => !/^(?:HK\d+|CS\d+|HTTP|BK\d+)/i.test(c))
    )
  );
  const days = norm.match(/(?:Thứ\s*[2-7]|Thu\s*[2-7]|Chủ\s*nhật|Chưa\s*biết)/gi) || [];
  const weeks = norm.match(/[0-9-]{8,}/g) || [];

  if (codes.length === 0) {
    if (lines.length <= 15 && /BẢNG ĐĂNG KÝ|HK\d{3}/i.test(norm)) {
      return `Đoạn vừa dán mới chỉ có ${lines.length} dòng tiêu đề, chưa có môn học nào bên trong. Trên trang ĐKMH, hãy bấm mở dấu "+" ở dòng đợt đăng ký (HK...) rồi mới Ctrl+A → Ctrl+C.`;
    }
    return `Đã dán ${lines.length} dòng nhưng chưa thấy mã môn học nào (VD: GE1013, MT1005...). Hãy đảm bảo bạn đã chọn toàn bộ bảng môn học.`;
  }
  return `Đã thấy ${codes.length} mã môn (${codes.slice(0, 4).join(', ')}...) · ${days.length} dòng Thứ · ${weeks.length} chuỗi tuần nhưng chưa ghép được khung giờ. Hãy kiểm tra lại xem đã copy đủ cột Thứ/Tiết/Tuần học chưa.`;
}

export function parseMyBkTimetable(
  rawText: string,
  overrideSemester?: string
): {
  entries: TimetableEntry[];
  detectedSemester: string;
  sourceFormat: 'tkb' | 'dkmh';
  diagnostic?: string;
} {
  const normalizedText = rawText
    .normalize('NFC')
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = normalizedText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let detectedSemester = overrideSemester || detectSemesterCodeFromText(lines);

  const entries: TimetableEntry[] = [];
  const seenKeys = new Set<string>();

  // First try official 12-column MyBK TKB format (require semester code OR HH:MM-HH:MM OR pipe-weeks to avoid false positives on DKMH)
  for (const line of lines) {
    if (
      /^(?:HỌC KỲ|MÃ MH|TÊN MÔN|Trình bày|Tổng số tín chỉ|Ghi chú|Họ tên:|THỜI KHÓA BIỂU|Ngày cập nhật|Tuần:)/i.test(
        line
      )
    ) {
      continue;
    }

    let cols = line.split('\t').map((c) => c.trim());
    if (cols.length < 6) {
      cols = line.split(/\s{2,}/).map((c) => c.trim());
    }
    if (cols.length < 6) continue;

    let offset = 0;
    let semCode = detectedSemester;
    const hasSemCol = /^20\d{2}[123]$/.test(cols[0]);

    if (hasSemCol) {
      semCode = cols[0];
      detectedSemester = semCode;
      offset = 1;
    }

    const courseCode = (cols[offset] || '').toUpperCase();
    if (!/^[A-Z]{2,4}\d{3,4}[A-Z]?$/.test(courseCode)) continue;

    const courseName = cols[offset + 1] || courseCode;
    const credits = Number.parseFloat(cols[offset + 2] || '0') || 0;

    const hasTuitionCol =
      cols.length - offset >= 11 && /^\d+(?:\.\d+)?$/.test(cols[offset + 3] || '');
    const gIdx = hasTuitionCol ? offset + 4 : offset + 3;

    const tuitionCredits = hasTuitionCol
      ? Number.parseFloat(cols[offset + 3] || '0') || 0
      : credits;
    const group = cols[gIdx] || '';
    const dayRaw = cols[gIdx + 1] || '--';
    const periodsRaw = cols[gIdx + 2] || '--';
    const timeRaw = cols[gIdx + 3] || '--';
    const room = (cols[gIdx + 4] || '').replace(/^--$/, '');
    const campus = normalizeCampus(cols[gIdx + 5] || '');
    const weeksRaw = cols.slice(gIdx + 6).join(' ').trim();

    // Guard: official TKB rows always have a semester code, a HH:MM-HH:MM time, or pipe-delimited weeks ("35|36|...")
    if (!hasSemCol && !/\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}/.test(timeRaw) && !weeksRaw.includes('|')) {
      continue;
    }

    const dayOfWeek = parseDayOfWeek(dayRaw);
    const { startTime, endTime } = parseTimeRange(timeRaw, periodsRaw);
    const weeks = parseWeeks(weeksRaw);

    const dedupKey = `${semCode}:${courseCode}:${group}:${dayOfWeek}:${startTime}:${room}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    entries.push({
      id: `${courseCode.toLowerCase()}-${group.toLowerCase()}-${dayOfWeek ?? 'na'}-${startTime.replace(':', '') || entries.length}`,
      semesterCode: semCode,
      courseCode,
      courseName,
      credits,
      tuitionCredits,
      group,
      dayOfWeek,
      periods: periodsRaw === '--' ? '' : periodsRaw,
      startTime,
      endTime,
      room,
      campus,
      weeks,
      rawWeeks: weeksRaw,
    });
  }

  if (entries.length > 0) {
    return { entries, detectedSemester, sourceFormat: 'tkb' };
  }

  // Fallback: MyBK ĐKMH Registration page format
  const dkmhEntries = parseDkmhRegistrationPage(normalizedText, detectedSemester);
  return {
    entries: dkmhEntries,
    detectedSemester,
    sourceFormat: 'dkmh',
    diagnostic: dkmhEntries.length === 0 ? diagnoseUnparsedPaste(rawText) : undefined,
  };
}

function getIsoWeeksInYear(year: number): number {
  // Dec 28 is always in the last ISO week of the year
  const dec28 = new Date(Date.UTC(year, 11, 28));
  const w1 = getIsoWeek1Monday(year);
  return Math.floor((dec28.getTime() - w1.getTime()) / (7 * 86400000)) + 1;
}

/**
 * Returns the UTC Date representing Monday of ISO Week 1 for a given calendar year.
 * Verified against HCMUT QĐ 1848/QĐ-ĐHBK:
 *  - 2026: Week 1 Mon = 29/12/2025, Week 35 Mon = 24/08/2026, Week 52 Mon = 21/12/2026, Week 53 Mon = 28/12/2026
 *  - 2027: Week 1 Mon = 04/01/2027, Week 2 Mon = 11/01/2027
 */
function getIsoWeek1Monday(year: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const isoDay = jan4.getUTCDay() === 0 ? 7 : jan4.getUTCDay(); // 1=Mon .. 7=Sun
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - (isoDay - 1));
  return monday;
}

/**
 * Resolves calendar year for a given MyBK semesterCode (e.g., '20261', '20262') and ISO week number.
 */
export function resolveWeekYear(semesterCode: string, isoWeek: number): number {
  const acadYear = Number.parseInt(semesterCode.slice(0, 4), 10) || new Date().getFullYear();
  const semDigit = semesterCode[4] || '1';
  if (semDigit === '1') {
    // HK1: starts Aug/Sep (weeks 30..53 in acadYear), any rollover weeks 1..12 are in acadYear + 1
    return isoWeek >= 25 ? acadYear : acadYear + 1;
  }
  // HK2 / HK3: mostly Jan..Aug of acadYear + 1 (weeks 1..40), late Dec weeks >= 45 in acadYear
  return isoWeek >= 45 ? acadYear : acadYear + 1;
}

/**
 * Returns calendar Date (UTC midnight) for an ISO week and HCMUT dayOfWeek (2=Mon .. 8=Sun).
 */
export function getDateForIsoWeek(
  semesterCode: string,
  isoWeek: number,
  dayOfWeek: number
): Date {
  const year = resolveWeekYear(semesterCode, isoWeek);
  const week1Mon = getIsoWeek1Monday(year);
  const d = new Date(week1Mon);
  d.setUTCDate(week1Mon.getUTCDate() + (isoWeek - 1) * 7 + (dayOfWeek - 2));
  return d;
}

export function formatDateYmd(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function formatDateCompact(date: Date): string {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}`;
}

export function formatDateVn(date: Date): string {
  return `${pad2(date.getUTCDate())}/${pad2(date.getUTCMonth() + 1)}`;
}

export function getWeekDateRangeLabel(semesterCode: string, isoWeek: number): string {
  const mon = getDateForIsoWeek(semesterCode, isoWeek, 2);
  const sun = getDateForIsoWeek(semesterCode, isoWeek, 8);
  return `${formatDateVn(mon)} – ${formatDateVn(sun)}`;
}

export interface ComputedRecurrence {
  firstDate: Date;
  lastDate: Date;
  activeDates: Date[];
  skippedDates: Date[];
  startDateTimeIso: string; // '2026-08-25T12:00:00+07:00'
  endDateTimeIso: string; // '2026-08-25T14:50:00+07:00'
  recurrenceRules: string[]; // ['RRULE:...', 'EXDATE;TZID=Asia/Ho_Chi_Minh:...']
}

/**
 * Computes exact occurrence dates and RFC 5545 / Google Calendar RRULE + EXDATE for a TimetableEntry.
 */
export function computeEntryRecurrence(entry: TimetableEntry): ComputedRecurrence | null {
  if (!entry.dayOfWeek || !entry.startTime || !entry.endTime || entry.weeks.length === 0) {
    return null;
  }

  const activeDates = entry.weeks
    .map((w) => getDateForIsoWeek(entry.semesterCode, w, entry.dayOfWeek!))
    .sort((a, b) => a.getTime() - b.getTime());

  if (activeDates.length === 0) return null;

  const firstDate = activeDates[0];
  const lastDate = activeDates[activeDates.length - 1];
  const activeSet = new Set(activeDates.map(formatDateYmd));

  // Walk every 7 days from firstDate to lastDate to collect skipped off-weeks (EXDATE)
  const skippedDates: Date[] = [];
  const cursor = new Date(firstDate);
  while (cursor.getTime() <= lastDate.getTime()) {
    if (!activeSet.has(formatDateYmd(cursor))) {
      skippedDates.push(new Date(cursor));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }

  const startYmd = formatDateYmd(firstDate);
  const startDateTimeIso = `${startYmd}T${entry.startTime}:00+07:00`;
  const endDateTimeIso = `${startYmd}T${entry.endTime}:00+07:00`;

  const recurrenceRules: string[] = [];
  if (activeDates.length > 1) {
    const untilCompact = `${formatDateCompact(lastDate)}T235959Z`;
    recurrenceRules.push(`RRULE:FREQ=WEEKLY;UNTIL=${untilCompact}`);
    if (skippedDates.length > 0) {
      const startTimeCompact = `${entry.startTime.replace(':', '')}00`;
      const exList = skippedDates
        .map((d) => `${formatDateCompact(d)}T${startTimeCompact}`)
        .join(',');
      recurrenceRules.push(`EXDATE;TZID=Asia/Ho_Chi_Minh:${exList}`);
    }
  }

  return {
    firstDate,
    lastDate,
    activeDates,
    skippedDates,
    startDateTimeIso,
    endDateTimeIso,
    recurrenceRules,
  };
}

function escapeIcsText(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

/**
 * Generates an RFC 5545 .ics calendar file ready for 1-click import into Google Calendar / Apple Calendar.
 */
export function generateIcsFromTimetable(entries: TimetableEntry[]): string {
  const now = new Date();
  const dtStamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BKStudy HCMUT//MyBK Timetable//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Thời khóa biểu HCMUT',
    'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Ho_Chi_Minh',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0700',
    'TZOFFSETTO:+0700',
    'TZNAME:+07',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const entry of entries) {
    const rec = computeEntryRecurrence(entry);
    if (!rec) continue;

    const startCompact = `${formatDateCompact(rec.firstDate)}T${entry.startTime.replace(':', '')}00`;
    const endCompact = `${formatDateCompact(rec.firstDate)}T${entry.endTime.replace(':', '')}00`;
    const summary = `[${entry.courseCode}] ${entry.courseName}${entry.group ? ` (${entry.group})` : ''}`;
    const location = [entry.room, entry.campus].filter(Boolean).join(' · ');
    const descParts = [
      `Mã môn học: ${entry.courseCode}`,
      entry.group ? `Nhóm - Tổ: ${entry.group}` : '',
      entry.periods ? `Tiết: ${entry.periods}` : '',
      entry.room ? `Phòng: ${entry.room}` : '',
      entry.campus ? `Cơ sở: ${entry.campus}` : '',
      `Học kỳ: ${entry.semesterCode}`,
      entry.rawWeeks ? `Tuần học: ${entry.rawWeeks}` : '',
    ].filter(Boolean);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${entry.id}-${entry.semesterCode}@bkstudy.hcmut`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;TZID=Asia/Ho_Chi_Minh:${startCompact}`);
    lines.push(`DTEND;TZID=Asia/Ho_Chi_Minh:${endCompact}`);
    for (const rule of rec.recurrenceRules) {
      lines.push(rule);
    }
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    lines.push('BEGIN:VALARM');
    lines.push('TRIGGER:-PT15M');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:Sắp đến giờ học ${escapeIcsText(entry.courseName)}`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function formatSemesterLabel(semCode: string): string {
  if (!/^20\d{2}[123]$/.test(semCode)) return semCode;
  const y = Number(semCode.slice(0, 4));
  const term = semCode[4];
  return `HK${term} (${y}–${y + 1})`;
}
