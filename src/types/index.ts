export type CourseCategory = 'dai-cuong' | 'co-so-nganh' | 'chuyen-nganh';

export type DocumentCategory = 'exercise-book' | 'textbook' | 'slides' | 'exam-past';

export type DifficultyLevel = 'co-ban' | 'trung-binh' | 'nang-cao';

export type QuestionType = 'multiple-choice' | 'calculation' | 'short-answer';

export type NavTab =
  | 'dashboard'
  | 'courses'
  | 'schedule'
  | 'grades'
  | 'study'
  | 'btl'
  | 'slides'
  | 'assistant'
  | 'settings';

export interface BtlMember {
  id: string;
  fullName: string;
  studentId: string;
  task: string;
  contributionPct: number;
  isLeader?: boolean;
}

export interface BtlSection {
  id: string;
  title: string;
  kind: 'front' | 'chapter' | 'references';
  content: string;
}

export interface BtlProject {
  facultyName: string;
  courseCode: string;
  courseName: string;
  topicTitle: string;
  classCode: string;
  groupNumber: string;
  semesterCode: string;
  advisorName: string;
  reportDate: string;
  leaderEmail: string;
  leaderPhone: string;
  members: BtlMember[];
  sections: BtlSection[];
  updatedAt: number;
}

export type SlideLayoutType =
  | 'cover'
  | 'team'
  | 'agenda'
  | 'section-divider'
  | 'two-cards'
  | 'three-cards'
  | 'table'
  | 'steps-flow'
  | 'code-split'
  | 'formula-bullets'
  | 'thank-you';

export interface SlideCardItem {
  heading: string;
  bullets: string[];
  formula?: string;
  highlight?: boolean;
}

export interface SlideItem {
  id: string;
  layout: SlideLayoutType;
  sectionLabel?: string;
  chapterBadge?: string;
  title: string;
  subtitle?: string;
  cards?: SlideCardItem[];
  bullets?: string[];
  formula?: string;
  tableHeaders?: string[];
  tableRows?: string[][];
  callout?: string;
  speakerNotes?: string;
}

export type SlideThemePresetId =
  | 'hcmut-atelier'
  | 'midnight-blueprint'
  | 'bauhaus-studio'
  | 'sage-editorial'
  | 'obsidian-gold'
  | 'cobalt-classic'
  | 'kyoto-washi'
  | 'nordic-mist'
  | 'terracotta-warmth'
  | 'lavender-paper'
  | 'cyber-emerald'
  | 'crimson-noir';

export type SlideFontPairing =
  | 'editorial-serif'
  | 'modern-sans'
  | 'technical-mono'
  | 'classic-academic';

export type SlideDecorStyle =
  | 'architectural'
  | 'geometric'
  | 'minimal'
  | 'organic-waves'
  | 'grid-tech';

export type SlideCoverStyle =
  | 'split-panel'
  | 'editorial-poster'
  | 'framed-gallery'
  | 'diagonal-modern';

export interface SlideDeckTheme {
  presetId: SlideThemePresetId;
  primaryColor?: string;
  accentColor?: string;
  fontPairing?: SlideFontPairing;
  decorStyle?: SlideDecorStyle;
  coverStyle?: SlideCoverStyle;
}

export interface SlideDeck {
  title: string;
  subjectName: string;
  classGroupLabel: string;
  advisorName: string;
  dateLabel: string;
  members: { fullName: string; studentId: string; contributionPct: number }[];
  slides: SlideItem[];
  theme?: SlideDeckTheme;
  updatedAt: number;
}

export interface ThesisSection {
  id: string;
  title: string;
  kind: 'front' | 'chapter' | 'references';
  content: string;
}

export interface ThesisAiReview {
  overallScore10: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  defenseQuestions: string[];
  reviewedAt: number;
}

export interface ThesisProject {
  titleVi: string;
  titleEn: string;
  advisorName: string;
  semesterLabel: string;
  sections: ThesisSection[];
  checklist: Record<string, boolean>;
  aiReview?: ThesisAiReview;
  updatedAt: number;
}

export interface AiSummaryChapter {
  chapterTitle: string;
  overview: string;
  keyConcepts: { term: string; definition: string }[];
  formulas: { name: string; latex: string; variables: string; note?: string }[];
  takeaways: string[];
  examTips: string[];
}

export interface AiExerciseQuestion {
  number: string;
  type: 'multiple-choice' | 'calculation' | 'short-answer';
  difficulty: 'co-ban' | 'trung-binh' | 'nang-cao';
  statement: string;
  options?: { label: string; text: string }[];
  correctAnswer: string;
  unit?: string;
  hints: string[];
  solutionSteps: { title: string; content: string; formula?: string }[];
}

export interface AiExerciseChapter {
  chapterTitle: string;
  questions: AiExerciseQuestion[];
}

export interface StudyMaterialItem {
  id: string;
  courseCode: string;
  courseName: string;
  title: string;
  sourceFileName: string;
  kind: 'summary' | 'exercises';
  summary?: {
    overview: string;
    chapters: AiSummaryChapter[];
  };
  exercises?: {
    title: string;
    chapters: AiExerciseChapter[];
  };
  createdAt: number;
}

export interface GpaAdvisorReport {
  headline: string;
  diagnosis: string;
  feasibilityNote: string;
  retakeRecommendations: {
    courseCode: string;
    courseName: string;
    currentScore10: number;
    currentLetter: string;
    credits: number;
    priority: 'cao' | 'trung-binh' | 'thap';
    reason: string;
    expectedGpaGain: string;
  }[];
  nextSemesterPlan: {
    semesterLabel: string;
    recommendedCredits: number;
    focus: string;
    courses: {
      courseCode: string;
      courseName: string;
      credits: number;
      reason: string;
    }[];
  }[];
  studyStrategies: {
    title: string;
    detail: string;
  }[];
}

export interface SavedStudyPlan {
  goalGpa4: number;
  report: GpaAdvisorReport;
  updatedAt: number;
}

export type SpecialGradeCode =
  | 'DT'
  | 'MT'
  | 'P'
  | 'KD'
  | 'RT'
  | 'CH'
  | 'VT'
  | 'CT'
  | 'BL'
  | 'I'
  | 'W';

export interface TranscriptEntry {
  id: string;
  semester: string;
  semesterCode: string;
  courseCode: string;
  courseName: string;
  credits: number;
  score10: number | null;
  specialCode?: SpecialGradeCode;
  includeInGpa: boolean;
}

export interface TranscriptData {
  sourceName?: string;
  entries: TranscriptEntry[];
  updatedAt: number;
}

export interface TimetableEntry {
  id: string;
  semesterCode: string; // e.g. '20261'
  courseCode: string; // e.g. 'MT1003'
  courseName: string; // e.g. 'Giải tích 1'
  credits: number;
  tuitionCredits?: number;
  group: string; // e.g. 'L09'
  dayOfWeek: number | null; // 2=Mon .. 7=Sat, 8=Sun, null if '--'
  periods: string; // e.g. '7 - 9' or '--'
  startTime: string; // e.g. '12:00' or ''
  endTime: string; // e.g. '14:50' or ''
  room: string; // e.g. 'BK.B6-802'
  campus: string; // e.g. 'BK-CS2'
  weeks: number[]; // Active ISO weeks e.g. [35, 37, 38, ...]
  rawWeeks: string; // e.g. '35|--|37|38|...|50|'
  color?: string; // Optional user-picked hex color override
  note?: string; // Optional custom note
}

export interface Course {
  id: string;
  code: string; // e.g., PH1003, MT1003
  name: string;
  englishName: string;
  credits: number;
  category: CourseCategory;
  faculty: string;
  accentColor: string; // tailwind hex or identifier
  description: string;
  semester?: string; // e.g., "Học kỳ 1"
  semesterNumber?: number; // 1..10
  elective?: boolean;
  isCustom?: boolean;
}

export interface UploadedDocument {
  id: string;
  courseId: string;
  title: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  category: DocumentCategory;
  uploadedAt: number;
  rawText: string;
  pageCount: number;
  processedBy: 'local' | 'gemini' | 'curated';
  chapterCount: number;
  exerciseCount: number;
  exerciseBookId?: string;
}

export interface KeyConcept {
  term: string;
  definition: string;
}

export interface FormulaItem {
  id: string;
  name: string;
  latex: string;
  variables: string;
  note?: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  mastered?: boolean;
}

export interface KnowledgeSummary {
  id: string;
  courseId: string;
  documentId: string;
  sourceTitle: string;
  sourceCategory: DocumentCategory;
  chapterTitle: string;
  order: number;
  overview: string;
  keyConcepts: KeyConcept[];
  formulas: FormulaItem[];
  takeaways: string[];
  examTips: string[];
  flashcards: FlashcardItem[];
  createdAt: number;
}

export interface ExerciseHint {
  level: number;
  title: string;
  content: string;
}

export interface SolutionStep {
  step: number;
  title: string;
  content: string;
  formula?: string;
}

export interface QuestionOption {
  label: string; // 'A', 'B', 'C', 'D'
  text: string;
}

export interface ExerciseQuestion {
  id: string;
  bookId: string;
  courseId: string;
  chapter: string;
  number: string; // e.g., "Bài 1.1", "Câu 2"
  title?: string;
  type: QuestionType;
  difficulty: DifficultyLevel;
  statement: string;
  givenData?: string[];
  options?: QuestionOption[];
  correctAnswer: string;
  acceptedAnswers?: string[];
  unit?: string;
  hints: ExerciseHint[];
  solutionSteps: SolutionStep[];
  commonMistake?: string;
  sourceRef: string;
}

export interface ExerciseBook {
  id: string;
  courseId: string;
  documentId?: string;
  title: string;
  subtitle: string;
  author?: string;
  createdAt: number;
  isBuiltIn?: boolean;
}

export interface QuestionProgress {
  questionId: string;
  status: 'unattempted' | 'correct' | 'incorrect';
  userAnswer?: string;
  scratchpad?: string;
  hintsUsed: number;
  bookmarked?: boolean;
  updatedAt: number;
}

export interface ExamRecord {
  id: string;
  courseId: string;
  title: string;
  mode: 'quick' | 'midterm' | 'final' | 'custom';
  durationSeconds: number;
  timeSpentSeconds: number;
  startedAt: number;
  finishedAt: number;
  questionIds: string[];
  answers: Record<string, string>;
  results: Record<string, boolean>;
  score10: number;
  letterGrade: string;
  correctCount: number;
  totalCount: number;
}

export type SharedDocType =
  | 'giao-trinh'
  | 'slide'
  | 'bai-tap'
  | 'de-thi'
  | 'tom-tat'
  | 'btl-lab'
  | 'khac';

export interface SharedStudyDocument {
  id: string;
  uploaderId: string;
  uploaderName: string;
  uploaderCohort: string;
  uploaderFaculty: string;
  title: string;
  description: string;
  courseCode: string;
  courseName: string;
  docType: SharedDocType;
  semesterLabel: string;
  fileName: string;
  filePath: string;
  fileSizeBytes: number;
  mimeType: string;
  downloadCount: number;
  publicUrl: string;
  createdAt: string;
}

export interface StudentUser {
  email: string;
  studentId: string; // 7 digits (e.g., 2612345)
  cohort: string; // e.g., K26
  fullName: string;
  facultyId: string;
  facultyName: string;
  major: string; // Exact major name OR "Chưa phân ngành"
  targetMajor?: string; // Future major selected by undeclared ("Chưa phân ngành") students
  targetFacultyId?: string; // Faculty ID of targetMajor if exploring another faculty
  loggedInAt: number;
}

export interface AppSettings {
  geminiApiKey: string;
  geminiModel: string;
  darkMode: boolean;
  studentName: string;
  studentId: string;
  faculty: string;
}

export interface NamedCalendar {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  entries: TimetableEntry[];
  createdAt: number;
}

export interface AppState {
  user: StudentUser | null;
  courses: Course[];
  semesterPlans?: Record<string, Course[]>; // Per-major customized study plans keyed by `${facultyId}::${majorName}`
  timetable?: TimetableEntry[];
  calendars?: NamedCalendar[];
  transcript?: TranscriptData;
  studyMaterials?: StudyMaterialItem[];
  studyPlan?: SavedStudyPlan;
  thesis?: ThesisProject;
  btlProject?: BtlProject;
  slideDeck?: SlideDeck;
  documents: UploadedDocument[];
  summaries: KnowledgeSummary[];
  exerciseBooks: ExerciseBook[];
  questions: ExerciseQuestion[];
  progress: Record<string, QuestionProgress>;
  examHistory: ExamRecord[];
  settings: AppSettings;
}
