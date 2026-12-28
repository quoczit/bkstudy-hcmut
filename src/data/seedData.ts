import type {
  AppState,
  Course,
  ExerciseBook,
  ExerciseQuestion,
  KnowledgeSummary,
  UploadedDocument,
} from '../types';

// Môn học được tải tự động theo đúng Chương trình Đào tạo của ngành sinh viên đăng nhập (hcmutCurriculumData.json)
export const SEED_COURSES: Course[] = [];
export const SEED_DOCUMENTS: UploadedDocument[] = [];
export const SEED_SUMMARIES: KnowledgeSummary[] = [];
export const SEED_EXERCISE_BOOKS: ExerciseBook[] = [];
export const SEED_QUESTIONS: ExerciseQuestion[] = [];

export const INITIAL_APP_STATE: AppState = {
  user: null,
  courses: SEED_COURSES,
  documents: SEED_DOCUMENTS,
  summaries: SEED_SUMMARIES,
  exerciseBooks: SEED_EXERCISE_BOOKS,
  questions: SEED_QUESTIONS,
  progress: {},
  examHistory: [],
  settings: {
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    darkMode: false,
    studentName: 'Sinh viên Bách Khoa',
    studentId: '',
    faculty: '',
  },
};
