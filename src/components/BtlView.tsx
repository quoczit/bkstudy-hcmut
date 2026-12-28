import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  BookOpen,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  FileText,
  GraduationCap,
  Loader2,
  Maximize2,
  Minimize2,
  PenLine,
  Plus,
  Presentation,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from 'lucide-react';
import type {
  BtlMember,
  BtlProject,
  BtlSection,
  Course,
  StudentUser,
} from '../types';
import {
  BTL_FORMAT_GUIDE,
  createInitialBtlProject,
} from '../utils/btlTemplates';
import { exportBtlToDocx } from '../utils/btlExporter';
import {
  runBtlOutlineWithGemini,
  runBtlReviewWithGemini,
  runBtlTextAssistWithGemini,
  type BtlAiLength,
  type BtlAiReviewResult,
  type BtlAiTone,
} from '../utils/aiClient';
import { BkCubeLogo } from './SlideCanvas';
import { MathText } from './MathText';

interface BtlViewProps {
  user: StudentUser;
  courses: Course[];
  btlProject: BtlProject | undefined;
  onSaveBtl: (next: BtlProject) => void;
  onCreateSlidesFromBtl: (project: BtlProject) => void;
}

type BtlTab = 'info' | 'editor' | 'review' | 'guide';

const BTL_QUICK_CHIPS = [
  'Giải thích rõ từng biến trong công thức',
  'Thêm bảng so sánh tính tay và mô phỏng',
  'Viết nhận xét sai số & hướng cải tiến',
  'Chia lưu đồ các bước xử lý rõ ràng',
];

function renderBtlPreviewBlocks(content: string): React.ReactNode[] {
  const lines = (content || '').split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let inCode = false;
  let codeBuf: string[] = [];
  let keyIdx = 0;

  const flushCode = () => {
    if (codeBuf.length > 0) {
      nodes.push(
        <pre
          key={`code-${keyIdx++}`}
          className="my-3 p-3.5 rounded-xl bg-[#0F1D3A] text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed border border-slate-700"
        >
          {codeBuf.join('\n')}
        </pre>
      );
      codeBuf = [];
    }
  };

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (trimmed.startsWith('```')) {
      if (inCode) {
        flushCode();
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(raw);
      continue;
    }
    if (!trimmed) continue;

    if (/^\d+\.\s+/.test(trimmed)) {
      nodes.push(
        <h3
          key={`h1-${keyIdx++}`}
          className="text-[15px] font-bold text-[#0E2F76] dark:text-sky-300 mt-4 mb-1.5"
        >
          <MathText text={trimmed} />
        </h3>
      );
    } else if (/^\d+\.\d+/.test(trimmed)) {
      nodes.push(
        <h4
          key={`h2-${keyIdx++}`}
          className="text-[14px] font-bold italic text-neutral-800 dark:text-neutral-200 mt-3 mb-1"
        >
          <MathText text={trimmed} />
        </h4>
      );
    } else if (/^(?:Hình|Bảng)\s+\d+\.\d+/i.test(trimmed)) {
      nodes.push(
        <p
          key={`cap-${keyIdx++}`}
          className="text-xs font-semibold text-center text-neutral-700 dark:text-neutral-300 mt-2"
        >
          <MathText text={trimmed} />
        </p>
      );
    } else {
      nodes.push(
        <p
          key={`p-${keyIdx++}`}
          className="text-[13.5px] leading-relaxed text-neutral-800 dark:text-neutral-200 my-1.5"
        >
          <MathText text={trimmed} />
        </p>
      );
    }
  }
  flushCode();
  return nodes;
}

function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

export const BtlView: React.FC<BtlViewProps> = ({
  user,
  courses,
  btlProject,
  onSaveBtl,
  onCreateSlidesFromBtl,
}) => {
  const project: BtlProject = useMemo(
    () =>
      btlProject && btlProject.sections && btlProject.sections.length > 0
        ? btlProject
        : createInitialBtlProject(user, courses),
    [btlProject, user, courses]
  );

  const [tab, setTab] = useState<BtlTab>('info');
  const [activeSectionId, setActiveSectionId] = useState<string>(
    project.sections[2]?.id || project.sections[0]?.id || 'chuong-1'
  );
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');
  const [aiTone, setAiTone] = useState<BtlAiTone>('academic');
  const [aiLength, setAiLength] = useState<BtlAiLength>('medium');
  const [aiSimTool, setAiSimTool] = useState<string>('MATLAB');
  const [aiApplyMode, setAiApplyMode] = useState<'replace' | 'append'>('replace');
  const [undoSnapshot, setUndoSnapshot] = useState<{ sectionId: string; content: string } | null>(null);
  const [btlReview, setBtlReview] = useState<BtlAiReviewResult | null>(null);

  const [aiNote, setAiNote] = useState('');
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const activeSection = useMemo(
    () =>
      project.sections.find((s) => s.id === activeSectionId) ||
      project.sections[0],
    [project.sections, activeSectionId]
  );

  const sortedCourses = useMemo(
    () =>
      [...courses].sort(
        (a, b) =>
          (a.semesterNumber ?? 99) - (b.semesterNumber ?? 99) ||
          a.code.localeCompare(b.code)
      ),
    [courses]
  );

  const totalWords = useMemo(
    () => project.sections.reduce((s, sec) => s + countWords(sec.content), 0),
    [project.sections]
  );

  const updateProject = (patch: Partial<BtlProject>) => {
    onSaveBtl({
      ...project,
      ...patch,
      updatedAt: Date.now(),
    });
  };

  const handleCourseSelect = (val: string) => {
    if (val === 'CUSTOM') return;
    const found = courses.find((c) => c.code === val);
    if (found) {
      updateProject({
        courseCode: found.code,
        courseName: found.name,
      });
    }
  };

  const handleAddMember = () => {
    const newMem: BtlMember = {
      id: `mem-${Date.now()}`,
      fullName: `Thành viên ${project.members.length + 1}`,
      studentId: '',
      task: '',
      contributionPct: 100,
    };
    updateProject({ members: [...project.members, newMem] });
  };

  const handleUpdateMember = (id: string, patch: Partial<BtlMember>) => {
    updateProject({
      members: project.members.map((m) => {
        if (patch.isLeader) {
          return { ...m, isLeader: m.id === id };
        }
        return m.id === id ? { ...m, ...patch } : m;
      }),
    });
  };

  const handleDeleteMember = (id: string) => {
    if (project.members.length <= 1) return;
    updateProject({
      members: project.members.filter((m) => m.id !== id),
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

  const handleAddChapter = () => {
    const num = project.sections.filter((s) => s.kind === 'chapter').length + 1;
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][num - 1] || String(num);
    const sec: BtlSection = {
      id: `btl-sec-${Date.now()}`,
      title: `CHƯƠNG ${roman}. NỘI DUNG MỚI`,
      kind: 'chapter',
      content: '',
    };
    const refIdx = project.sections.findIndex((s) => s.kind === 'references');
    const next =
      refIdx >= 0
        ? [
            ...project.sections.slice(0, refIdx),
            sec,
            ...project.sections.slice(refIdx),
          ]
        : [...project.sections, sec];
    updateProject({ sections: next });
    setActiveSectionId(sec.id);
  };

  const handleDeleteSection = (id: string) => {
    if (project.sections.length <= 1) return;
    const next = project.sections.filter((s) => s.id !== id);
    updateProject({ sections: next });
    if (activeSectionId === id) setActiveSectionId(next[0].id);
  };

  const handleDownloadDocx = async () => {
    setExporting(true);
    try {
      const blob = await exportBtlToDocx(project);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BaoCaoBTL_${project.courseCode || 'HCMUT'}_Nhom${
        project.groupNumber || '01'
      }.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handleAiOutline = async () => {
    if (!project.topicTitle.trim()) {
      setAiError('Hãy nhập Tên đề tài BTL trước khi để Gemini lập dàn ý.');
      return;
    }
    setAiBusy('outline');
    setAiError(null);
    setAiNotice(null);
    try {
      const res = await runBtlOutlineWithGemini({
        courseCode: project.courseCode,
        courseName: project.courseName,
        topicTitle: project.topicTitle,
        facultyName: project.facultyName,
        memberCount: project.members.length,
        tone: aiTone,
        length: aiLength,
        simTool: aiSimTool,
        extraInstruction: aiNote.trim() || undefined,
      });

      const genMap = new Map(
        (res.result.sections || []).map((s) => [s.id.toLowerCase(), s])
      );
      const mergedSections = project.sections.map((sec) => {
        const match =
          genMap.get(sec.id.toLowerCase()) ||
          (res.result.sections || []).find((g) =>
            g.title.toLowerCase().includes(sec.title.split('.')[0].toLowerCase())
          );
        if (match?.content?.trim()) {
          return {
            ...sec,
            title: match.title || sec.title,
            content: match.content.trim(),
          };
        }
        return sec;
      });

      const suggestedTasks = res.result.suggestedTasks || [];
      const updatedMembers =
        suggestedTasks.length > 0
          ? project.members.map((m, i) => ({
              ...m,
              task: m.task.trim() ? m.task : suggestedTasks[i % suggestedTasks.length],
            }))
          : project.members;

      updateProject({ sections: mergedSections, members: updatedMembers });
      setAiNotice('Gemini đã lập xong dàn ý chuẩn 4 chương BTL HCMUT cho đề tài của nhóm.');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Không thể lập dàn ý BTL.');
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiSection = async (
    task:
      | 'draft_section'
      | 'expand_section'
      | 'shorten_section'
      | 'add_example_code'
      | 'polish_section'
      | 'references'
  ) => {
    if (!activeSection) return;
    if (!project.topicTitle.trim() && task !== 'polish_section' && task !== 'shorten_section') {
      setAiError('Hãy nhập Tên đề tài BTL ở tab Thông tin trước khi để Gemini viết nội dung.');
      return;
    }
    if (
      (task === 'expand_section' || task === 'shorten_section' || task === 'polish_section') &&
      !activeSection.content.trim()
    ) {
      setAiError('Mục hiện tại đang trống. Hãy nhập ý nháp hoặc bấm "Viết nháp mục này" trước nhé.');
      return;
    }
    setAiBusy(task);
    setAiError(null);
    setAiNotice(null);
    try {
      const res = await runBtlTextAssistWithGemini({
        task,
        courseCode: project.courseCode,
        courseName: project.courseName,
        topicTitle: project.topicTitle || 'Bài tập lớn ĐHBK TP.HCM',
        facultyName: project.facultyName,
        sectionTitle: activeSection.title,
        currentContent: activeSection.content,
        tone: aiTone,
        length: aiLength,
        simTool: aiSimTool,
        extraInstruction: aiNote.trim() || undefined,
      });

      const clean = (res.text || '').trim();
      if (!clean) throw new Error('Gemini chưa trả về nội dung.');

      if (task === 'references') {
        const refSec =
          project.sections.find((s) => s.kind === 'references') || activeSection;
        setUndoSnapshot({ sectionId: refSec.id, content: refSec.content });
        updateSectionContent(refSec.id, clean);
        setActiveSectionId(refSec.id);
        setAiNotice('Đã tạo danh mục Tài liệu tham khảo chuẩn IEEE.');
      } else {
        setUndoSnapshot({ sectionId: activeSection.id, content: activeSection.content });
        const shouldAppend =
          aiApplyMode === 'append' ||
          (task === 'add_example_code' && activeSection.content.trim().length > 0);
        const nextText =
          shouldAppend && activeSection.content.trim()
            ? `${activeSection.content.trim()}\n\n${clean}`
            : clean;
        updateSectionContent(activeSection.id, nextText);

        const labels: Record<string, string> = {
          draft_section: `Gemini đã viết nháp xong cho "${activeSection.title}".`,
          expand_section: `Đã mở rộng chuyên sâu cho "${activeSection.title}".`,
          shorten_section: `Đã rút gọn súc tích cho "${activeSection.title}".`,
          add_example_code: `Đã bổ sung ví dụ minh họa & mã nguồn (${aiSimTool}) vào "${activeSection.title}".`,
          polish_section: `Đã chuẩn hóa văn phong học thuật cho "${activeSection.title}".`,
        };
        setAiNotice(labels[task] || 'Đã cập nhật nội dung bằng Gemini.');
      }
      setAiNote('');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Không thể xử lý yêu cầu AI.');
    } finally {
      setAiBusy(null);
    }
  };

  const handleRunBtlReview = async () => {
    const allSummary = project.sections
      .map((s) => `## ${s.title}\n${s.content}`)
      .join('\n\n');
    if (countWords(allSummary) < 30) {
      setAiError('Bản thảo BTL đang quá ngắn — hãy viết ít nhất 1 mục trước khi để GVHD chấm thử.');
      return;
    }
    setAiBusy('review');
    setAiError(null);
    setAiNotice(null);
    try {
      const res = await runBtlReviewWithGemini({
        courseCode: project.courseCode,
        courseName: project.courseName,
        topicTitle: project.topicTitle || 'Bài tập lớn ĐHBK TP.HCM',
        facultyName: project.facultyName,
        allSectionsSummary: allSummary,
      });
      setBtlReview(res.review);
      setAiNotice('GVHD AI đã hoàn tất chấm thử & gợi ý 5 câu hỏi vấn đáp cho nhóm!');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Không thể chấm thử BTL lúc này.');
    } finally {
      setAiBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="pb-5 border-b border-[#E6E1D6] dark:border-[#24272E] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-white">
            Bài tập lớn
          </h1>
          <p className="text-sm text-[#666157] dark:text-neutral-400 mt-1">
            Phòng soạn báo cáo BTL chuẩn ĐHBK TP.HCM (bìa viền đôi, bảng phân công 7 cột, nhận xét GVHD, 4 chương) với tùy biến AI theo phong cách riêng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onCreateSlidesFromBtl(project)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2] text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer transition-colors"
          >
            <Presentation className="w-3.5 h-3.5 text-[#C95B1E]" />
            Tạo Slide từ BTL này
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleDownloadDocx()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium cursor-pointer transition-colors shadow-xs"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Tải Word (.docx) chuẩn BTL
          </button>
        </div>
      </header>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#EFECE4]/80 dark:bg-[#17191D] border border-[#E6E1D6] dark:border-[#262930] text-xs">
          {[
            { id: 'info', label: `Bìa & Thành viên (${project.members.length})`, icon: Users },
            { id: 'editor', label: 'Soạn thảo & AI tùy biến', icon: Sparkles },
            { id: 'review', label: 'GVHD chấm thử', icon: GraduationCap },
            { id: 'guide', label: 'Quy chuẩn BK', icon: BookOpen },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as BtlTab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-white dark:bg-[#222630] text-[#0B4EA2] dark:text-sky-400 shadow-xs'
                    : 'text-[#666157] dark:text-neutral-400 hover:text-[#1C1B18] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <span className="text-xs font-mono text-[#7A756A] dark:text-neutral-400">
          {project.sections.length} mục · {totalWords.toLocaleString('vi-VN')} từ
        </span>
      </div>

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

      {/* TAB 1: COVER INFO + TEAM TABLE + LIVE HCMUT BTL COVER PREVIEW */}
      {tab === 'info' && (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_330px] gap-6 items-start">
          <div className="space-y-5">
            {/* Metadata Form */}
            <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-4">
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
                Thông tin đề tài & trang bìa BTL
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    Chọn nhanh môn học (CTĐT)
                  </label>
                  <select
                    value={
                      courses.some((c) => c.code === project.courseCode)
                        ? project.courseCode
                        : 'CUSTOM'
                    }
                    onChange={(e) => handleCourseSelect(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                  >
                    {sortedCourses.map((c) => (
                      <option key={c.id} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                    <option value="CUSTOM">Nhập môn học thủ công</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    Khoa quản lý môn học
                  </label>
                  <input
                    type="text"
                    value={project.facultyName}
                    onChange={(e) => updateProject({ facultyName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Mã môn học</label>
                  <input
                    type="text"
                    value={project.courseCode}
                    onChange={(e) =>
                      updateProject({ courseCode: e.target.value.toUpperCase() })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Tên môn học</label>
                  <input
                    type="text"
                    value={project.courseName}
                    onChange={(e) => updateProject({ courseName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-neutral-500 mb-1">
                  Tên đề tài Bài tập lớn
                </label>
                <input
                  type="text"
                  value={project.topicTitle}
                  onChange={(e) => updateProject({ topicTitle: e.target.value })}
                  placeholder="VD: Ứng dụng phương pháp số mô phỏng dao động điều hòa tắt dần..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Lớp</label>
                  <input
                    type="text"
                    value={project.classCode}
                    onChange={(e) => updateProject({ classCode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Nhóm</label>
                  <input
                    type="text"
                    value={project.groupNumber}
                    onChange={(e) => updateProject({ groupNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Học kỳ</label>
                  <input
                    type="text"
                    value={project.semesterCode}
                    onChange={(e) => updateProject({ semesterCode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">GVHD</label>
                  <input
                    type="text"
                    value={project.advisorName}
                    onChange={(e) => updateProject({ advisorName: e.target.value })}
                    placeholder="TS. Nguyễn Văn A"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    Email nhóm trưởng (Trang i)
                  </label>
                  <input
                    type="email"
                    value={project.leaderEmail}
                    onChange={(e) => updateProject({ leaderEmail: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    SĐT nhóm trưởng (Trang i)
                  </label>
                  <input
                    type="text"
                    value={project.leaderPhone}
                    onChange={(e) => updateProject({ leaderPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-mono text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">
                    Ngày báo cáo (Trang bìa)
                  </label>
                  <input
                    type="text"
                    value={project.reportDate}
                    onChange={(e) => updateProject({ reportDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-900 dark:text-white"
                  />
                </div>
              </div>
            </section>

            {/* Team Members & Task Assignment Table */}
            <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
                    Bảng phân công thành viên nhóm
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Tự động điền vào cả Trang bìa (4 cột), Trang i Phân công nhiệm vụ (7 cột) và Slide nhóm.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddMember}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm thành viên
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-neutral-400 border-b border-neutral-100 dark:border-neutral-800">
                      <th className="py-2 px-2 text-center w-10">STT</th>
                      <th className="py-2 px-2 text-left">Họ và tên</th>
                      <th className="py-2 px-2 text-left w-24">MSSV</th>
                      <th className="py-2 px-2 text-left">Nội dung đóng góp / Nhiệm vụ</th>
                      <th className="py-2 px-2 text-center w-16">%</th>
                      <th className="py-2 px-2 text-center w-16">Trưởng</th>
                      <th className="py-2 px-1 w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                    {project.members.map((m, idx) => (
                      <tr key={m.id}>
                        <td className="py-2 px-2 text-center font-mono text-neutral-400">
                          {idx + 1}
                        </td>
                        <td className="py-1.5 px-1.5">
                          <input
                            type="text"
                            value={m.fullName}
                            onChange={(e) =>
                              handleUpdateMember(m.id, { fullName: e.target.value })
                            }
                            className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
                          />
                        </td>
                        <td className="py-1.5 px-1.5">
                          <input
                            type="text"
                            maxLength={7}
                            value={m.studentId}
                            onChange={(e) =>
                              handleUpdateMember(m.id, {
                                studentId: e.target.value.replace(/\D/g, '').slice(0, 7),
                              })
                            }
                            className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-mono text-neutral-900 dark:text-white"
                          />
                        </td>
                        <td className="py-1.5 px-1.5">
                          <input
                            type="text"
                            value={m.task}
                            onChange={(e) =>
                              handleUpdateMember(m.id, { task: e.target.value })
                            }
                            className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
                          />
                        </td>
                        <td className="py-1.5 px-1.5">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={m.contributionPct}
                            onChange={(e) =>
                              handleUpdateMember(m.id, {
                                contributionPct: Number(e.target.value) || 0,
                              })
                            }
                            className="w-14 px-1.5 py-1 text-center font-mono rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
                          />
                        </td>
                        <td className="py-2 px-2 text-center">
                          <input
                            type="radio"
                            name="btl-leader"
                            checked={Boolean(m.isLeader)}
                            onChange={() =>
                              handleUpdateMember(m.id, { isLeader: true })
                            }
                            className="accent-[#0B4EA2] cursor-pointer"
                          />
                        </td>
                        <td className="py-2 px-1 text-right">
                          <button
                            type="button"
                            disabled={project.members.length <= 1}
                            onClick={() => handleDeleteMember(m.id)}
                            className="p-1 text-neutral-300 dark:text-neutral-600 hover:text-rose-500 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Live HCMUT BTL Cover Page Preview (Exact double navy border!) */}
          <aside className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-4 space-y-2.5">
            <div className="text-xs font-semibold text-neutral-500">
              Xem trước Trang bìa BTL chuẩn ĐHBK
            </div>
            <div className="aspect-[210/297] w-full bg-white text-neutral-900 rounded-md p-2.5 shadow-sm border border-neutral-200">
              <div className="w-full h-full border-[3px] border-[#0A2A73] p-[3px]">
                <div className="w-full h-full border border-[#0A2A73] px-3 py-3 flex flex-col justify-between items-center text-center font-serif">
                  <div className="space-y-0.5 text-[7.5px] font-bold leading-tight">
                    <div>ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH</div>
                    <div className="text-[8.5px]">TRƯỜNG ĐẠI HỌC BÁCH KHOA</div>
                    <div>{(project.facultyName || 'KHOA').toUpperCase()}</div>
                    <div className="text-[#0A2A73] text-[8px]">— • —</div>
                  </div>

                  <BkCubeLogo className="w-11 h-11" />

                  <div className="space-y-1 px-1">
                    <div className="text-[8.5px] font-bold">BÁO CÁO BÀI TẬP LỚN</div>
                    <div className="text-[8.5px] font-bold">
                      {(project.courseName || 'MÔN HỌC').toUpperCase()} –{' '}
                      {project.courseCode}
                    </div>
                    <div className="text-[7.5px] italic">Đề tài:</div>
                    <div className="text-[9.5px] font-bold leading-snug line-clamp-3">
                      {(
                        project.topicTitle || 'TÊN ĐỀ TÀI BÀI TẬP LỚN CỦA NHÓM'
                      ).toUpperCase()}
                    </div>
                    <div className="text-[7px] font-bold pt-0.5">
                      LỚP {project.classCode} – NHÓM {project.groupNumber} –{' '}
                      {project.semesterCode}
                    </div>
                    <div className="text-[7.5px] font-bold">
                      GVHD: {project.advisorName || '...'}
                    </div>
                  </div>

                  {/* Mini Cover Member Table */}
                  <div className="w-full border border-neutral-800 text-[6px]">
                    <div className="grid grid-cols-[16px_1fr_36px_1fr] font-bold border-b border-neutral-800 bg-neutral-50">
                      <span className="py-0.5 border-r border-neutral-800">STT</span>
                      <span className="py-0.5 border-r border-neutral-800">Họ và tên</span>
                      <span className="py-0.5 border-r border-neutral-800">MSSV</span>
                      <span className="py-0.5">Đóng góp</span>
                    </div>
                    {project.members.slice(0, 6).map((m, i) => (
                      <div
                        key={m.id}
                        className="grid grid-cols-[16px_1fr_36px_1fr] border-b last:border-b-0 border-neutral-800 text-left"
                      >
                        <span className="py-0.5 text-center border-r border-neutral-800">
                          {i + 1}
                        </span>
                        <span className="py-0.5 px-1 truncate border-r border-neutral-800">
                          {m.fullName}
                        </span>
                        <span className="py-0.5 text-center font-mono border-r border-neutral-800">
                          {m.studentId}
                        </span>
                        <span className="py-0.5 px-1 truncate">{m.task}</span>
                      </div>
                    ))}
                  </div>

                  <div className="text-[6.5px] italic">
                    Thành phố Hồ Chí Minh, {project.reportDate}
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: BTL EDITOR & GEMINI AI */}
      {tab === 'editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-[245px_minmax(0,1fr)] gap-5 items-start">
          <aside className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-3 space-y-1.5">
            <div className="px-2 py-1 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                Cấu trúc báo cáo BTL
              </span>
              <button
                type="button"
                onClick={handleAddChapter}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0B4EA2] dark:text-sky-400 hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Thêm chương
              </button>
            </div>
            <div className="space-y-0.5">
              {project.sections.map((sec) => {
                const isActive = activeSection?.id === sec.id;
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
                        {countWords(sec.content)}
                      </span>
                      {project.sections.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteSection(sec.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-0.5 text-neutral-400 hover:text-rose-500 cursor-pointer"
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

          {activeSection && (
            <section className="studio-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECE7DC] dark:border-[#24272E]">
                <input
                  type="text"
                  value={activeSection.title}
                  onChange={(e) =>
                    updateSectionTitle(activeSection.id, e.target.value)
                  }
                  className="flex-1 min-w-[200px] text-base font-bold bg-transparent text-[#1C1B18] dark:text-white focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <div className="inline-flex p-0.5 rounded-lg bg-[#EFECE4] dark:bg-[#1E2128] text-[11px]">
                    <button
                      type="button"
                      onClick={() => setEditorMode('write')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        editorMode === 'write'
                          ? 'bg-white dark:bg-[#2A2F3A] text-[#0B4EA2] dark:text-sky-400 shadow-xs'
                          : 'text-[#666157] dark:text-neutral-400'
                      }`}
                    >
                      <PenLine className="w-3 h-3" />
                      Soạn thảo
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode('preview')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        editorMode === 'preview'
                          ? 'bg-white dark:bg-[#2A2F3A] text-[#0B4EA2] dark:text-sky-400 shadow-xs'
                          : 'text-[#666157] dark:text-neutral-400'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      Xem công thức
                    </button>
                  </div>
                  <span className="text-xs font-mono text-[#8E887B]">
                    {countWords(activeSection.content)} từ
                  </span>
                </div>
              </div>

              {/* Student-Customizable Gemini AI Studio Toolbar */}
              <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#13151A] border border-[#E6E1D6] dark:border-[#262930] p-4 space-y-3">
                {/* Row 1: Style / Length / Tool / Apply Mode Selectors */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[10.5px] font-medium text-[#7A756A] dark:text-neutral-400 mb-1">
                      Văn phong AI
                    </label>
                    <select
                      value={aiTone}
                      onChange={(e) => setAiTone(e.target.value as BtlAiTone)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-white"
                    >
                      <option value="academic">Học thuật chuẩn BK</option>
                      <option value="technical">Kỹ thuật & Công thức sâu</option>
                      <option value="concise">Súc tích, trực diện</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium text-[#7A756A] dark:text-neutral-400 mb-1">
                      Độ dài mục tiêu
                    </label>
                    <select
                      value={aiLength}
                      onChange={(e) => setAiLength(e.target.value as BtlAiLength)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-white"
                    >
                      <option value="short">Ngắn gọn (~250 từ)</option>
                      <option value="medium">Tiêu chuẩn (~500 từ)</option>
                      <option value="detailed">Chi tiết sâu (~900 từ)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium text-[#7A756A] dark:text-neutral-400 mb-1">
                      Công cụ mô phỏng
                    </label>
                    <select
                      value={aiSimTool}
                      onChange={(e) => setAiSimTool(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-white"
                    >
                      <option value="MATLAB">MATLAB / Simulink</option>
                      <option value="Python">Python (NumPy/Plot)</option>
                      <option value="C/C++">C / C++</option>
                      <option value="Proteus/LTSpice">Proteus / LTSpice</option>
                      <option value="none">Không dùng code</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium text-[#7A756A] dark:text-neutral-400 mb-1">
                      Khi AI trả kết quả
                    </label>
                    <select
                      value={aiApplyMode}
                      onChange={(e) =>
                        setAiApplyMode(e.target.value as 'replace' | 'append')
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-white"
                    >
                      <option value="replace">Thay thế mục này</option>
                      <option value="append">Chèn tiếp xuống cuối</option>
                    </select>
                  </div>
                </div>

                {/* Row 2: Rich AI Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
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
                    Lập dàn ý 4 chương
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleAiSection('draft_section')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  >
                    {aiBusy === 'draft_section' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                    )}
                    Viết nháp
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleAiSection('expand_section')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  >
                    {aiBusy === 'expand_section' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                    )}
                    Mở rộng sâu
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleAiSection('shorten_section')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  >
                    {aiBusy === 'shorten_section' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                    ) : (
                      <Minimize2 className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                    )}
                    Rút gọn
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleAiSection('add_example_code')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#C95B1E] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  >
                    {aiBusy === 'add_example_code' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C95B1E]" />
                    ) : (
                      <Code2 className="w-3.5 h-3.5 text-[#C95B1E]" />
                    )}
                    Thêm ví dụ & Code
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleAiSection('polish_section')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  >
                    {aiBusy === 'polish_section' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                    )}
                    Chuẩn hóa văn phong
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleAiSection('references')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2] disabled:opacity-50 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                  >
                    {aiBusy === 'references' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
                    ) : (
                      <BookMarked className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                    )}
                    TLTK IEEE
                  </button>

                  {undoSnapshot && undoSnapshot.sectionId === activeSection.id && (
                    <button
                      type="button"
                      onClick={() => {
                        updateSectionContent(activeSection.id, undoSnapshot.content);
                        setUndoSnapshot(null);
                        setAiNotice('Đã hoàn tác về phiên bản trước khi AI chỉnh sửa.');
                      }}
                      className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#C95B1E] hover:bg-orange-50 dark:hover:bg-orange-950/30 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Hoàn tác AI
                    </button>
                  )}
                </div>

                {/* Row 3: Custom Instruction + 1-click Prompt Chips */}
                <div className="space-y-2">
                  <input
                    type="text"
                    value={aiNote}
                    onChange={(e) => setAiNote(e.target.value)}
                    placeholder="Ghi chú tùy chỉnh cho AI (VD: viết theo số liệu đo thực tế R=100Ω, L=0.2H, so sánh 2 trường hợp tham số...)"
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-neutral-200 placeholder:text-[#9A9488] focus:outline-none focus:border-[#0B4EA2]"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10.5px] text-[#8E887B]">Gợi ý nhanh:</span>
                    {BTL_QUICK_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setAiNote(chip)}
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1A1D24] border border-[#E6E1D6] dark:border-neutral-800 hover:border-[#0B4EA2] text-[10.5px] text-[#524E46] dark:text-neutral-300 cursor-pointer transition-colors"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {editorMode === 'write' ? (
                <textarea
                  rows={18}
                  value={activeSection.content}
                  onChange={(e) =>
                    updateSectionContent(activeSection.id, e.target.value)
                  }
                  className="w-full p-4 rounded-xl border border-[#E6E1D6] dark:border-neutral-800 bg-[#FCFBF8] dark:bg-[#121418] text-[13.5px] leading-relaxed text-[#1C1B18] dark:text-neutral-100 focus:outline-none focus:border-[#0B4EA2] resize-y"
                />
              ) : (
                <div className="min-h-[420px] p-6 rounded-xl border border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-[#14171D] font-serif">
                  <h2 className="text-base font-bold text-center uppercase text-[#0E2F76] dark:text-sky-300 mb-4">
                    {activeSection.title}
                  </h2>
                  {activeSection.content.trim() ? (
                    renderBtlPreviewBlocks(activeSection.content)
                  ) : (
                    <p className="text-xs italic text-neutral-400 text-center py-12">
                      Mục này chưa có nội dung để xem trước.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 3: GVHD AI REVIEW & DEFENSE Q&A */}
      {tab === 'review' && (
        <section className="studio-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#ECE7DC] dark:border-[#24272E]">
            <div>
              <h2 className="font-display text-lg font-bold text-[#1C1B18] dark:text-white">
                GVHD Bách khoa chấm thử & Phản biện BTL
              </h2>
              <p className="text-xs text-[#666157] dark:text-neutral-400 mt-1">
                Gemini đóng vai Giảng viên hướng dẫn đọc toàn bộ các chương hiện tại ({totalWords.toLocaleString('vi-VN')} từ), chấm điểm dự kiến và đặt 5 câu hỏi vấn đáp sát thực tế.
              </p>
            </div>
            <button
              type="button"
              disabled={aiBusy === 'review'}
              onClick={() => void handleRunBtlReview()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-50 text-white text-xs font-medium cursor-pointer shrink-0"
            >
              {aiBusy === 'review' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  GVHD đang chấm bài...
                </>
              ) : (
                <>
                  <GraduationCap className="w-4 h-4" />
                  Chấm thử toàn bộ BTL ngay
                </>
              )}
            </button>
          </div>

          {btlReview ? (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-[#FAF8F4] dark:bg-[#13151A] border border-[#E6E1D6] dark:border-[#262930]">
                <div className="w-20 h-20 rounded-2xl bg-[#0B4EA2] text-white flex flex-col items-center justify-center shrink-0">
                  <span className="font-mono text-2xl font-bold leading-none">
                    {btlReview.score10.toFixed(1)}
                  </span>
                  <span className="text-[10px] opacity-80 mt-1">/ 10 điểm</span>
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#C95B1E]">
                    Nhận xét tổng quan từ GVHD AI
                  </div>
                  <p className="text-sm text-[#1C1B18] dark:text-neutral-200 leading-relaxed">
                    {btlReview.summary}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/15 p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    Điểm mạnh của bài báo cáo
                  </h3>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                    {btlReview.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/15 p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    Cần bổ sung / chỉnh sửa để đạt điểm A
                  </h3>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                    {btlReview.improvements.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-xl border border-[#E6E1D6] dark:border-[#262930] bg-white dark:bg-[#15181E] p-4 space-y-2.5">
                <h3 className="text-xs font-semibold text-[#0B4EA2] dark:text-sky-400">
                  5 Câu hỏi vấn đáp GVHD có thể hỏi khi bảo vệ
                </h3>
                <ol className="list-decimal pl-5 space-y-2 text-xs text-[#1C1B18] dark:text-neutral-200 leading-relaxed">
                  {btlReview.defenseQuestions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ol>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center space-y-2 text-xs text-[#7A756A]">
              <GraduationCap className="w-8 h-8 mx-auto text-[#B4AEA2]" />
              <p>Bấm &quot;Chấm thử toàn bộ BTL ngay&quot; để nhận nhận xét chuyên môn và bộ câu hỏi vấn đáp trước khi nộp bài.</p>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: FORMAT GUIDE */}
      {tab === 'guide' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {BTL_FORMAT_GUIDE.map((item) => (
            <div
              key={item.page}
              className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-2"
            >
              <span className="inline-block text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-[#0B4EA2] dark:text-sky-300">
                {item.page}
              </span>
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                {item.title}
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {item.detail}
              </p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
