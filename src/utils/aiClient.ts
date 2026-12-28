import type {
  GpaAdvisorReport,
  SlideItem,
  SpecialGradeCode,
  StudyMaterialItem,
  ThesisAiReview,
  TranscriptEntry,
} from '../types';
import { lookupCatalogCourse } from '../data/hcmutCurriculum';
import { roundScore10, shouldDefaultIncludeInGpa } from './hcmutGrades';
import { supabase } from './supabaseClient';

export type GeminiModelChoice = 'gemini-helium' | 'gemini-3.5-flash-lite';

export interface AiAttachment {
  kind: 'image' | 'document';
  mimeType: string;
  data: string; // raw base64 without data: prefix
  fileName?: string;
}

export async function fileToAiAttachment(file: File): Promise<AiAttachment> {
  const lower = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
  const mimeType = isPdf
    ? 'application/pdf'
    : file.type || (lower.endsWith('.png') ? 'image/png' : 'image/jpeg');

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return {
    kind: isPdf ? 'document' : 'image',
    mimeType,
    data: btoa(binary),
    fileName: file.name,
  };
}

async function invokeGeminiBackend<T>(payload: Record<string, unknown>): Promise<T> {
  // 1. Prefer deployed Supabase Edge Function when signed in
  if (supabase) {
    try {
      const { data, error } = await supabase.functions.invoke('gemini-assistant', {
        body: payload,
      });

      if (!error && data && !(data as { error?: string }).error) {
        return data as T;
      }

      // If Edge Function explicitly returned a user/Gemini error (not missing secret), check whether local proxy is available
      const isLocalDev =
        typeof window !== 'undefined' &&
        (window.location.hostname === '127.0.0.1' ||
          window.location.hostname === 'localhost');

      if (!isLocalDev) {
        const msg =
          (data as { error?: string } | null)?.error ||
          error?.message ||
          'Không thể gọi trợ lý Gemini.';
        throw new Error(msg);
      }
    } catch (edgeErr) {
      const isLocalDev =
        typeof window !== 'undefined' &&
        (window.location.hostname === '127.0.0.1' ||
          window.location.hostname === 'localhost');
      if (!isLocalDev) {
        throw edgeErr;
      }
    }
  }

  // 2. Local dev server-side middleware fallback (/api/gemini — key stays strictly server-side)
  const resp = await fetch('/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok || json.error) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : `Lỗi máy chủ AI (${resp.status}).`
    );
  }
  return json as T;
}

export async function askGeminiTutor(params: {
  prompt: string;
  model: GeminiModelChoice;
  previousInteractionId?: string | null;
  attachments?: AiAttachment[];
  studentContext?: string;
}): Promise<{ text: string; interactionId: string | null; model: string }> {
  return invokeGeminiBackend({
    action: 'chat',
    prompt: params.prompt,
    model: params.model,
    previousInteractionId: params.previousInteractionId || undefined,
    attachments: params.attachments?.map((a) => ({
      kind: a.kind,
      mimeType: a.mimeType,
      data: a.data,
    })),
    studentContext: params.studentContext,
  });
}

const VALID_SPECIAL_CODES = new Set<SpecialGradeCode>([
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

export async function parseTranscriptWithGemini(params: {
  attachments: AiAttachment[];
  rawText?: string;
}): Promise<{ entries: TranscriptEntry[]; model: string }> {
  const data = await invokeGeminiBackend<{
    entries: Array<{
      semester: string;
      semesterCode: string;
      courseCode: string;
      courseName: string;
      credits: number;
      score10: number | null;
      specialCode?: string | null;
    }>;
    model: string;
  }>({
    action: 'parse_transcript',
    model: 'gemini-helium',
    attachments: params.attachments.map((a) => ({
      kind: a.kind,
      mimeType: a.mimeType,
      data: a.data,
    })),
    rawText: params.rawText,
  });

  const normalized: TranscriptEntry[] = (data.entries || [])
    .filter((item) => item && item.courseCode)
    .map((item, idx) => {
      const code = String(item.courseCode).trim().toUpperCase();
      const catalog = lookupCatalogCourse(code);
      const credits =
        typeof item.credits === 'number' && Number.isFinite(item.credits) && item.credits >= 0
          ? Math.round(item.credits)
          : catalog?.credits ?? 3;

      const rawSpecial = item.specialCode
        ? String(item.specialCode).trim().toUpperCase()
        : '';
      const specialCode = VALID_SPECIAL_CODES.has(rawSpecial as SpecialGradeCode)
        ? (rawSpecial as SpecialGradeCode)
        : undefined;

      const score10 =
        !specialCode &&
        typeof item.score10 === 'number' &&
        Number.isFinite(item.score10) &&
        item.score10 >= 0 &&
        item.score10 <= 10
          ? roundScore10(item.score10)
          : null;

      return {
        id: `tr-ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        semester: String(item.semester || 'Bảng điểm chung').trim(),
        semesterCode: String(item.semesterCode || '00000').trim(),
        courseCode: code,
        courseName: catalog?.name || String(item.courseName || code).trim(),
        credits,
        score10,
        specialCode,
        includeInGpa: shouldDefaultIncludeInGpa(code, credits, score10, specialCode),
      };
    });

  return { entries: normalized, model: data.model };
}

export async function analyzeStudyDocumentWithGemini(params: {
  mode: 'summary' | 'exercises' | 'both';
  courseCode: string;
  courseName: string;
  fileName: string;
  model: GeminiModelChoice;
  attachments?: AiAttachment[];
  extractedText?: string;
  pageRangeLabel?: string;
  extraInstruction?: string;
}): Promise<{
  title: string;
  summary?: StudyMaterialItem['summary'];
  exercises?: StudyMaterialItem['exercises'];
  model: string;
  distilledFallbackUsed?: boolean;
}> {
  const data = await invokeGeminiBackend<{
    result: {
      title?: string;
      summary?: StudyMaterialItem['summary'] | null;
      exercises?: StudyMaterialItem['exercises'] | null;
    };
    model: string;
    distilledFallbackUsed?: boolean;
  }>({
    action: 'analyze_document',
    mode: params.mode,
    courseCode: params.courseCode,
    courseName: params.courseName,
    fileName: params.fileName,
    model: params.model,
    attachments: params.attachments?.map((a) => ({
      kind: a.kind,
      mimeType: a.mimeType,
      data: a.data,
    })),
    extractedText: params.extractedText,
    pageRangeLabel: params.pageRangeLabel,
    extraInstruction: params.extraInstruction,
  });

  return {
    title: data.result?.title || params.fileName,
    summary: data.result?.summary || undefined,
    exercises: data.result?.exercises || undefined,
    model: data.model,
    distilledFallbackUsed: data.distilledFallbackUsed,
  };
}

export async function generateGpaStudyPlanWithGemini(params: {
  model?: GeminiModelChoice;
  context: Record<string, unknown>;
}): Promise<{ report: GpaAdvisorReport; model: string }> {
  return invokeGeminiBackend({
    action: 'gpa_advisor',
    model: params.model || 'gemini-helium',
    context: params.context,
  });
}

export async function runThesisOutlineWithGemini(params: {
  titleVi: string;
  titleEn?: string;
  facultyName: string;
  majorName: string;
  extraInstruction?: string;
}): Promise<{
  result: {
    suggestedTitleEn?: string;
    sections: { id: string; title: string; content: string }[];
  };
  model: string;
}> {
  return invokeGeminiBackend({
    action: 'thesis_assist',
    task: 'outline',
    model: 'gemini-helium',
    ...params,
  });
}

export async function runThesisTextAssistWithGemini(params: {
  task: 'draft_section' | 'polish_section' | 'references';
  titleVi: string;
  titleEn?: string;
  facultyName: string;
  majorName: string;
  sectionTitle: string;
  currentContent: string;
  extraInstruction?: string;
}): Promise<{ text: string; model: string }> {
  return invokeGeminiBackend({
    action: 'thesis_assist',
    model: 'gemini-helium',
    ...params,
  });
}

export async function runThesisReviewWithGemini(params: {
  titleVi: string;
  facultyName: string;
  majorName: string;
  allSectionsSummary: string;
}): Promise<{ review: Omit<ThesisAiReview, 'reviewedAt'>; model: string }> {
  return invokeGeminiBackend({
    action: 'thesis_assist',
    task: 'review',
    model: 'gemini-helium',
    ...params,
  });
}

export type BtlAiTone = 'academic' | 'technical' | 'concise';
export type BtlAiLength = 'short' | 'medium' | 'detailed';

export interface BtlAiReviewResult {
  score10: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  defenseQuestions: string[];
}

export async function runBtlOutlineWithGemini(params: {
  courseCode: string;
  courseName: string;
  topicTitle: string;
  facultyName: string;
  memberCount: number;
  tone?: BtlAiTone;
  length?: BtlAiLength;
  simTool?: string;
  extraInstruction?: string;
}): Promise<{
  result: {
    sections: { id: string; title: string; content: string }[];
    suggestedTasks?: string[];
  };
  model: string;
}> {
  return invokeGeminiBackend({
    action: 'btl_assist',
    task: 'outline',
    model: 'gemini-helium',
    ...params,
  });
}

export async function runBtlTextAssistWithGemini(params: {
  task:
    | 'draft_section'
    | 'expand_section'
    | 'shorten_section'
    | 'add_example_code'
    | 'polish_section'
    | 'references';
  courseCode: string;
  courseName: string;
  topicTitle: string;
  facultyName: string;
  sectionTitle: string;
  currentContent: string;
  tone?: BtlAiTone;
  length?: BtlAiLength;
  simTool?: string;
  extraInstruction?: string;
}): Promise<{ text: string; model: string }> {
  return invokeGeminiBackend({
    action: 'btl_assist',
    model: 'gemini-helium',
    ...params,
  });
}

export async function runBtlReviewWithGemini(params: {
  courseCode: string;
  courseName: string;
  topicTitle: string;
  facultyName: string;
  allSectionsSummary: string;
}): Promise<{ review: BtlAiReviewResult; model: string }> {
  return invokeGeminiBackend({
    action: 'btl_assist',
    task: 'review_btl',
    model: 'gemini-helium',
    ...params,
  });
}

export interface ExtractedSlideMetadata {
  title?: string;
  subjectName?: string;
  classGroupLabel?: string;
  advisorName?: string;
  dateLabel?: string;
  members?: {
    fullName: string;
    studentId: string;
    contributionPct?: number;
  }[];
}

export type SlideAiStyle = 'academic' | 'minimal' | 'technical';
export type SlideAiDensity = 'concise' | 'balanced' | 'detailed';
export type SlideAiLanguage = 'vi' | 'bilingual' | 'en';
export type SlideEditAction =
  | 'shorten'
  | 'expand'
  | 'restyle_layout'
  | 'add_formula'
  | 'write_script';

export async function generateSlidesDeckWithGemini(params: {
  topicTitle?: string;
  subjectName?: string;
  slideCount: number;
  sourceOutline?: string;
  fileName?: string;
  extraInstruction?: string;
  style?: SlideAiStyle;
  density?: SlideAiDensity;
  language?: SlideAiLanguage;
  attachments?: AiAttachment[];
}): Promise<{
  metadata?: ExtractedSlideMetadata;
  slides: Omit<SlideItem, 'id'>[];
  model: string;
}> {
  return invokeGeminiBackend({
    action: 'slides_assist',
    task: 'generate_deck',
    model: 'gemini-helium',
    ...params,
  });
}

export async function polishSlideWithGemini(params: {
  slide: SlideItem;
  editAction?: SlideEditAction;
  extraInstruction?: string;
}): Promise<{ slide: Partial<SlideItem>; model: string }> {
  return invokeGeminiBackend({
    action: 'slides_assist',
    task: 'polish_slide',
    model: 'gemini-helium',
    ...params,
  });
}
