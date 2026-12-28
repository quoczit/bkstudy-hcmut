import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileImage,
  FileText,
  HelpCircle,
  Lightbulb,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { Course, StudentUser, StudyMaterialItem } from '../types';
import {
  analyzeStudyDocumentWithGemini,
  fileToAiAttachment,
  type AiAttachment,
} from '../utils/aiClient';
import {
  extractFileContent,
  extractPdfPageRange,
  inspectPdfDocument,
  type PdfInspectionResult,
} from '../utils/fileExtractor';
import { FormulaBlock, MathText } from './MathText';
import { CommunityMaterialsPanel } from './CommunityMaterialsPanel';

interface StudyMaterialsViewProps {
  user: StudentUser;
  authUserId: string;
  courses: Course[];
  materials: StudyMaterialItem[];
  onAddMaterials: (items: StudyMaterialItem[]) => void;
  onDeleteMaterial: (id: string) => void;
}

function normalizeAnswer(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/\s+/g, ' ');
}

function isUserAnswerCorrect(
  type: 'multiple-choice' | 'calculation' | 'short-answer',
  userAns: string,
  correctAns: string
): boolean {
  const u = normalizeAnswer(userAns);
  const c = normalizeAnswer(correctAns);
  if (!u || !c) return false;
  if (type === 'multiple-choice') {
    return u.slice(0, 1) === c.slice(0, 1);
  }
  if (u === c || u.replace(/\s+/g, '') === c.replace(/\s+/g, '')) return true;

  const uNum = Number.parseFloat(u.replace(/[^0-9eE.+\-]/g, ''));
  const cNum = Number.parseFloat(c.replace(/[^0-9eE.+\-]/g, ''));
  if (Number.isFinite(uNum) && Number.isFinite(cNum)) {
    const tol = Math.max(Math.abs(cNum) * 0.03, 0.02);
    return Math.abs(uNum - cNum) <= tol;
  }
  return false;
}

export const StudyMaterialsView: React.FC<StudyMaterialsViewProps> = ({
  user,
  authUserId,
  courses,
  materials,
  onAddMaterials,
  onDeleteMaterial,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mainTab, setMainTab] = useState<'community' | 'ai'>('community');
  const [showUpload, setShowUpload] = useState(materials.length === 0);
  const [selectedCourseKey, setSelectedCourseKey] = useState<string>(
    courses[0] ? `${courses[0].code}::${courses[0].name}` : 'CUSTOM'
  );
  const [customCourseName, setCustomCourseName] = useState('');
  const [analyzeMode, setAnalyzeMode] = useState<'both' | 'summary' | 'exercises'>('both');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [pdfInspecting, setPdfInspecting] = useState(false);
  const [pdfInfo, setPdfInfo] = useState<PdfInspectionResult | null>(null);
  const [startPage, setStartPage] = useState(1);
  const [endPage, setEndPage] = useState(40);
  const [selectedChapterTitle, setSelectedChapterTitle] = useState<string>('');
  const [extraInstruction, setExtraInstruction] = useState('');

  const [analyzing, setAnalyzing] = useState(false);
  const [stageText, setStageText] = useState('');
  const [progressPct, setProgressPct] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [filterKind, setFilterKind] = useState<'all' | 'summary' | 'exercises'>('all');
  const [activeId, setActiveId] = useState<string | null>(materials[0]?.id ?? null);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  // Interactive practice state keyed by `${materialId}-${chapterIdx}-${qIdx}`
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [revealedHints, setRevealedHints] = useState<Record<string, number>>({});
  const [showSolution, setShowSolution] = useState<Record<string, boolean>>({});

  const filteredMaterials = useMemo(() => {
    if (filterKind === 'all') return materials;
    return materials.filter((m) => m.kind === filterKind);
  }, [materials, filterKind]);

  const activeMaterial = useMemo(() => {
    if (activeId) {
      const found = materials.find((m) => m.id === activeId);
      if (found) return found;
    }
    return filteredMaterials[0] || materials[0] || null;
  }, [activeId, materials, filteredMaterials]);

  const sortedCourses = useMemo(
    () =>
      [...courses].sort(
        (a, b) =>
          (a.semesterNumber ?? 99) - (b.semesterNumber ?? 99) ||
          a.code.localeCompare(b.code)
      ),
    [courses]
  );

  const handleFilesChosen = async (filesList: File[]) => {
    const picked = filesList.slice(0, 4);
    if (picked.length === 0) return;

    setSelectedFiles(picked);
    setError(null);
    setNotice(null);
    setPdfInfo(null);
    setSelectedChapterTitle('');

    // If a single PDF was picked, inspect its page count & Table of Contents instantly!
    const singlePdf =
      picked.length === 1 &&
      (picked[0].type === 'application/pdf' ||
        picked[0].name.toLowerCase().endsWith('.pdf'));

    if (singlePdf) {
      setPdfInspecting(true);
      try {
        const info = await inspectPdfDocument(picked[0]);
        setPdfInfo(info);
        if (info.pageCount <= 40) {
          setStartPage(1);
          setEndPage(info.pageCount);
        } else if (info.chapters.length > 0) {
          // Pick the first substantive chapter (skipping tiny 1-2 page cover/preface bookmarks if possible)
          const firstReal =
            info.chapters.find(
              (ch) =>
                !/^(cover|title|copyright|preface|table of contents|contents|mục lục|bìa|lời nói đầu)/i.test(
                  ch.title
                ) && ch.endPage - ch.startPage >= 2
            ) || info.chapters[0];
          const cappedEnd = Math.min(firstReal.endPage, firstReal.startPage + 49);
          setStartPage(firstReal.startPage);
          setEndPage(cappedEnd);
          setSelectedChapterTitle(firstReal.title);
        } else {
          setStartPage(1);
          setEndPage(Math.min(40, info.pageCount));
        }
      } catch {
        setPdfInfo(null);
      } finally {
        setPdfInspecting(false);
      }
    }
  };

  const handleAnalyze = async () => {
    if (selectedFiles.length === 0 || analyzing) return;
    setAnalyzing(true);
    setError(null);
    setNotice(null);
    setProgressPct(5);
    setStageText('Đang chuẩn bị tài liệu...');

    try {
      let courseCode = '';
      let courseName = customCourseName.trim() || 'Tài liệu học tập';
      if (selectedCourseKey !== 'CUSTOM') {
        const [cCode, ...rest] = selectedCourseKey.split('::');
        courseCode = cCode || '';
        courseName = rest.join('::') || cCode;
      }

      const singlePdf =
        selectedFiles.length === 1 &&
        (selectedFiles[0].type === 'application/pdf' ||
          selectedFiles[0].name.toLowerCase().endsWith('.pdf'));

      let attachments: AiAttachment[] | undefined;
      let extractedText: string | undefined;
      let pageRangeLabel: string | undefined;

      if (singlePdf && pdfInfo) {
        const safeFrom = Math.max(1, Math.min(pdfInfo.pageCount, startPage || 1));
        const safeTo = Math.max(safeFrom, Math.min(pdfInfo.pageCount, endPage || safeFrom));
        const span = safeTo - safeFrom + 1;

        pageRangeLabel = selectedChapterTitle
          ? `${selectedChapterTitle} (tr. ${safeFrom}–${safeTo})`
          : pdfInfo.pageCount > span
          ? `Trang ${safeFrom}–${safeTo}/${pdfInfo.pageCount}`
          : undefined;

        setStageText(
          `Bước 1/2: Đang đọc ${span} trang (trang ${safeFrom} → ${safeTo})...`
        );

        const extracted = await extractPdfPageRange(
          selectedFiles[0],
          safeFrom,
          safeTo,
          (done, total) => {
            const pct = Math.min(55, Math.round(10 + (done / Math.max(total, 1)) * 45));
            setProgressPct(pct);
            setStageText(`Bước 1/2: Đang đọc trang ${done}/${total} (tr. ${safeFrom}–${safeTo})...`);
          }
        );

        if (extracted.text.trim() && !extracted.isScannedPdfLikely) {
          extractedText = extracted.text;
        } else if (
          extracted.renderedPageImages &&
          extracted.renderedPageImages.length > 0
        ) {
          setStageText(
            `PDF dạng scan — đã chụp ${extracted.renderedPageImages.length} trang gửi Gemini Vision...`
          );
          attachments = extracted.renderedPageImages.map((img) => ({
            kind: 'image' as const,
            mimeType: img.mimeType,
            data: img.data,
          }));
          if (extracted.text.trim()) extractedText = extracted.text;
        } else if (selectedFiles[0].size <= 7 * 1024 * 1024) {
          attachments = [await fileToAiAttachment(selectedFiles[0])];
        } else {
          throw new Error(
            'Không trích xuất được chữ trong khoảng trang này. Hãy chọn khoảng trang hẹp hơn (5–15 trang) để hệ thống chụp ảnh gửi AI.'
          );
        }
      } else {
        const totalSize = selectedFiles.reduce((s, f) => s + f.size, 0);
        const allImagesOnly = selectedFiles.every(
          (f) =>
            f.type.startsWith('image/') ||
            /\.(png|jpe?g|webp)$/i.test(f.name)
        );

        if (allImagesOnly && totalSize <= 10 * 1024 * 1024) {
          setProgressPct(35);
          setStageText('Bước 1/2: Đang mã hóa hình ảnh gửi Gemini Vision...');
          attachments = await Promise.all(
            selectedFiles.slice(0, 4).map((f) => fileToAiAttachment(f))
          );
        } else {
          setProgressPct(25);
          setStageText('Bước 1/2: Đang trích xuất nội dung từ tài liệu...');
          const texts: string[] = [];
          for (const f of selectedFiles) {
            const res = await extractFileContent(f);
            if (res.text.trim()) texts.push(res.text);
          }
          extractedText = texts.join('\n\n');
          if (!extractedText.trim()) {
            if (totalSize <= 7 * 1024 * 1024) {
              attachments = await Promise.all(
                selectedFiles.slice(0, 4).map((f) => fileToAiAttachment(f))
              );
            } else {
              throw new Error(
                'Tài liệu không có lớp chữ và vượt quá 7MB. Hãy upload từng file PDF riêng để dùng bộ chọn trang thông minh.'
              );
            }
          }
        }
      }

      const baseFileName =
        selectedFiles.length === 1
          ? selectedFiles[0].name
          : `${selectedFiles[0].name} (+${selectedFiles.length - 1} tệp)`;

      setProgressPct(68);
      setStageText(
        analyzeMode === 'summary'
          ? 'Bước 2/2: Gemini đang tổng hợp kiến thức & công thức trọng tâm...'
          : analyzeMode === 'exercises'
          ? 'Bước 2/2: Gemini đang biên soạn bộ bài tập tự luyện theo chương...'
          : 'Bước 2/2: Gemini đang tạo tóm tắt kiến thức & bộ bài tập tự luyện...'
      );

      const res = await analyzeStudyDocumentWithGemini({
        mode: analyzeMode,
        courseCode,
        courseName,
        fileName: baseFileName,
        model: 'gemini-helium',
        attachments,
        extractedText,
        pageRangeLabel,
        extraInstruction: extraInstruction.trim() || undefined,
      });

      setProgressPct(95);

      const created: StudyMaterialItem[] = [];
      const now = Date.now();
      const displayTitle = pageRangeLabel
        ? `${res.title || baseFileName} — ${pageRangeLabel}`
        : res.title || baseFileName;

      if (res.summary && res.summary.chapters && res.summary.chapters.length > 0) {
        created.push({
          id: `sum-${now}-${Math.random().toString(36).slice(2, 6)}`,
          courseCode,
          courseName,
          title: displayTitle,
          sourceFileName: pageRangeLabel ? `${baseFileName} (${pageRangeLabel})` : baseFileName,
          kind: 'summary',
          summary: res.summary,
          createdAt: now,
        });
      }

      if (res.exercises && res.exercises.chapters && res.exercises.chapters.length > 0) {
        created.push({
          id: `ex-${now + 1}-${Math.random().toString(36).slice(2, 6)}`,
          courseCode,
          courseName,
          title: res.exercises.title || `Bài tập — ${displayTitle}`,
          sourceFileName: pageRangeLabel ? `${baseFileName} (${pageRangeLabel})` : baseFileName,
          kind: 'exercises',
          exercises: res.exercises,
          createdAt: now + 1,
        });
      }

      if (created.length === 0) {
        throw new Error('Gemini chưa trích xuất được chương/bài tập nào từ khoảng trang này.');
      }

      onAddMaterials(created);
      setActiveId(created[0].id);
      setActiveChapterIdx(0);
      setShowUpload(false);
      setNotice(
        res.distilledFallbackUsed
          ? `Đã phân tích xong (${pageRangeLabel || baseFileName}) ở chế độ tổng hợp khung kiến thức an toàn bản quyền!`
          : `Đã phân tích xong ${pageRangeLabel || baseFileName} và lưu lên Supabase.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể phân tích tài liệu lúc này.'
      );
    } finally {
      setAnalyzing(false);
      setStageText('');
      setProgressPct(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const resetChapterPractice = (materialId: string, chapterIdx: number, count: number) => {
    const keys = Array.from({ length: count }, (_, qi) => `${materialId}-${chapterIdx}-${qi}`);
    setAnswers((prev) => {
      const next = { ...prev };
      keys.forEach((k) => delete next[k]);
      return next;
    });
    setChecked((prev) => {
      const next = { ...prev };
      keys.forEach((k) => delete next[k]);
      return next;
    });
    setRevealedHints((prev) => {
      const next = { ...prev };
      keys.forEach((k) => delete next[k]);
      return next;
    });
    setShowSolution((prev) => {
      const next = { ...prev };
      keys.forEach((k) => delete next[k]);
      return next;
    });
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <header className="pb-5 border-b border-[#E6E1D6] dark:border-[#24272E] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-white">
            Tài liệu & Ôn tập
          </h1>
          <p className="text-sm text-[#666157] dark:text-neutral-400 mt-1">
            Chia sẻ & tìm kiếm tài liệu chung giữa sinh viên Bách khoa, hoặc tải giáo trình lên để Gemini AI tóm tắt & tạo bài tập.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#EFECE4]/85 dark:bg-[#17191D] border border-[#E6E1D6] dark:border-[#262930] text-xs shrink-0">
          <button
            type="button"
            onClick={() => setMainTab('community')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
              mainTab === 'community'
                ? 'bg-white dark:bg-[#222630] text-[#0B4EA2] dark:text-sky-400 shadow-xs'
                : 'text-[#666157] dark:text-neutral-400 hover:text-[#1C1B18] dark:hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Kho tài liệu chung
          </button>
          <button
            type="button"
            onClick={() => setMainTab('ai')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
              mainTab === 'ai'
                ? 'bg-white dark:bg-[#222630] text-[#0B4EA2] dark:text-sky-400 shadow-xs'
                : 'text-[#666157] dark:text-neutral-400 hover:text-[#1C1B18] dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Phân tích AI ({materials.length})
          </button>
        </div>
      </header>

      {/* TAB 1: COMMUNITY SHARED MATERIALS LIBRARY */}
      {mainTab === 'community' && (
        <CommunityMaterialsPanel
          user={user}
          authUserId={authUserId}
          courses={courses}
          onSendFileToAi={(file, courseCode, courseName) => {
            const match = courses.find(
              (c) => c.code.toUpperCase() === courseCode.toUpperCase()
            );
            if (match) {
              setSelectedCourseKey(`${match.code}::${match.name}`);
            } else if (courseName || courseCode) {
              setSelectedCourseKey('CUSTOM');
              setCustomCourseName(
                courseCode && courseName && courseName !== courseCode
                  ? `${courseCode} — ${courseName}`
                  : courseName || courseCode
              );
            }
            setMainTab('ai');
            setShowUpload(true);
            void handleFilesChosen([file]);
          }}
        />
      )}

      {/* TAB 2: PERSONAL AI ANALYZER & PRACTICE */}
      {mainTab === 'ai' && (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowUpload((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              Phân tích tài liệu mới bằng AI
            </button>
          </div>

      {/* Upload & Generate Panel */}
      {(showUpload || materials.length === 0) && (
        <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400" />
              Tải tài liệu để Gemini phân tích
            </h2>
            {materials.length > 0 && (
              <button
                type="button"
                onClick={() => setShowUpload(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                Môn học
              </label>
              <select
                value={selectedCourseKey}
                onChange={(e) => setSelectedCourseKey(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
              >
                {sortedCourses.map((c) => (
                  <option key={c.id} value={`${c.code}::${c.name}`}>
                    {c.code} — {c.name}
                  </option>
                ))}
                <option value="CUSTOM">Môn khác (tự nhập tên)</option>
              </select>
              {selectedCourseKey === 'CUSTOM' && (
                <input
                  type="text"
                  value={customCourseName}
                  onChange={(e) => setCustomCourseName(e.target.value)}
                  placeholder="Tên môn học..."
                  className="mt-2 w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                Đầu ra mong muốn
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 text-xs">
                {[
                  { id: 'both', label: 'Cả hai' },
                  { id: 'summary', label: 'Tóm tắt' },
                  { id: 'exercises', label: 'Bài tập' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setAnalyzeMode(opt.id as 'both' | 'summary' | 'exercises')
                    }
                    className={`py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                      analyzeMode === opt.id
                        ? 'bg-white dark:bg-neutral-900 text-[#0B4EA2] dark:text-sky-400 shadow-xs'
                        : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            onClick={() => !analyzing && fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              if (!analyzing) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (!analyzing && e.dataTransfer.files?.length) {
                void handleFilesChosen(Array.from(e.dataTransfer.files));
              }
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
              dragOver
                ? 'border-[#0B4EA2] bg-sky-50/70 dark:bg-sky-950/30'
                : 'border-neutral-200 dark:border-neutral-700 hover:border-[#0B4EA2]/60 hover:bg-neutral-50/70 dark:hover:bg-neutral-800/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.pptx,image/png,image/jpeg,image/webp"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleFilesChosen(Array.from(e.target.files));
                }
              }}
            />

            {selectedFiles.length > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {selectedFiles.map((f, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-xs font-medium text-[#0B4EA2] dark:text-sky-300"
                    >
                      {f.name.toLowerCase().endsWith('.pdf') ? (
                        <FileText className="w-3.5 h-3.5" />
                      ) : (
                        <FileImage className="w-3.5 h-3.5" />
                      )}
                      <span>{f.name}</span>
                      <span className="text-[11px] opacity-70 font-mono">
                        ({(f.size / (1024 * 1024)).toFixed(1)} MB
                        {pdfInfo && selectedFiles.length === 1
                          ? ` · ${pdfInfo.pageCount} trang`
                          : ''}
                        )
                      </span>
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-neutral-400">
                  Kéo thả hoặc nhấp vào đây để đổi tệp khác
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <Upload className="w-6 h-6 text-[#0B4EA2] dark:text-sky-400 mx-auto" />
                <p className="text-sm font-medium text-neutral-900 dark:text-white">
                  Kéo thả hoặc chọn giáo trình PDF (kể cả sách 1000+ trang), slide hoặc ảnh bài tập
                </p>
                <p className="text-xs text-neutral-400">
                  Hỗ trợ .pdf (tự đọc mục lục & chọn từng chương/trang), .pptx, .docx, .png, .jpg
                </p>
              </div>
            )}
          </div>

          {/* Instant PDF Smart Chapter & Page Range Picker */}
          {pdfInspecting && (
            <div className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200/80 dark:border-neutral-800 text-xs text-neutral-500 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
              Đang quét số trang và mục lục PDF...
            </div>
          )}

          {pdfInfo && !pdfInspecting && (
            <div className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60 p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-white">
                  <BookMarked className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400" />
                  <span>
                    Bộ chọn chương & khoảng trang thông minh ({pdfInfo.pageCount} trang)
                  </span>
                </div>
                <span className="text-[11px] font-mono text-neutral-500">
                  Đang chọn: {Math.max(1, endPage - startPage + 1)} trang (tr. {startPage} → {endPage})
                </span>
              </div>

              {pdfInfo.chapters.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-neutral-500">
                    Mục lục phát hiện trong PDF — bấm vào 1 chương để tự điền số trang:
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                    {pdfInfo.chapters.map((ch, idx) => {
                      const isPicked =
                        selectedChapterTitle === ch.title && startPage === ch.startPage;
                      return (
                        <button
                          key={`${ch.title}-${idx}`}
                          type="button"
                          onClick={() => {
                            setStartPage(ch.startPage);
                            setEndPage(Math.min(ch.endPage, ch.startPage + 59));
                            setSelectedChapterTitle(ch.title);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer text-left max-w-[260px] truncate ${
                            isPicked
                              ? 'bg-[#0B4EA2] border-[#0B4EA2] text-white'
                              : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-[#0B4EA2]'
                          }`}
                          title={`${ch.title} (Trang ${ch.startPage}–${ch.endPage})`}
                        >
                          {ch.title}{' '}
                          <span className="opacity-70 font-mono">
                            (tr.{ch.startPage}–{ch.endPage})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">
                    Từ trang
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={pdfInfo.pageCount}
                    value={startPage}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(pdfInfo.pageCount, Number(e.target.value) || 1));
                      setStartPage(v);
                      if (v > endPage) setEndPage(v);
                      setSelectedChapterTitle('');
                    }}
                    className="w-24 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">
                    Đến trang
                  </label>
                  <input
                    type="number"
                    min={startPage}
                    max={pdfInfo.pageCount}
                    value={endPage}
                    onChange={(e) => {
                      const v = Math.max(
                        startPage,
                        Math.min(pdfInfo.pageCount, Number(e.target.value) || startPage)
                      );
                      setEndPage(v);
                      setSelectedChapterTitle('');
                    }}
                    className="w-24 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-white"
                  />
                </div>
                {endPage < pdfInfo.pageCount && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextStart = Math.min(pdfInfo.pageCount, endPage + 1);
                      const nextEnd = Math.min(pdfInfo.pageCount, nextStart + 39);
                      setStartPage(nextStart);
                      setEndPage(nextEnd);
                      setSelectedChapterTitle('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] text-[11px] font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
                  >
                    +40 trang tiếp theo
                  </button>
                )}
                {pdfInfo.pageCount <= 80 && (startPage !== 1 || endPage !== pdfInfo.pageCount) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStartPage(1);
                      setEndPage(pdfInfo.pageCount);
                      setSelectedChapterTitle('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] text-[11px] font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
                  >
                    Chọn cả file ({pdfInfo.pageCount} trang)
                  </button>
                )}
              </div>

              {endPage - startPage + 1 > 70 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Gợi ý: Nên chọn từng chương khoảng 20–60 trang để Gemini tóm tắt sâu công thức và không bỏ sót dạng bài tập (sau đó bạn có thể bấm &quot;+40 trang tiếp theo&quot; để học chương kế tiếp mà không cần tải lại file).
                </p>
              )}
            </div>
          )}

          {/* Optional Custom Prompt for AI */}
          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
              Yêu cầu thêm cho Gemini (tùy chọn)
            </label>
            <input
              type="text"
              value={extraInstruction}
              onChange={(e) => setExtraInstruction(e.target.value)}
              placeholder="VD: Tập trung phần Tích phân bội, tạo 10 câu trắc nghiệm + 3 bài tính toán mức thi cuối kỳ HCMUT..."
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
            />
          </div>

          {analyzing && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#0B4EA2] dark:text-sky-400 font-medium">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {stageText}
                </span>
                <span className="font-mono">{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                <div
                  className="h-full bg-[#0B4EA2] dark:bg-sky-400 transition-all duration-300"
                  style={{ width: `${Math.max(8, progressPct)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-neutral-500">
              {analyzing
                ? 'Đang xử lý an toàn & tự động bỏ qua trang bản quyền...'
                : 'Hỗ trợ giáo trình lớn (1000+ trang) và tự động lưu lên Supabase.'}
            </span>
            <button
              type="button"
              disabled={selectedFiles.length === 0 || analyzing || pdfInspecting}
              onClick={() => void handleAnalyze()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-45 text-white text-xs font-medium cursor-pointer shrink-0"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang phân tích...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Phân tích bằng Gemini
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {notice && !showUpload && (
        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {notice}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {pdfInfo && selectedFiles.length === 1 && (
              <button
                type="button"
                onClick={() => setShowUpload(true)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-900 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-medium hover:bg-emerald-50 cursor-pointer"
              >
                Phân tích chương khác của file này
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Saved Materials Library + Active Reader/Practice */}
      {materials.length > 0 && (
        <div className="space-y-5">
          {/* Library Strip */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800 text-xs">
                {[
                  { id: 'all', label: `Tất cả (${materials.length})` },
                  {
                    id: 'summary',
                    label: `Tóm tắt (${materials.filter((m) => m.kind === 'summary').length})`,
                  },
                  {
                    id: 'exercises',
                    label: `Bài tập (${materials.filter((m) => m.kind === 'exercises').length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() =>
                      setFilterKind(tab.id as 'all' | 'summary' | 'exercises')
                    }
                    className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                      filterKind === tab.id
                        ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-500'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredMaterials.map((item) => {
                const isSelected = activeMaterial?.id === item.id;
                const chapterCount =
                  item.kind === 'summary'
                    ? item.summary?.chapters.length ?? 0
                    : item.exercises?.chapters.length ?? 0;

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setActiveId(item.id);
                      setActiveChapterIdx(0);
                    }}
                    className={`group rounded-xl border p-4 cursor-pointer transition-all flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'border-[#0B4EA2] bg-sky-50/40 dark:bg-sky-950/20'
                        : 'border-neutral-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-neutral-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-medium ${
                            item.kind === 'summary'
                              ? 'bg-sky-50 text-[#0B4EA2] dark:bg-sky-950/50 dark:text-sky-300'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          }`}
                        >
                          {item.kind === 'summary' ? (
                            <BookOpen className="w-3 h-3" />
                          ) : (
                            <ClipboardCheck className="w-3 h-3" />
                          )}
                          {item.kind === 'summary' ? 'Tóm tắt' : 'Bài tập'}
                        </span>
                        {item.courseCode && (
                          <span className="font-mono text-neutral-500">
                            {item.courseCode}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-neutral-400 truncate">
                        {item.courseName} · {chapterCount} chương
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteMaterial(item.id);
                      }}
                      className="p-1 text-neutral-300 dark:text-neutral-600 hover:text-rose-500 cursor-pointer shrink-0"
                      title="Xóa tài liệu này"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Active Material Content */}
          {activeMaterial && activeMaterial.kind === 'summary' && activeMaterial.summary && (
            <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-6">
              <div className="space-y-2 pb-4 border-b border-neutral-100 dark:border-neutral-800">
                <div className="text-xs font-mono text-[#0B4EA2] dark:text-sky-400">
                  {activeMaterial.courseCode
                    ? `${activeMaterial.courseCode} · `
                    : ''}
                  {activeMaterial.courseName}
                </div>
                <h2 className="text-xl font-bold text-neutral-900 dark:text-white">
                  {activeMaterial.title}
                </h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  <MathText text={activeMaterial.summary.overview} />
                </p>
              </div>

              {/* Chapter Pills */}
              <div className="flex flex-wrap gap-2">
                {activeMaterial.summary.chapters.map((ch, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveChapterIdx(idx)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      activeChapterIdx === idx
                        ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                        : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-[#0B4EA2]/60'
                    }`}
                  >
                    {ch.chapterTitle}
                  </button>
                ))}
              </div>

              {(() => {
                const ch =
                  activeMaterial.summary.chapters[activeChapterIdx] ||
                  activeMaterial.summary.chapters[0];
                if (!ch) return null;

                return (
                  <div className="space-y-6">
                    <div className="space-y-1.5">
                      <h3 className="text-base font-semibold text-neutral-900 dark:text-white">
                        {ch.chapterTitle}
                      </h3>
                      <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                        <MathText text={ch.overview} />
                      </p>
                    </div>

                    {ch.keyConcepts.length > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                          Khái niệm trọng tâm
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {ch.keyConcepts.map((kc, i) => (
                            <div
                              key={i}
                              className="rounded-xl bg-neutral-50/70 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-4 space-y-1"
                            >
                              <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                                <MathText text={kc.term} />
                              </div>
                              <div className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                                <MathText text={kc.definition} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {ch.formulas.length > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                          Bảng công thức
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {ch.formulas.map((f, i) => (
                            <div
                              key={i}
                              className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 p-4 space-y-2"
                            >
                              <div className="text-xs font-semibold text-[#0B4EA2] dark:text-sky-400">
                                {f.name}
                              </div>
                              <FormulaBlock
                                latex={f.latex}
                                className="text-neutral-900 dark:text-white"
                              />
                              <div className="text-xs text-neutral-600 dark:text-neutral-400">
                                <MathText text={f.variables} />
                              </div>
                              {f.note && (
                                <div className="text-[11px] text-neutral-400">
                                  <MathText text={f.note} />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {ch.takeaways.length > 0 && (
                        <div className="rounded-xl border border-neutral-200/70 dark:border-neutral-800 p-4 space-y-2">
                          <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                            Ý chính cần nhớ
                          </div>
                          <ul className="space-y-1.5 text-xs text-neutral-600 dark:text-neutral-400 list-disc pl-4 leading-relaxed">
                            {ch.takeaways.map((t, i) => (
                              <li key={i}>
                                <MathText text={t} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {ch.examTips.length > 0 && (
                        <div className="rounded-xl bg-sky-50/50 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/60 p-4 space-y-2">
                          <div className="text-xs font-semibold text-[#0B4EA2] dark:text-sky-300 flex items-center gap-1.5">
                            <Lightbulb className="w-3.5 h-3.5" />
                            Lưu ý làm bài & ôn thi
                          </div>
                          <ul className="space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300 list-disc pl-4 leading-relaxed">
                            {ch.examTips.map((t, i) => (
                              <li key={i}>
                                <MathText text={t} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </section>
          )}

          {/* Active Exercise Practice Runner */}
          {activeMaterial &&
            activeMaterial.kind === 'exercises' &&
            activeMaterial.exercises && (
              <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-neutral-100 dark:border-neutral-800">
                  <div>
                    <div className="text-xs font-mono text-[#0B4EA2] dark:text-sky-400">
                      {activeMaterial.courseCode
                        ? `${activeMaterial.courseCode} · `
                        : ''}
                      {activeMaterial.courseName}
                    </div>
                    <h2 className="text-xl font-bold text-neutral-900 dark:text-white mt-0.5">
                      {activeMaterial.title}
                    </h2>
                  </div>

                  {(() => {
                    const ch =
                      activeMaterial.exercises.chapters[activeChapterIdx] ||
                      activeMaterial.exercises.chapters[0];
                    if (!ch) return null;
                    const total = ch.questions.length;
                    let correctCount = 0;
                    let checkedCount = 0;
                    ch.questions.forEach((q, qi) => {
                      const qKey = `${activeMaterial.id}-${activeChapterIdx}-${qi}`;
                      if (checked[qKey]) {
                        checkedCount++;
                        if (isUserAnswerCorrect(q.type, answers[qKey] || '', q.correctAnswer)) {
                          correctCount++;
                        }
                      }
                    });
                    return (
                      <div className="flex items-center gap-2.5 text-xs">
                        <span className="px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 font-mono text-neutral-700 dark:text-neutral-200">
                          Đúng {correctCount}/{total} câu
                        </span>
                        {checkedCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              resetChapterPractice(
                                activeMaterial.id,
                                activeChapterIdx,
                                total
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Làm lại
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Chapter Tabs */}
                <div className="flex flex-wrap gap-2">
                  {activeMaterial.exercises.chapters.map((ch, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveChapterIdx(idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        activeChapterIdx === idx
                          ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                          : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-[#0B4EA2]/60'
                      }`}
                    >
                      {ch.chapterTitle} ({ch.questions.length})
                    </button>
                  ))}
                </div>

                {/* Questions List */}
                {(() => {
                  const ch =
                    activeMaterial.exercises.chapters[activeChapterIdx] ||
                    activeMaterial.exercises.chapters[0];
                  if (!ch) return null;

                  return (
                    <div className="space-y-4">
                      {ch.questions.map((q, qi) => {
                        const qKey = `${activeMaterial.id}-${activeChapterIdx}-${qi}`;
                        const userAns = answers[qKey] || '';
                        const isChecked = Boolean(checked[qKey]);
                        const isCorrect = isChecked
                          ? isUserAnswerCorrect(q.type, userAns, q.correctAnswer)
                          : false;
                        const hintCount = revealedHints[qKey] || 0;
                        const solVisible = Boolean(showSolution[qKey]);

                        return (
                          <div
                            key={qKey}
                            className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-4"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#0B4EA2] dark:text-sky-400">
                                {q.number || `Câu ${qi + 1}`}
                              </span>
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                                {q.difficulty === 'co-ban'
                                  ? 'Cơ bản'
                                  : q.difficulty === 'nang-cao'
                                  ? 'Nâng cao'
                                  : 'Trung bình'}
                              </span>
                            </div>

                            <div className="text-sm text-neutral-900 dark:text-neutral-100 leading-relaxed">
                              <MathText text={q.statement} />
                            </div>

                            {/* Multiple-Choice Options */}
                            {q.type === 'multiple-choice' && q.options && q.options.length > 0 ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {q.options.map((opt) => {
                                  const picked =
                                    userAns.toUpperCase() === opt.label.toUpperCase();
                                  const isRightOption =
                                    q.correctAnswer.trim().toUpperCase().startsWith(
                                      opt.label.toUpperCase()
                                    );
                                  let style =
                                    'border-neutral-200 dark:border-neutral-700 hover:border-[#0B4EA2]/60 text-neutral-800 dark:text-neutral-200';
                                  if (isChecked) {
                                    if (isRightOption) {
                                      style =
                                        'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200';
                                    } else if (picked && !isRightOption) {
                                      style =
                                        'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200';
                                    }
                                  } else if (picked) {
                                    style =
                                      'border-[#0B4EA2] bg-sky-50/60 dark:bg-sky-950/30 text-[#0B4EA2] dark:text-sky-300';
                                  }

                                  return (
                                    <button
                                      key={opt.label}
                                      type="button"
                                      onClick={() => {
                                        setAnswers((p) => ({ ...p, [qKey]: opt.label }));
                                        setChecked((p) => ({ ...p, [qKey]: true }));
                                      }}
                                      className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer flex items-start gap-2 ${style}`}
                                    >
                                      <span className="font-mono font-bold shrink-0">
                                        {opt.label}.
                                      </span>
                                      <MathText text={opt.text} />
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              /* Calculation / Short-Answer Input */
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={userAns}
                                  onChange={(e) => {
                                    setAnswers((p) => ({ ...p, [qKey]: e.target.value }));
                                    if (isChecked) {
                                      setChecked((p) => ({ ...p, [qKey]: false }));
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && userAns.trim()) {
                                      setChecked((p) => ({ ...p, [qKey]: true }));
                                    }
                                  }}
                                  placeholder="Nhập đáp án của bạn..."
                                  className="flex-1 min-w-[180px] max-w-xs px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-mono text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                                />
                                {q.unit && (
                                  <span className="text-xs text-neutral-400 font-mono">
                                    {q.unit}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  disabled={!userAns.trim()}
                                  onClick={() =>
                                    setChecked((p) => ({ ...p, [qKey]: true }))
                                  }
                                  className="px-3.5 py-2 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
                                >
                                  Kiểm tra
                                </button>
                              </div>
                            )}

                            {/* Instant Result Feedback */}
                            {isChecked && (
                              <div
                                className={`px-3.5 py-2 rounded-lg text-xs flex items-center gap-2 ${
                                  isCorrect
                                    ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {isCorrect ? (
                                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                                ) : (
                                  <XCircle className="w-4 h-4 shrink-0" />
                                )}
                                <span>
                                  {isCorrect ? 'Chính xác! ' : 'Chưa đúng. '}
                                  Đáp án:{' '}
                                  <strong className="font-mono">
                                    <MathText text={q.correctAnswer} />
                                    {q.unit ? ` ${q.unit}` : ''}
                                  </strong>
                                </span>
                              </div>
                            )}

                            {/* Hints & Detailed Solution Controls */}
                            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                              {q.hints.length > 0 && hintCount < q.hints.length && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedHints((p) => ({
                                      ...p,
                                      [qKey]: (p[qKey] || 0) + 1,
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                                >
                                  <HelpCircle className="w-3.5 h-3.5" />
                                  Xem gợi ý ({hintCount + 1}/{q.hints.length})
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setShowSolution((p) => ({
                                    ...p,
                                    [qKey]: !p[qKey],
                                  }))
                                }
                                className="text-[#0B4EA2] dark:text-sky-400 hover:underline font-medium cursor-pointer"
                              >
                                {solVisible ? 'Ẩn lời giải chi tiết' : 'Xem lời giải chi tiết'}
                              </button>
                            </div>

                            {hintCount > 0 && (
                              <div className="space-y-1.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 p-3 text-xs text-amber-900 dark:text-amber-200">
                                {q.hints.slice(0, hintCount).map((h, hi) => (
                                  <div key={hi}>
                                    <strong>Gợi ý {hi + 1}: </strong>
                                    <MathText text={h} />
                                  </div>
                                ))}
                              </div>
                            )}

                            {solVisible && (
                              <div className="space-y-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-950/70 border border-neutral-200/80 dark:border-neutral-800 p-4 text-xs">
                                <div className="font-semibold text-neutral-900 dark:text-white">
                                  Đáp án chuẩn:{' '}
                                  <span className="font-mono text-[#0B4EA2] dark:text-sky-400">
                                    <MathText text={q.correctAnswer} />
                                    {q.unit ? ` ${q.unit}` : ''}
                                  </span>
                                </div>
                                {q.solutionSteps.map((step, si) => (
                                  <div key={si} className="space-y-1">
                                    <div className="font-semibold text-neutral-800 dark:text-neutral-200">
                                      Bước {si + 1}: {step.title}
                                    </div>
                                    <div className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                                      <MathText text={step.content} />
                                    </div>
                                    {step.formula && (
                                      <FormulaBlock
                                        latex={step.formula}
                                        className="text-neutral-900 dark:text-white"
                                      />
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </section>
            )}
        </div>
      )}
        </div>
      )}
    </div>
  );
};
