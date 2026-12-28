import { supabase } from './supabaseClient';
import type { SharedDocType, SharedStudyDocument, StudentUser } from '../types';

export const SHARED_MATERIALS_BUCKET = 'shared-materials';
export const MAX_SHARED_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

export interface SharedDocTypeOption {
  id: SharedDocType;
  label: string;
  shortLabel: string;
  desc: string;
  badgeClass: string;
}

export const SHARED_DOC_TYPES: SharedDocTypeOption[] = [
  {
    id: 'giao-trinh',
    label: 'Giáo trình',
    shortLabel: 'Giáo trình',
    desc: 'Sách giáo trình chính thức, tài liệu tham khảo môn học',
    badgeClass:
      'bg-blue-50 text-[#0B4EA2] border-blue-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900',
  },
  {
    id: 'slide',
    label: 'Slide bài giảng',
    shortLabel: 'Slide',
    desc: 'Bài giảng PowerPoint / PDF của giảng viên trên lớp',
    badgeClass:
      'bg-orange-50 text-[#C95B1E] border-orange-200/80 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-900',
  },
  {
    id: 'bai-tap',
    label: 'Sách / Đề bài tập',
    shortLabel: 'Bài tập',
    desc: 'Sách bài tập, bài tập lớn/nhỏ, lời giải tham khảo',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  },
  {
    id: 'de-thi',
    label: 'Đề thi giữa kỳ / cuối kỳ',
    shortLabel: 'Đề thi',
    desc: 'Đề thi các học kỳ trước kèm đáp án / hướng dẫn giải',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
  },
  {
    id: 'tom-tat',
    label: 'Tóm tắt / Note ôn thi',
    shortLabel: 'Tóm tắt',
    desc: 'Bảng công thức, sơ đồ tư duy, note ôn thi tổng hợp',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  },
  {
    id: 'btl-lab',
    label: 'Mẫu BTL / Thí nghiệm',
    shortLabel: 'BTL / Lab',
    desc: 'Báo cáo thí nghiệm, mẫu BTL, code mô phỏng tham khảo',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-900',
  },
  {
    id: 'khac',
    label: 'Tài liệu khác',
    shortLabel: 'Khác',
    desc: 'Đề cương môn học, phần mềm hướng dẫn, tài liệu bổ trợ',
    badgeClass:
      'bg-stone-100 text-stone-700 border-stone-200/80 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700',
  },
];

export function getDocTypeMeta(type: SharedDocType): SharedDocTypeOption {
  return (
    SHARED_DOC_TYPES.find((t) => t.id === type) ||
    SHARED_DOC_TYPES[SHARED_DOC_TYPES.length - 1]
  );
}

export function normalizeVietnameseSearch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildSafeStorageFilename(originalName: string): string {
  const parts = originalName.split('.');
  const ext = parts.length > 1 ? parts.pop()!.toLowerCase().replace(/[^a-z0-9]/g, '') : 'bin';
  const base = parts
    .join('.')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return `${Date.now()}_${base || 'tailieu'}.${ext || 'pdf'}`;
}

interface RawSharedRow {
  id: string;
  uploader_id: string;
  uploader_name: string;
  uploader_cohort: string;
  uploader_faculty: string;
  title: string;
  description: string;
  course_code: string;
  course_name: string;
  doc_type: SharedDocType;
  semester_label: string;
  file_name: string;
  file_path: string;
  file_size_bytes: number;
  mime_type: string;
  download_count: number;
  created_at: string;
  shared_doc_downloads?: { count: number }[];
}

function mapRow(row: RawSharedRow): SharedStudyDocument {
  const publicUrl = supabase
    ? supabase.storage.from(SHARED_MATERIALS_BUCKET).getPublicUrl(row.file_path).data
        .publicUrl
    : '';
  const loggedDownloads = row.shared_doc_downloads?.[0]?.count ?? 0;
  return {
    id: row.id,
    uploaderId: row.uploader_id,
    uploaderName: row.uploader_name,
    uploaderCohort: row.uploader_cohort || '',
    uploaderFaculty: row.uploader_faculty || '',
    title: row.title,
    description: row.description || '',
    courseCode: row.course_code || '',
    courseName: row.course_name || '',
    docType: row.doc_type,
    semesterLabel: row.semester_label || '',
    fileName: row.file_name,
    filePath: row.file_path,
    fileSizeBytes: Number(row.file_size_bytes || 0),
    mimeType: row.mime_type || 'application/octet-stream',
    downloadCount: Number(row.download_count || 0) + Number(loggedDownloads || 0),
    publicUrl,
    createdAt: row.created_at,
  };
}

export async function listSharedStudyDocuments(): Promise<SharedStudyDocument[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('shared_study_documents')
    .select('*, shared_doc_downloads(count)')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    throw new Error(`Không thể tải kho tài liệu cộng đồng: ${error.message}`);
  }
  return ((data || []) as unknown as RawSharedRow[]).map(mapRow);
}

export async function uploadSharedStudyDocument(params: {
  file: File;
  userId: string;
  student: StudentUser;
  title: string;
  description: string;
  courseCode: string;
  courseName: string;
  docType: SharedDocType;
  semesterLabel: string;
}): Promise<SharedStudyDocument> {
  if (!supabase) {
    throw new Error('Chưa kết nối Supabase.');
  }
  if (params.file.size > MAX_SHARED_FILE_BYTES) {
    throw new Error('Dung lượng file vượt quá giới hạn 50MB mỗi tài liệu.');
  }

  const safeName = buildSafeStorageFilename(params.file.name);
  const filePath = `${params.userId}/${safeName}`;

  const { error: uploadErr } = await supabase.storage
    .from(SHARED_MATERIALS_BUCKET)
    .upload(filePath, params.file, {
      contentType: params.file.type || 'application/octet-stream',
      upsert: false,
    });

  if (uploadErr) {
    throw new Error(`Không thể tải file lên kho lưu trữ: ${uploadErr.message}`);
  }

  const { data, error: insertErr } = await supabase
    .from('shared_study_documents')
    .insert({
      uploader_id: params.userId,
      uploader_name: params.student.fullName,
      uploader_cohort: params.student.cohort,
      uploader_faculty: params.student.facultyName,
      title: params.title.trim(),
      description: params.description.trim(),
      course_code: params.courseCode.trim().toUpperCase(),
      course_name: params.courseName.trim(),
      doc_type: params.docType,
      semester_label: params.semesterLabel.trim(),
      file_name: params.file.name,
      file_path: filePath,
      file_size_bytes: params.file.size,
      mime_type: params.file.type || 'application/octet-stream',
    })
    .select('*, shared_doc_downloads(count)')
    .single();

  if (insertErr) {
    // Clean up orphaned storage file if DB insert fails
    await supabase.storage.from(SHARED_MATERIALS_BUCKET).remove([filePath]);
    throw new Error(`Không thể lưu thông tin tài liệu vào database: ${insertErr.message}`);
  }

  return mapRow(data as unknown as RawSharedRow);
}

export async function deleteSharedStudyDocument(
  doc: SharedStudyDocument
): Promise<void> {
  if (!supabase) return;

  const { error: dbErr } = await supabase
    .from('shared_study_documents')
    .delete()
    .eq('id', doc.id);

  if (dbErr) {
    throw new Error(`Không thể xóa tài liệu: ${dbErr.message}`);
  }

  // Best-effort remove from storage bucket
  await supabase.storage.from(SHARED_MATERIALS_BUCKET).remove([doc.filePath]);
}

export async function recordSharedDocDownload(
  docId: string,
  userId: string
): Promise<void> {
  if (!supabase || !userId) return;
  await supabase
    .from('shared_doc_downloads')
    .insert({ doc_id: docId, user_id: userId });
}

export async function fetchSharedDocAsFile(doc: SharedStudyDocument): Promise<File> {
  const resp = await fetch(doc.publicUrl);
  if (!resp.ok) {
    throw new Error('Không thể tải file từ kho cộng đồng để phân tích.');
  }
  const blob = await resp.blob();
  return new File([blob], doc.fileName, {
    type: doc.mimeType || blob.type || 'application/pdf',
  });
}
