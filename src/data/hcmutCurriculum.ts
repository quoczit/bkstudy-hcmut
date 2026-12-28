import curriculumRaw from './hcmutCurriculumData.json';
import { HCMUT_FACULTIES, UNDECLARED_MAJOR } from './hcmutFaculties';
import type { Course, CourseCategory, StudentUser } from '../types';

interface RawCurriculumFile {
  catalog: Record<string, [string, string, number]>; // code -> [vnName, enName, credits]
  programs: Record<
    string,
    {
      yearLabel: string;
      pdfUrl: string;
      requiredCredits?: number;
      semesterCredits?: Record<string, number>;
      items: [string, number, number][]; // [code, semesterNumber, elective(0|1)]
    }
  >;
}

const DATA = curriculumRaw as unknown as RawCurriculumFile;

export function lookupCatalogCourse(code: string): {
  code: string;
  name: string;
  englishName: string;
  credits: number;
} | null {
  const clean = code.trim().toUpperCase();
  const entry = DATA.catalog[clean];
  if (!entry) return null;
  return {
    code: clean,
    name: entry[0] || clean,
    englishName: entry[1] || entry[0] || clean,
    credits: entry[2] ?? 3,
  };
}

function inferCourseCategory(code: string, semesterNumber: number): CourseCategory {
  if (/^(?:MT|PH|CH|LA|SP|PE|MI|SK|EN|SA)\d{4}$/i.test(code)) {
    return 'dai-cuong';
  }
  if (semesterNumber <= 4) return 'co-so-nganh';
  return 'chuyen-nganh';
}

export interface MajorCurriculumMeta {
  semesterCount: number;
  courseCount: number;
  compulsoryCount: number;
  requiredCredits: number;
  semesterCredits: Record<number, number>;
  yearLabel: string;
  pdfUrl: string;
}

export function getMajorCurriculumMeta(facultyId: string, majorName: string): MajorCurriculumMeta {
  const prog = DATA.programs[`${facultyId}::${majorName}`];
  if (!prog) {
    return {
      semesterCount: 8,
      courseCount: 0,
      compulsoryCount: 0,
      requiredCredits: 0,
      semesterCredits: {},
      yearLabel: '',
      pdfUrl: '',
    };
  }
  const semesters = new Set(prog.items.map((x) => x[1]));
  const compulsoryCount = prog.items.filter((x) => x[2] === 0).length;
  const semesterCredits: Record<number, number> = {};
  if (prog.semesterCredits) {
    for (const [k, v] of Object.entries(prog.semesterCredits)) {
      const n = Number(k);
      if (Number.isFinite(n) && typeof v === 'number') semesterCredits[n] = v;
    }
  }
  return {
    semesterCount: semesters.size,
    courseCount: prog.items.length,
    compulsoryCount,
    requiredCredits: prog.requiredCredits || 0,
    semesterCredits,
    yearLabel: prog.yearLabel,
    pdfUrl: prog.pdfUrl,
  };
}

export function getCoursesForMajor(facultyId: string, majorName: string): Course[] {
  const prog = DATA.programs[`${facultyId}::${majorName}`];
  if (!prog) return [];

  const fac = HCMUT_FACULTIES.find((f) => f.id === facultyId);
  const facultyLabel = fac?.name || 'ĐH Bách Khoa TP.HCM';

  return prog.items.map(([code, semNum, isElective]) => {
    const entry = DATA.catalog[code];
    const name = entry?.[0] || code;
    const englishName = entry?.[1] || name;
    const credits = entry?.[2] ?? 3;

    return {
      id: code.toLowerCase(),
      code,
      name,
      englishName,
      credits,
      category: inferCourseCategory(code, semNum),
      faculty: facultyLabel,
      accentColor: '#0B4EA2',
      description: englishName !== name ? englishName : `${facultyLabel} · Học kỳ ${semNum}`,
      semester: `Học kỳ ${semNum}`,
      semesterNumber: semNum,
      elective: isElective === 1,
      isCustom: false,
    };
  });
}

export interface EffectiveMajorContext {
  isUndeclared: boolean;
  needsTargetSelection: boolean;
  facultyId: string;
  facultyName: string;
  majorName: string;
  requiredCredits: number;
  semesterCredits: Record<number, number>;
  yearLabel: string;
  pdfUrl: string;
}

export function resolveEffectiveMajor(user: StudentUser | null): EffectiveMajorContext {
  if (!user) {
    return {
      isUndeclared: false,
      needsTargetSelection: false,
      facultyId: '',
      facultyName: '',
      majorName: '',
      requiredCredits: 0,
      semesterCredits: {},
      yearLabel: '',
      pdfUrl: '',
    };
  }

  const isUndeclared = user.major === UNDECLARED_MAJOR;
  if (isUndeclared) {
    if (!user.targetMajor) {
      return {
        isUndeclared: true,
        needsTargetSelection: true,
        facultyId: user.facultyId,
        facultyName: user.facultyName,
        majorName: '',
        requiredCredits: 0,
        semesterCredits: {},
        yearLabel: '',
        pdfUrl: '',
      };
    }
    const targetFacId = user.targetFacultyId || user.facultyId;
    const targetFac = HCMUT_FACULTIES.find((f) => f.id === targetFacId);
    const meta = getMajorCurriculumMeta(targetFacId, user.targetMajor);
    return {
      isUndeclared: true,
      needsTargetSelection: false,
      facultyId: targetFacId,
      facultyName: targetFac?.name || user.facultyName,
      majorName: user.targetMajor,
      requiredCredits: meta.requiredCredits,
      semesterCredits: meta.semesterCredits,
      yearLabel: meta.yearLabel,
      pdfUrl: meta.pdfUrl,
    };
  }

  const meta = getMajorCurriculumMeta(user.facultyId, user.major);
  return {
    isUndeclared: false,
    needsTargetSelection: false,
    facultyId: user.facultyId,
    facultyName: user.facultyName,
    majorName: user.major,
    requiredCredits: meta.requiredCredits,
    semesterCredits: meta.semesterCredits,
    yearLabel: meta.yearLabel,
    pdfUrl: meta.pdfUrl,
  };
}

export interface CatalogCourseItem {
  code: string;
  name: string;
  englishName: string;
  credits: number;
}

let cachedCatalogList: CatalogCourseItem[] | null = null;

export function getAllCatalogCourses(): CatalogCourseItem[] {
  if (cachedCatalogList) return cachedCatalogList;
  cachedCatalogList = Object.entries(DATA.catalog)
    .map(([code, [name, englishName, credits]]) => ({
      code,
      name,
      englishName,
      credits,
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
  return cachedCatalogList;
}

export function createCourseForSemester(params: {
  code: string;
  name: string;
  englishName?: string;
  credits: number;
  semesterNumber: number;
  facultyName: string;
  elective?: boolean;
  isCustom?: boolean;
}): Course {
  const cleanCode = params.code.trim().toUpperCase();
  const cleanName = params.name.trim();
  const en = (params.englishName || cleanName).trim();
  return {
    id: cleanCode.toLowerCase().replace(/[^a-z0-9]/g, ''),
    code: cleanCode,
    name: cleanName,
    englishName: en,
    credits: params.credits,
    category: inferCourseCategory(cleanCode, params.semesterNumber),
    faculty: params.facultyName || 'ĐH Bách Khoa TP.HCM',
    accentColor: '#0B4EA2',
    description: en !== cleanName ? en : `${params.facultyName} · Học kỳ ${params.semesterNumber}`,
    semester: `Học kỳ ${params.semesterNumber}`,
    semesterNumber: params.semesterNumber,
    elective: Boolean(params.elective),
    isCustom: Boolean(params.isCustom),
  };
}

/**
 * Helper to group courses cleanly by semesterNumber (1..10) for <optgroup> dropdowns & semester sections.
 */
export function groupCoursesBySemester(courses: Course[]): { semester: number; label: string; courses: Course[] }[] {
  const map = new Map<number, Course[]>();
  for (const c of courses) {
    const sem = c.semesterNumber ?? 99;
    const list = map.get(sem) || [];
    list.push(c);
    map.set(sem, list);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([sem, list]) => ({
      semester: sem,
      label: sem === 99 ? 'Môn học thêm' : `Học kỳ ${sem}`,
      courses: list,
    }));
}
