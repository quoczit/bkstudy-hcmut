import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, GraduationCap, Search, X } from 'lucide-react';
import { HCMUT_FACULTIES, UNDECLARED_MAJOR } from '../data/hcmutFaculties';
import { getMajorCurriculumMeta } from '../data/hcmutCurriculum';
import { CAMPUS_HERO_IMAGE, getMajorVisual } from '../data/majorVisuals';

interface FutureMajorPickerProps {
  facultyId: string;
  facultyName: string;
  isUndeclared?: boolean;
  currentTargetMajor?: string;
  onSelectTargetMajor: (majorName: string, facultyId?: string) => void;
  onCancel?: () => void;
}

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export const FutureMajorPicker: React.FC<FutureMajorPickerProps> = ({
  facultyId,
  facultyName,
  isUndeclared = true,
  currentTargetMajor,
  onSelectTargetMajor,
  onCancel,
}) => {
  const [browseFacultyId, setBrowseFacultyId] = useState<string>(facultyId || 'all');
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const q = stripAccents(query.trim());
    const targetFaculties =
      browseFacultyId === 'all' || q.length > 0
        ? HCMUT_FACULTIES
        : HCMUT_FACULTIES.filter((f) => f.id === browseFacultyId);

    const list: {
      facultyId: string;
      facultyCode: string;
      facultyName: string;
      majorName: string;
    }[] = [];

    for (const fac of targetFaculties) {
      for (const m of fac.majors) {
        if (m === UNDECLARED_MAJOR) continue;
        if (
          q &&
          !stripAccents(m).includes(q) &&
          !stripAccents(fac.name).includes(q) &&
          !stripAccents(fac.code).includes(q)
        ) {
          continue;
        }
        list.push({
          facultyId: fac.id,
          facultyCode: fac.code,
          facultyName: fac.name,
          majorName: m,
        });
      }
    }

    return list;
  }, [browseFacultyId, query]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Editorial Header Banner Inspired by HCMUT / OISP (Bách Khoa CNCP) */}
      <section className="relative overflow-hidden rounded-[24px] border border-[#DFD8CA] dark:border-[#262A34] shadow-sm">
        <img
          src={CAMPUS_HERO_IMAGE}
          alt="Chương trình đào tạo Đại học Bách Khoa TP.HCM"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0C1726]/92 via-[#0C1726]/78 to-[#0C1726]/45" />

        <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/14 backdrop-blur-md border border-white/20 text-[11px] font-medium text-white/95">
              <GraduationCap className="w-3.5 h-3.5 text-[#F8DFC1]" />
              <span>
                {isUndeclared ? `Chưa phân ngành · ${facultyName}` : `Danh mục 68 ngành đào tạo HCMUT`}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-[30px] font-bold tracking-tight text-white leading-snug">
              {isUndeclared
                ? 'Chọn ngành định hướng tương lai'
                : 'Khám phá & chuyển đổi ngành đào tạo'}
            </h2>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              Mỗi chuyên ngành đều đi kèm khung chương trình đào tạo chính thức theo từng học kỳ và
              tổng số tín chỉ chuẩn Bách Khoa. Bạn có thể thay đổi lại bất cứ lúc nào.
            </p>
          </div>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="self-start sm:self-end inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-xs font-medium text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              Quay lại
            </button>
          )}
        </div>
      </section>

      {/* Search & 13-Faculty Filter Strip */}
      <section className="studio-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8E887B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm nhanh ngành học (VD: Vi mạch, Khoa học Máy tính, Kiến trúc, Logistics...)"
              className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-[#E6E1D6] dark:border-[#2A2E38] bg-[#FAF8F4] dark:bg-[#14161B] text-sm text-[#1C1B18] dark:text-white focus:outline-none focus:border-[#0B4EA2]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E887B] hover:text-[#1C1B18] dark:hover:text-white cursor-pointer"
                aria-label="Xóa từ khóa"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="text-xs text-[#7A756A] dark:text-neutral-400 font-medium shrink-0">
            Hiển thị <span className="font-mono font-semibold text-[#0B4EA2] dark:text-sky-400">{items.length}</span> ngành
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setBrowseFacultyId('all');
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
              browseFacultyId === 'all' && !query
                ? 'bg-[#1C1B18] dark:bg-white text-white dark:text-[#1C1B18] shadow-xs'
                : 'bg-[#FAF8F4] dark:bg-[#16191F] border border-[#E6E1D6] dark:border-[#282C36] text-[#524E46] dark:text-neutral-300 hover:border-[#0B4EA2]/50'
            }`}
          >
            Tất cả 13 Khoa & CT
          </button>

          {HCMUT_FACULTIES.map((f) => {
            const active = browseFacultyId === f.id && !query;
            const isOwnFaculty = f.id === facultyId;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setQuery('');
                  setBrowseFacultyId(f.id);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0B4EA2] text-white shadow-xs'
                    : 'bg-[#FAF8F4] dark:bg-[#16191F] border border-[#E6E1D6] dark:border-[#282C36] text-[#524E46] dark:text-neutral-300 hover:border-[#0B4EA2]/50'
                }`}
                title={f.name}
              >
                {f.code}
                {isOwnFaculty ? ' · Khoa của bạn' : ''}
              </button>
            );
          })}
        </div>
      </section>

      {/* OISP / Bách Khoa CNCP Inspired Visual Major Card Grid */}
      {items.length === 0 ? (
        <div className="studio-card rounded-2xl py-14 px-6 text-center space-y-2">
          <p className="text-sm text-[#666157] dark:text-neutral-400">
            Không tìm thấy ngành nào khớp từ khóa “{query}”.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setBrowseFacultyId('all');
            }}
            className="text-xs font-semibold text-[#0B4EA2] dark:text-sky-400 hover:underline cursor-pointer"
          >
            Xem toàn bộ 68 ngành đào tạo HCMUT
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => {
            const meta = getMajorCurriculumMeta(item.facultyId, item.majorName);
            const visual = getMajorVisual(item.facultyId, item.majorName);
            const isSelected =
              currentTargetMajor === item.majorName && item.facultyId === facultyId;

            return (
              <button
                key={`${item.facultyId}::${item.majorName}`}
                type="button"
                onClick={() => onSelectTargetMajor(item.majorName, item.facultyId)}
                className={`studio-card group text-left rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 flex flex-col cursor-pointer ${
                  isSelected
                    ? 'ring-2 ring-[#0B4EA2] border-[#0B4EA2] dark:ring-sky-400'
                    : 'hover:border-[#0B4EA2]/65 dark:hover:border-sky-500/60'
                }`}
              >
                {/* 16:9 Editorial Major Photograph */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#18212E]">
                  <img
                    src={visual.image}
                    alt={item.majorName}
                    loading="lazy"
                    className="w-full h-full object-cover object-center group-hover:scale-[1.05] transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-black/20" />

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-[10.5px] font-medium text-white">
                      {visual.category}
                    </span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0B4EA2] text-[10.5px] font-semibold text-white shadow-xs">
                        <CheckCircle2 className="w-3 h-3" />
                        Đang chọn
                      </span>
                    )}
                  </div>

                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[10.5px] text-white/90 font-mono">
                    <span className="px-2 py-0.5 rounded bg-black/40 backdrop-blur-xs">
                      {item.facultyCode}
                    </span>
                    {meta.yearLabel && (
                      <span className="px-2 py-0.5 rounded bg-black/40 backdrop-blur-xs">
                        CTĐT {meta.yearLabel}
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Editorial Metadata */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-[15.5px] font-bold text-[#1C1B18] dark:text-white group-hover:text-[#0B4EA2] dark:group-hover:text-sky-400 transition-colors leading-snug">
                      {item.majorName}
                    </h3>
                    <p className="text-[11.5px] text-[#7A756A] dark:text-neutral-400 line-clamp-2 leading-relaxed">
                      {visual.tagline}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#EFEBE2] dark:border-[#242832] flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-mono text-[#7A756A] dark:text-neutral-400">
                      {meta.semesterCount} HK
                      {meta.requiredCredits > 0 ? ` · ${meta.requiredCredits} TC` : ''}
                      {' · '}
                      {meta.courseCount} môn
                    </span>
                    <span className="font-semibold text-[#0B4EA2] dark:text-sky-400 inline-flex items-center gap-1 shrink-0">
                      {isSelected ? 'Đang xem' : 'Chọn ngành'}
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
