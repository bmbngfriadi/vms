import React, { useEffect, useMemo, useState } from 'react';
import {
  Send,
  Wand2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  Mail,
  Users,
  Search,
  Eye,
  KeyRound,
  RotateCcw
} from 'lucide-react';
import { endpoints, errMsg } from '../lib/api.js';
import { useI18n } from '../lib/i18n.jsx';
import { useDialog } from '../lib/dialog.jsx';

function generateRandomPassword() {
  const digits = Math.floor(1000 + Math.random() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const c1 = chars[Math.floor(Math.random() * chars.length)];
  const c2 = chars[Math.floor(Math.random() * chars.length)];
  return `Vms${c1}${c2}#${digits}`;
}

function renderPreviewText(template, user, passwordText, appUrl) {
  if (!template) return '';
  const vars = {
    nama: user?.name || '-',
    username: user?.username || '-',
    email: user?.email || '-',
    phone: user?.phone || '-',
    password: passwordText || '-',
    departemen: user?.department?.name || '-',
    role: user?.role || 'PIC',
    app_url: appUrl || window.location.origin
  };
  return String(template).replace(/\{\{\s*(nama|username|email|phone|password|departemen|role|app_url)\s*\}\}/gi, (_, key) => {
    const k = key.toLowerCase();
    return vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : '-';
  });
}

const DEFAULT_EMAIL_SUBJECT = '[VMS Semen Merah Putih] Informasi Akun & Panduan Penggunaan Sistem';

function buildGeneratedWaMessage() {
  return `🏭 *Semen Merah Putih*
📍 *Plant Batam — Visitor Management System*
─────────────────
📢 *INFORMASI AKUN & PANDUAN VMS*
─────────────────

Halo, *{{nama}}*!
Berikut adalah rincian akun Anda yang terdaftar pada *Visitor Management System (VMS) PT Cemindo Gemilang Tbk — Plant Batam*:

👤 *INFORMASI AKUN ANDA:*
• Nama: *{{nama}}*
• Username: *{{username}}*
• Email: {{email}}
• No. HP / WA: {{phone}}
• Password: *{{password}}*
• Role / Departemen: {{role}} — {{departemen}}
• Link Akses VMS: {{app_url}}

─────────────────
⚙️ *CARA KERJA SISTEM VMS:*
1. *Pendaftaran Tamu*: Tamu dapat mendaftar secara *Walk-In* (scan QR di Pos 1) atau melalui undangan *Pre-Registrasi* yang dibuat oleh PIC/Admin.
2. *Validasi Security (Pos 1)*: Petugas Security memverifikasi data tamu, foto identitas, dan melakukan *Check-In* menggunakan QR Code.
3. *Safety Induction (Tim SHE)*: Tamu yang menuju area pabrik/lapangan wajib mendapatkan *Safety Induction* dari Tim SHE sebelum beraktivitas.
4. *Check-Out*: Saat selesai berkunjung, tamu melakukan scan *QR Check-Out* di Pos 1 untuk menutup kunjungan secara otomatis.

─────────────────
🎯 *FUNGSI & PERAN PIC DI VMS:*
• *Notifikasi Real-Time*: Anda otomatis menerima pesan WhatsApp & Email setiap kali ada tamu yang mendaftar, Check-In, maupun Check-Out untuk menemui Anda.
• *Buat Undangan Tamu (Pre-Registrasi)*: Login ke VMS untuk mendaftarkan jadwal tamu sebelumnya agar tamu langsung menerima *QR Pass* via WhatsApp & Email.
• *Monitoring & Persetujuan*: Pantau status tamu Anda secara langsung (Menunggu Validasi, Sedang Berkunjung, hingga Selesai) serta status Safety Induction SHE.
• *Keamanan Akun*: Anda dapat login menggunakan *Username / Email / No. HP* dan mengubah password kapan saja melalui menu *Profil* (atau gunakan fitur *Lupa Password* via OTP WhatsApp/Email).

─────────────────
_Pesan Otomatis, Visitor Management System_`;
}

function buildGeneratedEmailMessage() {
  return `Halo {{nama}},

Berikut adalah informasi akun Anda yang terdaftar pada Visitor Management System (VMS) PT Cemindo Gemilang Tbk — Plant Batam, beserta panduan singkat cara kerja sistem dan fungsi PIC:

1. INFORMASI AKUN TERDAFTAR
- Nama Lengkap : {{nama}}
- Username     : {{username}}
- Email        : {{email}}
- No. HP / WA  : {{phone}}
- Password     : {{password}}
- Role / Dept  : {{role}} — {{departemen}}
- Alamat VMS   : {{app_url}}

2. BAGAIMANA SISTEM VMS BEKERJA
- Pendaftaran Tamu: Tamu dapat mendaftar secara Walk-In di Pos 1 atau melalui undangan Pre-Registrasi yang dibuat sebelumnya oleh PIC/Admin.
- Validasi Security (Pos 1): Petugas Security memeriksa identitas tamu dan memindai QR Code Check-In saat tamu tiba di area Plant Batam.
- Safety Induction (Tim SHE): Khusus tamu yang memasuki area pabrik atau melakukan pekerjaan lapangan, wajib menyelesaikan Safety Induction oleh Tim SHE sebelum mulai bekerja.
- Check-Out Otomatis: Saat kunjungan selesai, tamu memindai QR Code Check-Out di Pos 1 sehingga durasi kunjungan tercatat akurat di sistem.

3. BAGAIMANA FUNGSI PIC DIGUNAKAN
- Notifikasi Otomatis: Setiap kali tamu mendaftar, tiba (Check-In), atau keluar (Check-Out) untuk menemui Anda, sistem otomatis mengirimkan notifikasi ke WhatsApp dan Email Anda.
- Pembuatan Undangan (Pre-Registrasi): Anda dapat login ke aplikasi VMS untuk mendaftarkan tamu lebih awal sehingga tamu langsung mendapatkan QR Code akses melalui WhatsApp/Email.
- Pemantauan Kunjungan: Anda dapat memantau riwayat dan status tamu yang mengunjungi departemen Anda secara real-time, termasuk status Safety Induction SHE.
- Login & Keamanan: Anda dapat masuk ke VMS menggunakan Username, Email, atau No. HP yang terdaftar. Demi keamanan, segera perbarui password Anda melalui menu Profil setelah login.

Terima kasih atas kerja sama Anda dalam menjaga ketertiban dan keamanan kunjungan di Plant Batam.`;
}

const PLACEHOLDERS = [
  '{{nama}}',
  '{{username}}',
  '{{email}}',
  '{{phone}}',
  '{{password}}',
  '{{departemen}}',
  '{{role}}',
  '{{app_url}}'
];

export default function WaEmailBlast({ waStatus, mailStatus, onSent }) {
  const { t } = useI18n();
  const { confirm, alert: customAlert } = useDialog();

  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [appUrl, setAppUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [onlyActive, setOnlyActive] = useState(true);

  // Channels
  const [sendWa, setSendWa] = useState(true);
  const [sendEmail, setSendEmail] = useState(true);

  // Selection & Passwords
  const [selectedIds, setSelectedIds] = useState([]);
  const [passwordMode, setPasswordMode] = useState('RANDOM'); // RANDOM | CUSTOM | NONE
  const [customPassword, setCustomPassword] = useState('cemindo123');
  const [applyCustomReset, setApplyCustomReset] = useState(true);
  const [userPasswords, setUserPasswords] = useState({});

  // Message Inputs
  const [emailSubject, setEmailSubject] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [previewUserId, setPreviewUserId] = useState('');
  const [blastResult, setBlastResult] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      endpoints.users().catch(() => []),
      endpoints.departments().catch(() => []),
      endpoints.waBlastConfig().catch(() => ({ appUrl: '' }))
    ])
      .then(([uList, dList, cfg]) => {
        if (!active) return;
        const list = Array.isArray(uList) ? uList : [];
        setUsers(list);
        setDepartments(Array.isArray(dList) ? dList : []);
        setAppUrl(cfg?.appUrl || window.location.origin);

        // Pre-populate random passwords for convenience
        const passMap = {};
        list.forEach((u) => {
          passMap[u.id] = generateRandomPassword();
        });
        setUserPasswords(passMap);

        // Default select PIC users who are active
        const defaultPicIds = list.filter((u) => u.isActive && u.role === 'PIC').map((u) => u.id);
        setSelectedIds(defaultPicIds);
        if (defaultPicIds.length > 0) setPreviewUserId(defaultPicIds[0]);
        else if (list.length > 0) setPreviewUserId(list[0].id);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (onlyActive && !u.isActive) return false;
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (deptFilter !== 'ALL' && u.departmentId !== deptFilter) return false;
      if (q) {
        const hay = [u.name, u.username, u.email, u.phone, u.department?.name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, search, roleFilter, deptFilter, onlyActive]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const toggleUser = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllFiltered = () => {
    const ids = filteredUsers.map((u) => u.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const deselectAllFiltered = () => {
    const filteredSet = new Set(filteredUsers.map((u) => u.id));
    setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
  };

  const regeneratePasswords = () => {
    const next = { ...userPasswords };
    users.forEach((u) => {
      next[u.id] = generateRandomPassword();
    });
    setUserPasswords(next);
  };

  const handleGenerate = () => {
    if (passwordMode === 'RANDOM') {
      // Ensure every user has a generated password
      const next = { ...userPasswords };
      users.forEach((u) => {
        if (!next[u.id]) next[u.id] = generateRandomPassword();
      });
      setUserPasswords(next);
    }
    setEmailSubject(DEFAULT_EMAIL_SUBJECT);
    setWaMessage(buildGeneratedWaMessage());
    setEmailMessage(buildGeneratedEmailMessage());
    setBlastResult(null);
  };

  const handleClearTemplate = () => {
    setEmailSubject('');
    setWaMessage('');
    setEmailMessage('');
    setBlastResult(null);
  };

  const getPasswordForUser = (userId) => {
    if (passwordMode === 'RANDOM') return userPasswords[userId] || '';
    if (passwordMode === 'CUSTOM') return customPassword.trim();
    return 'Gunakan password Anda saat ini (atau gunakan fitur Lupa Password di halaman login)';
  };

  const previewUser = useMemo(() => {
    return (
      users.find((u) => u.id === previewUserId) ||
      users.find((u) => selectedSet.has(u.id)) ||
      filteredUsers[0] ||
      users[0] ||
      null
    );
  }, [users, previewUserId, selectedSet, filteredUsers]);

  const selectedUsers = useMemo(() => users.filter((u) => selectedSet.has(u.id)), [users, selectedSet]);

  const handleSendBlast = async () => {
    if (!sendWa && !sendEmail) {
      return customAlert({
        title: t('wa.blast_err_channel_title', 'Kanal Belum Dipilih'),
        message: t('wa.blast_err_channel_msg', 'Centang minimal satu kanal pengiriman: WhatsApp atau Email.'),
        type: 'warning'
      });
    }
    if (selectedUsers.length === 0) {
      return customAlert({
        title: t('wa.blast_err_user_title', 'Penerima Belum Dipilih'),
        message: t('wa.blast_err_user_msg', 'Pilih minimal satu PIC / User dari daftar Master Data.'),
        type: 'warning'
      });
    }
    if (sendWa && !waMessage.trim()) {
      return customAlert({
        title: t('wa.blast_err_wa_title', 'Pesan WhatsApp Kosong'),
        message: t('wa.blast_err_wa_msg', 'Isi pesan WhatsApp terlebih dahulu atau klik Generate.'),
        type: 'warning'
      });
    }
    if (sendEmail && (!emailSubject.trim() || !emailMessage.trim())) {
      return customAlert({
        title: t('wa.blast_err_email_title', 'Isi Email Belum Lengkap'),
        message: t('wa.blast_err_email_msg', 'Subjek dan isi pesan Email wajib diisi atau klik Generate.'),
        type: 'warning'
      });
    }

    const willResetDb =
      passwordMode === 'RANDOM' || (passwordMode === 'CUSTOM' && applyCustomReset && customPassword.trim().length >= 6);

    const channelsLabel = [sendWa ? 'WhatsApp' : null, sendEmail ? 'Email' : null].filter(Boolean).join(' & ');
    const confirmMsg = willResetDb
      ? `Kirim blasting via ${channelsLabel} ke ${selectedUsers.length} pengguna terpilih? Password baru yang tercantum akan langsung disimpan/diperbarui ke akun masing-masing pengguna.`
      : `Kirim blasting via ${channelsLabel} ke ${selectedUsers.length} pengguna terpilih?`;

    const ok = await confirm({
      title: t('wa.blast_confirm_title', 'Konfirmasi Pengiriman Blasting'),
      message: confirmMsg,
      confirmText: t('wa.blast_confirm_btn', 'Ya, Kirim Blasting'),
      cancelText: t('action.cancel', 'Batal'),
      icon: 'send'
    });
    if (!ok) return;

    setSending(true);
    setBlastResult(null);
    try {
      const payload = {
        channels: { whatsapp: sendWa, email: sendEmail },
        emailSubject,
        waMessage,
        emailMessage,
        applyPasswordReset: willResetDb,
        recipients: selectedUsers.map((u) => ({
          userId: u.id,
          password:
            passwordMode === 'NONE'
              ? ''
              : passwordMode === 'RANDOM'
              ? userPasswords[u.id] || ''
              : customPassword.trim()
        }))
      };
      const res = await endpoints.waBlastSend(payload);
      setBlastResult({ ok: true, data: res });
      if (onSent) onSent();
    } catch (err) {
      setBlastResult({ ok: false, error: errMsg(err, 'Gagal mengirim blasting') });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* ================= KANAL & PENGATURAN PASSWORD ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t('wa.blast_channel_title', '1. Pilih Kanal Pengiriman')}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {t('wa.blast_channel_hint', 'Bisa pilih keduanya atau salah satu')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                sendWa
                  ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                checked={sendWa}
                onChange={(e) => setSendWa(e.target.checked)}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <MessageCircle size={15} className="text-emerald-600 dark:text-emerald-400" />
                    WhatsApp
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      waStatus?.connected
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300'
                    }`}
                  >
                    {waStatus?.connected ? 'Terhubung' : 'Terputus'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Kirim ke nomor HP/WhatsApp PIC & User yang terdaftar.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                sendEmail
                  ? 'border-blue-400 bg-blue-50/70 dark:border-blue-700 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Mail size={15} className="text-blue-600 dark:text-blue-400" />
                    Email (SMTP)
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      mailStatus?.connected
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300'
                        : 'bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-300'
                    }`}
                  >
                    {mailStatus?.connected ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Kirim ke alamat email masing-masing PIC & User.
                </p>
              </div>
            </label>
          </div>
        </div>

        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <KeyRound size={15} className="text-brand-600 dark:text-brand-400" />
              {t('wa.blast_password_title', '2. Pengaturan Password pada Pesan')}
            </h2>
            {passwordMode === 'RANDOM' && (
              <button
                type="button"
                onClick={regeneratePasswords}
                className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1"
              >
                <RotateCcw size={12} />
                Acak Ulang
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              { id: 'RANDOM', label: 'Generate Baru (Acak)' },
              { id: 'CUSTOM', label: 'Password Sama' },
              { id: 'NONE', label: 'Tanpa Reset' }
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPasswordMode(m.id)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  passwordMode === m.id
                    ? 'border-brand-500 bg-brand-50 text-brand-700 dark:border-brand-500 dark:bg-brand-950/40 dark:text-brand-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {passwordMode === 'CUSTOM' && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <input
                className="input w-48 text-xs"
                placeholder="Password default..."
                value={customPassword}
                onChange={(e) => setCustomPassword(e.target.value)}
              />
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                  checked={applyCustomReset}
                  onChange={(e) => setApplyCustomReset(e.target.checked)}
                />
                Terapkan & reset password user saat dikirim
              </label>
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {passwordMode === 'RANDOM'
              ? 'Password unik dibuat otomatis untuk setiap user (bisa dilihat & diedit di tabel). Password baru hanya disimpan ke database saat tombol Kirim diklik.'
              : passwordMode === 'CUSTOM'
              ? 'Semua user akan menerima informasi password di atas. Centang opsi di atas jika ingin mereset password mereka di database.'
              : 'Tidak mengubah password di database; pesan akan mengarahkan user memakai password saat ini atau fitur Lupa Password.'}
          </p>
        </div>
      </div>

      {/* ================= DAFTAR PENERIMA MASTER DATA ================= */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Users size={16} className="text-brand-600 dark:text-brand-400" />
              {t('wa.blast_users_title', '3. Pilih PIC / User Terdaftar (Master Data)')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {selectedUsers.length} dari {users.length} pengguna dipilih untuk menerima blasting.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={selectAllFiltered}
              className="btn-ghost text-xs py-1.5 px-3 rounded-lg font-semibold"
            >
              Pilih Semua ({filteredUsers.length})
            </button>
            <button
              type="button"
              onClick={deselectAllFiltered}
              className="btn-ghost text-xs py-1.5 px-3 rounded-lg font-semibold"
            >
              Batal Pilih
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="p-4 bg-slate-50/70 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-8 text-xs"
              placeholder="Cari nama, username, email, atau no. HP..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="input text-xs"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="ALL">Semua Role</option>
            <option value="PIC">PIC</option>
            <option value="SECURITY">SECURITY</option>
            <option value="MANAGEMENT">MANAGEMENT</option>
            <option value="ADMIN">ADMIN</option>
            <option value="DEV">DEV</option>
          </select>
          <select
            className="input text-xs"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
          >
            <option value="ALL">Semua Departemen</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs bg-white dark:bg-slate-900">
          <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
              checked={onlyActive}
              onChange={(e) => setOnlyActive(e.target.checked)}
            />
            Hanya tampilkan user aktif
          </label>
          <span className="text-slate-400 dark:text-slate-500">
            Menampilkan {filteredUsers.length} pengguna
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 size={16} className="animate-spin" /> Memuat data PIC & User...
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden p-3 space-y-2.5 max-h-[360px] overflow-y-auto">
              {filteredUsers.map((u) => {
                const checked = selectedSet.has(u.id);
                return (
                  <div
                    key={u.id}
                    onClick={() => toggleUser(u.id)}
                    className={`p-3 rounded-xl border cursor-pointer space-y-1.5 ${
                      checked
                        ? 'border-brand-400 bg-brand-50/40 dark:border-brand-700 dark:bg-brand-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-brand-600"
                          checked={checked}
                          onChange={() => {}}
                        />
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {u.name}
                        </span>
                      </div>
                      <span className="badge border bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                        {u.role}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 pl-6 space-y-0.5">
                      <div>Username: <span className="font-mono text-slate-700 dark:text-slate-200">{u.username || '-'}</span> · Dept: {u.department?.name || '-'}</div>
                      <div>Email: {u.email || '-'}</div>
                      <div>WA: {u.phone || <span className="text-amber-600">Belum ada nomor WA</span>}</div>
                      {passwordMode === 'RANDOM' && (
                        <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                          <input
                            className="input text-xs py-1 font-mono"
                            value={userPasswords[u.id] || ''}
                            onChange={(e) => setUserPasswords((p) => ({ ...p, [u.id]: e.target.value }))}
                            placeholder="Password baru"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredUsers.length === 0 && (
                <div className="text-center py-6 text-xs text-slate-400">Tidak ada user sesuai filter.</div>
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto max-h-[340px]">
              <table className="w-full">
                <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 z-10">
                  <tr>
                    <th className="th w-10">Pilih</th>
                    <th className="th">Nama & Role</th>
                    <th className="th">Departemen</th>
                    <th className="th">Username</th>
                    <th className="th">Email</th>
                    <th className="th">No. HP / WA</th>
                    {passwordMode === 'RANDOM' && <th className="th">Password (Akan Dikirim)</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredUsers.map((u) => {
                    const checked = selectedSet.has(u.id);
                    return (
                      <tr
                        key={u.id}
                        className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                          checked ? 'bg-brand-50/30 dark:bg-brand-950/10' : ''
                        }`}
                      >
                        <td className="td">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-slate-300 text-brand-600 cursor-pointer"
                            checked={checked}
                            onChange={() => toggleUser(u.id)}
                          />
                        </td>
                        <td className="td">
                          <div className="font-semibold text-slate-800 dark:text-slate-100 text-xs">{u.name}</div>
                          <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                            {u.role}
                          </span>
                        </td>
                        <td className="td text-xs text-slate-600 dark:text-slate-300">
                          {u.department?.name || '-'}
                        </td>
                        <td className="td text-xs font-mono text-slate-700 dark:text-slate-200">
                          {u.username || '-'}
                        </td>
                        <td className="td text-xs text-slate-600 dark:text-slate-300">
                          {u.email || <span className="text-amber-600 text-[11px]">Tidak ada</span>}
                        </td>
                        <td className="td text-xs font-mono text-slate-600 dark:text-slate-300">
                          {u.phone || <span className="text-amber-600 font-sans text-[11px]">Tidak ada</span>}
                        </td>
                        {passwordMode === 'RANDOM' && (
                          <td className="td">
                            <input
                              className="input text-xs py-1 px-2 font-mono w-36"
                              value={userPasswords[u.id] || ''}
                              onChange={(e) =>
                                setUserPasswords((prev) => ({ ...prev, [u.id]: e.target.value }))
                              }
                            />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={passwordMode === 'RANDOM' ? 7 : 6} className="td text-center py-8 text-xs text-slate-400">
                        Tidak ada pengguna yang sesuai dengan filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* ================= EDITOR PESAN & GENERATE ================= */}
      <div className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t('wa.blast_editor_title', '4. Isi Pesan Blasting (Custom / Generate)')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Klik <b>Generate Info Sistem & Akun</b> untuk mengisi template otomatis ke kolom input, lalu koreksi sesuai kebutuhan sebelum mengirim.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGenerate}
              className="btn-primary text-xs py-2.5 px-4 min-h-[42px] rounded-xl font-bold"
            >
              <Wand2 size={15} />
              {t('wa.blast_btn_generate', 'Generate Info Sistem & Akun')}
            </button>
            <button
              type="button"
              onClick={handleClearTemplate}
              className="btn-ghost text-xs py-2.5 px-3 min-h-[42px] rounded-xl font-semibold"
            >
              Kosongkan
            </button>
          </div>
        </div>

        {/* Variable chips */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800">
          <span className="font-semibold text-slate-700 dark:text-slate-300 mr-1">Variabel otomatis:</span>
          {PLACEHOLDERS.map((ph) => (
            <code
              key={ph}
              className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[10px] text-brand-700 dark:text-brand-300"
            >
              {ph}
            </code>
          ))}
        </div>

        <div className={`grid grid-cols-1 ${sendWa && sendEmail ? 'lg:grid-cols-2' : ''} gap-4`}>
          {sendWa && (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <MessageCircle size={14} className="text-emerald-600 dark:text-emerald-400" />
                Isi Pesan WhatsApp
              </label>
              <textarea
                className="input w-full min-h-[300px] font-mono text-xs leading-relaxed"
                placeholder="Ketik pesan WhatsApp custom di sini, atau klik 'Generate Info Sistem & Akun' di atas..."
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
              />
            </div>
          )}

          {sendEmail && (
            <div className="space-y-2.5">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 mb-1.5">
                  <Mail size={14} className="text-blue-600 dark:text-blue-400" />
                  Subjek Email
                </label>
                <input
                  className="input w-full text-xs"
                  placeholder="Subjek Email..."
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">
                  Isi Pesan Email
                </label>
                <textarea
                  className="input w-full min-h-[246px] font-mono text-xs leading-relaxed"
                  placeholder="Ketik pesan Email custom di sini, atau klik 'Generate Info Sistem & Akun' di atas..."
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        {/* Live Preview per User */}
        {(waMessage || emailMessage) && previewUser && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Eye size={14} className="text-brand-600 dark:text-brand-400" />
                Pratinjau Hasil Pesan per User
              </div>
              <select
                className="input text-xs w-64"
                value={previewUser.id}
                onChange={(e) => setPreviewUserId(e.target.value)}
              >
                {(selectedUsers.length > 0 ? selectedUsers : users).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>

            <div className={`grid grid-cols-1 ${sendWa && sendEmail ? 'lg:grid-cols-2' : ''} gap-3`}>
              {sendWa && waMessage && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 mb-1.5">
                    Preview WhatsApp → {previewUser.phone || 'Belum ada No. WA'}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-200 leading-relaxed max-h-56 overflow-y-auto">
                    {renderPreviewText(waMessage, previewUser, getPasswordForUser(previewUser.id), appUrl)}
                  </pre>
                </div>
              )}

              {sendEmail && emailMessage && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400 mb-1">
                    Preview Email → {previewUser.email || '-'}
                  </div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
                    Subjek: {renderPreviewText(emailSubject, previewUser, getPasswordForUser(previewUser.id), appUrl)}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-200 leading-relaxed max-h-48 overflow-y-auto">
                    {renderPreviewText(emailMessage, previewUser, getPasswordForUser(previewUser.id), appUrl)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Result Banner */}
        {blastResult && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
              blastResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900/60 dark:text-emerald-300'
                : 'bg-red-50 border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-900/60 dark:text-red-300'
            }`}
          >
            {blastResult.ok ? (
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
            )}
            <div>
              {blastResult.ok ? (
                <div className="space-y-0.5">
                  <div className="font-semibold">Blasting berhasil masuk antrian pengiriman!</div>
                  <div>
                    Total tujuan: <b>{blastResult.data.totalUsers}</b> user · Antrian WhatsApp:{' '}
                    <b>{blastResult.data.waQueued}</b> (dilewati: {blastResult.data.skippedWa}) · Antrian Email:{' '}
                    <b>{blastResult.data.emailQueued}</b> (dilewati: {blastResult.data.skippedEmail})
                    {blastResult.data.passwordUpdated > 0 && (
                      <> · Password diperbarui: <b>{blastResult.data.passwordUpdated}</b> akun</>
                    )}
                  </div>
                </div>
              ) : (
                <span>{blastResult.error}</span>
              )}
            </div>
          </div>
        )}

        {/* Footer Send Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Target: <b className="text-slate-800 dark:text-slate-100">{selectedUsers.length}</b> pengguna · Kanal:{' '}
            <b className="text-slate-800 dark:text-slate-100">
              {[sendWa ? 'WhatsApp' : null, sendEmail ? 'Email' : null].filter(Boolean).join(' & ') || 'Belum dipilih'}
            </b>
          </div>

          <button
            type="button"
            onClick={handleSendBlast}
            disabled={sending || selectedUsers.length === 0 || (!sendWa && !sendEmail)}
            className="btn-primary py-2.5 px-5 min-h-[42px] rounded-xl font-bold justify-center"
          >
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            {t('wa.blast_btn_send', 'Kirim Blasting Sekarang')}
          </button>
        </div>
      </div>
    </div>
  );
}
