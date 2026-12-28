import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  ListChecks,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { StudentUser, ThesisProject, ThesisSection } from '../types';
import type { EffectiveMajorContext } from '../data/hcmutCurriculum';
import {
  createInitialThesisProject,
  HCMUT_FORMAT_SPECS,
  HCMUT_THESIS_CHECKLIST,
  OFFICIAL_THESIS_LINKS,
  THESIS_SAMPLE_SNIPPETS,
} from '../utils/thesisTemplates';
import { exportThesisToDocx, exportThesisToLatex } from '../utils/thesisExporter';
import {
  runThesisOutlineWithGemini,
  runThesisReviewWithGemini,
  runThesisTextAssistWithGemini,
} from '../utils/aiClient';

interface ThesisViewProps {
  user: StudentUser;
  majorContext: EffectiveMajorContext;
  thesis: ThesisProject | undefined;
  onSaveThesis: (next: ThesisProject) => void;
}

type ThesisSubTab = 'editor' | 'templates' | 'review';

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export const ThesisView: React.FC<ThesisViewProps> = ({
  user,
  majorContext,
  thesis,
  onSaveThesis,
}) => {
  const project: ThesisProject = useMemo(
    () =>
      thesis && thesis.sections && thesis.sections.length > 0
        ? thesis
        : createInitialThesisProject(user, majorContext.majorName),
    [thesis, user, majorContext.majorName]
  );

  const [subTab, setSubTab] = useState<ThesisSubTab>('editor');
  const [activeSectionId, setActiveSectionId] = useState<string>(
    project.sections[3]?.id || project.sections[0]?.id || 'chuong-1'
  );
  const [aiPromptNote, setAiPromptNote] = useState('');
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeSection = useMemo(
    () =>
      project.sections.find((s) => s.id === activeSectionId) ||
      project.sections[0],
    [project.sections, activeSectionId]
  );

  const totalWords = useMemo(
    () => project.sections.reduce((sum, s) => sum + countWords(s.content), 0),
    [project.sections]
  );

  const checkedCount = useMemo(
    () =>
      HCMUT_THESIS_CHECKLIST.filter((c) => Boolean(project.checklist?.[c.id]))
        .length,
    [project.checklist]
  );

  const updateProject = (patch: Partial<ThesisProject>) => {
    onSaveThesis({
      ...project,
      ...patch,
      updatedAt: Date.now(),
    });
  };

  const updateSectionContent = (sectionId: string, content: string) => {
    updateProject({
      sections: project.sections.map((s) =>
        s.id === sectionId ? { ...s, content } : s
      ),
    });
  };

  const updateSectionTitle = (sectionId: string, title: string) => {
    updateProject({
      sections: project.sections.map((s) =>
        s.id === sectionId ? { ...s, title } : s
      ),
    });
  };

  const handleAddSection = () => {
    const chapterNum =
      project.sections.filter((s) => s.kind === 'chapter').length + 1;
    const newSec: ThesisSection = {
      id: `sec-${Date.now()}`,
      title: `Chương ${chapterNum}: Mục mới`,
      kind: 'chapter',
      content: '',
    };
    const refIdx = project.sections.findIndex((s) => s.kind === 'references');
    const nextSections =
      refIdx >= 0
        ? [
            ...project.sections.slice(0, refIdx),
            newSec,
            ...project.sections.slice(refIdx),
          ]
        : [...project.sections, newSec];

    updateProject({ sections: nextSections });
    setActiveSectionId(newSec.id);
  };

  const handleDeleteSection = (sectionId: string) => {
    if (project.sections.length <= 1) return;
    const nextSections = project.sections.filter((s) => s.id !== sectionId);
    updateProject({ sections: nextSections });
    if (activeSectionId === sectionId) {
      setActiveSectionId(nextSections[0].id);
    }
  };

  const handleToggleChecklist = (id: string) => {
    updateProject({
      checklist: {
        ...(project.checklist || {}),
        [id]: !project.checklist?.[id],
      },
    });
  };

  // Export .docx (genuine HCMUT Word format)
  const handleDownloadDocx = async () => {
    setExportingDocx(true);
    try {
      const blob = await exportThesisToDocx(
        project,
        user,
        majorContext.majorName
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `LuanVan_HCMUT_${user.studentId}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExportingDocx(false);
    }
  };

  // Export .tex (Overleaf-ready HCMUT LaTeX)
  const handleDownloadLatex = () => {
    const tex = exportThesisToLatex(project, user, majorContext.majorName);
    const blob = new Blob([tex], { type: 'application/x-tex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LuanVan_HCMUT_${user.studentId}.tex`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // AI Action 1: Generate Full Chapter Outline
  const handleAiOutline = async () => {
    if (!project.titleVi.trim()) {
      setAiError('Hãy nhập Tên đề tài (Tiếng Việt) trước khi để Gemini lập dàn ý.');
      return;
    }
    setAiBusy('outline');
    setAiError(null);
    setAiNotice(null);
    try {
      const res = await runThesisOutlineWithGemini({
        titleVi: project.titleVi,
        titleEn: project.titleEn,
        facultyName: majorContext.facultyName,
        majorName: majorContext.majorName,
        extraInstruction: aiPromptNote.trim() || undefined,
      });

      const generatedMap = new Map(
        (res.result.sections || []).map((s) => [s.id.toLowerCase(), s])
      );

      const mergedSections = project.sections.map((sec) => {
        const match =
          generatedMap.get(sec.id.toLowerCase()) ||
          (res.result.sections || []).find((g) =>
            g.title.toLowerCase().includes(sec.title.split(':')[0].toLowerCase())
          );
        if (match && match.content?.trim()) {
          return {
            ...sec,
            title: match.title || sec.title,
            content: match.content.trim(),
          };
        }
        return sec;
      });

      updateProject({
        titleEn:
          !project.titleEn.trim() && res.result.suggestedTitleEn
            ? res.result.suggestedTitleEn
            : project.titleEn,
        sections: mergedSections,
      });
      setAiNotice('Gemini đã lập xong dàn ý chi tiết theo đúng đề tài và ngành học của bạn.');
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Không thể lập dàn ý bằng Gemini.'
      );
    } finally {
      setAiBusy(null);
    }
  };

  // AI Action 2/3/4: Draft / Polish / IEEE References for Active Section
  const handleAiSectionTask = async (
    task: 'draft_section' | 'polish_section' | 'references'
  ) => {
    if (!activeSection) return;
    if (!project.titleVi.trim() && task !== 'polish_section') {
      setAiError('Hãy nhập Tên đề tài (Tiếng Việt) trước khi nhờ Gemini viết nháp.');
      return;
    }
    if (task === 'polish_section' && !activeSection.content.trim()) {
      setAiError('Mục hiện tại đang trống, hãy viết vài ý trước khi chuẩn hóa văn phong.');
      return;
    }

    setAiBusy(task);
    setAiError(null);
    setAiNotice(null);

    try {
      const res = await runThesisTextAssistWithGemini({
        task,
        titleVi: project.titleVi || 'Luận văn tốt nghiệp ĐHBK TP.HCM',
        titleEn: project.titleEn,
        facultyName: majorContext.facultyName,
        majorName: majorContext.majorName,
        sectionTitle: activeSection.title,
        currentContent: activeSection.content,
        extraInstruction: aiPromptNote.trim() || undefined,
      });

      const cleanText = (res.text || '').trim();
      if (!cleanText) throw new Error('Gemini chưa trả về nội dung.');

      if (task === 'references') {
        const refSec =
          project.sections.find((s) => s.kind === 'references') || activeSection;
        updateSectionContent(refSec.id, cleanText);
        setActiveSectionId(refSec.id);
        setAiNotice('Đã cập nhật gợi ý Tài liệu tham khảo chuẩn IEEE.');
      } else {
        updateSectionContent(activeSection.id, cleanText);
        setAiNotice(
          task === 'polish_section'
            ? `Đã chuẩn hóa văn phong học thuật cho "${activeSection.title}".`
            : `Gemini đã viết nháp xong cho "${activeSection.title}".`
        );
      }
      setAiPromptNote('');
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Không thể xử lý yêu cầu AI.'
      );
    } finally {
      setAiBusy(null);
    }
  };

  // AI Action 5: Committee Reviewer Simulation
  const handleAiReview = async () => {
    setAiBusy('review');
    setAiError(null);
    setAiNotice(null);
    try {
      const allSectionsSummary = project.sections
        .map((s) => `=== ${s.title} ===\n${s.content}`)
        .join('\n\n');

      const res = await runThesisReviewWithGemini({
        titleVi: project.titleVi || 'Luận văn tốt nghiệp',
        facultyName: majorContext.facultyName,
        majorName: majorContext.majorName,
        allSectionsSummary,
      });

      updateProject({
        aiReview: {
          ...res.review,
          reviewedAt: Date.now(),
        },
      });
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Không thể chấm nhận xét phản biện.'
      );
    } finally {
      setAiBusy(null);
    }
  };

  const applySnippetToSection = (targetSectionId: string, content: string) => {
    const exists = project.sections.some((s) => s.id === targetSectionId);
    const destId = exists ? targetSectionId : project.sections[0].id;
    updateSectionContent(destId, content);
    setActiveSectionId(destId);
    setSubTab('editor');
    setAiNotice('Đã nạp mẫu tham khảo vào mục tương ứng trong bản thảo.');
  };

  const copySnippet = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="pb-5 border-b border-neutral-200/80 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900 dark:text-white">
            Luận văn tốt nghiệp
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Mẫu chuẩn ĐHBK TP.HCM, soạn thảo cùng Gemini AI và xuất trực tiếp ra Word (.docx) hoặc LaTeX (.tex).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exportingDocx}
            onClick={() => void handleDownloadDocx()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium cursor-pointer transition-colors"
          >
            {exportingDocx ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Tải Word (.docx) chuẩn BK
          </button>
          <button
            type="button"
            onClick={handleDownloadLatex}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] text-xs font-medium text-neutral-700 dark:text-neutral-200 cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
            Tải LaTeX (.tex)
          </button>
        </div>
      </header>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800 text-xs">
          {[
            { id: 'editor', label: 'Soạn thảo & AI hỗ trợ', icon: Sparkles },
            { id: 'templates', label: 'Mẫu chuẩn & Quy định ĐHBK', icon: BookOpen },
            {
              id: 'review',
              label: `Phản biện AI & Checklist (${checkedCount}/${HCMUT_THESIS_CHECKLIST.length})`,
              icon: ShieldCheck,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as ThesisSubTab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-white dark:bg-neutral-800 text-[#0B4EA2] dark:text-sky-400 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <span className="text-xs font-mono text-neutral-400">
          {project.sections.length} mục · {totalWords.toLocaleString('vi-VN')} từ
        </span>
      </div>

      {/* Global AI Notices */}
      {aiError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{aiError}</span>
        </div>
      )}
      {aiNotice && (
        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{aiNotice}</span>
        </div>
      )}

      {/* TAB 1: EDITOR & AI ASSISTANT */}
      {subTab === 'editor' && (
        <div className="space-y-5">
          {/* Thesis Metadata Card */}
          <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">
                  Tên đề tài (Tiếng Việt)
                </label>
                <input
                  type="text"
                  value={project.titleVi}
                  onChange={(e) => updateProject({ titleVi: e.target.value })}
                  placeholder="VD: Thiết kế hệ thống giám sát năng lượng thông minh dùng ESP32..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">
                  Tên đề tài (Tiếng Anh — tùy chọn)
                </label>
                <input
                  type="text"
                  value={project.titleEn}
                  onChange={(e) => updateProject({ titleEn: e.target.value })}
                  placeholder="English thesis title..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">
                  Giảng viên hướng dẫn (GVHD)
                </label>
                <input
                  type="text"
                  value={project.advisorName}
                  onChange={(e) => updateProject({ advisorName: e.target.value })}
                  placeholder="VD: TS. Nguyễn Văn A"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">
                  Học kỳ / Năm học bảo vệ
                </label>
                <input
                  type="text"
                  value={project.semesterLabel}
                  onChange={(e) => updateProject({ semesterLabel: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>
            </div>
          </section>

          {/* 2-Column Outline + Editor */}
          <div className="grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-5 items-start">
            {/* Left Outline List */}
            <aside className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-3 space-y-1.5">
              <div className="px-2 py-1 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                  Mục lục luận văn
                </span>
                <button
                  type="button"
                  onClick={handleAddSection}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0B4EA2] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Thêm chương
                </button>
              </div>

              <div className="space-y-0.5">
                {project.sections.map((sec) => {
                  const isActive = activeSection?.id === sec.id;
                  const words = countWords(sec.content);
                  return (
                    <div
                      key={sec.id}
                      onClick={() => setActiveSectionId(sec.id)}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-sky-50/80 dark:bg-sky-950/40 text-[#0B4EA2] dark:text-sky-300 font-semibold'
                          : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                      }`}
                    >
                      <span className="truncate">{sec.title}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] font-mono opacity-65">
                          {words}
                        </span>
                        {project.sections.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSection(sec.id);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-neutral-400 hover:text-rose-500 cursor-pointer"
                            title="Xóa mục này"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* Right Active Section Editor + Gemini AI Bar */}
            {activeSection && (
              <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-800">
                  <input
                    type="text"
                    value={activeSection.title}
                    onChange={(e) =>
                      updateSectionTitle(activeSection.id, e.target.value)
                    }
                    className="flex-1 min-w-[200px] text-base font-bold bg-transparent text-neutral-900 dark:text-white focus:outline-none"
                  />
                  <span className="text-xs font-mono text-neutral-400">
                    {countWords(activeSection.content)} từ
                  </span>
                </div>

                {/* Gemini AI Assistant Toolbar */}
                <div className="rounded-xl bg-neutral-50/80 dark:bg-neutral-950/70 border border-neutral-200/70 dark:border-neutral-800 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAiOutline()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                    >
                      {aiBusy === 'outline' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      Lập dàn ý cả bài
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAiSectionTask('draft_section')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer"
                    >
                      {aiBusy === 'draft_section' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                      )}
                      Viết nháp mục này
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAiSectionTask('polish_section')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer"
                    >
                      {aiBusy === 'polish_section' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                      )}
                      Chuẩn hóa văn phong học thuật
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(aiBusy)}
                      onClick={() => void handleAiSectionTask('references')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer"
                    >
                      {aiBusy === 'references' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                      ) : (
                        <BookMarked className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                      )}
                      Gợi ý TLTK chuẩn IEEE
                    </button>
                  </div>

                  <input
                    type="text"
                    value={aiPromptNote}
                    onChange={(e) => setAiPromptNote(e.target.value)}
                    placeholder="Ghi chú thêm cho Gemini (tùy chọn, VD: tập trung vào mạch cảm biến dòng ACS712, so sánh PID với Fuzzy...)"
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs text-neutral-800 dark:text-neutral-200 placeholder:text-neutral-400 focus:outline-none focus:border-[#0B4EA2]"
                  />
                </div>

                {/* Main Textarea */}
                <textarea
                  rows={18}
                  value={activeSection.content}
                  onChange={(e) =>
                    updateSectionContent(activeSection.id, e.target.value)
                  }
                  className="w-full p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-950 text-[13.5px] leading-relaxed text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#0B4EA2] resize-y"
                />
              </section>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: OFFICIAL HCMUT TEMPLATES & FORMAT SPECS */}
      {subTab === 'templates' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-6 items-start">
            {/* Live Visual Preview of Official HCMUT Cover Page */}
            <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-3">
              <div className="text-xs font-semibold text-neutral-500">
                Xem trước trang bìa chuẩn ĐHBK TP.HCM
              </div>
              <div className="aspect-[210/297] w-full rounded-lg bg-[#0B4EA2] text-amber-100 p-4 shadow-sm flex flex-col">
                <div className="flex-1 border-2 border-amber-200/80 p-1 flex flex-col">
                  <div className="flex-1 border border-amber-200/60 px-3 py-4 flex flex-col items-center text-center justify-between font-serif">
                    <div className="space-y-0.5 text-[9px] tracking-wide font-semibold">
                      <div>ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH</div>
                      <div className="text-[10.5px]">TRƯỜNG ĐẠI HỌC BÁCH KHOA</div>
                      <div className="opacity-90">
                        {(user.facultyName || 'KHOA CHUYÊN MÔN').toUpperCase()}
                      </div>
                    </div>

                    <div className="space-y-2 px-1">
                      <div className="text-[10px] font-semibold tracking-wider">
                        LUẬN VĂN TỐT NGHIỆP ĐẠI HỌC
                      </div>
                      <div className="text-[11px] font-bold leading-snug text-amber-50 line-clamp-4">
                        {(
                          project.titleVi ||
                          'TÊN ĐỀ TÀI LUẬN VĂN TỐT NGHIỆP CỦA BẠN'
                        ).toUpperCase()}
                      </div>
                      <div className="text-[8.5px] opacity-90">
                        NGÀNH: {majorContext.majorName.toUpperCase()}
                      </div>
                    </div>

                    <div className="w-full text-left text-[8.5px] space-y-1 pl-3">
                      <div className="truncate">
                        GVHD: {project.advisorName || '[Họ tên GVHD]'}
                      </div>
                      <div className="truncate">
                        SVTH: {user.fullName} ({user.studentId})
                      </div>
                    </div>

                    <div className="text-[8.5px] font-semibold">
                      TP. HỒ CHÍ MINH — {project.semesterLabel || '2026'}
                    </div>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-neutral-400">
                Bấm nút <strong>Tải Word (.docx)</strong> hoặc <strong>Tải LaTeX (.tex)</strong> ở góc trên để tải trọn bộ quyển có sẵn trang bìa này.
              </p>
            </section>

            {/* Right Column: Official Specs + Official Links */}
            <div className="space-y-5">
              <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-3">
                <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
                  Quy chuẩn trình bày Luận văn / ĐATN ĐHBK TP.HCM
                </h2>
                <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
                  {HCMUT_FORMAT_SPECS.map((spec) => (
                    <div
                      key={spec.label}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                    >
                      <span className="font-medium text-neutral-500 shrink-0">
                        {spec.label}
                      </span>
                      <span className="text-neutral-900 dark:text-neutral-100 sm:text-right">
                        {spec.value}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-3">
                <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
                  Nguồn biểu mẫu chính thức & Template LaTeX
                </h2>
                <div className="space-y-2">
                  {OFFICIAL_THESIS_LINKS.map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded-xl border border-neutral-200/80 dark:border-neutral-800 hover:border-[#0B4EA2] p-3 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0B4EA2] dark:text-sky-400">
                        <span>{link.name}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </div>
                      <p className="text-[11.5px] text-neutral-500 mt-0.5">
                        {link.note}
                      </p>
                    </a>
                  ))}
                </div>
              </section>
            </div>
          </div>

          {/* Sample Reference Snippets */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
              Mẫu từng phần tham khảo (bấm để nạp thẳng vào bản thảo)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {THESIS_SAMPLE_SNIPPETS.map((sample) => (
                <div
                  key={sample.id}
                  className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <span className="inline-block text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                      {sample.category}
                    </span>
                    <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                      {sample.title}
                    </h3>
                    <p className="text-xs text-neutral-500">{sample.description}</p>
                    <pre className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200/60 dark:border-neutral-800 text-[11px] font-sans whitespace-pre-wrap text-neutral-600 dark:text-neutral-300 max-h-40 overflow-y-auto leading-relaxed">
                      {sample.content}
                    </pre>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => void copySnippet(sample.id, sample.content)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      {copiedId === sample.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Đã copy
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Sao chép
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applySnippetToSection(
                          sample.targetSectionId,
                          sample.content
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer"
                    >
                      Dùng mẫu này
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: AI COMMITTEE REVIEWER & DEFENSE CHECKLIST */}
      {subTab === 'review' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* AI Defense Committee Reviewer */}
          <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400" />
                  Mô phỏng Giảng viên phản biện AI
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Gemini đọc toàn bộ bản thảo hiện tại để chấm điểm tham khảo, chỉ lỗi cần sửa và dự đoán câu hỏi hội đồng.
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(aiBusy)}
                onClick={() => void handleAiReview()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium cursor-pointer shrink-0"
              >
                {aiBusy === 'review' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Chấm phản biện
              </button>
            </div>

            {project.aiReview ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 rounded-xl bg-neutral-50 dark:bg-neutral-950/70 border border-neutral-200/70 dark:border-neutral-800">
                  <div>
                    <div className="text-xs text-neutral-500">Điểm đánh giá tham khảo</div>
                    <div className="text-2xl font-bold font-mono text-[#0B4EA2] dark:text-sky-400">
                      {project.aiReview.overallScore10.toFixed(1)} / 10
                    </div>
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-300 max-w-xs text-right leading-relaxed">
                    {project.aiReview.summary}
                  </p>
                </div>

                {project.aiReview.strengths.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      Điểm mạnh
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                      {project.aiReview.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {project.aiReview.improvements.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      Cần bổ sung / chỉnh sửa
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                      {project.aiReview.improvements.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {project.aiReview.defenseQuestions.length > 0 && (
                  <div className="space-y-1.5 rounded-xl bg-sky-50/50 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/60 p-4">
                    <div className="text-xs font-semibold text-[#0B4EA2] dark:text-sky-300">
                      Câu hỏi hội đồng có thể hỏi khi bảo vệ
                    </div>
                    <ol className="list-decimal pl-4 space-y-1.5 text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed">
                      {project.aiReview.defenseQuestions.map((q, i) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-neutral-200 dark:border-neutral-800 p-6 text-center text-xs text-neutral-400">
                Nhấn <strong>Chấm phản biện</strong> để Gemini đóng vai Giảng viên phản biện đánh giá bản thảo hiện tại của bạn.
              </div>
            )}
          </section>

          {/* Interactive HCMUT Defense Checklist */}
          <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400" />
                  Checklist thủ tục bảo vệ ĐHBK
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Tự động lưu tiến độ hoàn thiện hồ sơ nộp quyển & bảo vệ.
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-[#0B4EA2] dark:text-sky-400">
                {checkedCount}/{HCMUT_THESIS_CHECKLIST.length}
              </span>
            </div>

            <div className="w-full h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
              <div
                className="h-full bg-[#0B4EA2] transition-all duration-300"
                style={{
                  width: `${Math.round(
                    (checkedCount / HCMUT_THESIS_CHECKLIST.length) * 100
                  )}%`,
                }}
              />
            </div>

            <div className="space-y-2">
              {HCMUT_THESIS_CHECKLIST.map((item) => {
                const done = Boolean(project.checklist?.[item.id]);
                return (
                  <label
                    key={item.id}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      done
                        ? 'border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                        : 'border-neutral-200/70 dark:border-neutral-800 hover:bg-neutral-50/60 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => handleToggleChecklist(item.id)}
                      className="mt-0.5 rounded border-neutral-300 accent-[#0B4EA2] cursor-pointer"
                    />
                    <div className="space-y-0.5">
                      <span className="text-[10.5px] font-medium text-neutral-400">
                        {item.group}
                      </span>
                      <div
                        className={`text-xs leading-relaxed ${
                          done
                            ? 'line-through text-neutral-400'
                            : 'text-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        {item.label}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
