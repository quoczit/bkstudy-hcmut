import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  MailCheck,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { StudentUser } from '../types';
import {
  HCMUT_FACULTIES,
  UNDECLARED_MAJOR,
  validateHcmutEmail,
  validateHcmutMssv,
} from '../data/hcmutFaculties';
import { getMajorVisual } from '../data/majorVisuals';
import { supabase } from '../utils/supabaseClient';
import { translateAuthError } from '../utils/cloudSync';

type AuthMode = 'login' | 'signup';

interface LoginViewProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  completeProfileEmail?: string | null;
  onCompleteProfile?: (user: StudentUser) => Promise<void>;
  onCancelCompleteProfile?: () => void;
  unconfirmedEmail?: string | null;
  onSignOutUnconfirmed?: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  darkMode,
  onToggleDarkMode,
  completeProfileEmail,
  onCompleteProfile,
  onCancelCompleteProfile,
  unconfirmedEmail,
  onSignOutUnconfirmed,
}) => {
  const isCompletingProfile = Boolean(completeProfileEmail && onCompleteProfile);

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState(completeProfileEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [studentId, setStudentId] = useState('');
  const [fullName, setFullName] = useState('');
  const [facultyId, setFacultyId] = useState<string>(HCMUT_FACULTIES[0].id);
  const [major, setMajor] = useState<string>(HCMUT_FACULTIES[0].majors[0]);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [unconfirmedLoginEmail, setUnconfirmedLoginEmail] = useState<string | null>(null);
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState<string | null>(
    unconfirmedEmail || null
  );
  const [resentNotice, setResentNotice] = useState(false);

  useEffect(() => {
    if (unconfirmedEmail) {
      setPendingConfirmEmail(unconfirmedEmail);
    }
  }, [unconfirmedEmail]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  // Surface any email confirmation callback error from URL hash/query cleanly in Vietnamese
  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const queryParams = new URLSearchParams(window.location.search);
    const errDesc =
      hashParams.get('error_description') ||
      queryParams.get('error_description') ||
      hashParams.get('error') ||
      queryParams.get('error');
    if (errDesc) {
      setServerError(translateAuthError(errDesc.replace(/\+/g, ' ')));
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    studentId?: string;
    fullName?: string;
    major?: string;
  }>({});

  const selectedFaculty = useMemo(
    () => HCMUT_FACULTIES.find((f) => f.id === facultyId) || HCMUT_FACULTIES[0],
    [facultyId]
  );

  const selectedMajorVisual = useMemo(
    () => getMajorVisual(selectedFaculty.id, major),
    [selectedFaculty.id, major]
  );

  const switchMode = (nextMode: AuthMode) => {
    if (unconfirmedEmail && onSignOutUnconfirmed) {
      onSignOutUnconfirmed();
    }
    setMode(nextMode);
    setErrors({});
    setServerError(null);
    setUnconfirmedLoginEmail(null);
    setPendingConfirmEmail(null);
    setResentNotice(false);
    setOtpCode('');
  };

  const handleFacultyChange = (newFacId: string) => {
    setFacultyId(newFacId);
    const fac = HCMUT_FACULTIES.find((f) => f.id === newFacId);
    if (fac && fac.majors.length > 0) {
      setMajor(fac.majors[0]);
    }
  };

  const handleMssvChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 7);
    setStudentId(digitsOnly);
    if (errors.studentId) {
      setErrors((prev) => ({ ...prev, studentId: undefined }));
    }
  };

  const handleResendConfirmation = async (targetEmail?: string) => {
    const emailToSend = (targetEmail || pendingConfirmEmail || '').trim().toLowerCase();
    if (!supabase || !emailToSend || resendCooldown > 0) return;
    setResending(true);
    setServerError(null);
    setResentNotice(false);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: emailToSend,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) {
        setServerError(translateAuthError(error.message));
      } else {
        setResentNotice(true);
        setResendCooldown(60);
        if (!pendingConfirmEmail) {
          setPendingConfirmEmail(emailToSend);
        }
      }
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !pendingConfirmEmail) return;
    const token = otpCode.trim();
    if (token.length < 6) {
      setServerError('Vui lòng nhập đủ mã xác nhận từ email @hcmut.edu.vn.');
      return;
    }
    setVerifyingOtp(true);
    setServerError(null);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: pendingConfirmEmail,
        token,
        type: 'signup',
      });
      if (error) {
        setServerError(translateAuthError(error.message));
      }
    } catch (err) {
      setServerError(
        translateAuthError(err instanceof Error ? err.message : undefined)
      );
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (isCompletingProfile && onCompleteProfile && completeProfileEmail) {
      const { error: mssvErr, cohort } = validateHcmutMssv(studentId);
      const cleanName = fullName.trim();
      const nameErr =
        cleanName.length < 2 ? 'Vui lòng nhập họ và tên sinh viên.' : undefined;
      const majorErr = !major.trim() ? 'Vui lòng chọn ngành đang theo học.' : undefined;

      if (mssvErr || nameErr || majorErr || !cohort) {
        setErrors({
          studentId: mssvErr || undefined,
          fullName: nameErr,
          major: majorErr,
        });
        return;
      }

      setSubmitting(true);
      try {
        await onCompleteProfile({
          email: completeProfileEmail.trim().toLowerCase(),
          studentId: studentId.trim(),
          cohort,
          fullName: cleanName,
          facultyId: selectedFaculty.id,
          facultyName: selectedFaculty.name,
          major,
          loggedInAt: Date.now(),
        });
      } catch (err) {
        setServerError(
          translateAuthError(err instanceof Error ? err.message : undefined)
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!supabase) {
      setServerError('Chưa cấu hình kết nối Supabase.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const emailErr = validateHcmutEmail(cleanEmail);

    if (mode === 'login') {
      const passErr = !password ? 'Vui lòng nhập mật khẩu.' : undefined;
      if (emailErr || passErr) {
        setErrors({
          email: emailErr || undefined,
          password: passErr,
        });
        return;
      }

      setSubmitting(true);
      setUnconfirmedLoginEmail(null);
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          if (error.message.toLowerCase().includes('email not confirmed')) {
            setUnconfirmedLoginEmail(cleanEmail);
          }
          setServerError(translateAuthError(error.message));
        } else if (data.user && !data.user.email_confirmed_at) {
          setPendingConfirmEmail(cleanEmail);
        }
      } catch (err) {
        setServerError(
          translateAuthError(err instanceof Error ? err.message : undefined)
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Signup flow
    const passErr =
      password.length < 6 ? 'Mật khẩu cần tối thiểu 6 ký tự.' : undefined;
    const { error: mssvErr, cohort } = validateHcmutMssv(studentId);
    const cleanName = fullName.trim();
    const nameErr =
      cleanName.length < 2 ? 'Vui lòng nhập họ và tên sinh viên.' : undefined;
    const majorErr = !major.trim() ? 'Vui lòng chọn ngành đang theo học.' : undefined;

    if (emailErr || passErr || mssvErr || nameErr || majorErr || !cohort) {
      setErrors({
        email: emailErr || undefined,
        password: passErr,
        studentId: mssvErr || undefined,
        fullName: nameErr,
        major: majorErr,
      });
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            student_id: studentId.trim(),
            cohort,
            full_name: cleanName,
            faculty_id: selectedFaculty.id,
            faculty_name: selectedFaculty.name,
            major,
          },
        },
      });

      if (error) {
        setServerError(translateAuthError(error.message));
        return;
      }

      // Supabase returns empty identities array if email is already registered when email confirmation is on
      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        setServerError('Email này đã được đăng ký. Hãy chuyển sang mục Đăng nhập.');
        return;
      }

      if (!data.session || !data.user?.email_confirmed_at) {
        setPendingConfirmEmail(cleanEmail);
        setResendCooldown(60);
      }
      // If data.session exists AND email is confirmed, onAuthStateChange in App.tsx enters app.
    } catch (err) {
      setServerError(
        translateAuthError(err instanceof Error ? err.message : undefined)
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-studio-paper text-[#1C1B18] dark:text-[#ECEBE7] flex flex-col justify-center items-center px-4 py-10 relative transition-colors">
      <button
        type="button"
        onClick={onToggleDarkMode}
        className="fixed top-5 right-5 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer"
        title={darkMode ? 'Giao diện sáng' : 'Giao diện tối'}
      >
        {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-[#0B4EA2] text-white font-bold text-sm flex items-center justify-center mx-auto tracking-tight">
            BK
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-white">
            {isCompletingProfile
              ? 'Hoàn tất hồ sơ sinh viên'
              : mode === 'login'
              ? 'Đăng nhập BKStudy'
              : 'Đăng ký BKStudy'}
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Đại học Bách Khoa TP.HCM
          </p>
        </div>

        {pendingConfirmEmail ? (
          <div className="studio-card rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <MailCheck className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-white">
                  Bắt buộc xác nhận email trường (@hcmut.edu.vn)
                </h2>
                <p className="text-xs text-[#666157] dark:text-neutral-300 leading-relaxed">
                  Thư xác nhận đã được gửi tới{' '}
                  <span className="font-semibold text-[#0B4EA2] dark:text-sky-400">
                    {pendingConfirmEmail}
                  </span>
                  . Hãy mở hộp thư sinh viên (kiểm tra cả mục <strong>Thư rác / Spam</strong>) và bấm vào liên kết xác nhận để kích hoạt tài khoản.
                </p>
              </div>
            </div>

            {serverError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{serverError}</span>
              </div>
            )}

            {resentNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Đã gửi lại email xác nhận tới {pendingConfirmEmail}.</span>
              </div>
            )}

            {/* Optional OTP Code Verification Box */}
            <form
              onSubmit={(e) => void handleVerifyOtp(e)}
              className="rounded-xl bg-[#FAF8F4] dark:bg-[#13151A] border border-[#E6E1D6] dark:border-neutral-800 p-3.5 space-y-2"
            >
              <label className="block text-[11px] font-medium text-[#666157] dark:text-neutral-400">
                Hoặc nhập mã xác nhận (nếu thư chứa mã số):
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\s+/g, ''))}
                  placeholder="Nhập mã xác nhận..."
                  className="flex-1 px-3 py-2 rounded-lg border border-[#E6E1D6] dark:border-neutral-700 bg-white dark:bg-[#1A1D24] text-xs font-mono tracking-widest text-[#1C1B18] dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                />
                <button
                  type="submit"
                  disabled={verifyingOtp || otpCode.trim().length < 6}
                  className="px-3.5 py-2 rounded-lg bg-[#1C1B18] dark:bg-white text-white dark:text-[#1C1B18] disabled:opacity-40 text-xs font-medium cursor-pointer shrink-0"
                >
                  {verifyingOtp ? 'Đang kiểm tra...' : 'Xác nhận mã'}
                </button>
              </div>
            </form>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] text-white text-xs font-medium cursor-pointer transition-colors"
              >
                Đã xác nhận? Đăng nhập ngay
              </button>
              <button
                type="button"
                disabled={resending || resendCooldown > 0}
                onClick={() => void handleResendConfirmation()}
                className="py-2.5 px-4 rounded-xl border border-[#E6E1D6] dark:border-neutral-700 text-xs font-medium text-[#1C1B18] dark:text-neutral-200 hover:bg-[#FAF8F4] dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
              >
                {resending
                  ? 'Đang gửi...'
                  : resendCooldown > 0
                  ? `Gửi lại (${resendCooldown}s)`
                  : 'Gửi lại email'}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            noValidate
            className="studio-card rounded-2xl p-6 sm:p-7 space-y-4"
          >
            {!isCompletingProfile && (
              <div className="grid grid-cols-2 p-1 rounded-xl bg-[#EFECE4] dark:bg-neutral-800/80">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white dark:bg-neutral-900 text-[#1C1B18] dark:text-white shadow-xs'
                      : 'text-[#666157] dark:text-neutral-400 hover:text-[#1C1B18] dark:hover:text-white'
                  }`}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white dark:bg-neutral-900 text-[#1C1B18] dark:text-white shadow-xs'
                      : 'text-[#666157] dark:text-neutral-400 hover:text-[#1C1B18] dark:hover:text-white'
                  }`}
                >
                  Đăng ký
                </button>
              </div>
            )}

            {!isCompletingProfile && mode === 'signup' && (
              <div className="p-3 rounded-xl bg-[#FAF8F4] dark:bg-[#13151A] border border-[#E6E1D6] dark:border-neutral-800 flex items-start gap-2.5 text-[11.5px] text-[#524E46] dark:text-neutral-300 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-[#0B4EA2] dark:text-sky-400 shrink-0 mt-0.5" />
                <span>
                  Bắt buộc xác thực qua hộp thư <strong className="text-[#0B4EA2] dark:text-sky-400">@hcmut.edu.vn</strong> và mỗi MSSV chỉ tạo được 1 tài khoản duy nhất để tránh tài khoản ảo.
                </span>
              </div>
            )}

            {serverError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{serverError}</span>
                </div>
                {unconfirmedLoginEmail && (
                  <button
                    type="button"
                    disabled={resending || resendCooldown > 0}
                    onClick={() => void handleResendConfirmation(unconfirmedLoginEmail)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-rose-300 dark:border-rose-800 text-[11.5px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                  >
                    <MailCheck className="w-3.5 h-3.5" />
                    {resending
                      ? 'Đang gửi...'
                      : resendCooldown > 0
                      ? `Gửi lại sau ${resendCooldown}s`
                      : `Gửi lại email xác nhận cho ${unconfirmedLoginEmail}`}
                  </button>
                )}
              </div>
            )}

            {/* Email */}
            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                Email (@hcmut.edu.vn)
              </label>
              <input
                type="email"
                value={isCompletingProfile ? completeProfileEmail || '' : email}
                readOnly={isCompletingProfile}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                autoComplete="email"
                className={`w-full px-3.5 py-2.5 rounded-lg border text-sm focus:outline-none transition-colors ${
                  isCompletingProfile
                    ? 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/60 text-neutral-500 cursor-not-allowed'
                    : errors.email
                    ? 'border-rose-400 focus:border-rose-500 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white'
                    : 'border-neutral-200 dark:border-neutral-700 focus:border-[#0B4EA2] bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white'
                }`}
              />
              {errors.email && (
                <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {errors.email}
                </p>
              )}
            </div>

            {/* Password (login & signup only) */}
            {!isCompletingProfile && (
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) {
                        setErrors((prev) => ({ ...prev, password: undefined }));
                      }
                    }}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    className={`w-full pl-3.5 pr-10 py-2.5 rounded-lg border bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none transition-colors ${
                      errors.password
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-neutral-200 dark:border-neutral-700 focus:border-[#0B4EA2]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {errors.password}
                  </p>
                )}
              </div>
            )}

            {/* Profile fields for signup or completing profile */}
            {(mode === 'signup' || isCompletingProfile) && (
              <>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                    Mã số sinh viên
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={7}
                    value={studentId}
                    onChange={(e) => handleMssvChange(e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-lg border bg-white dark:bg-neutral-950 text-sm font-mono tracking-wider text-neutral-900 dark:text-white focus:outline-none transition-colors ${
                      errors.studentId
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-neutral-200 dark:border-neutral-700 focus:border-[#0B4EA2]'
                    }`}
                  />
                  {errors.studentId && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.studentId}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                    Họ và tên
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errors.fullName) {
                        setErrors((prev) => ({ ...prev, fullName: undefined }));
                      }
                    }}
                    autoComplete="name"
                    className={`w-full px-3.5 py-2.5 rounded-lg border bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none transition-colors ${
                      errors.fullName
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-neutral-200 dark:border-neutral-700 focus:border-[#0B4EA2]'
                    }`}
                  />
                  {errors.fullName && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {errors.fullName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                    Khoa
                  </label>
                  <select
                    value={facultyId}
                    onChange={(e) => handleFacultyChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                  >
                    {HCMUT_FACULTIES.map((fac) => (
                      <option key={fac.id} value={fac.id}>
                        {fac.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                    Ngành đang theo học
                  </label>
                  <select
                    value={major}
                    onChange={(e) => setMajor(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-[#0B4EA2]"
                  >
                    {selectedFaculty.majors.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  {errors.major && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                      {errors.major}
                    </p>
                  )}

                  {/* Live Editorial Major Illustration Preview */}
                  <div className="mt-3 relative rounded-xl overflow-hidden border border-[#E6E1D6] dark:border-neutral-800 h-28 group">
                    <img
                      src={selectedMajorVisual.image}
                      alt={major}
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0C1726]/88 via-[#0C1726]/35 to-transparent" />
                    <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider font-semibold text-sky-200/90">
                          {selectedMajorVisual.category}
                        </div>
                        <div className="text-xs font-semibold text-white truncate">
                          {major === UNDECLARED_MAJOR
                            ? `${selectedFaculty.name} (sẽ chọn ngành sau)`
                            : major}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-white/15 backdrop-blur-xs text-[10px] font-mono text-white shrink-0">
                        {selectedFaculty.code}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}

            <div className="pt-2 space-y-2.5">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-60 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isCompletingProfile
                      ? 'Đang lưu...'
                      : mode === 'login'
                      ? 'Đang đăng nhập...'
                      : 'Đang tạo tài khoản...'}
                  </>
                ) : (
                  <>
                    {isCompletingProfile
                      ? 'Lưu hồ sơ'
                      : mode === 'login'
                      ? 'Đăng nhập'
                      : 'Tạo tài khoản'}
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {isCompletingProfile && onCancelCompleteProfile && (
                <button
                  type="button"
                  onClick={onCancelCompleteProfile}
                  className="w-full py-2 px-4 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-500 hover:text-rose-600 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* Subtle Bottom-Right Author Credit */}
      <div className="fixed bottom-3.5 right-5 inline-flex items-center gap-1.5 text-[11.5px] text-[#8E887B] dark:text-neutral-500 select-none">
        <span className="w-1.5 h-1.5 rounded-full bg-[#C95B1E]/80" />
        <span>Tác giả:</span>
        <span className="font-semibold text-[#524E46] dark:text-neutral-300">
          Việt Trần
        </span>
      </div>
    </div>
  );
};
