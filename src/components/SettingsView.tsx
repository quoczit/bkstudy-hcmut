import React, { useEffect, useMemo, useState } from 'react';
import { Cloud, CloudOff, Loader2, LogOut } from 'lucide-react';
import type { AppState, StudentUser } from '../types';
import {
  HCMUT_FACULTIES,
  UNDECLARED_MAJOR,
  validateHcmutMssv,
} from '../data/hcmutFaculties';
import { getMajorVisual } from '../data/majorVisuals';
import { supabase } from '../utils/supabaseClient';
import { translateAuthError } from '../utils/cloudSync';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface SettingsViewProps {
  state: AppState;
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  onUpdateUser: (user: StudentUser) => Promise<void>;
  onLogout: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  syncStatus,
  syncError,
  onUpdateUser,
  onLogout,
}) => {
  const [studentId, setStudentId] = useState(state.user?.studentId || '');
  const [fullName, setFullName] = useState(state.user?.fullName || '');
  const [facultyId, setFacultyId] = useState(
    state.user?.facultyId || HCMUT_FACULTIES[0].id
  );
  const [major, setMajor] = useState(
    state.user?.major || HCMUT_FACULTIES[0].majors[0]
  );

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  useEffect(() => {
    if (!state.user) return;
    setStudentId(state.user.studentId);
    setFullName(state.user.fullName);
    setFacultyId(state.user.facultyId);
    setMajor(state.user.major);
  }, [state.user]);

  const selectedFaculty = useMemo(
    () => HCMUT_FACULTIES.find((f) => f.id === facultyId) || HCMUT_FACULTIES[0],
    [facultyId]
  );

  const selectedMajorVisual = useMemo(
    () => getMajorVisual(selectedFaculty.id, major),
    [selectedFaculty.id, major]
  );

  const handleFacultyChange = (newFacId: string) => {
    setFacultyId(newFacId);
    const fac = HCMUT_FACULTIES.find((f) => f.id === newFacId);
    if (fac && fac.majors.length > 0) {
      setMajor(fac.majors[0]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSavedNotice(false);

    const { error: mssvErr, cohort } = validateHcmutMssv(studentId);
    const cleanName = fullName.trim();

    if (mssvErr || !cohort) {
      setProfileError(mssvErr || 'Mã số sinh viên không hợp lệ.');
      return;
    }
    if (cleanName.length < 2) {
      setProfileError('Vui lòng nhập họ và tên sinh viên.');
      return;
    }

    setSavingProfile(true);
    try {
      await onUpdateUser({
        email: state.user?.email || '',
        studentId: studentId.trim(),
        cohort,
        fullName: cleanName,
        facultyId: selectedFaculty.id,
        facultyName: selectedFaculty.name,
        major,
        targetMajor:
          major === 'Chưa phân ngành' ? state.user?.targetMajor : undefined,
        targetFacultyId:
          major === 'Chưa phân ngành' ? state.user?.targetFacultyId : undefined,
        loggedInAt: state.user?.loggedInAt || Date.now(),
      });

      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setProfileError(
        translateAuthError(err instanceof Error ? err.message : undefined)
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSaved(false);

    if (newPassword.length < 6) {
      setPasswordError('Mật khẩu mới cần tối thiểu 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Mật khẩu nhập lại không khớp.');
      return;
    }
    if (!supabase) {
      setPasswordError('Chưa cấu hình kết nối Supabase.');
      return;
    }

    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        setPasswordError(translateAuthError(error.message));
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSaved(true);
      setTimeout(() => setPasswordSaved(false), 2500);
    } catch (err) {
      setPasswordError(
        translateAuthError(err instanceof Error ? err.message : undefined)
      );
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <header className="pb-5 border-b border-neutral-200/80 dark:border-neutral-800 flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-white">
            Tài khoản sinh viên
          </h1>
          <div className="mt-1.5 flex items-center gap-2 text-xs">
            {syncStatus === 'syncing' ? (
              <span className="inline-flex items-center gap-1.5 text-neutral-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Đang đồng bộ lên cloud...
              </span>
            ) : syncStatus === 'error' ? (
              <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                <CloudOff className="w-3.5 h-3.5" />
                {syncError || 'Lỗi đồng bộ dữ liệu'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <Cloud className="w-3.5 h-3.5" />
                Đã đồng bộ trên Supabase
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onLogout()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:border-rose-300 hover:text-rose-600 cursor-pointer shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" /> Đăng xuất
        </button>
      </header>

      <form
        onSubmit={(e) => void handleSave(e)}
        className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-4"
      >
        {profileError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
            {profileError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs text-neutral-500 mb-1">
              Email (@hcmut.edu.vn)
            </label>
            <input
              type="email"
              value={state.user?.email || ''}
              readOnly
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/60 text-sm text-neutral-500 cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1">
              Mã số sinh viên
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={7}
              value={studentId}
              onChange={(e) =>
                setStudentId(e.target.value.replace(/\D/g, '').slice(0, 7))
              }
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm font-mono text-neutral-900 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-neutral-500 mb-1">Họ và tên</label>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs text-neutral-500 mb-1">Khoa</label>
            <select
              value={facultyId}
              onChange={(e) => handleFacultyChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
            >
              {HCMUT_FACULTIES.map((fac) => (
                <option key={fac.id} value={fac.id}>
                  {fac.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1">
              Ngành đang theo học
            </label>
            <select
              value={major}
              onChange={(e) => setMajor(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
            >
              {selectedFaculty.majors.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Live Editorial Major Illustration Preview */}
        <div className="relative rounded-xl overflow-hidden border border-[#E6E1D6] dark:border-neutral-800 h-32">
          <img
            src={selectedMajorVisual.image}
            alt={major}
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0C1726]/88 via-[#0C1726]/35 to-transparent" />
          <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10.5px] uppercase tracking-wider font-semibold text-sky-200/90">
                {selectedMajorVisual.category}
              </div>
              <div className="font-display text-sm font-bold text-white truncate">
                {major === UNDECLARED_MAJOR
                  ? `${selectedFaculty.name} (Chưa phân ngành)`
                  : major}
              </div>
              <div className="text-[11px] text-white/80 truncate">
                {selectedMajorVisual.tagline}
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-white/15 backdrop-blur-xs text-[10.5px] font-mono text-white shrink-0">
              {selectedFaculty.code}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            {savedNotice ? '✓ Đã lưu lên database' : ''}
          </span>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-4 py-2 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-60 text-white text-xs font-medium cursor-pointer"
          >
            {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </form>

      {/* Change Password */}
      <form
        onSubmit={(e) => void handleChangePassword(e)}
        className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-4"
      >
        <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
          Đổi mật khẩu
        </h2>

        {passwordError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
            {passwordError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs text-neutral-500 mb-1">
              Mật khẩu mới
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1">
              Nhập lại mật khẩu mới
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            {passwordSaved ? '✓ Đã cập nhật mật khẩu' : ''}
          </span>
          <button
            type="submit"
            disabled={savingPassword}
            className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-60 text-neutral-800 dark:text-neutral-200 text-xs font-medium cursor-pointer"
          >
            {savingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
          </button>
        </div>
      </form>
    </div>
  );
};
