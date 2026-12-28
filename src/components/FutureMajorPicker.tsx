import React, { useState } from 'react';
import { ArrowRight, GraduationCap } from 'lucide-react';
import { HCMUT_FACULTIES, UNDECLARED_MAJOR } from '../data/hcmutFaculties';
import { getMajorCurriculumMeta } from '../data/hcmutCurriculum';

interface FutureMajorPickerProps {
  facultyId: string;
  facultyName: string;
  currentTargetMajor?: string;
  onSelectTargetMajor: (majorName: string, facultyId?: string) => void;
  onCancel?: () => void;
}

export const FutureMajorPicker: React.FC<FutureMajorPickerProps> = ({
  facultyId,
  facultyName,
  currentTargetMajor,
  onSelectTargetMajor,
  onCancel,
}) => {
  const [browseFacultyId, setBrowseFacultyId] = useState<string>(facultyId);
  const [showOtherFaculties, setShowOtherFaculties] = useState(false);

  const activeFac =
    HCMUT_FACULTIES.find((f) => f.id === browseFacultyId) || HCMUT_FACULTIES[0];
  const majors = activeFac.majors.filter((m) => m !== UNDECLARED_MAJOR);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B4EA2] dark:text-sky-400">
              <GraduationCap className="w-4 h-4" />
              <span>Chưa phân ngành · {facultyName}</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-white">
              Chọn ngành định hướng tương lai của bạn
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              Chọn một ngành bên dưới để xem đầy đủ chương trình đào tạo và các môn học phân chia theo từng học kỳ. Bạn
              có thể đổi lại bất cứ lúc nào.
            </p>
          </div>
          {onCancel && (
            <button
              onClick={onCancel}
              className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer shrink-0"
            >
              Đóng
            </button>
          )}
        </div>

        {showOtherFaculties && (
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1.5">
              Xem ngành của Khoa / Chương trình khác
            </label>
            <select
              value={browseFacultyId}
              onChange={(e) => setBrowseFacultyId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
            >
              {HCMUT_FACULTIES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {majors.map((majorName) => {
            const meta = getMajorCurriculumMeta(activeFac.id, majorName);
            const isSelected = currentTargetMajor === majorName;
            return (
              <button
                key={majorName}
                type="button"
                onClick={() => onSelectTargetMajor(majorName, activeFac.id)}
                className={`group text-left p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'border-[#0B4EA2] bg-[#0B4EA2]/[0.04] dark:bg-sky-500/10'
                    : 'border-neutral-200/80 dark:border-neutral-800 hover:border-[#0B4EA2] dark:hover:border-sky-500'
                }`}
              >
                <div>
                  <div className="text-sm font-semibold text-neutral-900 dark:text-white group-hover:text-[#0B4EA2] dark:group-hover:text-sky-400 transition-colors">
                    {majorName}
                  </div>
                  <div className="text-xs text-neutral-500 mt-1">
                    {meta.semesterCount} học kỳ
                    {meta.requiredCredits > 0 ? ` · ${meta.requiredCredits} TC` : ''}
                    {' · '}
                    {meta.courseCount} môn
                    {meta.yearLabel ? ` (${meta.yearLabel})` : ''}
                  </div>
                </div>
                <div className="text-xs font-medium text-[#0B4EA2] dark:text-sky-400 inline-flex items-center gap-1">
                  {isSelected ? 'Đang chọn' : 'Xem môn học ngành này'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => {
              setShowOtherFaculties((v) => !v);
              if (showOtherFaculties) setBrowseFacultyId(facultyId);
            }}
            className="text-neutral-500 hover:text-[#0B4EA2] dark:hover:text-sky-400 cursor-pointer"
          >
            {showOtherFaculties
              ? `← Quay lại các ngành thuộc ${facultyName}`
              : 'Khám phá ngành của Khoa / Chương trình khác →'}
          </button>
        </div>
      </div>
    </div>
  );
};
