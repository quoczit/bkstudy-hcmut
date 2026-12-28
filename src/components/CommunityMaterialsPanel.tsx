import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  Course,
  SharedDocType,
  SharedStudyDocument,
  StudentUser,
} from '../types';
import {
  deleteSharedStudyDocument,
  fetchSharedDocAsFile,
  formatFileSize,
  getDocTypeMeta,
  listSharedStudyDocuments,
  MAX_SHARED_FILE_BYTES,
  normalizeVietnameseSearch,
  recordSharedDocDownload,
  SHARED_DOC_TYPES,
  uploadSharedStudyDocument,
} from '../utils/communityMaterials';

interface CommunityMaterialsPanelProps {
  user: StudentUser;
  authUserId: string;
  courses: Course[];
  onSendFileToAi: (file: File, courseCode: string, courseName: string) => void;
}

function getFileExtension(name: string): string {
  return (name.split('.').pop() || 'file').toUpperCase().slice(0, 5);
}

function isPreviewable(doc: SharedStudyDocument): boolean {
  const mime = (doc.mimeType || '').toLowerCase();
  const ext = doc.fileName.toLowerCase();
  return (
    mime.includes('pdf') ||
    mime.startsWith('image/') ||
    /\.(pdf|png|jpe?g|webp|gif)$/.test(ext)
  );
}

function isAiAnalyzable(doc: SharedStudyDocument): boolean {
  const ext = doc.fileName.toLowerCase();
  return /\.(pdf|docx|pptx|png|jpe?g|webp|txt)$/.test(ext);
}

function formatDateVi(iso: string): string {
  try {
    const d = new Date(iso);
    return `${String(d.getDate()).padStart(2, '0')}/${String(
      d.getMonth() + 1
    ).padStart(2, '0')}/${d.getFullYear()}`;
  } catch {
    return '';
  }
}

export const CommunityMaterialsPanel: React.FC<CommunityMaterialsPanelProps> = ({
  user,
  authUserId,
  courses,
  onSendFileToAi,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [docs, setDocs] = useState<SharedStudyDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Upload form state
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [docType, setDocType] = useState<SharedDocType>('giao-trinh');
  const [courseChoice, setCourseChoice] = useState<string>(
    courses[0] ? `${courses[0].code}::${courses[0].name}` : 'CUSTOM'
  );
  const [customCourseCode, setCustomCourseCode] = useState('');
  const [customCourseName, setCustomCourseName] = useState('');
  const [title, setTitle] = useState('');
  const [semesterLabel, setSemesterLabel] = useState('HK261');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | SharedDocType>('all');
  const [filterCourse, setFilterCourse] = useState<string>('ALL');
  const [onlyMine, setOnlyMine] = useState(false);
  const [onlyMyCurriculum, setOnlyMyCurriculum] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'downloads' | 'title'>('newest');

  // Preview / Busy state
  const [previewDoc, setPreviewDoc] = useState<SharedStudyDocument | null>(null);
  const [sendingToAiId, setSendingToAiId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const sortedCourses = useMemo(
    () =>
      [...courses].sort(
        (a, b) =>
          (a.semesterNumber ?? 99) - (b.semesterNumber ?? 99) ||
          a.code.localeCompare(b.code)
      ),
    [courses]
  );

  const myCourseCodesSet = useMemo(
    () => new Set(courses.map((c) => c.code.toUpperCase())),
    [courses]
  );

  const refreshDocs = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await listSharedStudyDocuments();
      setDocs(list);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Không thể tải danh sách tài liệu.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshDocs();
  }, []);

  const handlePickFile = (f: File | undefined | null) => {
    if (!f) return;
    if (f.size > MAX_SHARED_FILE_BYTES) {
      setUploadError('File vượt quá 50MB. Hãy nén nhỏ hoặc tách chương trước khi tải lên.');
      return;
    }
    setUploadFile(f);
    setUploadError(null);
    if (!title.trim()) {
      const cleanTitle = f.name
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      setTitle(cleanTitle);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || uploading) return;

    let resolvedCode = '';
    let resolvedName = '';
    if (courseChoice !== 'CUSTOM') {
      const [code, ...rest] = courseChoice.split('::');
      resolvedCode = code || '';
      resolvedName = rest.join('::') || code;
    } else {
      resolvedCode = customCourseCode.trim().toUpperCase();
      resolvedName = customCourseName.trim();
    }

    if (!title.trim()) {
      setUploadError('Hãy nhập tiêu đề tài liệu cho dễ tìm kiếm.');
      return;
    }
    if (!resolvedName && !resolvedCode) {
      setUploadError('Hãy chọn môn học hoặc nhập mã / tên môn học.');
      return;
    }

    setUploading(true);
    setUploadError(null);
    setSuccessNotice(null);

    try {
      const created = await uploadSharedStudyDocument({
        file: uploadFile,
        userId: authUserId,
        student: user,
        title: title.trim(),
        description: description.trim(),
        courseCode: resolvedCode,
        courseName: resolvedName || resolvedCode,
        docType,
        semesterLabel: semesterLabel.trim(),
      });

      setDocs((prev) => [created, ...prev]);
      setUploadFile(null);
      setTitle('');
      setDescription('');
      setShowUploadForm(false);
      setSuccessNotice(
        `Đã chia sẻ "${created.title}" lên kho tài liệu cộng đồng Bách khoa!`
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Không thể tải tài liệu lên lúc này.'
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownload = (doc: SharedStudyDocument) => {
    void recordSharedDocDownload(doc.id, authUserId).catch(() => undefined);
    setDocs((prev) =>
      prev.map((d) =>
        d.id === doc.id ? { ...d, downloadCount: d.downloadCount + 1 } : d
      )
    );
    const a = document.createElement('a');
    a.href = `${doc.publicUrl}?download=${encodeURIComponent(doc.fileName)}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.download = doc.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSendToAi = async (doc: SharedStudyDocument) => {
    setSendingToAiId(doc.id);
    try {
      const file = await fetchSharedDocAsFile(doc);
      onSendFileToAi(file, doc.courseCode, doc.courseName);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Không thể mở tài liệu sang AI.'
      );
    } finally {
      setSendingToAiId(null);
    }
  };

  const handleDelete = async (doc: SharedStudyDocument) => {
    if (deletingId) return;
    setDeletingId(doc.id);
    try {
      await deleteSharedStudyDocument(doc);
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
      if (previewDoc?.id === doc.id) setPreviewDoc(null);
      setSuccessNotice(`Đã xóa "${doc.title}" khỏi kho tài liệu chung.`);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể xóa tài liệu.');
    } finally {
      setDeletingId(null);
    }
  };

  // Distinct courses present in shared docs for filter dropdown
  const availableCourses = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of docs) {
      const key = (d.courseCode || d.courseName).trim();
      if (!key) continue;
      if (!map.has(key)) {
        map.set(
          key,
          d.courseCode && d.courseName && d.courseName !== d.courseCode
            ? `${d.courseCode} — ${d.courseName}`
            : d.courseName || d.courseCode
        );
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [docs]);

  // Count per doc_type (respecting search + course + mine filters for accuracy)
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: docs.length };
    for (const t of SHARED_DOC_TYPES) counts[t.id] = 0;
    for (const d of docs) {
      counts[d.docType] = (counts[d.docType] || 0) + 1;
    }
    return counts;
  }, [docs]);

  const filteredDocs = useMemo(() => {
    const q = normalizeVietnameseSearch(searchQuery);
    const list = docs.filter((d) => {
      if (filterType !== 'all' && d.docType !== filterType) return false;
      if (onlyMine && d.uploaderId !== authUserId) return false;
      if (
        onlyMyCurriculum &&
        (!d.courseCode || !myCourseCodesSet.has(d.courseCode.toUpperCase()))
      ) {
        return false;
      }
      if (filterCourse !== 'ALL') {
        const key = (d.courseCode || d.courseName).trim();
        if (key !== filterCourse) return false;
      }
      if (q) {
        const haystack = normalizeVietnameseSearch(
          `${d.title} ${d.courseCode} ${d.courseName} ${d.description} ${d.fileName} ${d.uploaderName} ${d.semesterLabel} ${getDocTypeMeta(d.docType).label}`
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'downloads') return b.downloadCount - a.downloadCount;
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'vi');
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [
    docs,
    searchQuery,
    filterType,
    filterCourse,
    onlyMine,
    onlyMyCurriculum,
    sortBy,
    authUserId,
    myCourseCodesSet,
  ]);

  const renderFileIcon = (doc: SharedStudyDocument) => {
    const ext = doc.fileName.toLowerCase();
    if (/\.(png|jpe?g|webp|gif)$/.test(ext)) {
      return <FileImage className="w-4 h-4 text-[#C95B1E]" />;
    }
    if (/\.(xlsx?|csv)$/.test(ext)) {
      return <FileSpreadsheet className="w-4 h-4 text-emerald-600" />;
    }
    if (/\.(zip|rar|7z)$/.test(ext)) {
      return <FileArchive className="w-4 h-4 text-amber-600" />;
    }
    return <FileText className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400" />;
  };

  return (
    <div className="space-y-5">
      {/* Top Action Strip */}
      <div className="studio-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0B4EA2]/10 dark:bg-sky-950/60 text-[#0B4EA2] dark:text-sky-400 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#1C1B18] dark:text-white">
              Kho tài liệu cộng đồng Bách khoa
            </h2>
            <p className="text-xs text-[#666157] dark:text-neutral-400 mt-0.5">
              Nơi sinh viên HCMUT chia sẻ giáo trình, slide, đề thi, sách bài tập & note ôn thi lên database chung ({docs.length} tài liệu đang mở).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshDocs()}
            disabled={loading}
            className="p-2 rounded-xl border border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-neutral-900 text-[#666157] hover:text-[#0B4EA2] cursor-pointer"
            title="Làm mới kho tài liệu"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowUploadForm((v) => !v);
              setUploadError(null);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer transition-colors shadow-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            {showUploadForm ? 'Đóng form tải lên' : 'Chia sẻ tài liệu'}
          </button>
        </div>
      </div>

      {successNotice && (
        <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {successNotice}
          </span>
          <button
            type="button"
            onClick={() => setSuccessNotice(null)}
            className="opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loadError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Upload Form Card */}
      {showUploadForm && (
        <form
          onSubmit={(e) => void handleUploadSubmit(e)}
          className="studio-card rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#ECE7DC] dark:border-[#24272E]">
            <div>
              <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-white">
                Tải tài liệu lên kho chung cho sinh viên HCMUT
              </h3>
              <p className="text-[11px] text-[#7A756A] mt-0.5">
                Tài liệu được lưu trực tiếp lên Supabase Storage & Database — mọi sinh viên đăng nhập BKStudy đều có thể tìm kiếm, xem và tải về.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowUploadForm(false)}
              className="p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Step 1: Dropzone */}
          <div
            onClick={() => !uploading && fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploading) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (!uploading) handlePickFile(e.dataTransfer.files?.[0]);
            }}
            className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer ${
              dragOver
                ? 'border-[#0B4EA2] bg-sky-50/70 dark:bg-sky-950/30'
                : 'border-[#DDD7CA] dark:border-neutral-700 bg-[#FAF8F4] dark:bg-[#13151A] hover:border-[#0B4EA2]/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.txt,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => handlePickFile(e.target.files?.[0])}
            />
            {uploadFile ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#1A1D24] border border-[#E6E1D6] dark:border-neutral-700 text-xs font-medium text-[#0B4EA2] dark:text-sky-300">
                  <FileText className="w-4 h-4" />
                  <span>{uploadFile.name}</span>
                  <span className="font-mono text-[11px] opacity-70">
                    ({formatFileSize(uploadFile.size)})
                  </span>
                </span>
                <span className="text-[11px] text-[#8E887B]">Nhấp để đổi file</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Upload className="w-6 h-6 text-[#0B4EA2] dark:text-sky-400 mx-auto" />
                <div className="text-sm font-medium text-[#1C1B18] dark:text-white">
                  Kéo thả hoặc chọn file tài liệu muốn chia sẻ
                </div>
                <div className="text-xs text-[#8E887B]">
                  Hỗ trợ .pdf, .pptx, .docx, .xlsx, .zip, hình ảnh (tối đa 50MB)
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Loại tài liệu (Mandatory Visual Picker) */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#1C1B18] dark:text-neutral-200">
              Loại tài liệu <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {SHARED_DOC_TYPES.map((opt) => {
                const selected = docType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDocType(opt.id)}
                    className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#0B4EA2] bg-sky-50/70 dark:bg-sky-950/35 ring-1 ring-[#0B4EA2]/30'
                        : 'border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2]/50'
                    }`}
                  >
                    <div
                      className={`text-xs font-semibold ${
                        selected
                          ? 'text-[#0B4EA2] dark:text-sky-300'
                          : 'text-[#1C1B18] dark:text-white'
                      }`}
                    >
                      {opt.label}
                    </div>
                    <div className="text-[10.5px] text-[#7A756A] dark:text-neutral-400 mt-0.5 line-clamp-2 leading-snug">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Course + Title + Semester + Description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400 mb-1">
                Môn học <span className="text-rose-500">*</span>
              </label>
              <select
                value={courseChoice}
                onChange={(e) => setCourseChoice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-sm text-[#1C1B18] dark:text-white"
              >
                {sortedCourses.map((c) => (
                  <option key={c.id} value={`${c.code}::${c.name}`}>
                    {c.code} — {c.name}
                  </option>
                ))}
                <option value="CUSTOM">Môn khác (tự nhập mã & tên môn)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400 mb-1">
                Học kỳ / Phiên bản (tùy chọn)
              </label>
              <input
                type="text"
                value={semesterLabel}
                onChange={(e) => setSemesterLabel(e.target.value)}
                placeholder="VD: HK261, HK252, Bản 2026..."
                className="w-full px-3 py-2 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-sm text-[#1C1B18] dark:text-white"
              />
            </div>

            {courseChoice === 'CUSTOM' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400 mb-1">
                    Mã môn học
                  </label>
                  <input
                    type="text"
                    value={customCourseCode}
                    onChange={(e) =>
                      setCustomCourseCode(e.target.value.toUpperCase())
                    }
                    placeholder="VD: MT1003, PH1003, EE1007..."
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-sm font-mono text-[#1C1B18] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400 mb-1">
                    Tên môn học
                  </label>
                  <input
                    type="text"
                    value={customCourseName}
                    onChange={(e) => setCustomCourseName(e.target.value)}
                    placeholder="VD: Giải tích 1, Vật lý 1..."
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-sm text-[#1C1B18] dark:text-white"
                  />
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400 mb-1">
                Tiêu đề tài liệu <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Đề thi cuối kỳ Giải tích 1 HK251 (có lời giải chi tiết)"
                className="w-full px-3 py-2 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-sm text-[#1C1B18] dark:text-white focus:outline-none focus:border-[#0B4EA2]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#666157] dark:text-neutral-400 mb-1">
                Ghi chú ngắn (tùy chọn)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="VD: Giảng viên dạy lớp L03, tổng hợp đầy đủ 5 chương + công thức..."
                className="w-full px-3 py-2 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-sm text-[#1C1B18] dark:text-white focus:outline-none focus:border-[#0B4EA2]"
              />
            </div>
          </div>

          {uploadError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-[#7A756A]">
              Đăng dưới tên: <strong className="text-[#1C1B18] dark:text-white">{user.fullName}</strong> ({user.cohort})
            </span>
            <button
              type="submit"
              disabled={!uploadFile || uploading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-45 text-white text-xs font-medium cursor-pointer shadow-xs"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang tải lên database...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  Đăng tải lên kho chung
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Search & Multi-Facet Filter Bar */}
      <section className="studio-card rounded-2xl p-4 space-y-3.5">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_210px_150px] gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8E887B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên tài liệu, mã môn (MT1003, PH1003...), môn học, người đăng..."
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-[#E6E1D6] dark:border-neutral-700 bg-[#FAF8F4] dark:bg-[#13151A] text-xs text-[#1C1B18] dark:text-white placeholder:text-[#9A9488] focus:outline-none focus:border-[#0B4EA2] focus:bg-white dark:focus:bg-[#1A1D24]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={filterCourse}
            onChange={(e) => setFilterCourse(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-white"
          >
            <option value="ALL">Tất cả môn học ({availableCourses.length})</option>
            {availableCourses.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'newest' | 'downloads' | 'title')
            }
            className="px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs text-[#1C1B18] dark:text-white"
          >
            <option value="newest">Mới nhất</option>
            <option value="downloads">Tải nhiều nhất</option>
            <option value="title">Tên A → Z</option>
          </select>
        </div>

        {/* Category Filter Pills (Loại tài liệu) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                filterType === 'all'
                  ? 'bg-[#1C1B18] dark:bg-white text-white dark:text-[#1C1B18]'
                  : 'bg-[#F4F1EA] dark:bg-[#1D2027] text-[#524E46] dark:text-neutral-300 hover:bg-[#EAE5DA]'
              }`}
            >
              Tất cả ({typeCounts.all || 0})
            </button>
            {SHARED_DOC_TYPES.map((t) => {
              const active = filterType === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterType(t.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0B4EA2] text-white'
                      : 'bg-[#F4F1EA] dark:bg-[#1D2027] text-[#524E46] dark:text-neutral-300 hover:bg-[#EAE5DA]'
                  }`}
                >
                  {t.shortLabel} ({typeCounts[t.id] || 0})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-[#666157] dark:text-neutral-400">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyMyCurriculum}
                onChange={(e) => setOnlyMyCurriculum(e.target.checked)}
                className="accent-[#0B4EA2]"
              />
              Môn ngành tôi
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyMine}
                onChange={(e) => setOnlyMine(e.target.checked)}
                className="accent-[#0B4EA2]"
              />
              Tôi đã đăng
            </label>
          </div>
        </div>
      </section>

      {/* Documents List */}
      {loading ? (
        <div className="studio-card rounded-2xl py-14 flex items-center justify-center gap-2.5 text-xs text-[#7A756A]">
          <Loader2 className="w-4 h-4 animate-spin text-[#0B4EA2]" />
          Đang tải kho tài liệu cộng đồng...
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="studio-card rounded-2xl py-14 px-6 text-center space-y-3">
          <FolderOpen className="w-9 h-9 text-[#B4AEA2] mx-auto" />
          <div className="space-y-1">
            <div className="text-sm font-semibold text-[#1C1B18] dark:text-white">
              {docs.length === 0
                ? 'Kho tài liệu cộng đồng chưa có tệp nào'
                : 'Không tìm thấy tài liệu khớp với bộ lọc'}
            </div>
            <p className="text-xs text-[#7A756A] max-w-md mx-auto">
              {docs.length === 0
                ? 'Hãy là người đầu tiên chia sẻ giáo trình, slide hoặc đề thi để các bạn sinh viên Bách khoa cùng học tập nhé!'
                : 'Thử xóa từ khóa tìm kiếm hoặc chọn "Tất cả" loại tài liệu.'}
            </p>
          </div>
          {docs.length === 0 ? (
            <button
              type="button"
              onClick={() => setShowUploadForm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Chia sẻ tài liệu đầu tiên
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setFilterType('all');
                setFilterCourse('ALL');
                setOnlyMine(false);
                setOnlyMyCurriculum(false);
              }}
              className="px-3.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 text-xs font-medium text-[#0B4EA2] dark:text-sky-400 cursor-pointer"
            >
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredDocs.map((doc) => {
            const typeMeta = getDocTypeMeta(doc.docType);
            const isOwner = doc.uploaderId === authUserId;
            return (
              <article
                key={doc.id}
                className="studio-card rounded-2xl p-4 flex flex-col justify-between gap-3.5 hover:border-[#0B4EA2]/50 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      {doc.courseCode && (
                        <span className="font-mono text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-[#0B4EA2]/8 dark:bg-sky-950/50 text-[#0B4EA2] dark:text-sky-300">
                          {doc.courseCode}
                        </span>
                      )}
                      {doc.semesterLabel && (
                        <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded-md bg-[#F2EFE8] dark:bg-neutral-800 text-[#666157] dark:text-neutral-400">
                          {doc.semesterLabel}
                        </span>
                      )}
                    </div>

                    {isOwner && (
                      <button
                        type="button"
                        disabled={deletingId === doc.id}
                        onClick={() => void handleDelete(doc)}
                        className="p-1 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                        title="Xóa tài liệu bạn đã đăng"
                      >
                        {deletingId === doc.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  <div>
                    <h3 className="font-semibold text-[14.5px] text-[#1C1B18] dark:text-white leading-snug line-clamp-2">
                      {doc.title}
                    </h3>
                    {doc.courseName && (
                      <div className="text-xs text-[#666157] dark:text-neutral-400 mt-0.5 inline-flex items-center gap-1">
                        <BookOpen className="w-3 h-3 opacity-70" />
                        <span>{doc.courseName}</span>
                      </div>
                    )}
                    {doc.description && (
                      <p className="text-xs text-[#7A756A] dark:text-neutral-400 mt-1.5 line-clamp-2 leading-relaxed">
                        {doc.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E887B] dark:text-neutral-500 pt-1">
                    <span className="inline-flex items-center gap-1.5 truncate max-w-[60%]">
                      {renderFileIcon(doc)}
                      <span className="font-mono">
                        {getFileExtension(doc.fileName)} · {formatFileSize(doc.fileSizeBytes)}
                      </span>
                    </span>
                    <span className="truncate">
                      {doc.uploaderName}
                      {doc.uploaderCohort ? ` (${doc.uploaderCohort})` : ''} ·{' '}
                      {formatDateVi(doc.createdAt)}
                    </span>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EFECE4] dark:border-[#23262E]">
                  <span className="text-[11px] font-mono text-[#7A756A] dark:text-neutral-400 inline-flex items-center gap-1">
                    <Download className="w-3 h-3" />
                    {doc.downloadCount} lượt tải
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isPreviewable(doc) && (
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#0B4EA2] text-[11.5px] font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                        Xem
                      </button>
                    )}

                    {isAiAnalyzable(doc) && (
                      <button
                        type="button"
                        disabled={sendingToAiId === doc.id}
                        onClick={() => void handleSendToAi(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] hover:border-[#C95B1E] disabled:opacity-50 text-[11.5px] font-medium text-[#1C1B18] dark:text-neutral-200 cursor-pointer"
                        title="Mở sang tab Phân tích AI để tóm tắt & tạo bài tập"
                      >
                        {sendingToAiId === doc.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C95B1E]" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-[#C95B1E]" />
                        )}
                        Ôn bằng AI
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDownload(doc)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] text-white text-[11.5px] font-medium cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Tải về
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Inline PDF / Image Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="w-full max-w-5xl h-[86vh] bg-white dark:bg-[#14161A] rounded-2xl border border-[#E6E1D6] dark:border-neutral-800 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#ECE7DC] dark:border-neutral-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#1C1B18] dark:text-white truncate">
                  {previewDoc.title}
                </div>
                <div className="text-[11px] text-[#7A756A] truncate">
                  {previewDoc.courseCode ? `${previewDoc.courseCode} — ` : ''}
                  {previewDoc.courseName} · {previewDoc.fileName} (
                  {formatFileSize(previewDoc.fileSizeBytes)})
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 hover:border-[#0B4EA2]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Tab mới
                </a>
                <button
                  type="button"
                  onClick={() => handleDownload(previewDoc)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải về
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-neutral-100 dark:bg-neutral-950 overflow-auto flex items-center justify-center">
              {previewDoc.mimeType.startsWith('image/') ||
              /\.(png|jpe?g|webp|gif)$/i.test(previewDoc.fileName) ? (
                <img
                  src={previewDoc.publicUrl}
                  alt={previewDoc.title}
                  className="max-w-full max-h-full object-contain p-4"
                />
              ) : (
                <iframe
                  src={previewDoc.publicUrl}
                  title={previewDoc.title}
                  className="w-full h-full border-0"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
