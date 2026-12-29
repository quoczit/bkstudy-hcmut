import React, { useMemo, useState } from 'react';
import {
  Compass,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AppState, Course } from '../types';
import {
  createCourseForSemester,
  getAllCatalogCourses,
  getCoursesForMajor,
  groupCoursesBySemester,
  type EffectiveMajorContext,
} from '../data/hcmutCurriculum';
import { getMajorVisual } from '../data/majorVisuals';

interface CoursesViewProps {
  state: AppState;
  majorContext: EffectiveMajorContext;
  isPlanCustomized: boolean;
  onChangeTargetMajor: () => void;
  onAddCourse: (course: Course) => void;
  onDeleteCourse: (courseId: string) => void;
  onResetPlan: () => void;
}

const DEPT_PREFIXES: { prefix: string; label: string }[] = [
  { prefix: 'ALL', label: 'Tất cả môn toàn trường' },
  { prefix: 'MT', label: 'Toán học (MT)' },
  { prefix: 'PH', label: 'Vật lý (PH)' },
  { prefix: 'CH', label: 'Hóa học / Thực phẩm / Sinh học (CH)' },
  { prefix: 'EE', label: 'Điện – Điện tử (EE)' },
  { prefix: 'CO', label: 'Khoa học & KT Máy tính (CO)' },
  { prefix: 'ME', label: 'Cơ khí / Cơ điện tử / Nhiệt (ME)' },
  { prefix: 'CI', label: 'Kỹ thuật Xây dựng / Kiến trúc (CI)' },
  { prefix: 'IM', label: 'Quản lý Công nghiệp / Logistics (IM)' },
  { prefix: 'TR', label: 'Kỹ thuật Giao thông (TR)' },
  { prefix: 'EN', label: 'Môi trường & Tài nguyên (EN)' },
  { prefix: 'GE', label: 'Địa chất & Dầu khí (GE)' },
  { prefix: 'MA', label: 'Công nghệ Vật liệu (MA)' },
  { prefix: 'AS', label: 'Khoa học Ứng dụng (AS)' },
  { prefix: 'LA', label: 'Ngoại ngữ / Anh văn (LA)' },
  { prefix: 'SP', label: 'Chính trị & Pháp luật (SP)' },
];

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export const CoursesView: React.FC<CoursesViewProps> = ({
  state,
  majorContext,
  isPlanCustomized,
  onChangeTargetMajor,
  onAddCourse,
  onDeleteCourse,
  onResetPlan,
}) => {
  const [selectedSemester, setSelectedSemester] = useState<number | 'all'>('all');
  const [search, setSearch] = useState('');
  const [lastDeleted, setLastDeleted] = useState<Course | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [modalScope, setModalScope] = useState<'major' | 'general' | 'all' | 'manual'>('major');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [targetSemester, setTargetSemester] = useState<number>(1);
  const [catalogQuery, setCatalogQuery] = useState('');

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [credits, setCredits] = useState(3);

  const semesterGroups = useMemo(
    () => groupCoursesBySemester(state.courses),
    [state.courses]
  );

  const officialMajorCourses = useMemo(
    () => getCoursesForMajor(majorContext.facultyId, majorContext.majorName),
    [majorContext.facultyId, majorContext.majorName]
  );

  const allCatalogCourses = useMemo(() => getAllCatalogCourses(), []);

  const currentCourseByCode = useMemo(() => {
    const map = new Map<string, Course>();
    for (const c of state.courses) {
      map.set(c.code.toUpperCase(), c);
    }
    return map;
  }, [state.courses]);

  const filteredCatalog = useMemo(() => {
    const q = stripAccents(catalogQuery.trim());

    let pool: {
      code: string;
      name: string;
      englishName: string;
      credits: number;
      refSemester?: number;
    }[];

    if (modalScope === 'major') {
      pool = officialMajorCourses.map((c) => ({
        code: c.code,
        name: c.name,
        englishName: c.englishName,
        credits: c.credits,
        refSemester: c.semesterNumber,
      }));
    } else if (modalScope === 'general') {
      pool = allCatalogCourses.filter((c) =>
        /^(?:MT|PH|CH|LA|SP|PE|MI|SK|EN)\d{4}$/i.test(c.code)
      );
    } else {
      pool =
        deptFilter === 'ALL'
          ? allCatalogCourses
          : allCatalogCourses.filter((c) => c.code.toUpperCase().startsWith(deptFilter));
    }

    if (!q) return pool.slice(0, 80);

    return pool
      .filter(
        (c) =>
          stripAccents(c.name).includes(q) ||
          c.code.toLowerCase().includes(q) ||
          stripAccents(c.englishName).includes(q)
      )
      .slice(0, 80);
  }, [catalogQuery, modalScope, deptFilter, officialMajorCourses, allCatalogCourses]);

  const filteredGroups = useMemo(() => {
    const q = stripAccents(search.trim());
    return semesterGroups
      .filter((g) => selectedSemester === 'all' || g.semester === selectedSemester)
      .map((g) => ({
        ...g,
        courses: q
          ? g.courses.filter(
              (c) =>
                stripAccents(c.name).includes(q) ||
                c.code.toLowerCase().includes(q) ||
                stripAccents(c.englishName).includes(q)
            )
          : g.courses,
      }))
      .filter((g) => g.courses.length > 0);
  }, [semesterGroups, selectedSemester, search]);

  const openModalForSemester = (
    sem: number,
    scope: 'major' | 'general' | 'all' | 'manual' = 'major'
  ) => {
    setTargetSemester(sem);
    setCatalogQuery('');
    setModalScope(scope);
    setDeptFilter('ALL');
    setShowModal(true);
  };

  const handleDeleteWithUndo = (course: Course) => {
    setLastDeleted(course);
    onDeleteCourse(course.id);
  };

  const handleQuickAddCatalog = (item: {
    code: string;
    name: string;
    englishName: string;
    credits: number;
  }) => {
    const newCourse = createCourseForSemester({
      code: item.code,
      name: item.name,
      englishName: item.englishName,
      credits: item.credits,
      semesterNumber: targetSemester,
      facultyName: majorContext.facultyName,
      elective: false,
      isCustom: true,
    });
    onAddCourse(newCourse);
  };

  const handleCreateManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    const newCourse = createCourseForSemester({
      code,
      name,
      credits,
      semesterNumber: targetSemester,
      facultyName: majorContext.facultyName,
      elective: false,
      isCustom: true,
    });
    onAddCourse(newCourse);
    setCode('');
    setName('');
    setCredits(3);
    setShowModal(false);
  };

  const majorVisual = useMemo(
    () => getMajorVisual(majorContext.facultyId, majorContext.majorName),
    [majorContext.facultyId, majorContext.majorName]
  );

  const renderCourseCard = (course: Course) => (
    <div
      key={course.id}
      className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/80 dark:border-neutral-800 p-4 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-semibold text-[#0B4EA2] dark:text-sky-400">
            {course.code}
          </span>
          <span className="text-xs text-neutral-400">· {course.credits} TC</span>
          {course.elective && (
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
              Tự chọn
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleDeleteWithUndo(course)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          title={`Xóa môn ${course.name}`}
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Xóa</span>
        </button>
      </div>

      <h3 className="text-sm font-semibold text-neutral-900 dark:text-white mt-1.5 leading-snug">
        {course.name}
      </h3>
      {course.englishName && course.englishName !== course.name && (
        <p className="text-xs text-neutral-400 mt-0.5 line-clamp-1">{course.englishName}</p>
      )}
    </div>
  );

  return (
    <div className="space-y-8">
      {/* Editorial Header With Major Photograph */}
      <header className="studio-card rounded-2xl overflow-hidden flex flex-col md:flex-row md:items-stretch justify-between">
        <div className="relative md:w-56 lg:w-64 min-h-[140px] shrink-0 overflow-hidden">
          <img
            src={majorVisual.image}
            alt={majorContext.majorName}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
          <span className="absolute bottom-3 left-3 px-2.5 py-0.5 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-[10.5px] font-medium text-white">
            {majorVisual.category}
          </span>
        </div>

        <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#7A756A] dark:text-neutral-400">
              <span>{majorContext.facultyName}</span>
              {majorContext.yearLabel && (
                <>
                  <span>·</span>
                  <span>CTĐT tham khảo {majorContext.yearLabel}</span>
                </>
              )}
              {majorContext.pdfUrl && (
                <>
                  <span>·</span>
                  <a
                    href={majorContext.pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#0B4EA2] dark:text-sky-400 hover:underline inline-flex items-center gap-0.5"
                  >
                    File CTĐT gốc <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-white mt-1">
              {majorContext.isUndeclared ? `Định hướng: ${majorContext.majorName}` : majorContext.majorName}
            </h1>
            <p className="text-xs sm:text-sm text-[#666157] dark:text-neutral-400 mt-1">
              Tự do chọn thêm hoặc xóa môn ở từng học kỳ theo đúng lịch đăng ký môn học của bạn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onChangeTargetMajor}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-neutral-800 bg-[#FAF8F4] dark:bg-neutral-900 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 hover:border-[#0B4EA2] cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
              {majorContext.isUndeclared ? 'Đổi ngành định hướng' : 'Khám phá / Đổi ngành'}
            </button>
            {isPlanCustomized && (
              <button
                onClick={() => {
                  if (window.confirm('Khôi phục danh sách môn học theo Chương trình đào tạo tham khảo ban đầu?')) {
                    setLastDeleted(null);
                    onResetPlan();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-medium text-[#666157] dark:text-neutral-300 hover:border-neutral-400 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Khôi phục CTĐT gợi ý
              </button>
            )}
            <button
              onClick={() =>
                openModalForSemester(typeof selectedSemester === 'number' ? selectedSemester : 1)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm môn học
            </button>
          </div>
        </div>
      </header>

      {/* Undo Delete Notice */}
      {lastDeleted && (
        <div className="px-4 py-2.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 text-xs">
          <span className="text-neutral-700 dark:text-neutral-300">
            Đã xóa <strong>{lastDeleted.code} — {lastDeleted.name}</strong> khỏi {lastDeleted.semester}.
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                onAddCourse(lastDeleted);
                setLastDeleted(null);
              }}
              className="font-semibold text-[#0B4EA2] dark:text-sky-400 hover:underline cursor-pointer"
            >
              Hoàn tác
            </button>
            <button
              type="button"
              onClick={() => setLastDeleted(null)}
              className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Semester Filter Bar + Search */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <button
            onClick={() => setSelectedSemester('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              selectedSemester === 'all'
                ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
            }`}
          >
            Tất cả
          </button>
          {semesterGroups.map((g) => (
            <button
              key={g.semester}
              onClick={() => setSelectedSemester(g.semester)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                selectedSemester === g.semester
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              {g.semester === 99 ? 'Khác' : `HK ${g.semester}`}
            </button>
          ))}
        </div>

        <div className="relative md:w-64 shrink-0">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên hoặc mã môn..."
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
          />
        </div>
      </div>

      {/* Semester-by-Semester Course Sections */}
      {filteredGroups.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 py-12 px-6 text-center space-y-2.5">
          <p className="text-sm text-neutral-500">
            {search.trim()
              ? `Không tìm thấy môn học nào khớp "${search}".`
              : 'Chưa có môn học nào trong học kỳ này.'}
          </p>
          <button
            onClick={() =>
              openModalForSemester(typeof selectedSemester === 'number' ? selectedSemester : 1)
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B4EA2] dark:text-sky-400 hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Chọn môn để thêm vào học kỳ này
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {filteredGroups.map((grp) => {
            const compulsory = grp.courses.filter((c) => !c.elective);
            const electives = grp.courses.filter((c) => c.elective);
            const totalCredits = compulsory.reduce((sum, c) => sum + c.credits, 0);
            const officialSemTC = majorContext.semesterCredits[grp.semester] || 0;
            const extraElectiveTC =
              !isPlanCustomized && officialSemTC > totalCredits
                ? officialSemTC - totalCredits
                : 0;

            return (
              <section key={grp.semester} className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200/70 dark:border-neutral-800">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                      {grp.label}
                    </h2>
                    <span className="text-xs text-neutral-500 font-mono">
                      {grp.courses.length} môn ·{' '}
                      {extraElectiveTC > 0
                        ? `${officialSemTC} TC (${totalCredits} bắt buộc + ${extraElectiveTC} tự chọn)`
                        : `${totalCredits} TC`}
                      {extraElectiveTC === 0 && electives.length > 0
                        ? ` · ${electives.length} tự chọn`
                        : ''}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openModalForSemester(grp.semester === 99 ? 1 : grp.semester)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-medium text-[#0B4EA2] dark:text-sky-400 hover:border-[#0B4EA2] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm môn vào {grp.semester === 99 ? 'học kỳ' : `HK ${grp.semester}`}
                  </button>
                </div>

                {compulsory.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {compulsory.map(renderCourseCard)}
                  </div>
                )}

                {extraElectiveTC > 0 && electives.length === 0 && (
                  <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-900/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                        Tự chọn tự do · {extraElectiveTC} TC
                      </div>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        CTĐT yêu cầu tích lũy thêm {extraElectiveTC} TC từ bất kỳ môn học nào trong danh mục toàn trường.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openModalForSemester(grp.semester, 'all')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Chọn môn tự do
                    </button>
                  </div>
                )}

                {electives.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    {compulsory.length > 0 && (
                      <div className="text-xs font-medium text-neutral-400">
                        {extraElectiveTC > 0
                          ? `Nhóm môn tự chọn — cần tích lũy ${extraElectiveTC} TC (${electives.length} môn gợi ý)`
                          : `Nhóm môn tự chọn (${electives.length} môn)`}
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {electives.map(renderCourseCard)}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Course Picker Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
          <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 max-w-2xl w-full p-6 shadow-xl space-y-4 max-h-[86vh] flex flex-col">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                  Chọn môn học cho Học kỳ {targetSemester}
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Chọn trực tiếp từ danh sách môn học của trường — không cần nhớ mã môn.
                </p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    ['major', 'Môn của ngành'],
                    ['general', 'Đại cương'],
                    ['all', 'Toàn trường'],
                    ['manual', 'Tự nhập'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setModalScope(id)}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                      modalScope === id
                        ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                        : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-neutral-500">Học kỳ:</span>
                <select
                  value={targetSemester}
                  onChange={(e) => setTargetSemester(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-medium text-neutral-900 dark:text-white"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => (
                    <option key={s} value={s}>
                      Học kỳ {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {modalScope !== 'manual' ? (
              <div className="flex-1 min-h-0 flex flex-col space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={catalogQuery}
                      onChange={(e) => setCatalogQuery(e.target.value)}
                      placeholder="Gõ tên môn (VD: Giải tích, Vật lý, Mạch điện...)"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                    />
                  </div>

                  {modalScope === 'all' && (
                    <select
                      value={deptFilter}
                      onChange={(e) => setDeptFilter(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs text-neutral-800 dark:text-neutral-200 sm:w-56"
                    >
                      {DEPT_PREFIXES.map((d) => (
                        <option key={d.prefix} value={d.prefix}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200/80 dark:border-neutral-800 rounded-xl">
                  {filteredCatalog.length === 0 ? (
                    <div className="p-8 text-center text-xs text-neutral-500 space-y-2">
                      <p>Không tìm thấy môn học phù hợp trong mục này.</p>
                      <div className="flex items-center justify-center gap-3">
                        {modalScope !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setModalScope('all')}
                            className="text-[#0B4EA2] hover:underline font-medium cursor-pointer"
                          >
                            Tìm trong toàn trường ({allCatalogCourses.length} môn)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setModalScope('manual')}
                          className="text-neutral-600 dark:text-neutral-300 hover:underline font-medium cursor-pointer"
                        >
                          Hoặc tự nhập môn
                        </button>
                      </div>
                    </div>
                  ) : (
                    filteredCatalog.map((item) => {
                      const existing = currentCourseByCode.get(item.code.toUpperCase());
                      const existingSem = existing?.semesterNumber;
                      const alreadyInTarget = existing && existingSem === targetSemester;

                      return (
                        <div
                          key={item.code}
                          className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-neutral-50 dark:hover:bg-neutral-800/40"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-neutral-900 dark:text-white truncate">
                              {item.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400 mt-0.5">
                              <span className="font-mono text-[#0B4EA2] dark:text-sky-400">
                                {item.code}
                              </span>
                              <span>· {item.credits} TC</span>
                              {item.refSemester && <span>· Gợi ý HK {item.refSemester}</span>}
                              {existingSem !== undefined && !alreadyInTarget && (
                                <span className="text-amber-600 dark:text-amber-400">
                                  · Đang ở HK {existingSem}
                                </span>
                              )}
                            </div>
                          </div>

                          {alreadyInTarget ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteWithUndo(existing)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-medium cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Xóa khỏi HK {targetSemester}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleQuickAddCatalog(item)}
                              className="px-3 py-1.5 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer shrink-0"
                            >
                              {existingSem !== undefined
                                ? `Chuyển sang HK ${targetSemester}`
                                : `+ Thêm vào HK ${targetSemester}`}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-medium cursor-pointer"
                  >
                    Xong
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateManual} className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Mã môn
                    </label>
                    <input
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono uppercase text-neutral-900 dark:text-white"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Tên môn học
                    </label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    Số tín chỉ
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={credits}
                    onChange={(e) => setCredits(Number(e.target.value))}
                    className="w-32 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-lg text-xs text-neutral-500 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg text-xs font-medium bg-[#0B4EA2] hover:bg-[#093f85] text-white cursor-pointer"
                  >
                    Thêm vào Học kỳ {targetSemester}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
