import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Phone,
  KeyRound,
  ArrowLeft,
  ShieldCheck,
  Eye,
  EyeOff,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../../api/index';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();

  // Bước 1: Nhập Email hoặc SĐT | Bước 2: Nhập OTP & Mật khẩu mới
  const [step, setStep] = useState(1);
  const [contactType, setContactType] = useState('EMAIL'); // 'EMAIL' | 'PHONE'
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [devOtpHint, setDevOtpHint] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (countdown <= 0) return undefined;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  async function handleRequestOtp(e) {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const payload =
      contactType === 'EMAIL'
        ? { email: email.trim().toLowerCase() }
        : { phone: phone.trim() };

    if ((contactType === 'EMAIL' && !payload.email) || (contactType === 'PHONE' && !payload.phone)) {
      setErrorMsg(
        contactType === 'EMAIL'
          ? 'Vui lòng nhập địa chỉ email đã đăng ký.'
          : 'Vui lòng nhập số điện thoại đã đăng ký.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await api.users.forgotPassword(payload);
      setStep(2);
      setCountdown(60);
      if (res?.otp) {
        setDevOtpHint(String(res.otp));
      }
      setSuccessMsg(
        res?.message || 'Mã xác nhận OTP 6 số đã được gửi (có hiệu lực trong 15 phút).'
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Không tìm thấy tài khoản tương ứng trên hệ thống.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!otp.trim()) {
      setErrorMsg('Vui lòng nhập mã xác nhận OTP 6 chữ số.');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMsg('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Mật khẩu xác nhận không khớp với mật khẩu mới.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...(contactType === 'EMAIL'
          ? { email: email.trim().toLowerCase() }
          : { phone: phone.trim() }),
        otp: otp.trim(),
        newPassword,
      };

      const res = await api.users.resetPassword(payload);
      setSuccessMsg(res?.message || 'Đặt lại mật khẩu thành công! Đang chuyển về trang đăng nhập...');
      setTimeout(() => {
        navigate('/login', { replace: true });
      }, 1500);
    } catch (err) {
      setErrorMsg(err?.message || 'Mã xác nhận không chính xác hoặc đã hết hạn.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 text-slate-800 antialiased">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="border-b border-slate-100 bg-gradient-to-r from-teal-700 to-emerald-600 px-6 py-6 text-white">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-100 transition hover:text-white"
          >
            <ArrowLeft size={14} /> Quay lại đăng nhập
          </Link>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight">Quên mật khẩu</h1>
          <p className="mt-1 text-xs text-teal-50/90">
            {step === 1
              ? 'Nhập email hoặc số điện thoại để nhận mã OTP khôi phục tài khoản ATB LAND'
              : 'Nhập mã xác nhận OTP và thiết lập mật khẩu mới cho tài khoản của bạn'}
          </p>
        </div>

        {/* Chỉ báo bước */}
        <div className="grid grid-cols-2 border-b border-slate-100 bg-slate-50/70 px-6 py-3 text-xs font-bold">
          <div className={`flex items-center gap-2 ${step === 1 ? 'text-teal-700' : 'text-emerald-600'}`}>
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                step === 1 ? 'bg-teal-700 text-white' : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              1
            </span>
            <span>Xác minh tài khoản</span>
          </div>
          <div className={`flex items-center gap-2 ${step === 2 ? 'text-teal-700' : 'text-slate-400'}`}>
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                step === 2 ? 'bg-teal-700 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              2
            </span>
            <span>Đặt mật khẩu mới</span>
          </div>
        </div>

        <div className="space-y-4 p-6">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              {/* Chuyển đổi Email / Số điện thoại */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setContactType('EMAIL');
                    setErrorMsg('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                    contactType === 'EMAIL'
                      ? 'bg-white text-teal-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Mail size={14} /> Dùng Email
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContactType('PHONE');
                    setErrorMsg('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                    contactType === 'PHONE'
                      ? 'bg-white text-teal-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Phone size={14} /> Dùng Số ĐT
                </button>
              </div>

              {contactType === 'EMAIL' ? (
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Email đăng ký tài khoản *
                  </label>
                  <div className="relative">
                    <Mail
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="forgot-email"
                      type="email"
                      required
                      autoFocus
                      placeholder="VD: nguyenvana@gmail.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="forgot-phone"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Số điện thoại đăng ký *
                  </label>
                  <div className="relative">
                    <Phone
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="forgot-phone"
                      type="tel"
                      required
                      autoFocus
                      placeholder="VD: 0905123456"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-teal-800 disabled:opacity-60"
              >
                {loading ? 'Đang gửi mã xác nhận...' : 'Nhận mã xác nhận OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              {devOtpHint && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  Mã OTP thử nghiệm: <strong className="font-mono text-sm">{devOtpHint}</strong>
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="reset-otp" className="text-xs font-bold text-slate-700">
                    Mã xác nhận OTP (6 số) *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="text-[11px] font-semibold text-teal-700 hover:underline"
                  >
                    Đổi {contactType === 'EMAIL' ? 'email' : 'SĐT'}
                  </button>
                </div>
                <div className="relative">
                  <ShieldCheck
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="reset-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    placeholder="Nhập 6 chữ số OTP"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm font-bold tracking-widest outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="reset-new-pw" className="text-xs font-bold text-slate-700">
                    Mật khẩu mới (tối thiểu 6 ký tự) *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                  >
                    {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
                    {showPassword ? 'Ẩn' : 'Hiện'}
                  </button>
                </div>
                <div className="relative">
                  <KeyRound
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="reset-new-pw"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    placeholder="Nhập mật khẩu mới..."
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-pw"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Nhập lại mật khẩu mới *
                </label>
                <div className="relative">
                  <KeyRound
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="reset-confirm-pw"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    placeholder="Xác nhận lại mật khẩu mới..."
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-teal-800 disabled:opacity-60"
              >
                {loading ? 'Đang đặt lại mật khẩu...' : 'Xác nhận đặt lại mật khẩu'}
              </button>

              <div className="flex items-center justify-center pt-1">
                <button
                  type="button"
                  disabled={loading || countdown > 0}
                  onClick={() => handleRequestOtp()}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                >
                  <RotateCcw size={13} />
                  {countdown > 0 ? `Gửi lại mã sau ${countdown}s` : 'Gửi lại mã xác nhận'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}