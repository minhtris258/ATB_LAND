import { useState } from 'react';
import { Eye, EyeOff, KeyRound, MailCheck, RotateCcw } from 'lucide-react';
import { api } from '../../api/index';

export default function ProfileSecurityCard({ user, notify }) {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState('CHANGE'); // 'CHANGE' | 'FORGOT'
  const [showPw, setShowPw] = useState(false);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [resetNewPw, setResetNewPw] = useState('');
  const [devOtp, setDevOtp] = useState('');

  async function handleChangePassword(e) {
    e.preventDefault();
    if (!oldPassword) {
      notify('Vui lòng nhập lại mật khẩu cũ.', true);
      return;
    }
    if (newPassword.length < 6) {
      notify('Mật khẩu mới phải có ít nhất 6 ký tự.', true);
      return;
    }
    if (newPassword !== confirmPassword) {
      notify('Mật khẩu xác nhận không khớp.', true);
      return;
    }
    setBusy(true);
    try {
      await api.users.changeMyPassword({ oldPassword, newPassword });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setExpanded(false);
      notify('Đổi mật khẩu thành công!');
    } catch (err) {
      notify(err?.message || 'Mật khẩu cũ không đúng.', true);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendOtp() {
    setBusy(true);
    try {
      const res = await api.users.forgotPassword({
        email: user?.email,
        phone: user?.phone,
      });
      setOtpSent(true);
      if (res?.otp) setDevOtp(String(res.otp));
      notify(res?.message || 'Đã tạo mã OTP đặt lại mật khẩu!');
    } catch (err) {
      notify(err?.message || 'Không thể tạo mã OTP.', true);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetOtp(e) {
    e.preventDefault();
    if (resetNewPw.length < 6) {
      notify('Mật khẩu mới phải có ít nhất 6 ký tự.', true);
      return;
    }
    setBusy(true);
    try {
      await api.users.resetPassword({
        email: user?.email,
        phone: user?.phone,
        otp: otpCode.trim(),
        newPassword: resetNewPw,
      });
      setOtpSent(false);
      setOtpCode('');
      setResetNewPw('');
      setDevOtp('');
      setMode('CHANGE');
      setExpanded(false);
      notify('Đặt lại mật khẩu mới thành công!');
    } catch (err) {
      notify(err?.message || 'Mã OTP không chính xác hoặc đã hết hạn.', true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="h-5 w-1 rounded-full bg-blue-600" />
          <h3 className="text-base font-extrabold text-slate-900">Bảo mật &amp; Mật khẩu</h3>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
        >
          {expanded ? 'Đóng' : 'Sửa'}
        </button>
      </div>

      {!expanded ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Mật khẩu đăng nhập: <strong className="tracking-widest text-slate-900">••••••••</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setMode('FORGOT');
            }}
            className="font-semibold text-blue-600 hover:underline"
          >
            Quên mật khẩu?
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('CHANGE')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  mode === 'CHANGE'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Đổi mật khẩu (nhập MK cũ)
              </button>
              <button
                type="button"
                onClick={() => setMode('FORGOT')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold ${
                  mode === 'FORGOT'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <RotateCcw size={12} /> Quên mật khẩu (OTP)
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPw((s) => !s)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
              {showPw ? 'Ẩn' : 'Hiện'}
            </button>
          </div>

          {mode === 'CHANGE' ? (
            <form onSubmit={handleChangePassword} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Mật khẩu cũ *
                </label>
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  placeholder="Nhập mật khẩu cũ..."
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Mật khẩu mới *
                </label>
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="Tối thiểu 6 ký tự..."
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nhập lại mật khẩu mới *
                </label>
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="Xác nhận mật khẩu..."
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex justify-end sm:col-span-3">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  <KeyRound size={14} />
                  {busy ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                </button>
              </div>
            </form>
          ) : !otpSent ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <span className="text-slate-600">
                Gửi mã xác nhận OTP 6 số đến <b>{user?.email || user?.phone}</b>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={handleSendOtp}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <MailCheck size={14} /> {busy ? 'Đang gửi...' : 'Gửi mã OTP'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleResetOtp} className="space-y-3">
              {devOtp && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  Mã OTP xác nhận: <b>{devOtp}</b>
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="Nhập mã OTP 6 số *"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold tracking-widest outline-none focus:border-blue-600"
                />
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="Nhập mật khẩu mới *"
                  value={resetNewPw}
                  onChange={(e) => setResetNewPw(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-600"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={handleSendOtp}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Gửi lại mã
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  {busy ? 'Đang lưu...' : 'Đặt lại mật khẩu'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}