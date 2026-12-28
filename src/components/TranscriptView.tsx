import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  FileImage,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Course,
  NamedCalendar,
  SavedStudyPlan,
  SpecialGradeCode,
  StudentUser,
  TranscriptData,
  TranscriptEntry,
} from '../types';
import type { EffectiveMajorContext } from '../data/hcmutCurriculum';
import {
  calculateTranscriptSummary,
  HCMUT_GRADE_SCALE,
  roundScore10,
  shouldDefaultIncludeInGpa,
  SPECIAL_GRADE_META,
  type AcademicStanding,
  type HcmutLetterGrade,
} from '../utils/hcmutGrades';
import {
  parseTranscriptFile,
  parseTranscriptText,
} from '../utils/transcriptParser';
import {
  fileToAiAttachment,
  parseTranscriptWithGemini,
} from '../utils/aiClient';
import { lookupCatalogCourse } from '../data/hcmutCurriculum';
import { GpaAdvisorPanel } from './GpaAdvisorPanel';

interface TranscriptViewProps {
  user: StudentUser;
  majorContext: EffectiveMajorContext;
  courses: Course[];
  calendars: NamedCalendar[];
  transcript: TranscriptData | undefined;
  savedStudyPlan: SavedStudyPlan | undefined;
  requiredCredits?: number;
  onSaveTranscript: (next: TranscriptData) => void;
  onSaveStudyPlan: (plan: SavedStudyPlan) => void;
}

const STANDING_BADGE_CLASSES: Record<AcademicStanding['tone'], string> = {
  emerald:
    'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  blue: 'bg-sky-50 text-[#0B4EA2] border-sky-200/80 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900',
  amber:
    'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  orange:
    'bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-900',
  rose: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
  neutral:
    'bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700',
};

function getLetterBadgeClass(letter: string): string {
  if (letter === 'A+' || letter === 'A') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300';
  }
  if (letter === 'B+' || letter === 'B') {
    return 'bg-sky-50 text-[#0B4EA2] dark:bg-sky-950/50 dark:text-sky-300';
  }
  if (letter === 'C+' || letter === 'C') {
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
  }
  if (letter === 'D+' || letter === 'D') {
    return 'bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300';
  }
  if (letter === 'F' || letter === 'VT' || letter === 'CT' || letter === 'KD') {
    return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
  }
  return 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400';
}

const SPECIAL_CODES: SpecialGradeCode[] = [
  'DT',
  'MT',
  'P',
  'VT',
  'CT',
  'KD',
  'RT',
  'CH',
  'BL',
  'I',
];

function parseSemesterCodeFromLabel(label: string): string {
  const m = label.match(/(\d)\s*\(?(\d{4})/);
  if (m) return `${m[2]}${m[1]}`;
  const m2 = label.match(/\b(20\d{2})([123])\b/);
  if (m2) return `${m2[1]}${m2[2]}`;
  return '99999';
}

export const TranscriptView: React.FC<TranscriptViewProps> = ({
  user,
  majorContext,
  courses,
  calendars,
  transcript,
  savedStudyPlan,
  requiredCredits = 0,
  onSaveTranscript,
  onSaveStudyPlan,
}) => {
  const entries = transcript?.entries ?? [];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [subTab, setSubTab] = useState<'transcript' | 'advisor'>('transcript');
  const [useGeminiVision, setUseGeminiVision] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [parseNotice, setParseNotice] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
    rawPreview?: string;
  } | null>(null);
  const [showRawPreview, setShowRawPreview] = useState(false);

  const [uploadMode, setUploadMode] = useState<'replace' | 'merge'>('replace');
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteInput, setPasteInput] = useState('');
  const [showScaleRef, setShowScaleRef] = useState(false);
  const [includeFailedInCumulative, setIncludeFailedInCumulative] = useState(false);

  // Add-course modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSemLabel, setNewSemLabel] = useState('Học kỳ 1 (2025-2026)');
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newCredits, setNewCredits] = useState('3');
  const [newGradeInput, setNewGradeInput] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const summary = useMemo(
    () =>
      calculateTranscriptSummary(entries, {
        includeFailedInCumulative,
      }),
    [entries, includeFailedInCumulative]
  );

  const commitEntries = (nextEntries: TranscriptEntry[], sourceName?: string) => {
    onSaveTranscript({
      sourceName: sourceName ?? transcript?.sourceName,
      entries: nextEntries,
      updatedAt: Date.now(),
    });
  };

  const mergeOrReplaceEntries = (
    incoming: TranscriptEntry[],
    sourceName: string,
    mode: 'replace' | 'merge'
  ) => {
    if (mode === 'replace' || entries.length === 0) {
      commitEntries(incoming, sourceName);
      return incoming.length;
    }

    const existingKeys = new Set(
      entries.map(
        (e) =>
          `${e.semesterCode}::${e.courseCode.toUpperCase()}::${e.score10 ?? e.specialCode ?? ''}`
      )
    );
    const dedupedIncoming = incoming.filter((e) => {
      const k = `${e.semesterCode}::${e.courseCode.toUpperCase()}::${e.score10 ?? e.specialCode ?? ''}`;
      if (existingKeys.has(k)) return false;
      existingKeys.add(k);
      return true;
    });

    commitEntries([...entries, ...dedupedIncoming], sourceName);
    return dedupedIncoming.length;
  };

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setParsing(true);
    setProgressPct(5);
    setProgressStage('Đang chuẩn bị đọc file...');
    setParseNotice(null);
    setShowRawPreview(false);

    try {
      const collected: TranscriptEntry[] = [];
      const previews: string[] = [];
      let usedOcr = false;
      let usedGemini = false;

      // Try Gemini Vision/PDF structured scan first when enabled and total size <= 14MB
      const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
      if (useGeminiVision && totalBytes <= 14 * 1024 * 1024) {
        try {
          setProgressPct(25);
          setProgressStage('Đang chuẩn bị ảnh/PDF gửi Gemini Vision...');
          const attachments = await Promise.all(
            files.slice(0, 5).map((f) => fileToAiAttachment(f))
          );
          setProgressPct(55);
          setProgressStage('Gemini AI đang đọc bảng điểm và trích xuất điểm số...');
          const aiRes = await parseTranscriptWithGemini({ attachments });
          if (aiRes.entries.length > 0) {
            collected.push(...aiRes.entries);
            usedGemini = true;
            setProgressPct(100);
          }
        } catch {
          // Gracefully fall back to local PDF/OCR parser if Gemini fails
        }
      }

      if (collected.length === 0) {
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const prefix = files.length > 1 ? `File ${i + 1}/${files.length} · ` : '';
          const result = await parseTranscriptFile(file, (pct, stage) => {
            const overall = Math.round(((i + pct / 100) / files.length) * 100);
            setProgressPct(overall);
            setProgressStage(`${prefix}${stage}`);
          });

          if (result.method === 'image-ocr' || result.method === 'pdf-ocr') {
            usedOcr = true;
          }
          collected.push(...result.entries);
          if (result.rawPreview) previews.push(result.rawPreview);
        }
      }

      if (collected.length === 0) {
        setParseNotice({
          type: 'warning',
          message:
            'Chưa nhận diện được dòng điểm hợp lệ từ file này. Hãy thử ảnh rõ nét hơn, file PDF xuất trực tiếp từ MyBK, hoặc dùng mục Dán từ MyBK.',
          rawPreview: previews.join('\n---\n'),
        });
        return;
      }

      const sourceLabel =
        files.length === 1 ? files[0].name : `${files.length} tệp bảng điểm`;
      const effectiveMode = entries.length > 0 ? uploadMode : 'replace';
      const addedCount = mergeOrReplaceEntries(collected, sourceLabel, effectiveMode);

      setParseNotice({
        type: 'success',
        message: usedGemini
          ? `Gemini AI đã quét thành công ${addedCount} học phần từ ${sourceLabel}. Bạn có thể nhấp trực tiếp vào từng ô để chỉnh sửa nếu cần.`
          : usedOcr
          ? `Đã quét xong ${addedCount} học phần từ ảnh/scan (OCR offline). Bạn có thể nhấp trực tiếp vào ô điểm hoặc số tín chỉ để chỉnh nhanh nếu cần.`
          : `Đã đọc thành công ${addedCount} học phần từ ${sourceLabel}.`,
        rawPreview: previews.join('\n---\n'),
      });
      setShowUploadPanel(false);
    } catch (err) {
      setParseNotice({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Không thể đọc file bảng điểm. Vui lòng thử lại.',
      });
    } finally {
      setParsing(false);
      setProgressPct(0);
      setProgressStage('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePasteSubmit = () => {
    if (!pasteInput.trim()) return;
    const result = parseTranscriptText(pasteInput, 'paste');
    if (result.entries.length === 0) {
      setParseNotice({
        type: 'warning',
        message:
          'Chưa tìm thấy dòng môn học hợp lệ trong nội dung đã dán. Hãy copy toàn bộ bảng điểm trên MyBK rồi dán lại.',
      });
      return;
    }

    const effectiveMode = entries.length > 0 ? uploadMode : 'replace';
    const addedCount = mergeOrReplaceEntries(
      result.entries,
      'Dán từ MyBK',
      effectiveMode
    );
    setParseNotice({
      type: 'success',
      message: `Đã nhận diện ${addedCount} học phần từ bảng điểm MyBK.`,
    });
    setPasteInput('');
    setShowPasteModal(false);
    setShowUploadPanel(false);
  };

  const handleScoreEdit = (entryId: string, rawVal: string) => {
    const trimmed = rawVal.trim().toUpperCase();
    const next = entries.map((e) => {
      if (e.id !== entryId) return e;
      if (!trimmed) {
        return { ...e, score10: null, specialCode: undefined, includeInGpa: false };
      }
      if (SPECIAL_CODES.includes(trimmed as SpecialGradeCode)) {
        const sc = trimmed as SpecialGradeCode;
        return {
          ...e,
          score10: null,
          specialCode: sc,
          includeInGpa: shouldDefaultIncludeInGpa(e.courseCode, e.credits, null, sc),
        };
      }
      const num = Number.parseFloat(trimmed.replace(',', '.'));
      if (!Number.isFinite(num) || num < 0 || num > 10) return e;
      const rounded = roundScore10(num);
      return {
        ...e,
        score10: rounded,
        specialCode: undefined,
        includeInGpa: shouldDefaultIncludeInGpa(e.courseCode, e.credits, rounded),
      };
    });
    commitEntries(next);
  };

  const handleCreditsEdit = (entryId: string, rawVal: string) => {
    const n = Number.parseInt(rawVal, 10);
    if (!Number.isFinite(n) || n < 0 || n > 15) return;
    const next = entries.map((e) =>
      e.id === entryId
        ? {
            ...e,
            credits: n,
            includeInGpa: n === 0 ? false : e.includeInGpa,
          }
        : e
    );
    commitEntries(next);
  };

  const handleToggleIncludeGpa = (entryId: string) => {
    const next = entries.map((e) =>
      e.id === entryId ? { ...e, includeInGpa: !e.includeInGpa } : e
    );
    commitEntries(next);
  };

  const handleDeleteEntry = (entryId: string) => {
    commitEntries(entries.filter((e) => e.id !== entryId));
  };

  const handleClearAll = () => {
    commitEntries([], undefined);
    setParseNotice(null);
  };

  const handleNewCodeChange = (raw: string) => {
    const upper = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    setNewCode(upper);
    const catalog = lookupCatalogCourse(upper);
    if (catalog) {
      setNewName(catalog.name);
      setNewCredits(String(catalog.credits));
    }
  };

  const handleAddManualCourse = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);

    const code = newCode.trim().toUpperCase();
    const name = newName.trim();
    const credits = Number.parseInt(newCredits, 10);
    const gradeStr = newGradeInput.trim().toUpperCase();

    if (code.length < 4) {
      setAddError('Vui lòng nhập mã môn học hợp lệ (VD: MT1003).');
      return;
    }
    if (name.length < 2) {
      setAddError('Vui lòng nhập tên môn học.');
      return;
    }
    if (!Number.isFinite(credits) || credits < 0 || credits > 15) {
      setAddError('Số tín chỉ phải từ 0 đến 15.');
      return;
    }

    let score10: number | null = null;
    let specialCode: SpecialGradeCode | undefined;

    if (SPECIAL_CODES.includes(gradeStr as SpecialGradeCode)) {
      specialCode = gradeStr as SpecialGradeCode;
    } else {
      const parsed = Number.parseFloat(gradeStr.replace(',', '.'));
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) {
        setAddError('Điểm phải từ 0.0 đến 10.0 hoặc ký hiệu DT, MT, VT, CT, RT.');
        return;
      }
      score10 = roundScore10(parsed);
    }

    const semLabel = newSemLabel.trim() || 'Bảng điểm chung';
    const semCode = parseSemesterCodeFromLabel(semLabel);

    const entry: TranscriptEntry = {
      id: `tr-manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      semester: semLabel,
      semesterCode: semCode,
      courseCode: code,
      courseName: name,
      credits,
      score10,
      specialCode,
      includeInGpa: shouldDefaultIncludeInGpa(code, credits, score10, specialCode),
    };

    commitEntries([...entries, entry]);
    setNewCode('');
    setNewName('');
    setNewCredits('3');
    setNewGradeInput('');
    setShowAddModal(false);
  };

  const letterOrder: HcmutLetterGrade[] = [
    'A+',
    'A',
    'B+',
    'B',
    'C+',
    'C',
    'D+',
    'D',
    'F',
  ];

  const renderUploadBox = () => (
    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-4">
      {entries.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-800">
          <div className="inline-flex p-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-xs">
            <button
              type="button"
              onClick={() => setUploadMode('replace')}
              className={`px-3 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                uploadMode === 'replace'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              Thay thế bảng điểm hiện tại
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('merge')}
              className={`px-3 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                uploadMode === 'merge'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              Gộp thêm học kỳ mới
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowUploadPanel(false)}
            className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!parsing && e.dataTransfer.files?.length) {
            void handleFilesSelected(e.dataTransfer.files);
          }
        }}
        onClick={() => !parsing && fileInputRef.current?.click()}
        className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          parsing
            ? 'border-[#0B4EA2]/40 bg-sky-50/30 dark:bg-sky-950/10 cursor-wait'
            : isDragging
            ? 'border-[#0B4EA2] bg-sky-50/60 dark:bg-sky-950/20 cursor-pointer'
            : 'border-neutral-200 dark:border-neutral-700 hover:border-[#0B4EA2]/60 hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40 cursor-pointer'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,image/png,image/jpeg,image/webp,image/bmp"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleFilesSelected(e.target.files);
            }
          }}
        />

        {parsing ? (
          <div className="max-w-sm mx-auto space-y-3">
            <Loader2 className="w-7 h-7 text-[#0B4EA2] animate-spin mx-auto" />
            <div className="text-sm font-medium text-neutral-900 dark:text-white">
              {progressStage || 'Đang xử lý bảng điểm...'}
            </div>
            <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
              <div
                className="h-full bg-[#0B4EA2] transition-all duration-300"
                style={{ width: `${Math.max(8, progressPct)}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="w-11 h-11 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-[#0B4EA2] dark:text-sky-400 flex items-center justify-center mx-auto">
              <Upload className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-neutral-900 dark:text-white">
                Tải lên file PDF hoặc hình ảnh bảng điểm MyBK
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Kéo thả hoặc nhấn chọn 1 hay nhiều file (.pdf, .png, .jpg, .webp) — tự động đọc chữ & tính GPA
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-[11px] text-neutral-400">
              <span className="inline-flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" /> PDF xuất từ MyBK / bản scan
              </span>
              <span className="inline-flex items-center gap-1">
                <FileImage className="w-3.5 h-3.5" /> Ảnh chụp màn hình / ảnh chụp bảng điểm
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
        <label className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-300 cursor-pointer">
          <input
            type="checkbox"
            checked={useGeminiVision}
            onChange={(e) => setUseGeminiVision(e.target.checked)}
            className="rounded border-neutral-300 accent-[#0B4EA2]"
          />
          <span className="inline-flex items-center gap-1 font-medium">
            <Sparkles className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
            Quét thông minh bằng Gemini Vision
          </span>
          <span className="text-[11px] text-neutral-400 hidden sm:inline">
            (đọc chuẩn ảnh chụp mờ/nghiêng)
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPasteModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            Dán từ MyBK
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm môn thủ công
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-7">
      {/* Header */}
      <header className="pb-5 border-b border-neutral-200/80 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-white">
            Bảng điểm
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Tải lên file PDF hoặc hình ảnh bảng điểm để tính GPA thang 4, thang 10 và điểm chữ theo quy chế ĐHBK TP.HCM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowScaleRef((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
            Quy đổi điểm HCMUT
            {showScaleRef ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {entries.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowUploadPanel((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Tải file mới
              </button>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm môn
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                title="Xóa toàn bộ bảng điểm"
                className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-400 hover:text-rose-600 hover:border-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Sub-tabs: Bảng điểm & GPA vs Cố vấn học tập AI */}
      <div className="inline-flex p-1 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => setSubTab('transcript')}
          className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            subTab === 'transcript'
              ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-xs'
              : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
          }`}
        >
          Bảng điểm & GPA
        </button>
        <button
          type="button"
          onClick={() => setSubTab('advisor')}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            subTab === 'advisor'
              ? 'bg-white dark:bg-neutral-800 text-[#0B4EA2] dark:text-sky-400 shadow-xs'
              : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Cố vấn cải thiện GPA
        </button>
      </div>

      {subTab === 'advisor' ? (
        <GpaAdvisorPanel
          user={user}
          majorContext={majorContext}
          courses={courses}
          calendars={calendars}
          transcript={transcript}
          savedStudyPlan={savedStudyPlan}
          onSaveStudyPlan={onSaveStudyPlan}
        />
      ) : (
        <>
      {/* Collapsible Official HCMUT Conversion Scale */}
      {showScaleRef && (
        <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
                Quy chế tính điểm ĐHBK TP.HCM (QĐ 2931 & 2933/QĐ-ĐHBK)
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Điểm tổng kết học phần làm tròn đến 0.1 trước khi quy đổi sang điểm chữ và thang điểm 4.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="overflow-x-auto border border-neutral-200/70 dark:border-neutral-800 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-800/60 text-neutral-500 border-b border-neutral-200/70 dark:border-neutral-800">
                    <th className="py-2 px-3 text-left font-medium">Thang 10</th>
                    <th className="py-2 px-3 text-center font-medium">Điểm chữ</th>
                    <th className="py-2 px-3 text-center font-medium">Thang 4</th>
                    <th className="py-2 px-3 text-left font-medium">Đánh giá</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                  {HCMUT_GRADE_SCALE.map((row) => (
                    <tr key={row.letter}>
                      <td className="py-1.5 px-3 font-mono text-neutral-700 dark:text-neutral-300">
                        {row.rangeLabel}
                      </td>
                      <td className="py-1.5 px-3 text-center">
                        <span
                          className={`inline-block min-w-[28px] px-1.5 py-0.5 rounded font-semibold ${getLetterBadgeClass(
                            row.letter
                          )}`}
                        >
                          {row.letter}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-center font-mono font-medium text-neutral-900 dark:text-white">
                        {row.gpa4.toFixed(1)}
                      </td>
                      <td className="py-1.5 px-3 text-neutral-500 dark:text-neutral-400">
                        {row.classification}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-4 text-xs text-neutral-600 dark:text-neutral-400">
              <div className="rounded-xl border border-neutral-200/70 dark:border-neutral-800 p-4 space-y-2">
                <div className="font-semibold text-neutral-900 dark:text-white">
                  Xếp loại học lực tích lũy
                </div>
                <div className="grid grid-cols-3 gap-y-1.5 text-[11.5px]">
                  <span className="font-medium text-neutral-500">Xếp loại</span>
                  <span className="font-medium text-neutral-500">Thang 4</span>
                  <span className="font-medium text-neutral-500">Thang 10</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">Xuất sắc</span>
                  <span className="font-mono">3.60 – 4.00</span>
                  <span className="font-mono">9.00 – 10.00</span>
                  <span className="text-[#0B4EA2] dark:text-sky-400 font-medium">Giỏi</span>
                  <span className="font-mono">3.20 – 3.59</span>
                  <span className="font-mono">8.00 – 8.99</span>
                  <span className="text-neutral-800 dark:text-neutral-200 font-medium">Khá</span>
                  <span className="font-mono">2.50 – 3.19</span>
                  <span className="font-mono">7.00 – 7.99</span>
                  <span>Trung bình</span>
                  <span className="font-mono">2.00 – 2.49</span>
                  <span className="font-mono">5.00 – 6.99</span>
                  <span className="text-orange-600 dark:text-orange-400">Yếu</span>
                  <span className="font-mono">1.00 – 1.99</span>
                  <span className="font-mono">4.00 – 4.99</span>
                  <span className="text-rose-600 dark:text-rose-400">Kém</span>
                  <span className="font-mono">&lt; 1.00</span>
                  <span className="font-mono">&lt; 4.00</span>
                </div>
              </div>

              <ul className="space-y-1.5 leading-relaxed list-disc pl-4">
                <li>
                  Công thức GPA: <span className="font-mono text-neutral-800 dark:text-neutral-200">Σ(Điểm × TC) / Σ(TC)</span> tính riêng cho thang 4 và thang 10.
                </li>
                <li>
                  <strong>Học lại / cải thiện:</strong> cùng một mã môn xuất hiện ở nhiều học kỳ sẽ tự động lấy <strong>điểm cao nhất</strong> để tính GPA tích lũy.
                </li>
                <li>
                  <strong>Không tính GPA:</strong> Giáo dục thể chất (<code>PE*</code>), Giáo dục quốc phòng (<code>MI1003</code>), Sinh hoạt SV (<code>SA0001</code>), môn 0 tín chỉ và điểm <code>DT</code>, <code>MT</code>, <code>RT</code>, <code>CH</code>, <code>BL</code>. Điểm <code>VT</code> / <code>CT</code> tính 0.0.
                </li>
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Parse feedback banner */}
      {parseNotice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs space-y-2 ${
            parseNotice.type === 'success'
              ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : parseNotice.type === 'warning'
              ? 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
              : 'bg-rose-50/80 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              {parseNotice.type === 'success' ? (
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{parseNotice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setParseNotice(null)}
              className="opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {parseNotice.rawPreview && parseNotice.type !== 'success' && (
            <div>
              <button
                type="button"
                onClick={() => setShowRawPreview((v) => !v)}
                className="underline font-medium cursor-pointer"
              >
                {showRawPreview ? 'Ẩn văn bản đã quét' : 'Xem văn bản thô đã quét'}
              </button>
              {showRawPreview && (
                <pre className="mt-2 p-2.5 rounded-lg bg-white/80 dark:bg-neutral-950/80 text-[11px] font-mono overflow-x-auto max-h-44 whitespace-pre-wrap text-neutral-700 dark:text-neutral-300">
                  {parseNotice.rawPreview}
                </pre>
              )}
            </div>
          )}
        </div>
      )}

      {/* Upload Box (always visible when empty, or toggled via "Tải file mới") */}
      {(entries.length === 0 || showUploadPanel) && renderUploadBox()}

      {/* Main GPA Dashboard & Semester Tables */}
      {entries.length > 0 && (
        <>
          {/* Summary KPI Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* GPA Scale 4 */}
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  GPA tích lũy (Hệ 4)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                    STANDING_BADGE_CLASSES[summary.standing4.tone]
                  }`}
                >
                  {summary.standing4.label}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-bold tracking-tight font-mono text-[#0B4EA2] dark:text-sky-400">
                  {summary.cumulativeGpa4 !== null
                    ? summary.cumulativeGpa4.toFixed(2)
                    : '—'}
                </span>
                <span className="text-xs font-mono text-neutral-400">/ 4.00</span>
              </div>
            </div>

            {/* GPA Scale 10 */}
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  GPA tích lũy (Hệ 10)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                    STANDING_BADGE_CLASSES[summary.standing10.tone]
                  }`}
                >
                  {summary.standing10.label}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-bold tracking-tight font-mono text-neutral-900 dark:text-white">
                  {summary.cumulativeGpa10 !== null
                    ? summary.cumulativeGpa10.toFixed(2)
                    : '—'}
                </span>
                <span className="text-xs font-mono text-neutral-400">/ 10.0</span>
              </div>
            </div>

            {/* Credits */}
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Tín chỉ tích lũy
                </span>
                {transcript?.sourceName && (
                  <span className="text-[11px] text-neutral-400 truncate max-w-[140px]">
                    {transcript.sourceName}
                  </span>
                )}
              </div>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold tracking-tight font-mono text-neutral-900 dark:text-white">
                    {summary.totalPassedCredits}
                  </span>
                  {requiredCredits > 0 && (
                    <span className="text-xs font-mono text-neutral-400">
                      / {requiredCredits} TC
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-neutral-500 mt-1">
                  {summary.cumulativeGpaCredits} TC tính GPA · {summary.activeGpaCourseCount} môn
                  {summary.retakenCourseCount > 0
                    ? ` · ${summary.retakenCourseCount} môn cải thiện`
                    : ''}
                </p>
              </div>
            </div>
          </section>

          {/* Letter Grade Distribution & Failed-Course Option */}
          <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-neutral-500 mr-1">
                Phân bố điểm chữ:
              </span>
              {letterOrder.map((letter) => {
                const count = summary.letterCounts[letter];
                if (count === 0) return null;
                return (
                  <span
                    key={letter}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium ${getLetterBadgeClass(
                      letter
                    )}`}
                  >
                    <span className="font-semibold">{letter}</span>
                    <span className="font-mono opacity-80">{count}</span>
                  </span>
                );
              })}
              {summary.activeGpaCourseCount === 0 && (
                <span className="text-xs text-neutral-400">Chưa có môn tính GPA</span>
              )}
            </div>

            {summary.unpassedFailedCount > 0 && (
              <label className="inline-flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={includeFailedInCumulative}
                  onChange={(e) => setIncludeFailedInCumulative(e.target.checked)}
                  className="rounded border-neutral-300 text-[#0B4EA2] focus:ring-[#0B4EA2]"
                />
                <span>Tính cả {summary.unpassedFailedCount} môn chưa đạt (F) vào tích lũy</span>
              </label>
            )}
          </section>

          {/* Semester-by-Semester Tables */}
          <section className="space-y-5">
            {summary.semesters.map((sem) => (
              <div
                key={sem.semesterCode}
                className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 bg-neutral-50/60 dark:bg-neutral-900">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
                      {sem.semesterLabel}
                    </h2>
                    <span className="text-xs text-neutral-400 font-mono">
                      {sem.entries.length} môn · {sem.passedCredits} TC đạt
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-neutral-500">
                      Hệ 10:{' '}
                      <strong className="font-mono text-neutral-900 dark:text-white">
                        {sem.gpa10 !== null ? sem.gpa10.toFixed(2) : '—'}
                      </strong>
                    </span>
                    <span className="text-neutral-300 dark:text-neutral-700">|</span>
                    <span className="text-neutral-500">
                      Hệ 4:{' '}
                      <strong className="font-mono text-[#0B4EA2] dark:text-sky-400">
                        {sem.gpa4 !== null ? sem.gpa4.toFixed(2) : '—'}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-neutral-400 border-b border-neutral-100 dark:border-neutral-800/80">
                        <th className="py-2.5 pl-5 pr-2 text-left font-medium w-24">
                          Mã MH
                        </th>
                        <th className="py-2.5 px-2 text-left font-medium">
                          Tên môn học
                        </th>
                        <th className="py-2.5 px-2 text-center font-medium w-16">
                          TC
                        </th>
                        <th className="py-2.5 px-2 text-center font-medium w-24">
                          Hệ 10
                        </th>
                        <th className="py-2.5 px-2 text-center font-medium w-20">
                          Điểm chữ
                        </th>
                        <th className="py-2.5 px-2 text-center font-medium w-16">
                          Hệ 4
                        </th>
                        <th className="py-2.5 px-2 text-center font-medium w-20">
                          Tính GPA
                        </th>
                        <th className="py-2.5 pl-1 pr-4 w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                      {sem.entries.map((entry) => (
                        <tr
                          key={entry.id}
                          className={`hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40 transition-colors ${
                            entry.isSuperseded ? 'opacity-55' : ''
                          }`}
                        >
                          <td className="py-2.5 pl-5 pr-2 font-mono font-medium text-neutral-700 dark:text-neutral-300">
                            {entry.courseCode}
                          </td>
                          <td className="py-2.5 px-2 text-neutral-900 dark:text-neutral-100">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{entry.courseName}</span>
                              {entry.isRetakeHighest && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                                  Điểm cao nhất
                                </span>
                              )}
                              {entry.isSuperseded && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                                  Đã học lại
                                </span>
                              )}
                              {!entry.includeInGpa && !entry.isSuperseded && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                                  {entry.specialCode
                                    ? SPECIAL_GRADE_META[entry.specialCode].label
                                    : 'Không tính GPA'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={15}
                              defaultValue={entry.credits}
                              key={`${entry.id}-cr-${entry.credits}`}
                              onBlur={(e) => handleCreditsEdit(entry.id, e.target.value)}
                              className="w-12 text-center font-mono py-1 rounded border border-transparent hover:border-neutral-200 dark:hover:border-neutral-700 focus:border-[#0B4EA2] bg-transparent focus:bg-white dark:focus:bg-neutral-950 focus:outline-none text-neutral-700 dark:text-neutral-200"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="text"
                              defaultValue={
                                entry.specialCode
                                  ? entry.specialCode
                                  : entry.score10 !== null
                                  ? entry.score10.toFixed(1)
                                  : ''
                              }
                              key={`${entry.id}-sc-${entry.score10 ?? entry.specialCode ?? ''}`}
                              onBlur={(e) => handleScoreEdit(entry.id, e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  (e.target as HTMLInputElement).blur();
                                }
                              }}
                              className="w-16 text-center font-mono font-medium py-1 rounded border border-transparent hover:border-neutral-200 dark:hover:border-neutral-700 focus:border-[#0B4EA2] bg-transparent focus:bg-white dark:focus:bg-neutral-950 focus:outline-none text-neutral-900 dark:text-white"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <span
                              className={`inline-block min-w-[30px] px-1.5 py-0.5 rounded font-semibold ${getLetterBadgeClass(
                                entry.letter
                              )}`}
                            >
                              {entry.letter}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono font-medium text-neutral-700 dark:text-neutral-300">
                            {entry.gpa4 !== null ? entry.gpa4.toFixed(1) : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={entry.includeInGpa}
                              onChange={() => handleToggleIncludeGpa(entry.id)}
                              className="rounded border-neutral-300 text-[#0B4EA2] focus:ring-[#0B4EA2] cursor-pointer"
                              aria-label={`Tính GPA cho ${entry.courseCode}`}
                            />
                          </td>
                          <td className="py-2.5 pl-1 pr-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry(entry.id)}
                              className="p-1 text-neutral-300 dark:text-neutral-600 hover:text-rose-500 cursor-pointer"
                              title="Xóa dòng này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
        </>
      )}

      {/* Paste Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-neutral-900 dark:text-white">
                Dán bảng điểm từ MyBK
              </h3>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-500">
              Mở trang Xem điểm trên MyBK, nhấn <kbd className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono">Ctrl+A</kbd> → <kbd className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono">Ctrl+C</kbd> rồi dán vào ô bên dưới.
            </p>
            <textarea
              rows={8}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              className="w-full p-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs font-mono text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-600 dark:text-neutral-300 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handlePasteSubmit}
                disabled={!pasteInput.trim()}
                className="px-4 py-2 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                Tính GPA
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Add Course Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleAddManualCourse}
            className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-neutral-900 dark:text-white">
                Thêm môn vào bảng điểm
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setAddError(null);
                }}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                {addError}
              </div>
            )}

            <div>
              <label className="block text-xs text-neutral-500 mb-1">Học kỳ</label>
              <input
                type="text"
                value={newSemLabel}
                onChange={(e) => setNewSemLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Mã môn học</label>
                <input
                  type="text"
                  value={newCode}
                  onChange={(e) => handleNewCodeChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Số tín chỉ</label>
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={newCredits}
                  onChange={(e) => setNewCredits(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-neutral-500 mb-1">Tên môn học</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
              />
            </div>

            <div>
              <label className="block text-xs text-neutral-500 mb-1">
                Điểm tổng kết (hệ 10 hoặc DT / MT / VT / CT)
              </label>
              <input
                type="text"
                value={newGradeInput}
                onChange={(e) => setNewGradeInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setAddError(null);
                }}
                className="px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-600 dark:text-neutral-300 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer"
              >
                Thêm môn
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
