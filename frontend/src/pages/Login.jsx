import React, { useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import {
  LogIn,
  ShieldCheck,
  KeyRound,
  Mail,
  User,
  Phone,
  MessageCircle,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
  Globe,
  Loader2,
  Eye,
  EyeOff,
  QrCode,
  HardHat
} from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { endpoints, errMsg } from '../lib/api.js';
import { useTheme } from '../lib/theme.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useDialog } from '../lib/dialog.jsx';

export default function Login() {
  const { login, user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { lang, toggleLang, t } = useI18n();
  const { alert: customAlert } = useDialog();
  const navigate = useNavigate();
  const location = useLocation();

  const targetUrl = location.state?.from
    ? `${location.state.from.pathname || '/'}${location.state.from.search || ''}`
    : '/';

  // Mode: 'login' | 'forgot_otp' | 'reset_password'
  const [view, setView] = useState('login');

  // Login form
  const [loginType, setLoginType] = useState('all'); // 'all' | 'email' | 'username' | 'phone'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Forgot password form
  const [forgotId, setForgotId] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forgotMsg, setForgotMsg] = useState('');
  const [phoneHint, setPhoneHint] = useState('');

  if (user) navigate(targetUrl, { replace: true });

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(identifier, password);
      navigate(targetUrl, { replace: true });
    } catch (err) {
      setError(errMsg(err, t('login.failed', 'Gagal masuk. Periksa akun dan kata sandi Anda.')));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setForgotMsg('');
    setLoading(true);
    try {
      const res = await endpoints.forgotPassword(forgotId);
      setPhoneHint(res.phoneHint || '');
      setForgotMsg(res.message);
      setView('reset_password');
    } catch (err) {
      setError(errMsg(err, 'Gagal mengirim kode OTP ke WhatsApp'));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');

    if (newPassword.length < 6) {
      setError(t('forgot.password_too_short', 'Kata sandi minimal 6 karakter'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(t('forgot.password_mismatch', 'Konfirmasi kata sandi tidak cocok'));
      return;
    }

    setLoading(true);
    try {
      const res = await endpoints.resetPassword({
        identifier: forgotId,
        otp,
        newPassword
      });
      await customAlert({
        title: 'Kata Sandi Diperbarui',
        message: res.message || 'Kata sandi berhasil diperbarui. Silakan masuk menggunakan kata sandi baru.',
        type: 'success'
      });
      setView('login');
      setIdentifier(forgotId);
      setPassword('');
      setError('');
    } catch (err) {
      setError(errMsg(err, 'Gagal memperbarui kata sandi'));
    } finally {
      setLoading(false);
    }
  };

  const getPlaceholder = () => {
    if (loginType === 'email') return 'admin@cemindo.com';
    if (loginType === 'username') return 'admin / security.agus';
    if (loginType === 'phone') return '0812xxxxxxxx';
    return t('login.identifier_placeholder', 'Email, username, atau no. WhatsApp');
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip grid grid-cols-1 lg:grid-cols-2 bg-slate-50 dark:bg-slate-950 transition-colors">
      {/* Kolom Kiri: Branding Perusahaan Industri */}
      <div
        className="hidden lg:flex flex-col justify-between bg-brand-600 p-12 relative overflow-hidden"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: '36px 36px'
        }}
      >
        <div className="relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="bg-white rounded-xl p-2 shrink-0 shadow-md">
              <img src="/logo.png" alt="Logo" className="h-11 w-auto" />
            </div>
            <div>
              <div className="text-white font-bold tracking-wide text-base leading-tight">
                PT Cemindo Gemilang Tbk
              </div>
              <div className="text-brand-100 text-xs mt-0.5 font-medium">
                Semen Merah Putih · Plant Batam
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 space-y-6">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 border border-white/15 text-[11px] font-bold uppercase tracking-wider text-white/90 mb-3">
              <ShieldCheck size={13} /> Enterprise Gate Control
            </span>
            <h1 className="text-4xl font-extrabold text-white leading-tight tracking-tight">
              Visitor Management
              <br />
              System
            </h1>
            <p className="text-white/80 text-sm max-w-md leading-relaxed mt-3">
              Platform operasional gerbang industri untuk pendaftaran tamu, validasi Security, Safety Induction SHE, dan pemantauan kunjungan pabrik secara terpadu.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div className="rounded-xl border border-white/15 bg-black/15 p-3.5">
              <QrCode size={18} className="text-white/90 mb-1.5" />
              <div className="text-xs font-bold text-white">QR Check-In & Out</div>
              <div className="text-[11px] text-white/70 mt-0.5 leading-snug">Validasi gerbang real-time & notifikasi WA/Email</div>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/15 p-3.5">
              <HardHat size={18} className="text-white/90 mb-1.5" />
              <div className="text-xs font-bold text-white">K3 & SHE Induction</div>
              <div className="text-[11px] text-white/70 mt-0.5 leading-snug">Kontrol kepatuhan tamu area kerja pabrik</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-[11px] text-white/60 flex items-center justify-between">
          <span>© {new Date().getFullYear()} PT Cemindo Gemilang Tbk — Plant Batam</span>
        </div>
      </div>

      {/* Kolom Kanan: Form Login / Reset Password */}
      <div className="flex flex-col justify-between p-6 sm:p-10 relative">
        {/* Toggle Bar: Bahasa & Dark/Light Mode di Pojok Kanan Atas */}
        <div className="flex items-center justify-end gap-2 mb-4">
          <button
            type="button"
            onClick={toggleLang}
            className="btn-ghost text-xs px-2.5 py-1.5 flex items-center gap-1.5 rounded-md"
            title="Ganti Bahasa (ID / EN)"
          >
            <Globe size={14} />
            <span className="font-bold">{lang === 'id' ? 'ID' : lang === 'en' ? 'EN' : 'ZH'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="btn-ghost text-xs p-2 rounded-md"
            title={isDark ? 'Mode Terang' : 'Mode Gelap'}
          >
            {isDark ? <Sun size={15} className="text-amber-400" /> : <Moon size={15} className="text-slate-600" />}
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-4">
          {/* Mobile Header Logo */}
          <div className="lg:hidden mb-5 text-center">
            <div className="inline-block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 shadow-xs mb-2">
              <img src="/logo.png" alt="Logo" className="h-10 w-auto mx-auto" />
            </div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">Semen Merah Putih</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Visitor Management · Plant Batam</div>
          </div>

          <div className="card p-6 sm:p-7">

          {/* ================= VIEW 1: FORM LOGIN ================= */}
          {view === 'login' && (
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {t('login.title', 'Masuk ke sistem')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
                {t('login.subtitle', 'Gunakan akun internal yang telah terdaftar.')}
              </p>

              {/* Tabs Pemilihan Pengenal (Email / Username / No. HP) */}
              <div className="flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg mb-4 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setLoginType('all')}
                  className={`flex-1 py-1.5 rounded-md transition-colors ${loginType === 'all'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                >
                  {t('login.tab_all', 'Smart')}
                </button>
                <button
                  type="button"
                  onClick={() => setLoginType('email')}
                  className={`flex-1 py-1.5 rounded-md transition-colors ${loginType === 'email'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                >
                  Email
                </button>
                <button
                  type="button"
                  onClick={() => setLoginType('username')}
                  className={`flex-1 py-1.5 rounded-md transition-colors ${loginType === 'username'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                >
                  Username
                </button>
                <button
                  type="button"
                  onClick={() => setLoginType('phone')}
                  className={`flex-1 py-1.5 rounded-md transition-colors ${loginType === 'phone'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                >
                  WhatsApp
                </button>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="label">
                    {loginType === 'email'
                      ? 'Email'
                      : loginType === 'username'
                        ? 'Username'
                        : loginType === 'phone'
                          ? 'Nomor WhatsApp'
                          : t('login.identifier_label', 'Email / Username / No. HP')}
                  </label>
                  <div className="relative">
                    <input
                      type={loginType === 'email' ? 'email' : 'text'}
                      className="input pl-9"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={getPlaceholder()}
                      autoComplete="username"
                      required
                    />
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                      {loginType === 'email' ? (
                        <Mail size={15} />
                      ) : loginType === 'username' ? (
                        <User size={15} />
                      ) : loginType === 'phone' ? (
                        <Phone size={15} />
                      ) : (
                        <KeyRound size={15} />
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="label">{t('login.password_label', 'Kata Sandi')}</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      className="input pr-10"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t('login.password_placeholder', '••••••••')}
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                      tabIndex={-1}
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  <div className="flex justify-end mt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setView('forgot_otp');
                        setForgotId(identifier);
                        setError('');
                      }}
                      className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400 hover:underline transition-colors"
                    >
                      {t('login.forgot_password', 'Lupa kata sandi akun Anda?')}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                    <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-600" />
                    <span>{error}</span>
                  </div>
                )}

                <button type="submit" className="btn-primary w-full py-3 text-sm font-bold min-h-[46px] rounded-xl shadow-xs" disabled={loading}>
                  {loading ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <LogIn size={16} />
                  )}
                  <span>{loading ? t('login.submitting', 'Memproses...') : t('login.btn_submit', 'Masuk ke Sistem')}</span>
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 text-center">
                <Link
                  to="/register"
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400"
                >
                  {t('login.guest_prompt', 'Tamu? Daftarkan kunjungan Anda di sini →')}
                </Link>
              </div>
            </div>
          )}

          {/* ================= VIEW 2: MINTA OTP RESET VIA WA ================= */}
          {view === 'forgot_otp' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setError('');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <ArrowLeft size={14} /> {t('forgot.back_to_login', 'Kembali ke Halaman Masuk')}
              </button>

              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {t('forgot.title', 'Lupa Kata Sandi')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {t(
                    'forgot.desc',
                    'Masukkan Email, Username, atau No. WhatsApp Anda. Kode verifikasi OTP akan dikirimkan langsung ke nomor WhatsApp terdaftar.'
                  )}
                </p>
              </div>

              <form onSubmit={handleRequestOtp} className="space-y-4 pt-2">
                <div>
                  <label className="label">{t('login.identifier_label', 'Email / Username / No. HP')}</label>
                  <input
                    className="input"
                    value={forgotId}
                    onChange={(e) => setForgotId(e.target.value)}
                    placeholder="nama@cemindo.com, username, atau 0812xxxx"
                    required
                  />
                </div>

                {error && (
                  <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                    <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-600" />
                    <span>{error}</span>
                  </div>
                )}

                <button type="submit" className="btn-primary w-full py-3 text-sm font-bold min-h-[46px] rounded-xl shadow-xs" disabled={loading}>
                  {loading ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <MessageCircle size={16} />
                  )}
                  <span>{loading ? 'Mengirim OTP...' : t('forgot.btn_send_otp', 'Kirim Kode OTP ke WhatsApp')}</span>
                </button>
              </form>
            </div>
          )}

          {/* ================= VIEW 3: VERIFIKASI OTP & BUAT PASSWORD BARU ================= */}
          {view === 'reset_password' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setView('forgot_otp');
                  setError('');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <ArrowLeft size={14} /> Minta Ulang OTP
              </button>

              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Verifikasi OTP & Reset Sandi
                </h2>
                {forgotMsg && (
                  <div className="mt-2 p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                    <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
                    <span>{forgotMsg}</span>
                  </div>
                )}
              </div>

              <form onSubmit={handleResetPassword} className="space-y-4 pt-1">
                <div>
                  <label className="label">{t('forgot.otp_label', 'Kode OTP 6 Digit')}</label>
                  <input
                    type="text"
                    maxLength={6}
                    className="input font-mono text-center tracking-widest text-lg font-bold"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    required
                  />
                  <p className="text-[11px] text-slate-400 mt-1">Periksa pesan WhatsApp yang baru masuk.</p>
                </div>

                <div>
                  <label className="label">{t('forgot.new_password_label', 'Kata Sandi Baru')}</label>
                  <input
                    type="password"
                    className="input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    required
                  />
                </div>

                <div>
                  <label className="label">{t('forgot.confirm_password_label', 'Konfirmasi Kata Sandi Baru')}</label>
                  <input
                    type="password"
                    className="input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    required
                  />
                </div>

                {error && (
                  <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                    <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-600" />
                    <span>{error}</span>
                  </div>
                )}

                <button type="submit" className="btn-primary w-full py-3 text-sm font-bold min-h-[46px] rounded-xl shadow-xs" disabled={loading}>
                  {loading ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <KeyRound size={16} />
                  )}
                  <span>{loading ? 'Menyimpan...' : t('forgot.btn_verify_reset', 'Verifikasi & Simpan Sandi')}</span>
                </button>
              </form>
            </div>
          )}
          </div>
        </div>

        {/* Footer */}
        <div className="text-center text-[11px] text-slate-400 pt-4">
          Visitor Management System · Semen Merah Putih
        </div>
      </div>
    </div>
  );
}
