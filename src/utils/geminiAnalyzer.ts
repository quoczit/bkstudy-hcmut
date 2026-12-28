import type {
  Course,
  DifficultyLevel,
  DocumentCategory,
  ExerciseBook,
  ExerciseHint,
  ExerciseQuestion,
  KnowledgeSummary,
  SolutionStep,
  UploadedDocument,
} from '../types';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

async function callGeminiJson<T>(params: {
  apiKey: string;
  model: string;
  parts: GeminiPart[];
}): Promise<T> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model || 'gemini-2.5-flash'
  )}:generateContent?key=${encodeURIComponent(params.apiKey.trim())}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: params.parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API lỗi (${res.status}): ${errText.slice(0, 260)}`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini API không trả về nội dung JSON hợp lệ.');
  }

  const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

export async function testGeminiConnection(apiKey: string, model: string): Promise<{ ok: boolean; message: string }> {
  try {
    const result = await callGeminiJson<{ status: string; greeting: string }>({
      apiKey,
      model,
      parts: [
        {
          text: 'Trả về JSON dạng {"status": "ok", "greeting": "Kết nối Gemini thành công cho BKStudy HCMUT!"}',
        },
      ],
    });
    return { ok: true, message: result.greeting || 'Kết nối Gemini API thành công!' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Không thể kết nối đến Gemini API.',
    };
  }
}

interface RawGeminiSummaryPayload {
  chapters: {
    chapterTitle: string;
    overview: string;
    keyConcepts: { term: string; definition: string }[];
    formulas: { name: string; latex: string; variables: string; note?: string }[];
    takeaways: string[];
    examTips: string[];
    flashcards: { front: string; back: string }[];
  }[];
}

export async function analyzeKnowledgeWithGemini(params: {
  apiKey: string;
  model: string;
  course: Course;
  documentId: string;
  documentTitle: string;
  category: DocumentCategory;
  rawText: string;
  base64Data?: string;
  mimeType?: string;
}): Promise<KnowledgeSummary[]> {
  const prompt = `Bạn là trợ giảng học thuật xuất sắc tại Trường Đại học Bách Khoa TP.HCM (HCMUT).
Hãy đọc kỹ tài liệu môn "${params.course.code} — ${params.course.name}" có tên "${params.documentTitle}" và tổng hợp kiến thức thành tóm tắt học tập chuẩn xác, dễ ôn thi bằng tiếng Việt.

YÊU CẦU QUAN TRỌNG:
1. Chia tóm tắt theo từng chương/phần có trong tài liệu (tối đa 8 chương quan trọng nhất).
2. Mọi công thức toán/lý phải viết bằng LaTeX sạch (trong trường "latex" KHÔNG cần dấu $ bao ngoài; trong văn bản bình thường bọc công thức inline bằng $...$).
3. Trả về JSON đúng cấu trúc sau:
{
  "chapters": [
    {
      "chapterTitle": "Chương 1: ...",
      "overview": "Tóm tắt súc tích 2-4 câu về nội dung cốt lõi chương này",
      "keyConcepts": [
        { "term": "Tên khái niệm / định luật", "definition": "Định nghĩa rõ ràng, ngắn gọn, có thể kèm $LaTeX$" }
      ],
      "formulas": [
        { "name": "Tên công thức", "latex": "F = m a", "variables": "Giải thích các đại lượng và đơn vị SI", "note": "Điều kiện áp dụng (nếu có)" }
      ],
      "takeaways": ["Ý chính cần nhớ 1", "Ý chính cần nhớ 2"],
      "examTips": ["Mẹo làm bài / lỗi hay sai khi thi Bách Khoa"],
      "flashcards": [
        { "front": "Câu hỏi ôn tập ngắn gọn", "back": "Đáp án/công thức ngắn gọn" }
      ]
    }
  ]
}`;

  const parts: GeminiPart[] = [{ text: prompt }];
  if (params.base64Data && params.mimeType && (params.mimeType === 'application/pdf' || params.mimeType.startsWith('image/'))) {
    parts.push({ inlineData: { mimeType: params.mimeType, data: params.base64Data } });
  } else {
    parts.push({ text: `NỘI DUNG TÀI LIỆU:\n${params.rawText.slice(0, 90000)}` });
  }

  const parsed = await callGeminiJson<RawGeminiSummaryPayload>({
    apiKey: params.apiKey,
    model: params.model,
    parts,
  });

  const chapters = parsed.chapters ?? [];
  return chapters.map((ch, idx) => ({
    id: uid('sum'),
    courseId: params.course.id,
    documentId: params.documentId,
    sourceTitle: params.documentTitle,
    sourceCategory: params.category,
    chapterTitle: ch.chapterTitle || `Phần ${idx + 1}`,
    order: idx + 1,
    overview: ch.overview || '',
    keyConcepts: ch.keyConcepts || [],
    formulas: (ch.formulas || []).map((f) => ({
      id: uid('fm'),
      name: f.name,
      latex: f.latex.replace(/^\$\$?|\$\$?$/g, '').trim(),
      variables: f.variables || '',
      note: f.note,
    })),
    takeaways: ch.takeaways || [],
    examTips: ch.examTips || [],
    flashcards: (ch.flashcards || []).map((fc) => ({
      id: uid('fc'),
      front: fc.front,
      back: fc.back,
    })),
    createdAt: Date.now(),
  }));
}

interface RawGeminiExercisePayload {
  bookTitle?: string;
  bookSubtitle?: string;
  questions: {
    chapter: string;
    number: string;
    title?: string;
    type: 'multiple-choice' | 'calculation' | 'short-answer';
    difficulty: DifficultyLevel;
    statement: string;
    givenData?: string[];
    options?: { label: string; text: string }[];
    correctAnswer: string;
    acceptedAnswers?: string[];
    unit?: string;
    hints: ExerciseHint[];
    solutionSteps: SolutionStep[];
    commonMistake?: string;
  }[];
}

export async function parseExerciseBookWithGemini(params: {
  apiKey: string;
  model: string;
  course: Course;
  documentId: string;
  documentTitle: string;
  rawText: string;
  base64Data?: string;
  mimeType?: string;
}): Promise<{ book: ExerciseBook; questions: ExerciseQuestion[] }> {
  const prompt = `Bạn là giảng viên chuyên giải Sách Bài Tập tại Đại học Bách Khoa TP.HCM (HCMUT) môn "${params.course.code} — ${params.course.name}".
Người dùng vừa tải lên tài liệu sách bài tập / đề bài: "${params.documentTitle}".

NHIỆM VỤ:
1. Trích xuất CHÍNH XÁC từng câu bài tập có trong tài liệu (GIỮ NGUYÊN đề bài giống y chang sách bài tập, giữ nguyên số chương và số bài như "Bài 1.1", "Câu 2"...; trích xuất tối đa 25 bài quan trọng/đầy đủ nhất nếu tài liệu quá dài).
2. Tự giải chính xác từng câu, cung cấp:
   - Đáp án cuối cùng rõ ràng ("correctAnswer") và đơn vị ("unit" nếu là bài tính toán).
   - Nếu là trắc nghiệm: giữ đủ 4 đáp án A, B, C, D và "correctAnswer" là chữ cái "A"/"B"/"C"/"D".
   - Đúng 3 mức gợi ý tăng dần ("hints"): Mức 1 (Phân tích đề & nhận diện dạng bài), Mức 2 (Công thức & định luật áp dụng), Mức 3 (Các bước biến đổi chính, chưa lộ thẳng đáp số cuối).
   - Lời giải chi tiết từng bước ("solutionSteps") rõ ràng, chuẩn xác, bọc công thức inline bằng $...$.
   - Lưu ý lỗi hay sai ("commonMistake").

Trả về JSON theo đúng định dạng:
{
  "bookTitle": "${params.documentTitle}",
  "bookSubtitle": "Mô tả ngắn các chương có trong sách bài tập này",
  "questions": [
    {
      "chapter": "Chương 1: ...",
      "number": "Bài 1.1",
      "title": "Tên ngắn dạng bài",
      "type": "calculation",
      "difficulty": "co-ban",
      "statement": "Nội dung đề bài giữ nguyên như sách (dùng $LaTeX$ cho công thức)",
      "givenData": ["m = 2 kg", "v_0 = 10 m/s"],
      "options": [],
      "correctAnswer": "12.5 m/s",
      "acceptedAnswers": ["12.5", "12,5"],
      "unit": "m/s",
      "hints": [
        { "level": 1, "title": "Gợi ý 1: Phân tích đề", "content": "..." },
        { "level": 2, "title": "Gợi ý 2: Công thức áp dụng", "content": "..." },
        { "level": 3, "title": "Gợi ý 3: Hướng giải chính", "content": "..." }
      ],
      "solutionSteps": [
        { "step": 1, "title": "Bước 1: ...", "content": "...", "formula": "v = v_0 + a t" }
      ],
      "commonMistake": "..."
    }
  ]
}`;

  const parts: GeminiPart[] = [{ text: prompt }];
  if (params.base64Data && params.mimeType && (params.mimeType === 'application/pdf' || params.mimeType.startsWith('image/'))) {
    parts.push({ inlineData: { mimeType: params.mimeType, data: params.base64Data } });
  } else {
    parts.push({ text: `NỘI DUNG SÁCH BÀI TẬP:\n${params.rawText.slice(0, 90000)}` });
  }

  const parsed = await callGeminiJson<RawGeminiExercisePayload>({
    apiKey: params.apiKey,
    model: params.model,
    parts,
  });

  const bookId = uid('book');
  const book: ExerciseBook = {
    id: bookId,
    courseId: params.course.id,
    documentId: params.documentId,
    title: parsed.bookTitle || params.documentTitle,
    subtitle: parsed.bookSubtitle || `Phân tích chuyên sâu bằng Gemini AI • ${params.course.code}`,
    author: 'Phân tích từ tài liệu tải lên (Gemini AI)',
    createdAt: Date.now(),
    isBuiltIn: false,
  };

  const questions: ExerciseQuestion[] = (parsed.questions ?? []).map((q, idx) => ({
    id: uid('q'),
    bookId,
    courseId: params.course.id,
    chapter: q.chapter || 'Chương 1: Bài tập tổng hợp',
    number: q.number || `Bài ${idx + 1}`,
    title: q.title,
    type: q.options && q.options.length >= 2 ? 'multiple-choice' : q.type || 'calculation',
    difficulty: q.difficulty || 'trung-binh',
    statement: q.statement,
    givenData: q.givenData?.length ? q.givenData : undefined,
    options: q.options?.length ? q.options : undefined,
    correctAnswer: q.correctAnswer || '',
    acceptedAnswers: q.acceptedAnswers,
    unit: q.unit,
    hints: q.hints?.length ? q.hints : [],
    solutionSteps: (q.solutionSteps ?? []).map((s, sIdx) => ({
      step: s.step || sIdx + 1,
      title: s.title,
      content: s.content,
      formula: s.formula?.replace(/^\$\$?|\$\$?$/g, '').trim(),
    })),
    commonMistake: q.commonMistake,
    sourceRef: `${book.title} • ${q.chapter || 'Chương 1'} • ${q.number || `Bài ${idx + 1}`}`,
  }));

  return { book, questions };
}

export async function solveSingleQuestionWithGemini(params: {
  apiKey: string;
  model: string;
  course: Course;
  question: ExerciseQuestion;
}): Promise<Pick<ExerciseQuestion, 'correctAnswer' | 'acceptedAnswers' | 'unit' | 'hints' | 'solutionSteps' | 'commonMistake'>> {
  const prompt = `Bạn là giảng viên Đại học Bách Khoa TP.HCM môn "${params.course.code} — ${params.course.name}".
Hãy giải thật chi tiết, chính xác bài tập sau:

Đề bài (${params.question.number} — ${params.question.chapter}):
${params.question.statement}
${params.question.options?.length ? 'Các lựa chọn:\n' + params.question.options.map((o) => `${o.label}. ${o.text}`).join('\n') : ''}

Trả về JSON đúng cấu trúc:
{
  "correctAnswer": "Đáp án cuối cùng rõ ràng (nếu trắc nghiệm chỉ ghi A/B/C/D)",
  "acceptedAnswers": ["các dạng đáp án tương đương"],
  "unit": "đơn vị nếu có",
  "hints": [
    { "level": 1, "title": "Gợi ý 1: Phân tích đề & nhận diện dạng bài", "content": "..." },
    { "level": 2, "title": "Gợi ý 2: Công thức áp dụng", "content": "..." },
    { "level": 3, "title": "Gợi ý 3: Các bước biến đổi chính", "content": "..." }
  ],
  "solutionSteps": [
    { "step": 1, "title": "...", "content": "...", "formula": "LaTeX không cần dấu $" }
  ],
  "commonMistake": "Lỗi sinh viên Bách Khoa hay mắc ở câu này"
}`;

  const parsed = await callGeminiJson<
    Pick<ExerciseQuestion, 'correctAnswer' | 'acceptedAnswers' | 'unit' | 'hints' | 'solutionSteps' | 'commonMistake'>
  >({
    apiKey: params.apiKey,
    model: params.model,
    parts: [{ text: prompt }],
  });

  return {
    correctAnswer: parsed.correctAnswer || params.question.correctAnswer,
    acceptedAnswers: parsed.acceptedAnswers,
    unit: parsed.unit ?? params.question.unit,
    hints: parsed.hints?.length ? parsed.hints : params.question.hints,
    solutionSteps: (parsed.solutionSteps ?? []).map((s, idx) => ({
      step: s.step || idx + 1,
      title: s.title,
      content: s.content,
      formula: s.formula?.replace(/^\$\$?|\$\$?$/g, '').trim(),
    })),
    commonMistake: parsed.commonMistake || params.question.commonMistake,
  };
}

export async function synthesizeCourseWithGemini(params: {
  apiKey: string;
  model: string;
  course: Course;
  documents: UploadedDocument[];
}): Promise<KnowledgeSummary[]> {
  const combined = params.documents
    .map((d, i) => `=== TÀI LIỆU ${i + 1}: ${d.title} (${d.category}) ===\n${d.rawText.slice(0, 22000)}`)
    .join('\n\n');

  return analyzeKnowledgeWithGemini({
    apiKey: params.apiKey,
    model: params.model,
    course: params.course,
    documentId: `synth_${params.course.id}_${Date.now()}`,
    documentTitle: `Tổng hợp Master AI (${params.documents.length} tài liệu ${params.course.code})`,
    category: 'textbook',
    rawText: combined,
  });
}
