import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  FileUp,
  LayoutTemplate,
  Loader2,
  Maximize2,
  MessageSquareText,
  Minimize2,
  Palette,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sigma,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  BtlProject,
  SlideCoverStyle,
  SlideDeck,
  SlideDeckTheme,
  SlideDecorStyle,
  SlideFontPairing,
  SlideItem,
  SlideLayoutType,
  SlideThemePresetId,
  StudentUser,
} from '../types';
import {
  createInitialSlideDeck,
  createSlideFromLayout,
  SLIDE_LAYOUT_OPTIONS,
} from '../utils/slideTemplates';
import {
  CURATED_ACCENT_SWATCHES,
  CURATED_PRIMARY_SWATCHES,
  resolveSlideTheme,
  SLIDE_THEME_PRESETS,
} from '../utils/slideThemes';
import { exportSlideDeckToPptx } from '../utils/pptxExporter';
import {
  extractFileContent,
  type ExtractedFileResult,
} from '../utils/fileExtractor';
import {
  generateSlidesDeckWithGemini,
  polishSlideWithGemini,
  type SlideAiDensity,
  type SlideAiLanguage,
  type SlideAiStyle,
  type SlideEditAction,
} from '../utils/aiClient';
import { SlideCanvas } from './SlideCanvas';

interface SlidesViewProps {
  user: StudentUser;
  btlProject: BtlProject | undefined;
  slideDeck: SlideDeck | undefined;
  onSaveSlideDeck: (next: SlideDeck) => void;
}

export const SlidesView: React.FC<SlidesViewProps> = ({
  user,
  btlProject,
  slideDeck,
  onSaveSlideDeck,
}) => {
  const deck: SlideDeck = useMemo(
    () =>
      slideDeck && slideDeck.slides && slideDeck.slides.length > 0
        ? slideDeck
        : createInitialSlideDeck(user, btlProject),
    [slideDeck, user, btlProject]
  );

  const [activeIdx, setActiveIdx] = useState(0);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [showThemePanel, setShowThemePanel] = useState(false);
  const [themeCategoryFilter, setThemeCategoryFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [exportingPptx, setExportingPptx] = useState(false);

  const activeTheme = useMemo(() => resolveSlideTheme(deck.theme), [deck.theme]);

  const filteredPresets = useMemo(
    () =>
      themeCategoryFilter === 'all'
        ? SLIDE_THEME_PRESETS
        : SLIDE_THEME_PRESETS.filter((p) => p.category === themeCategoryFilter),
    [themeCategoryFilter]
  );

  const updateTheme = (patch: Partial<SlideDeckTheme>) => {
    const base: SlideDeckTheme = {
      presetId: deck.theme?.presetId || 'hcmut-atelier',
      primaryColor: deck.theme?.primaryColor,
      accentColor: deck.theme?.accentColor,
      fontPairing: deck.theme?.fontPairing,
      decorStyle: deck.theme?.decorStyle,
      coverStyle: deck.theme?.coverStyle,
    };
    updateDeck({
      theme: {
        ...base,
        ...patch,
      },
    });
  };

  const handleSelectThemePreset = (presetId: SlideThemePresetId) => {
    const preset = SLIDE_THEME_PRESETS.find((p) => p.id === presetId);
    updateDeck({
      theme: {
        presetId,
        primaryColor: undefined,
        accentColor: undefined,
        fontPairing: preset?.defaultFontPairing,
        decorStyle: preset?.defaultDecorStyle,
        coverStyle: preset?.defaultCoverStyle,
      },
    });
  };

  const handleCycleTheme = (dir: -1 | 1) => {
    const curIdx = SLIDE_THEME_PRESETS.findIndex((p) => p.id === activeTheme.presetId);
    const nextIdx =
      (curIdx + dir + SLIDE_THEME_PRESETS.length) % SLIDE_THEME_PRESETS.length;
    handleSelectThemePreset(SLIDE_THEME_PRESETS[nextIdx].id);
  };

  const handleShuffleArtStyle = () => {
    const others = SLIDE_THEME_PRESETS.filter((p) => p.id !== activeTheme.presetId);
    const pick = others[Math.floor(Math.random() * others.length)] || SLIDE_THEME_PRESETS[0];
    handleSelectThemePreset(pick.id);
  };

  // AI Generation Panel State
  const [aiTopic, setAiTopic] = useState(deck.title);
  const [aiSubject, setAiSubject] = useState(deck.subjectName);
  const [aiSlideCount, setAiSlideCount] = useState(14);
  const [aiStyle, setAiStyle] = useState<SlideAiStyle>('academic');
  const [aiDensity, setAiDensity] = useState<SlideAiDensity>('balanced');
  const [aiLanguage, setAiLanguage] = useState<SlideAiLanguage>('vi');
  const [aiSourceOutline, setAiSourceOutline] = useState('');
  const [aiExtraNote, setAiExtraNote] = useState('');
  const [aiBusy, setAiBusy] = useState<'deck' | SlideEditAction | 'reading-pdf' | null>(null);
  const [aiStatusText, setAiStatusText] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [polishNote, setPolishNote] = useState('');
  const [undoSlideSnapshot, setUndoSlideSnapshot] = useState<{ idx: number; slide: SlideItem } | null>(null);
  const [showPresentNotes, setShowPresentNotes] = useState(false);

  // Uploaded BTL Report PDF/DOCX state
  const [uploadedReport, setUploadedReport] = useState<{
    fileName: string;
    extracted: ExtractedFileResult;
  } | null>(null);
  const [dragOverReport, setDragOverReport] = useState(false);
  const quickPdfInputRef = useRef<HTMLInputElement | null>(null);
  const panelPdfInputRef = useRef<HTMLInputElement | null>(null);

  const safeIdx = Math.min(activeIdx, Math.max(0, deck.slides.length - 1));
  const activeSlide = deck.slides[safeIdx];

  // Keyboard navigation in Fullscreen Present Mode
  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresenting(false);
      else if (e.key === 'ArrowRight' || e.key === ' ') {
        setActiveIdx((i) => Math.min(deck.slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setActiveIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting, deck.slides.length]);

  const updateDeck = (patch: Partial<SlideDeck>) => {
    onSaveSlideDeck({
      ...deck,
      ...patch,
      updatedAt: Date.now(),
    });
  };

  const updateActiveSlide = (patch: Partial<SlideItem>) => {
    if (!activeSlide) return;
    updateDeck({
      slides: deck.slides.map((s, idx) =>
        idx === safeIdx ? { ...s, ...patch } : s
      ),
    });
  };

  const handleAddSlide = (layout: SlideLayoutType) => {
    const created = createSlideFromLayout(layout, activeSlide?.chapterBadge || '1');
    const nextSlides = [
      ...deck.slides.slice(0, safeIdx + 1),
      created,
      ...deck.slides.slice(safeIdx + 1),
    ];
    updateDeck({ slides: nextSlides });
    setActiveIdx(safeIdx + 1);
    setShowAddMenu(false);
  };

  const handleDeleteSlide = (idx: number) => {
    if (deck.slides.length <= 1) return;
    const nextSlides = deck.slides.filter((_, i) => i !== idx);
    updateDeck({ slides: nextSlides });
    setActiveIdx(Math.max(0, idx - 1));
  };

  const handleDuplicateSlide = (idx: number) => {
    const target = deck.slides[idx];
    if (!target) return;
    const clone: SlideItem = {
      ...JSON.parse(JSON.stringify(target)),
      id: `sl-copy-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    const nextSlides = [
      ...deck.slides.slice(0, idx + 1),
      clone,
      ...deck.slides.slice(idx + 1),
    ];
    updateDeck({ slides: nextSlides });
    setActiveIdx(idx + 1);
  };

  const handleMoveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= deck.slides.length) return;
    const copy = [...deck.slides];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    updateDeck({ slides: copy });
    setActiveIdx(target);
  };

  const handleSyncFromBtl = () => {
    if (!btlProject) return;
    const outlineText = btlProject.sections
      .map((s) => `## ${s.title}\n${s.content.slice(0, 1200)}`)
      .join('\n\n');
    setAiTopic(btlProject.topicTitle || deck.title);
    setAiSubject(
      `${btlProject.courseName}${btlProject.courseCode ? ` (${btlProject.courseCode})` : ''}`
    );
    setAiSourceOutline(outlineText);
    updateDeck({
      title: btlProject.topicTitle || deck.title,
      subjectName: btlProject.courseName || deck.subjectName,
      classGroupLabel: `Lớp ${btlProject.classCode} – Nhóm ${btlProject.groupNumber}`,
      advisorName: btlProject.advisorName
        ? `GVHD: ${btlProject.advisorName}`
        : deck.advisorName,
      members: btlProject.members.map((m) => ({
        fullName: m.fullName,
        studentId: m.studentId,
        contributionPct: m.contributionPct,
      })),
    });
    setAiNotice('Đã đồng bộ thông tin đề tài, danh sách nhóm và dàn ý từ mục Bài tập lớn.');
  };

  const applyGeneratedDeckResult = (
    res: Awaited<ReturnType<typeof generateSlidesDeckWithGemini>>,
    sourceLabel?: string
  ) => {
    if (!res.slides || res.slides.length === 0) {
      throw new Error('Gemini chưa tạo được slide nào. Bạn thử lại nhé.');
    }

    const hydratedSlides: SlideItem[] = res.slides.map((s, idx) => ({
      ...s,
      id: `sl-ai-${Date.now()}-${idx}`,
    }));

    const meta = res.metadata;
    const nextTitle = meta?.title?.trim() || aiTopic.trim() || deck.title;
    const nextSubject = meta?.subjectName?.trim() || aiSubject.trim() || deck.subjectName;
    const nextClassGroup = meta?.classGroupLabel?.trim() || deck.classGroupLabel;
    const nextAdvisor = meta?.advisorName?.trim() || deck.advisorName;
    const nextDate = meta?.dateLabel?.trim() || deck.dateLabel;
    const nextMembers =
      meta?.members && meta.members.length > 0
        ? meta.members.map((m) => ({
            fullName: m.fullName,
            studentId: m.studentId || '',
            contributionPct:
              typeof m.contributionPct === 'number' && !Number.isNaN(m.contributionPct)
                ? m.contributionPct
                : 100,
          }))
        : deck.members;

    setAiTopic(nextTitle);
    setAiSubject(nextSubject);

    updateDeck({
      title: nextTitle,
      subjectName: nextSubject,
      classGroupLabel: nextClassGroup,
      advisorName: nextAdvisor,
      dateLabel: nextDate,
      members: nextMembers,
      slides: hydratedSlides,
    });
    setActiveIdx(0);
    setShowAiPanel(false);
    setAiNotice(
      sourceLabel
        ? `Đã đọc báo cáo "${sourceLabel}" và tạo trọn bộ ${hydratedSlides.length} slide chuẩn ĐHBK TP.HCM!`
        : `Gemini đã tạo xong trọn bộ ${hydratedSlides.length} slide chuẩn định dạng ĐHBK TP.HCM!`
    );
  };

  const runGenerateFromExtractedReport = async (
    fileName: string,
    extracted: ExtractedFileResult
  ) => {
    setAiBusy('deck');
    setAiStatusText(
      `Gemini AI đang đọc "${fileName}" (${extracted.pageCount} trang) và thiết kế ${aiSlideCount} slide chuẩn HCMUT...`
    );
    setAiError(null);
    setAiNotice(null);

    try {
      const usePdfAttachment =
        extracted.isScannedPdfLikely &&
        Boolean(extracted.base64Data) &&
        extracted.mimeType === 'application/pdf';

      const res = await generateSlidesDeckWithGemini({
        topicTitle: aiTopic.trim() || undefined,
        subjectName: aiSubject.trim() || undefined,
        slideCount: aiSlideCount,
        sourceOutline: extracted.text.trim() || aiSourceOutline.trim() || undefined,
        fileName,
        extraInstruction: aiExtraNote.trim() || undefined,
        style: aiStyle,
        density: aiDensity,
        language: aiLanguage,
        attachments: usePdfAttachment && extracted.base64Data
          ? [
              {
                kind: 'document',
                mimeType: 'application/pdf',
                data: extracted.base64Data,
              },
            ]
          : undefined,
      });

      applyGeneratedDeckResult(res, `${fileName} · ${extracted.pageCount} trang`);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Không thể tạo slide từ file báo cáo. Bạn thử lại nhé.'
      );
    } finally {
      setAiBusy(null);
      setAiStatusText(null);
    }
  };

  const handleReportFilePicked = async (
    file: File | undefined | null,
    autoGenerate: boolean
  ) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['pdf', 'docx', 'txt', 'md'].includes(ext)) {
      setAiError('Vui lòng chọn file báo cáo BTL định dạng .pdf, .docx hoặc .txt.');
      return;
    }

    setAiError(null);
    setAiNotice(null);
    setAiBusy('reading-pdf');
    setAiStatusText(`Đang đọc và trích xuất nội dung từ "${file.name}"...`);

    try {
      const extracted = await extractFileContent(file);
      if (
        extracted.charCount < 30 &&
        !(extracted.isScannedPdfLikely && extracted.base64Data)
      ) {
        throw new Error(
          'Không trích xuất được chữ từ file này (file quá lớn hoặc rỗng). Hãy thử file PDF khác dưới 18MB.'
        );
      }

      setUploadedReport({ fileName: file.name, extracted });
      if (extracted.text.trim()) {
        setAiSourceOutline(extracted.text.slice(0, 45000));
      }

      if (autoGenerate) {
        await runGenerateFromExtractedReport(file.name, extracted);
      } else {
        setAiBusy(null);
        setAiStatusText(null);
        setAiNotice(
          `Đã đọc xong "${file.name}" (${extracted.pageCount} trang · ${extracted.charCount.toLocaleString('vi-VN')} ký tự). Chọn số slide rồi bấm "Tạo trọn bộ Slide ngay" nhé!`
        );
      }
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Không thể đọc file báo cáo này.'
      );
      setAiBusy(null);
      setAiStatusText(null);
    }
  };

  const handleGenerateFullDeck = async () => {
    if (uploadedReport) {
      await runGenerateFromExtractedReport(
        uploadedReport.fileName,
        uploadedReport.extracted
      );
      return;
    }

    if (!aiTopic.trim()) {
      setAiError('Hãy nhập tên đề tài thuyết trình hoặc tải lên file PDF báo cáo BTL.');
      return;
    }
    setAiBusy('deck');
    setAiStatusText(`Gemini AI đang thiết kế ${aiSlideCount} slide chuẩn HCMUT...`);
    setAiError(null);
    setAiNotice(null);

    try {
      const res = await generateSlidesDeckWithGemini({
        topicTitle: aiTopic.trim(),
        subjectName: aiSubject.trim() || deck.subjectName,
        slideCount: aiSlideCount,
        sourceOutline: aiSourceOutline.trim() || undefined,
        extraInstruction: aiExtraNote.trim() || undefined,
        style: aiStyle,
        density: aiDensity,
        language: aiLanguage,
      });

      applyGeneratedDeckResult(res);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Không thể tạo bộ slide bằng Gemini.'
      );
    } finally {
      setAiBusy(null);
      setAiStatusText(null);
    }
  };

  const handlePolishCurrentSlide = async (editAction: SlideEditAction = 'shorten') => {
    if (!activeSlide) return;
    setAiBusy(editAction);
    setAiError(null);
    setAiNotice(null);
    try {
      const res = await polishSlideWithGemini({
        slide: activeSlide,
        editAction,
        extraInstruction: polishNote.trim() || undefined,
      });
      setUndoSlideSnapshot({
        idx: safeIdx,
        slide: JSON.parse(JSON.stringify(activeSlide)),
      });
      updateActiveSlide({
        ...res.slide,
        layout:
          editAction === 'restyle_layout' && res.slide.layout
            ? res.slide.layout
            : activeSlide.layout,
      });
      setPolishNote('');
      const noticeMap: Record<SlideEditAction, string> = {
        shorten: `Đã rút gọn & làm sắc nét Slide ${safeIdx + 1}.`,
        expand: `Đã mở rộng nội dung chuyên môn cho Slide ${safeIdx + 1}.`,
        restyle_layout: `Gemini đã chuyển Slide ${safeIdx + 1} sang bố cục trực quan hơn!`,
        add_formula: `Đã bổ sung công thức / ví dụ minh họa cho Slide ${safeIdx + 1}.`,
        write_script: `Đã viết kịch bản lời thuyết trình 45–60s cho Slide ${safeIdx + 1} (xem khung Speaker Notes bên dưới).`,
      };
      setAiNotice(noticeMap[editAction]);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Không thể chỉnh sửa slide bằng AI.');
    } finally {
      setAiBusy(null);
    }
  };

  const handleExportPptx = async () => {
    setExportingPptx(true);
    try {
      await exportSlideDeckToPptx(deck);
    } finally {
      setExportingPptx(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="pb-5 border-b border-[#E6E1D6] dark:border-[#24272E] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-white">
            Slide thuyết trình
          </h1>
          <p className="text-sm text-[#666157] dark:text-neutral-400 mt-1">
            12 phong cách nghệ thuật biên tập · 4 kiểu bìa · 5 họa tiết đồ họa, tự do phối màu & xuất PowerPoint (.pptx) đồng bộ 100%.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={quickPdfInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleReportFilePicked(f, true);
            }}
          />
          <button
            type="button"
            disabled={aiBusy === 'deck' || aiBusy === 'reading-pdf'}
            onClick={() => quickPdfInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-60 text-white text-xs font-medium cursor-pointer transition-colors"
          >
            {aiBusy === 'deck' || aiBusy === 'reading-pdf' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileUp className="w-3.5 h-3.5" />
            )}
            Up PDF BTL → Tạo Slide
          </button>
          <button
            type="button"
            onClick={() => {
              setShowThemePanel((v) => !v);
              setShowAiPanel(false);
            }}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
              showThemePanel
                ? 'border-[#0B4EA2] bg-sky-50/70 dark:bg-sky-950/30 text-[#0B4EA2] dark:text-sky-300'
                : 'border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] text-[#1C1B18] dark:text-neutral-200'
            }`}
          >
            <Palette className="w-3.5 h-3.5 text-[#C95B1E]" />
            <span>Màu & Nghệ thuật</span>
            <span className="inline-flex items-center -space-x-1">
              <span
                className="w-3 h-3 rounded-full border border-white dark:border-neutral-900"
                style={{ backgroundColor: activeTheme.primary }}
              />
              <span
                className="w-3 h-3 rounded-full border border-white dark:border-neutral-900"
                style={{ backgroundColor: activeTheme.accent }}
              />
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAiPanel((v) => !v);
              setShowThemePanel(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
              showAiPanel
                ? 'border-[#0B4EA2] bg-sky-50/70 dark:bg-sky-950/30 text-[#0B4EA2] dark:text-sky-300'
                : 'border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] text-[#1C1B18] dark:text-neutral-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
            Tùy chỉnh AI
          </button>
          <button
            type="button"
            onClick={() => setPresenting(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
            Trình chiếu
          </button>
          <button
            type="button"
            disabled={exportingPptx}
            onClick={() => void handleExportPptx()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
          >
            {exportingPptx ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
            )}
            Tải PowerPoint (.pptx)
          </button>
        </div>
      </header>

      {/* LIVE ARTISTIC THEME & COLOR STUDIO PANEL */}
      {showThemePanel && (
        <section className="studio-card rounded-2xl p-5 sm:p-6 space-y-5 animate-fade-lift">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECE7DC] dark:border-[#24272E]">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-white flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#C95B1E]" />
                Tùy biến Phong cách, Màu chủ đạo & Nghệ thuật Slide
              </h2>
              <p className="text-[11px] text-[#7A756A] mt-0.5">
                Thay đổi áp dụng tức thì cho toàn bộ {deck.slides.length} slide và đồng bộ 100% khi tải file PowerPoint (.pptx).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShuffleArtStyle}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-[11px] font-medium text-[#0B4EA2] dark:text-sky-400 hover:border-[#0B4EA2] cursor-pointer"
              >
                <Shuffle className="w-3 h-3" />
                Đổi ngẫu nhiên
              </button>
              {(deck.theme?.primaryColor || deck.theme?.accentColor) && (
                <button
                  type="button"
                  onClick={() =>
                    updateTheme({ primaryColor: undefined, accentColor: undefined })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 text-[11px] font-medium text-[#666157] hover:text-[#0B4EA2] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Đặt lại màu mẫu
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowThemePanel(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 12 Curated Artistic Theme Presets with Light/Dark Mood Filter */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-[#666157] dark:text-neutral-400">
                Chọn mẫu nghệ thuật nền tảng ({SLIDE_THEME_PRESETS.length} phong cách)
              </div>
              <div className="inline-flex p-0.5 rounded-lg bg-[#EFECE4] dark:bg-[#1D2027] text-[11px]">
                {[
                  { id: 'all', label: `Tất cả (${SLIDE_THEME_PRESETS.length})` },
                  {
                    id: 'light',
                    label: `Sáng biên tập (${SLIDE_THEME_PRESETS.filter((p) => p.category === 'light').length})`,
                  },
                  {
                    id: 'dark',
                    label: `Tối sân khấu (${SLIDE_THEME_PRESETS.filter((p) => p.category === 'dark').length})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      setThemeCategoryFilter(f.id as 'all' | 'light' | 'dark')
                    }
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                      themeCategoryFilter === f.id
                        ? 'bg-white dark:bg-[#2A2F3A] text-[#0B4EA2] dark:text-sky-400 shadow-xs'
                        : 'text-[#666157] dark:text-neutral-400'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {filteredPresets.map((preset) => {
                const isSelected = activeTheme.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectThemePreset(preset.id)}
                    className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      isSelected
                        ? 'border-[#0B4EA2] bg-sky-50/60 dark:bg-sky-950/30 ring-1 ring-[#0B4EA2]/30'
                        : 'border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2]/50'
                    }`}
                  >
                    {/* Mini 3-color artistic palette preview */}
                    <div
                      className="w-11 h-8 rounded-lg border overflow-hidden grid grid-cols-[62%_38%] shrink-0 shadow-xs"
                      style={{
                        backgroundColor: preset.bg,
                        borderColor: preset.surfaceBorder,
                      }}
                    >
                      <div className="p-1 flex flex-col justify-between">
                        <span
                          className="block w-3.5 h-1 rounded-full"
                          style={{ backgroundColor: preset.accent }}
                        />
                        <span
                          className="block w-4 h-1 rounded-full opacity-40"
                          style={{ backgroundColor: preset.text }}
                        />
                      </div>
                      <div
                        className="relative h-full"
                        style={{ backgroundColor: preset.primary }}
                      >
                        <span
                          className="absolute left-0 top-0 bottom-0 w-[2px]"
                          style={{ backgroundColor: preset.accent }}
                        />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1C1B18] dark:text-white truncate">
                        {preset.name}
                      </div>
                      <div className="text-[10px] text-[#7A756A] dark:text-neutral-400 line-clamp-1 mt-0.5">
                        {preset.tagline}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Colors + Cover Layout + Font Pairing + Decor Motif */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3.5 pt-1">
            {/* Primary Color Picker */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400">
                Màu chủ đạo (Primary)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {CURATED_PRIMARY_SWATCHES.map((hexColor) => (
                  <button
                    key={hexColor}
                    type="button"
                    onClick={() => updateTheme({ primaryColor: hexColor })}
                    className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                      activeTheme.primary.toUpperCase() === hexColor.toUpperCase()
                        ? 'scale-115 border-[#1C1B18] dark:border-white'
                        : 'border-white dark:border-neutral-800 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hexColor }}
                    title={hexColor}
                  />
                ))}
                <label
                  className="w-5 h-5 rounded-full border border-dashed border-[#8E887B] flex items-center justify-center text-[10px] font-bold text-[#666157] cursor-pointer overflow-hidden relative"
                  title="Chọn màu tùy ý"
                >
                  +
                  <input
                    type="color"
                    value={activeTheme.primary}
                    onChange={(e) => updateTheme({ primaryColor: e.target.value })}
                    className="opacity-0 absolute inset-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Accent Color Picker */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400">
                Màu điểm nhấn (Accent)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {CURATED_ACCENT_SWATCHES.map((hexColor) => (
                  <button
                    key={hexColor}
                    type="button"
                    onClick={() => updateTheme({ accentColor: hexColor })}
                    className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                      activeTheme.accent.toUpperCase() === hexColor.toUpperCase()
                        ? 'scale-115 border-[#1C1B18] dark:border-white'
                        : 'border-white dark:border-neutral-800 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hexColor }}
                    title={hexColor}
                  />
                ))}
                <label
                  className="w-5 h-5 rounded-full border border-dashed border-[#8E887B] flex items-center justify-center text-[10px] font-bold text-[#666157] cursor-pointer overflow-hidden relative"
                  title="Chọn màu điểm nhấn tùy ý"
                >
                  +
                  <input
                    type="color"
                    value={activeTheme.accent}
                    onChange={(e) => updateTheme({ accentColor: e.target.value })}
                    className="opacity-0 absolute inset-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Cover Composition Style */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400">
                Bố cục Trang bìa
              </label>
              <select
                value={activeTheme.coverStyle}
                onChange={(e) =>
                  updateTheme({ coverStyle: e.target.value as SlideCoverStyle })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-white"
              >
                <option value="split-panel">Bất đối xứng 2 cột</option>
                <option value="editorial-poster">Poster toàn trang</option>
                <option value="framed-gallery">Khung triển lãm kép</option>
                <option value="diagonal-modern">Chéo hình học Bauhaus</option>
              </select>
            </div>

            {/* Font Pairing */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400">
                Cặp kiểu chữ
              </label>
              <select
                value={activeTheme.fontPairing}
                onChange={(e) =>
                  updateTheme({ fontPairing: e.target.value as SlideFontPairing })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-white"
              >
                <option value="editorial-serif">Editorial Serif (Nghệ thuật)</option>
                <option value="modern-sans">Modern Sans (Tối giản)</option>
                <option value="technical-mono">Technical Studio (Kỹ thuật)</option>
                <option value="classic-academic">Classic Academic (Times)</option>
              </select>
            </div>

            {/* Decor Style */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400">
                Họa tiết nghệ thuật
              </label>
              <select
                value={activeTheme.decorStyle}
                onChange={(e) =>
                  updateTheme({ decorStyle: e.target.value as SlideDecorStyle })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-white"
              >
                <option value="architectural">Kiến trúc (Lưới chấm & Cung)</option>
                <option value="geometric">Hình học (Dải song sắc)</option>
                <option value="organic-waves">Sóng hữu cơ (Đường đồng mức)</option>
                <option value="grid-tech">Lưới tọa độ kỹ thuật</option>
                <option value="minimal">Tối giản (Khoảng trắng)</option>
              </select>
            </div>
          </div>
        </section>
      )}

      {aiStatusText && (
        <div className="p-3.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-900 text-xs text-[#0B4EA2] dark:text-sky-300 flex items-center gap-2.5">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span className="font-medium">{aiStatusText}</span>
        </div>
      )}

      {aiError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{aiError}</span>
        </div>
      )}
      {aiNotice && (
        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {aiNotice}
          </span>
          <button
            type="button"
            onClick={() => setAiNotice(null)}
            className="opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* AI FULL-DECK GENERATOR PANEL */}
      {showAiPanel && (
        <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400" />
              Tạo trọn bộ Slide chuẩn ĐHBK TP.HCM bằng Gemini AI
            </h2>
            <div className="flex items-center gap-2">
              {btlProject && (
                <button
                  type="button"
                  onClick={handleSyncFromBtl}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-[#0B4EA2] dark:text-sky-400 hover:bg-sky-50/50 dark:hover:bg-sky-950/30 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Lấy dữ liệu từ BTL hiện tại
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAiPanel(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Upload PDF / DOCX BTL Report Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverReport(true);
            }}
            onDragLeave={() => setDragOverReport(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverReport(false);
              const f = e.dataTransfer.files?.[0];
              void handleReportFilePicked(f, false);
            }}
            className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
              dragOverReport
                ? 'border-[#0B4EA2] bg-sky-50/70 dark:bg-sky-950/30'
                : 'border-neutral-200 dark:border-neutral-700 bg-neutral-50/60 dark:bg-neutral-950/50'
            }`}
          >
            <input
              ref={panelPdfInputRef}
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                void handleReportFilePicked(f, false);
              }}
            />

            {uploadedReport ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#0B4EA2]/10 text-[#0B4EA2] dark:text-sky-400 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                      {uploadedReport.fileName}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      {uploadedReport.extracted.pageCount} trang ·{' '}
                      {uploadedReport.extracted.isScannedPdfLikely
                        ? 'PDF scan — Gemini đọc trực tiếp bằng thị giác'
                        : `${uploadedReport.extracted.charCount.toLocaleString('vi-VN')} ký tự đã trích xuất`}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => panelPdfInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-600 dark:text-neutral-300 hover:border-[#0B4EA2] cursor-pointer"
                  >
                    Đổi file
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedReport(null);
                      setAiSourceOutline('');
                    }}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-500 cursor-pointer"
                    title="Gỡ file báo cáo"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 flex items-center justify-center text-[#0B4EA2] dark:text-sky-400 shrink-0">
                    <FileUp className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                      Tải lên file PDF báo cáo Bài tập lớn (.pdf, .docx)
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      AI tự đọc bìa, danh sách nhóm, công thức, bảng số liệu & mã nguồn để dựng trọn bộ slide chuẩn HCMUT.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => panelPdfInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 hover:border-[#0B4EA2] text-xs font-medium text-[#0B4EA2] dark:text-sky-400 cursor-pointer shrink-0"
                >
                  Chọn file PDF / DOCX
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs text-neutral-500 mb-1">
                Tên đề tài thuyết trình {uploadedReport ? '(tự lấy từ PDF nếu để trống)' : ''}
              </label>
              <input
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">
                Số slide mục tiêu
              </label>
              <select
                value={aiSlideCount}
                onChange={(e) => setAiSlideCount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
              >
                <option value={10}>10 slide (Ngắn gọn 5–7 phút)</option>
                <option value={14}>14 slide (Chuẩn BTL 10 phút)</option>
                <option value={18}>18 slide (Chi tiết 15 phút)</option>
                <option value={22}>22 slide (Đầy đủ chuyên sâu)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">
                Phong cách trình bày
              </label>
              <select
                value={aiStyle}
                onChange={(e) => setAiStyle(e.target.value as SlideAiStyle)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
              >
                <option value="academic">Học thuật chuẩn ĐHBK</option>
                <option value="minimal">Tối giản hiện đại (ít chữ, dễ nói)</option>
                <option value="technical">Kỹ thuật / Lưu đồ & Code</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">
                Mật độ chữ trên slide
              </label>
              <select
                value={aiDensity}
                onChange={(e) => setAiDensity(e.target.value as SlideAiDensity)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
              >
                <option value="concise">Siêu gọn (2–3 ý ngắn/thẻ)</option>
                <option value="balanced">Cân bằng (Chuẩn thuyết trình)</option>
                <option value="detailed">Chi tiết (Dễ tự đọc hiểu)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">
                Ngôn ngữ slide
              </label>
              <select
                value={aiLanguage}
                onChange={(e) => setAiLanguage(e.target.value as SlideAiLanguage)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
              >
                <option value="vi">Tiếng Việt</option>
                <option value="bilingual">Song ngữ Việt – Anh (thuật ngữ)</option>
                <option value="en">Tiếng Anh (Chương trình Tiên tiến / CC)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Môn học</label>
              <input
                type="text"
                value={aiSubject}
                onChange={(e) => setAiSubject(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Lớp – Nhóm</label>
              <input
                type="text"
                value={deck.classGroupLabel}
                onChange={(e) => updateDeck({ classGroupLabel: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">GVHD</label>
              <input
                type="text"
                value={deck.advisorName}
                onChange={(e) => updateDeck({ advisorName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">
                Yêu cầu thêm cho AI (tùy chọn)
              </label>
              <input
                type="text"
                value={aiExtraNote}
                onChange={(e) => setAiExtraNote(e.target.value)}
                placeholder="VD: Tập trung phần mô phỏng MATLAB, giữ lại bảng số liệu Chương 3..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">
                Dàn ý / Nội dung báo cáo nguồn {uploadedReport ? '(đã tự điền từ file)' : '(tùy chọn)'}
              </label>
              <textarea
                rows={2}
                value={aiSourceOutline}
                onChange={(e) => setAiSourceOutline(e.target.value)}
                placeholder="Dán tóm tắt báo cáo hoặc tải file PDF ở trên..."
                className="w-full p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={aiBusy === 'deck' || aiBusy === 'reading-pdf'}
              onClick={() => void handleGenerateFullDeck()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
            >
              {aiBusy === 'deck' || aiBusy === 'reading-pdf' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {aiBusy === 'reading-pdf'
                    ? 'Đang đọc file báo cáo...'
                    : `Gemini đang thiết kế ${aiSlideCount} slide...`}
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  {uploadedReport
                    ? `Tạo ${aiSlideCount} Slide từ "${uploadedReport.fileName}"`
                    : 'Tạo trọn bộ Slide ngay'}
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* MAIN 2-COLUMN SLIDE STUDIO */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-5 items-start">
        {/* Left Slide Thumbnail Rail */}
        <aside className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-3 space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
              Slide ({deck.slides.length})
            </span>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAddMenu((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0B4EA2] dark:text-sky-400 hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Thêm slide
              </button>

              {showAddMenu && (
                <div className="absolute right-0 top-6 z-30 w-60 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-lg p-1.5 max-h-72 overflow-y-auto">
                  {SLIDE_LAYOUT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleAddSlide(opt.id)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                        {opt.label}
                      </div>
                      <div className="text-[10px] text-neutral-400">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2 max-h-[640px] overflow-y-auto pr-0.5">
            {deck.slides.map((s, idx) => {
              const isSelected = idx === safeIdx;
              return (
                <div
                  key={s.id}
                  onClick={() => setActiveIdx(idx)}
                  className={`group rounded-xl border p-1.5 cursor-pointer transition-all space-y-1 ${
                    isSelected
                      ? 'border-[#0B4EA2] bg-sky-50/50 dark:bg-sky-950/20'
                      : 'border-neutral-200/70 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <div className="rounded-lg overflow-hidden border border-neutral-200/80 dark:border-neutral-800 pointer-events-none">
                    <SlideCanvas
                      deck={deck}
                      slide={s}
                      pageNumber={idx + 1}
                      compact
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1 px-0.5">
                    <span className="text-[10.5px] font-medium text-neutral-600 dark:text-neutral-300 truncate">
                      {idx + 1}. {s.title}
                    </span>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateSlide(idx);
                        }}
                        className="p-0.5 text-neutral-400 hover:text-[#0B4EA2] dark:hover:text-sky-400 cursor-pointer"
                        title="Nhân bản slide"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveSlide(idx, -1);
                        }}
                        className="p-0.5 text-neutral-400 hover:text-neutral-800 dark:hover:text-white cursor-pointer"
                        title="Lên"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveSlide(idx, 1);
                        }}
                        className="p-0.5 text-neutral-400 hover:text-neutral-800 dark:hover:text-white cursor-pointer"
                        title="Xuống"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      {deck.slides.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteSlide(idx);
                          }}
                          className="p-0.5 text-neutral-400 hover:text-rose-500 cursor-pointer"
                          title="Xóa"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Live 16:9 Preview + Direct Slide Editor */}
        {activeSlide && (
          <div className="space-y-4 min-w-0">
            {/* Quick Live Theme Cycle Strip above Canvas */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 text-xs text-[#666157] dark:text-neutral-400">
                <span className="inline-flex items-center -space-x-1">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white dark:border-neutral-900"
                    style={{ backgroundColor: activeTheme.primary }}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white dark:border-neutral-900"
                    style={{ backgroundColor: activeTheme.accent }}
                  />
                </span>
                <span className="font-semibold text-[#1C1B18] dark:text-white">
                  {activeTheme.name}
                </span>
                <span className="hidden sm:inline text-[11px] opacity-75">
                  · {activeTheme.tagline}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleCycleTheme(-1)}
                  className="p-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] text-[#524E46] dark:text-neutral-300 cursor-pointer"
                  title="Phong cách trước"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleCycleTheme(1)}
                  className="p-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] text-[#524E46] dark:text-neutral-300 cursor-pointer"
                  title="Phong cách tiếp theo"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleShuffleArtStyle}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#C95B1E] text-[11px] font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  title="Thử nhanh 1 phong cách nghệ thuật khác"
                >
                  <Shuffle className="w-3 h-3 text-[#C95B1E]" />
                  Đổi style
                </button>
              </div>
            </div>

            {/* Live 16:9 Artistic Canvas */}
            <div className="rounded-2xl overflow-hidden border border-[#E6E1D6] dark:border-neutral-800 shadow-md bg-white">
              <SlideCanvas
                deck={deck}
                slide={activeSlide}
                pageNumber={safeIdx + 1}
              />
            </div>

            {/* Slide Inspector & Student-Customizable AI Studio */}
            <section className="studio-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECE7DC] dark:border-[#24272E]">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-[#1C1B18] dark:text-white">
                    Chỉnh sửa Slide {safeIdx + 1}
                  </span>
                  <select
                    value={activeSlide.layout}
                    onChange={(e) =>
                      updateActiveSlide({
                        layout: e.target.value as SlideLayoutType,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-800 dark:text-neutral-200"
                  >
                    {SLIDE_LAYOUT_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                {undoSlideSnapshot && undoSlideSnapshot.idx === safeIdx && (
                  <button
                    type="button"
                    onClick={() => {
                      updateActiveSlide(undoSlideSnapshot.slide);
                      setUndoSlideSnapshot(null);
                      setAiNotice(`Đã hoàn tác Slide ${safeIdx + 1} về trước khi AI sửa.`);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-[#C95B1E] hover:bg-orange-50 dark:hover:bg-orange-950/30 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Hoàn tác AI
                  </button>
                )}
              </div>

              {/* Per-Slide AI Precision Studio */}
              <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#13151A] border border-[#E6E1D6] dark:border-[#262930] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handlePolishCurrentSlide('shorten')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                  >
                    {aiBusy === 'shorten' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Minimize2 className="w-3.5 h-3.5" />
                    )}
                    Rút gọn slide
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handlePolishCurrentSlide('expand')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  >
                    {aiBusy === 'expand' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                    )}
                    Làm chi tiết hơn
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handlePolishCurrentSlide('restyle_layout')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#C95B1E] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  >
                    {aiBusy === 'restyle_layout' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C95B1E]" />
                    ) : (
                      <LayoutTemplate className="w-3.5 h-3.5 text-[#C95B1E]" />
                    )}
                    AI đổi bố cục đẹp hơn
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handlePolishCurrentSlide('add_formula')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  >
                    {aiBusy === 'add_formula' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                    ) : (
                      <Sigma className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                    )}
                    Thêm công thức / ví dụ
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handlePolishCurrentSlide('write_script')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  >
                    {aiBusy === 'write_script' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                    ) : (
                      <MessageSquareText className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                    )}
                    Viết lời thuyết trình
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={polishNote}
                    onChange={(e) => setPolishNote(e.target.value)}
                    placeholder="Yêu cầu riêng cho AI sửa slide này (VD: chuyển sang tiếng Anh, thêm so sánh sai số %, đổi giọng thuyết trình thân thiện...)"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                  />
                  <button
                    type="button"
                    disabled={Boolean(aiBusy) || !polishNote.trim()}
                    onClick={() => void handlePolishCurrentSlide('shorten')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1C1B18] dark:bg-white text-white dark:text-[#1C1B18] disabled:opacity-40 text-xs font-medium cursor-pointer shrink-0"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Áp dụng lệnh
                  </button>
                </div>
              </div>

              {/* Common Header Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-neutral-500 mb-1">
                    Tiêu đề slide
                  </label>
                  <input
                    type="text"
                    value={activeSlide.title}
                    onChange={(e) => updateActiveSlide({ title: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    Nhãn mục (góc trên)
                  </label>
                  <input
                    type="text"
                    value={activeSlide.sectionLabel || ''}
                    onChange={(e) =>
                      updateActiveSlide({ sectionLabel: e.target.value })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    Số chương (vòng cam)
                  </label>
                  <input
                    type="text"
                    value={activeSlide.chapterBadge || ''}
                    onChange={(e) =>
                      updateActiveSlide({ chapterBadge: e.target.value })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-mono text-neutral-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Subtitle / Formula / Callout */}
              {(activeSlide.layout === 'cover' ||
                activeSlide.layout === 'section-divider' ||
                activeSlide.layout === 'thank-you') && (
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    Phụ đề / Môn học
                  </label>
                  <input
                    type="text"
                    value={activeSlide.subtitle || ''}
                    onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
                  />
                </div>
              )}

              {(activeSlide.layout === 'formula-bullets' ||
                activeSlide.layout === 'steps-flow') && (
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    Công thức LaTeX trung tâm
                  </label>
                  <input
                    type="text"
                    value={activeSlide.formula || ''}
                    onChange={(e) => updateActiveSlide({ formula: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-mono text-neutral-900 dark:text-white"
                  />
                </div>
              )}

              {(activeSlide.layout === 'agenda' ||
                activeSlide.layout === 'formula-bullets') && (
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    Các ý chính (mỗi dòng 1 ý)
                  </label>
                  <textarea
                    rows={4}
                    value={(activeSlide.bullets || []).join('\n')}
                    onChange={(e) =>
                      updateActiveSlide({
                        bullets: e.target.value.split('\n'),
                      })
                    }
                    className="w-full p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
                  />
                </div>
              )}

              {/* Cards Editor (two-cards, three-cards, steps-flow, code-split) */}
              {(activeSlide.layout === 'two-cards' ||
                activeSlide.layout === 'three-cards' ||
                activeSlide.layout === 'steps-flow' ||
                activeSlide.layout === 'code-split') && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(activeSlide.cards || []).map((card, ci) => (
                    <div
                      key={ci}
                      className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={card.heading}
                          onChange={(e) => {
                            const nextCards = (activeSlide.cards || []).map((c, idx) =>
                              idx === ci ? { ...c, heading: e.target.value } : c
                            );
                            updateActiveSlide({ cards: nextCards });
                          }}
                          className="flex-1 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-semibold text-[#E66B22]"
                        />
                        {(activeSlide.layout === 'three-cards' ||
                          activeSlide.layout === 'steps-flow') && (
                          <label className="inline-flex items-center gap-1 text-[11px] text-neutral-500 cursor-pointer shrink-0">
                            <input
                              type="checkbox"
                              checked={Boolean(card.highlight)}
                              onChange={(e) => {
                                const nextCards = (activeSlide.cards || []).map(
                                  (c, idx) =>
                                    idx === ci
                                      ? { ...c, highlight: e.target.checked }
                                      : c
                                );
                                updateActiveSlide({ cards: nextCards });
                              }}
                              className="accent-[#0B4EA2]"
                            />
                            Navy
                          </label>
                        )}
                      </div>
                      <textarea
                        rows={4}
                        value={(card.bullets || []).join('\n')}
                        onChange={(e) => {
                          const nextCards = (activeSlide.cards || []).map((c, idx) =>
                            idx === ci
                              ? { ...c, bullets: e.target.value.split('\n') }
                              : c
                          );
                          updateActiveSlide({ cards: nextCards });
                        }}
                        className={`w-full p-2 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white ${
                          activeSlide.layout === 'code-split' ? 'font-mono' : ''
                        }`}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Team Members Inline Editor when on 'team' layout */}
              {activeSlide.layout === 'team' && (
                <div className="space-y-2 rounded-xl border border-[#E6E1D6] dark:border-neutral-800 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1C1B18] dark:text-white">
                      Danh sách thành viên hiển thị trên slide ({deck.members.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateDeck({
                          members: [
                            ...deck.members,
                            {
                              fullName: `Thành viên ${deck.members.length + 1}`,
                              studentId: '',
                              contributionPct: 100,
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0B4EA2] dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Thêm thành viên
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {deck.members.map((m, mi) => (
                      <div key={mi} className="grid grid-cols-[1fr_105px_70px_28px] gap-2 items-center">
                        <input
                          type="text"
                          value={m.fullName}
                          onChange={(e) =>
                            updateDeck({
                              members: deck.members.map((x, idx) =>
                                idx === mi ? { ...x, fullName: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Họ và tên"
                          className="px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={m.studentId}
                          onChange={(e) =>
                            updateDeck({
                              members: deck.members.map((x, idx) =>
                                idx === mi ? { ...x, studentId: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="MSSV"
                          className="px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-mono text-neutral-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={m.contributionPct}
                          onChange={(e) =>
                            updateDeck({
                              members: deck.members.map((x, idx) =>
                                idx === mi
                                  ? { ...x, contributionPct: Number(e.target.value) || 0 }
                                  : x
                              ),
                            })
                          }
                          className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-mono text-center text-neutral-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={deck.members.length <= 1}
                          onClick={() =>
                            updateDeck({
                              members: deck.members.filter((_, idx) => idx !== mi),
                            })
                          }
                          className="p-1 text-neutral-400 hover:text-rose-500 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Table Editor */}
              {activeSlide.layout === 'table' && (
                <div className="space-y-2 text-xs">
                  <label className="block text-neutral-500">
                    Tiêu đề cột (ngăn cách bằng dấu `|`)
                  </label>
                  <input
                    type="text"
                    value={(activeSlide.tableHeaders || []).join(' | ')}
                    onChange={(e) =>
                      updateActiveSlide({
                        tableHeaders: e.target.value.split('|').map((x) => x.trim()),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-mono text-neutral-900 dark:text-white"
                  />
                  <label className="block text-neutral-500 pt-1">
                    Các hàng dữ liệu (mỗi dòng 1 hàng, các ô ngăn cách bằng `|`)
                  </label>
                  <textarea
                    rows={4}
                    value={(activeSlide.tableRows || [])
                      .map((r) => r.join(' | '))
                      .join('\n')}
                    onChange={(e) =>
                      updateActiveSlide({
                        tableRows: e.target.value
                          .split('\n')
                          .filter((ln) => ln.trim())
                          .map((ln) => ln.split('|').map((x) => x.trim())),
                      })
                    }
                    className="w-full p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-mono text-neutral-900 dark:text-white"
                  />
                </div>
              )}

              {(activeSlide.layout === 'three-cards' ||
                activeSlide.layout === 'table') && (
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    Thanh kết luận nền Navy dưới cùng (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={activeSlide.callout || ''}
                    onChange={(e) => updateActiveSlide({ callout: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
                  />
                </div>
              )}

              {/* Speaker Notes */}
              <div>
                <label className="block text-xs text-neutral-500 mb-1">
                  Gợi ý lời thuyết trình (Speaker Notes — xuất kèm file .pptx)
                </label>
                <textarea
                  rows={2}
                  value={activeSlide.speakerNotes || ''}
                  onChange={(e) =>
                    updateActiveSlide({ speakerNotes: e.target.value })
                  }
                  className="w-full p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50/60 dark:bg-neutral-950 text-xs text-neutral-700 dark:text-neutral-300"
                />
              </div>
            </section>
          </div>
        )}
      </div>

      {/* FULLSCREEN PRESENTATION OVERLAY WITH PRESENTER NOTES */}
      {presenting && activeSlide && (
        <div className="fixed inset-0 z-50 bg-[#0B0D12] flex flex-col items-center justify-center p-4 sm:p-8 gap-3">
          <div className="w-full max-w-6xl rounded-xl overflow-hidden shadow-2xl">
            <SlideCanvas
              deck={deck}
              slide={activeSlide}
              pageNumber={safeIdx + 1}
            />
          </div>

          {showPresentNotes && (
            <div className="w-full max-w-4xl rounded-xl bg-white/10 backdrop-blur-md border border-white/15 px-4 py-3 text-xs text-slate-100 leading-relaxed max-h-28 overflow-y-auto">
              <span className="font-semibold text-amber-300 mr-2">Lời thuyết trình:</span>
              {activeSlide.speakerNotes?.trim()
                ? activeSlide.speakerNotes
                : '(Chưa có lời thuyết trình cho slide này — bấm "Viết lời thuyết trình" ở trình chỉnh sửa để AI gợi ý.)'}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 text-white text-xs">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono">
              {safeIdx + 1} / {deck.slides.length}
            </span>
            <button
              type="button"
              disabled={safeIdx >= deck.slides.length - 1}
              onClick={() =>
                setActiveIdx((i) => Math.min(deck.slides.length - 1, i + 1))
              }
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowPresentNotes((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                showPresentNotes
                  ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              {showPresentNotes ? 'Ẩn lời thuyết trình' : 'Hiện lời thuyết trình'}
            </button>
            <button
              type="button"
              onClick={() => setPresenting(false)}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              Thoát (Esc)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
