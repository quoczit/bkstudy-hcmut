import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { SpecialGradeCode, TranscriptEntry } from '../types';
import { lookupCatalogCourse } from '../data/hcmutCurriculum';
import { roundScore10, shouldDefaultIncludeInGpa } from './hcmutGrades';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface TranscriptParseResult {
  entries: TranscriptEntry[];
  method: 'pdf-text' | 'pdf-ocr' | 'image-ocr' | 'paste';
  warnings: string[];
  rawPreview: string;
}

export type ParseProgressCallback = (percent: number, stage: string) => void;

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  height: number;
  width: number;
}

function reconstructTableLines(items: PositionedTextItem[]): string[] {
  if (items.length === 0) return [];

  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 2) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: { anchorY: number; avgHeight: number; items: PositionedTextItem[] }[] = [];
  for (const item of sorted) {
    if (!item.str) continue;
    const h = item.height > 2 ? item.height : 10;
    let targetRow = rows.find(
      (r) => Math.abs(r.anchorY - item.y) <= Math.max(4, r.avgHeight * 0.48)
    );
    if (!targetRow) {
      targetRow = { anchorY: item.y, avgHeight: h, items: [] };
      rows.push(targetRow);
    }
    targetRow.items.push(item);
  }

  rows.sort((a, b) => b.anchorY - a.anchorY);

  const lines: string[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    let line = '';
    let prevRight: number | null = null;

    for (const it of row.items) {
      const s = it.str;
      if (prevRight !== null) {
        const gap = it.x - prevRight;
        if (gap > 10) {
          line += '\t';
        } else if (gap > 1.5 && !line.endsWith(' ') && !line.endsWith('\t') && !s.startsWith(' ')) {
          line += ' ';
        }
      }
      line += s;
      prevRight = it.x + (it.width || s.length * 4);
    }

    const cleaned = line.replace(/[ \u00A0]+/g, ' ').trim();
    if (cleaned) lines.push(cleaned);
  }

  return lines;
}

/**
 * Fix common OCR lookalikes inside HCMUT 6-char course codes (e.g. MT1OO3 -> MT1003).
 */
function normalizeOcrCourseCode(raw: string): string | null {
  const compact = raw.replace(/\s+/g, '').toUpperCase();
  if (compact.length < 6 || compact.length > 7) return null;

  const prefix = compact
    .slice(0, 2)
    .replace(/0/g, 'O')
    .replace(/1/g, 'I')
    .replace(/5/g, 'S');
  const digits = compact
    .slice(2, 6)
    .replace(/[OoDQ]/g, '0')
    .replace(/[Il|!]/g, '1')
    .replace(/S/g, '5')
    .replace(/B/g, '8')
    .replace(/Z/g, '2');

  if (!/^[A-Z]{2}$/.test(prefix) || !/^\d{4}$/.test(digits)) return null;

  const candidate = `${prefix}${digits}`;
  // Avoid matching years/headers like "HK2025", "NH2025", "TB2025"
  if (/^(?:HK|NH|TB|TC|MS|ID|QD|ST|DK)\d{4}$/.test(candidate)) return null;
  return candidate;
}

function detectSemesterHeader(line: string): { code: string; label: string } | null {
  const norm = line.normalize('NFC').replace(/\s+/g, ' ').trim();

  // Pattern 1: "Học kỳ 1 Năm học 2025 - 2026" or "Học kỳ 2 (2025-2026)"
  const vnMatch = norm.match(
    /Học\s*k[ỳì]\s*([123])\s*(?:Năm\s*học\s*)?[\(\-:]?\s*(20\d{2})\s*[-–/]\s*(20\d{2})\)?/i
  );
  if (vnMatch) {
    const term = vnMatch[1];
    const startYear = vnMatch[2];
    const endYear = vnMatch[3];
    return {
      code: `${startYear}${term}`,
      label: `Học kỳ ${term} (${startYear}-${endYear})`,
    };
  }

  // Pattern 2: "20251 - Học kỳ 1..." or "HK251" or "HK20251"
  const hk5 = norm.match(/\b(20\d{2})([123])\b/);
  if (hk5 && /học\s*k[ỳì]|hk|năm\s*học|semester/i.test(norm)) {
    const y = Number(hk5[1]);
    return {
      code: `${hk5[1]}${hk5[2]}`,
      label: `Học kỳ ${hk5[2]} (${y}-${y + 1})`,
    };
  }

  const hkShort = norm.match(/\bHK\s*(\d{2})([123])\b/i);
  if (hkShort) {
    const y = 2000 + Number(hkShort[1]);
    return {
      code: `${y}${hkShort[2]}`,
      label: `Học kỳ ${hkShort[2]} (${y}-${y + 1})`,
    };
  }

  // Pattern 3: English transcript "Semester 1 (2025 - 2026)" or "1st Semester 2025-2026"
  const enMatch = norm.match(
    /(?:Semester|Term)\s*([123])\s*[\(\-:,]?\s*(20\d{2})\s*[-–/]\s*(20\d{2})\)?/i
  );
  if (enMatch) {
    return {
      code: `${enMatch[2]}${enMatch[1]}`,
      label: `Học kỳ ${enMatch[1]} (${enMatch[2]}-${enMatch[3]})`,
    };
  }

  return null;
}

const SUMMARY_LINE_RE =
  /^(?:Số\s*tín\s*chỉ|Điểm\s*trung\s*bình|Trung\s*bình\s*tích\s*lũy|Tổng\s*số|Xếp\s*loại|Ghi\s*chú|Ngày\s*cập\s*nhật|Họ\s*và\s*tên|MSSV|Mã\s*số\s*sinh\s*viên|Khoa\b|Ngành\b|BẢNG\s*ĐIỂM|KẾT\s*QUẢ\s*HỌC\s*TẬP|MÃ\s*MH|STT\b|Total\b|GPA\b|CPA\b)/i;

const SPECIAL_CODE_SET = new Set<SpecialGradeCode>([
  'DT',
  'MT',
  'P',
  'KD',
  'RT',
  'CH',
  'VT',
  'CT',
  'BL',
  'I',
  'W',
]);

function parseNumericScoreToken(tok: string): number | null {
  const cleaned = tok.trim().replace(',', '.');
  if (!/^(?:10(?:\.0)?|[0-9](?:\.\d{1,2})?)$/.test(cleaned)) return null;
  const val = Number.parseFloat(cleaned);
  if (!Number.isFinite(val) || val < 0 || val > 10) return null;
  return roundScore10(val);
}

/**
 * Strip MyBK component scores like "BT: 8.5", "BTL: 9.0", "GK: 7.5", "CK: 8.0", "TN: 9.5", "30%"
 * so we never mistake a component score for the final course score.
 */
function stripComponentAnnotations(tail: string): string {
  return tail
    .replace(
      /\b(?:BT|BTL|GK|CK|KT|TN|TH|DA|ĐA|TL|CC|QT|LAB|MID|FIN|EXAM|TEST|ASSIGNMENT|PROJECT)\s*[:=\-]?\s*(?:\d{1,2}(?:[.,]\d{1,2})?|VT|CT|MT|DT|--)\b/gi,
      ' '
    )
    .replace(/\b\d{1,3}\s*%/g, ' ')
    .replace(/\(\s*\d{1,3}\s*%?\s*\)/g, ' ');
}

function extractScoreAndCredits(
  tailAfterCode: string,
  catalogCredits: number | null
): {
  courseNameGuess: string;
  credits: number;
  score10: number | null;
  specialCode?: SpecialGradeCode;
} | null {
  // Split into tab-separated cells if available, else inspect tokens
  const cleanTail = tailAfterCode.normalize('NFC').trim();
  if (!cleanTail) return null;

  // Check if line has a trailing special grade token
  const stripped = stripComponentAnnotations(cleanTail);
  const rawTokens = stripped
    .split(/[\t|]+|\s{2,}|\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (rawTokens.length === 0) return null;

  // Remove trailing GPA4 + letter grade if present (e.g. "... 8.2  B+  3.5" or "... 8.2  3.5  B+")
  let workingTokens = [...rawTokens];
  let detectedLetterToken: string | null = null;
  let score10: number | null = null;
  let specialCode: SpecialGradeCode | undefined;

  // Scan from the right end for special codes or final score
  const lastTokenUpper = workingTokens[workingTokens.length - 1]
    .replace(/[^A-Za-z+]/g, '')
    .toUpperCase();

  // Case A: Special code at end (DT, MT, RT, CH, VT, CT, KD, BL, P, I, W)
  if (SPECIAL_CODE_SET.has(lastTokenUpper as SpecialGradeCode)) {
    // Wait: make sure single-letter 'P', 'I', 'W' isn't part of a Vietnamese word unless isolated
    const exactLast = workingTokens[workingTokens.length - 1].toUpperCase();
    if (
      exactLast.length === 2 ||
      exactLast === 'P' ||
      exactLast === 'I' ||
      exactLast === 'W'
    ) {
      specialCode = exactLast as SpecialGradeCode;
      workingTokens.pop();
    }
  }

  // Case B: Format "... <score10> <letter> <gpa4>" or "... <score10> <gpa4> <letter>" or "... <score10> <letter>"
  if (!specialCode && workingTokens.length >= 2) {
    const tLast = workingTokens[workingTokens.length - 1].toUpperCase();
    const tPrev = workingTokens[workingTokens.length - 2].toUpperCase();
    const isLetter = (s: string) => /^(?:A\+|A|B\+|B|C\+|C|D\+|D|F)$/.test(s);

    if (isLetter(tLast)) {
      detectedLetterToken = tLast;
      workingTokens.pop();
      // Check if previous token is gpa4 (0.0..4.0 step 0.5) and the one before it is score10
      if (workingTokens.length >= 2) {
        const maybeGpa4 = parseNumericScoreToken(workingTokens[workingTokens.length - 1]);
        const maybeScore10 = parseNumericScoreToken(
          workingTokens[workingTokens.length - 2]
        );
        if (
          maybeGpa4 !== null &&
          maybeGpa4 <= 4 &&
          Math.abs(maybeGpa4 * 2 - Math.round(maybeGpa4 * 2)) < 0.01 &&
          maybeScore10 !== null
        ) {
          workingTokens.pop(); // drop gpa4
        }
      }
    } else if (isLetter(tPrev)) {
      const maybeGpa4 = parseNumericScoreToken(tLast);
      if (maybeGpa4 !== null && maybeGpa4 <= 4) {
        detectedLetterToken = tPrev;
        workingTokens.pop(); // drop gpa4
        workingTokens.pop(); // drop letter
      }
    }
  }

  // Now extract final score10 from the right end of workingTokens
  if (!specialCode) {
    // Walk backwards skipping "--" or "-"
    while (
      workingTokens.length > 0 &&
      /^[-–—_]+$/.test(workingTokens[workingTokens.length - 1])
    ) {
      workingTokens.pop();
    }

    if (workingTokens.length > 0) {
      const lastUpper = workingTokens[workingTokens.length - 1].toUpperCase();
      if (
        lastUpper.length === 2 &&
        SPECIAL_CODE_SET.has(lastUpper as SpecialGradeCode)
      ) {
        specialCode = lastUpper as SpecialGradeCode;
        workingTokens.pop();
      } else {
        const parsedScore = parseNumericScoreToken(
          workingTokens[workingTokens.length - 1]
        );
        if (parsedScore !== null) {
          score10 = parsedScore;
          workingTokens.pop();
        }
      }
    }
  }

  // If we only had a letter grade (rare) without numeric score10, map to midpoint so it's not lost
  if (score10 === null && !specialCode && detectedLetterToken) {
    const letterMidpoints: Record<string, number> = {
      'A+': 9.7,
      A: 9.0,
      'B+': 8.2,
      B: 7.5,
      'C+': 6.7,
      C: 6.0,
      'D+': 5.2,
      D: 4.5,
      F: 2.0,
    };
    score10 = letterMidpoints[detectedLetterToken] ?? null;
  }

  // If still neither score10 nor specialCode, this line isn't a graded transcript row
  if (score10 === null && !specialCode) {
    return null;
  }

  // Extract credits (integer 0..12) from remaining tokens (preferring token right after group code or before exam scores)
  let parsedCredits: number | null = null;
  let creditsTokenIndex = -1;
  for (let i = 0; i < workingTokens.length; i++) {
    const tok = workingTokens[i];
    // Skip group codes like L01, CC01, DT01, TT01, TN01, A01
    if (/^[A-Z]{1,3}\d{2}(?:_[A-Z]{1,3}\d{2})?$/i.test(tok)) continue;
    if (/^(?:[0-9]|1[0-2])(?:\.0)?$/.test(tok)) {
      const n = Math.round(Number.parseFloat(tok));
      // Credits usually appear after course name (i >= 1) and are 0..12
      if (i >= 1 && n >= 0 && n <= 12) {
        parsedCredits = n;
        creditsTokenIndex = i;
        break;
      }
    }
  }

  // Build courseNameGuess from tokens before group code or credits token
  const nameTokens: string[] = [];
  for (let i = 0; i < workingTokens.length; i++) {
    if (i === creditsTokenIndex) break;
    const tok = workingTokens[i];
    if (/^[A-Z]{1,3}\d{2}(?:_[A-Z]{1,3}\d{2})?$/i.test(tok)) break;
    if (i > 0 && /^\d+(?:[.,]\d+)?$/.test(tok)) break;
    nameTokens.push(tok);
  }

  const credits = catalogCredits ?? parsedCredits ?? 3;
  const courseNameGuess = nameTokens
    .join(' ')
    .replace(/^[-–—:.\s]+|[-–—:.\s]+$/g, '')
    .trim();

  return {
    courseNameGuess,
    credits,
    score10,
    specialCode,
  };
}

/**
 * Parse raw text extracted from MyBK PDF, OCR image, or clipboard paste into HCMUT transcript rows.
 */
export function parseTranscriptText(
  rawText: string,
  method: TranscriptParseResult['method'] = 'paste'
): TranscriptParseResult {
  const normalized = rawText.normalize('NFC').replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');

  let currentSemCode = '00000';
  let currentSemLabel = 'Bảng điểm chung';

  const entries: TranscriptEntry[] = [];
  const warnings: string[] = [];
  const seenKeys = new Set<string>();

  // Regex to find an HCMUT course code token (allowing OCR lookalikes like MT1OO3)
  const CODE_CANDIDATE_RE =
    /(?:^|[\s\t|])(?:\d{1,2}[\s\t.)]+)?([A-Za-z015]{2}[0-9OoDQIl|!SBZ]{4})(?=[\s\t\-–|]|$)/;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    if (!line) continue;

    // 1. Check semester header
    const sem = detectSemesterHeader(line);
    if (sem) {
      currentSemCode = sem.code;
      currentSemLabel = sem.label;
      continue;
    }

    if (SUMMARY_LINE_RE.test(line)) continue;

    // 2. Look for HCMUT course code
    const codeMatch = line.match(CODE_CANDIDATE_RE);
    if (!codeMatch) continue;

    const courseCode = normalizeOcrCourseCode(codeMatch[1]);
    if (!courseCode) continue;

    const matchIndex = codeMatch.index ?? 0;
    const afterCodeStart = matchIndex + codeMatch[0].length;
    let tail = line.slice(afterCodeStart).trim();

    // Handle multi-line copy (where MyBK table puts code on line 1 and name/credits/score on next 1-3 lines)
    if (!tail || !/(?:\d[.,]\d|\b(?:10|DT|MT|KD|RT|CH|VT|CT|BL)\b)/i.test(tail)) {
      const lookaheadParts: string[] = [tail];
      for (let j = i + 1; j <= Math.min(i + 4, rawLines.length - 1); j++) {
        const nextLine = rawLines[j].trim();
        if (!nextLine) break;
        if (detectSemesterHeader(nextLine) || SUMMARY_LINE_RE.test(nextLine)) break;
        const nextCode = nextLine.match(CODE_CANDIDATE_RE);
        if (nextCode && normalizeOcrCourseCode(nextCode[1])) break;
        lookaheadParts.push(nextLine);
      }
      tail = lookaheadParts.filter(Boolean).join('\t');
    }

    const catalogMatch = lookupCatalogCourse(courseCode);
    const extracted = extractScoreAndCredits(tail, catalogMatch?.credits ?? null);
    if (!extracted) continue;

    // Deduplicate identical (semesterCode, courseCode, score) from OCR/PDF headers
    const dedupKey = `${currentSemCode}::${courseCode}::${extracted.score10 ?? extracted.specialCode ?? ''}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    const courseName =
      catalogMatch?.name ||
      (extracted.courseNameGuess.length >= 2 ? extracted.courseNameGuess : courseCode);

    const includeInGpa = shouldDefaultIncludeInGpa(
      courseCode,
      extracted.credits,
      extracted.score10,
      extracted.specialCode
    );

    entries.push({
      id: `tr-${Date.now()}-${entries.length}-${Math.random().toString(36).slice(2, 6)}`,
      semester: currentSemLabel,
      semesterCode: currentSemCode,
      courseCode,
      courseName,
      credits: extracted.credits,
      score10: extracted.score10,
      specialCode: extracted.specialCode,
      includeInGpa,
    });
  }

  if (entries.length === 0) {
    warnings.push(
      'Chưa nhận diện được dòng điểm hợp lệ. Hãy đảm bảo file có cột Mã môn học (VD: MT1003) và Điểm tổng kết thang 10.'
    );
  }

  return {
    entries,
    method,
    warnings,
    rawPreview: normalized.slice(0, 1800),
  };
}

/**
 * Preprocess an image (upscale + contrast-enhanced grayscale) on canvas for sharper OCR.
 */
async function preprocessImageForOcr(fileOrBlob: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(fileOrBlob);
  try {
    // Upscale small screenshots for crisp digit recognition
    let scale = 1;
    if (bitmap.width < 1600) {
      scale = Math.min(2.4, 1800 / Math.max(1, bitmap.width));
    } else if (bitmap.width > 3000) {
      scale = 2600 / bitmap.width;
    }

    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    // Gentle contrast boost grayscale (preserves thin decimal dots!)
    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const contrasted = Math.max(0, Math.min(255, (gray - 128) * 1.35 + 136));
      d[i] = contrasted;
      d[i + 1] = contrasted;
      d[i + 2] = contrasted;
    }
    ctx.putImageData(imgData, 0, 0);
    return canvas;
  } finally {
    bitmap.close();
  }
}

async function runOcrOnCanvas(
  canvas: HTMLCanvasElement,
  onProgress?: ParseProgressCallback,
  pagePrefix = ''
): Promise<string> {
  onProgress?.(10, `${pagePrefix}Đang khởi tạo bộ đọc ảnh OCR...`);
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('vie+eng', 1, {
    logger: (m: { status?: string; progress?: number }) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        const pct = Math.round(20 + m.progress * 75);
        onProgress?.(pct, `${pagePrefix}Đang quét chữ & điểm số (${Math.round(m.progress * 100)}%)...`);
      } else if (m.status === 'loading language traineddata') {
        onProgress?.(18, `${pagePrefix}Đang tải gói ngôn ngữ tiếng Việt...`);
      }
    },
  });

  try {
    const result = await worker.recognize(canvas);
    return result.data.text || '';
  } finally {
    await worker.terminate();
  }
}

async function extractPdfTranscript(
  file: File,
  onProgress?: ParseProgressCallback
): Promise<TranscriptParseResult> {
  onProgress?.(10, 'Đang đọc file PDF...');
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pageCount = pdf.numPages;

  const allLines: string[] = [];
  for (let p = 1; p <= pageCount; p++) {
    onProgress?.(
      15 + Math.round((p / pageCount) * 60),
      `Đang đọc trang ${p}/${pageCount}...`
    );
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items: PositionedTextItem[] = [];

    for (const raw of content.items) {
      if (!('str' in raw)) continue;
      const tr = raw.transform;
      items.push({
        str: raw.str,
        x: tr[4],
        y: tr[5],
        height: Math.abs(tr[3]) || raw.height || 10,
        width: raw.width || 0,
      });
    }

    allLines.push(...reconstructTableLines(items));
  }

  const combinedText = allLines.join('\n').trim();

  // Digital PDF with selectable text
  if (combinedText.length >= 40) {
    onProgress?.(92, 'Đang phân tích môn học và tính GPA...');
    const parsed = parseTranscriptText(combinedText, 'pdf-text');
    onProgress?.(100, 'Hoàn tất');
    if (parsed.entries.length > 0) return parsed;
  }

  // Fallback for scanned PDF: render pages to canvas and OCR
  const maxOcrPages = Math.min(pageCount, 6);
  const ocrTexts: string[] = [];

  for (let p = 1; p <= maxOcrPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;

    const text = await runOcrOnCanvas(
      canvas,
      onProgress,
      maxOcrPages > 1 ? `Trang ${p}/${maxOcrPages}: ` : ''
    );
    ocrTexts.push(text);
  }

  onProgress?.(96, 'Đang phân tích kết quả OCR...');
  const parsedOcr = parseTranscriptText(ocrTexts.join('\n'), 'pdf-ocr');
  onProgress?.(100, 'Hoàn tất');
  return parsedOcr;
}

export async function parseTranscriptFile(
  file: File,
  onProgress?: ParseProgressCallback
): Promise<TranscriptParseResult> {
  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isImage =
    file.type.startsWith('image/') ||
    /\.(?:png|jpe?g|webp|bmp|gif)$/.test(lowerName);

  if (isPdf) {
    return extractPdfTranscript(file, onProgress);
  }

  if (isImage) {
    onProgress?.(6, 'Đang tối ưu độ nét ảnh...');
    const canvas = await preprocessImageForOcr(file);
    const text = await runOcrOnCanvas(canvas, onProgress);
    onProgress?.(96, 'Đang phân tích môn học và tính GPA...');
    const result = parseTranscriptText(text, 'image-ocr');
    onProgress?.(100, 'Hoàn tất');
    return result;
  }

  throw new Error('Chỉ hỗ trợ file PDF (.pdf) hoặc hình ảnh (.png, .jpg, .webp).');
}
