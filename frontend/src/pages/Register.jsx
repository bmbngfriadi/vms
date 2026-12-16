import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  QrCode,
  ArrowRight,
  Loader2,
  LogIn,
  Sun,
  Moon,
  Globe,
  User,
  Briefcase,
  FileCheck2,
  Building2,
  Sparkles,
  ShieldCheck,
  Eye,
  RefreshCw,
  Users,
  ShieldAlert,
  HardHat,
  History,
  Download
} from 'lucide-react';
import { endpoints, errMsg, fmtDate } from '../lib/api.js';
import { downloadCheckOutPassPng, saveOrShareCheckOutPass } from '../lib/checkoutPassImage.js';
import IdentityPhotoCapture from '../components/IdentityPhotoCapture.jsx';
import PhotoPreviewModal from '../components/PhotoPreviewModal.jsx';
import { useTheme } from '../lib/theme.jsx';
import { useI18n } from '../lib/i18n.jsx';

const emptyGuestEntry = () => ({
  name: '',
  identityType: 'KTP',
  identityTypeCustom: '',
  identityNumber: ''
});

const EMPTY = {
  fullName: '',
  phone: '',
  email: '',
  company: '',
  identityNumber: '',
  identityPhoto: '',
  departmentId: '',
  picUserId: '',
  purpose: '',
  destinationArea: 'OFFICE',
  entryGate: 'POS 1',
  entryGateOther: '',
  workDescription: '',
  numberOfVisitors: 1,
  guestNames: [emptyGuestEntry()],
  vehiclePlate: ''
};

export default function Register() {
  const { isDark, toggleTheme } = useTheme();
  const { lang, toggleLang, t } = useI18n();
  const [form, setForm] = useState(EMPTY);
  const [departments, setDepartments] = useState([]);
  const [pics, setPics] = useState([]);
  const [picsLoading, setPicsLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  // Status auto-lookup tamu berulang (returning visitor)
  const [returningVisitor, setReturningVisitor] = useState(null);
  const [useExistingPhoto, setUseExistingPhoto] = useState(true);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [previewPhotoModal, setPreviewPhotoModal] = useState(false);
  const lastLookupRef = useRef('');
  const [checkOutPass, setCheckOutPass] = useState(null);
  const autoDownloadedRef = useRef(false);

  // Polling status pass tamu setelah registrasi: begitu Security klik Validasi Check-In,
  // langsung tampilkan Barcode Check-Out di layar tamu dan simpan otomatis ke HP.
  useEffect(() => {
    if (!result?.passToken || checkOutPass) return;
    let active = true;
    const poll = () => {
      endpoints
        .publicPass(result.passToken)
        .then((d) => {
          if (!active) return;
          if (d?.status === 'CHECKED_IN' && d?.checkOutQrDataUrl) {
            setCheckOutPass(d);
            if (!autoDownloadedRef.current) {
              autoDownloadedRef.current = true;
              downloadCheckOutPassPng({
                qrDataUrl: d.checkOutQrDataUrl,
                visitNumber: d.visitNumber,
                visitorName: d.visitorName,
                badgeNumber: d.badgeNumber,
                checkInAt: d.checkInAt
              });
            }
          }
        })
        .catch(() => {});
    };
    const id = setInterval(poll, 3000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [result?.passToken, checkOutPass]);

  useEffect(() => {
    endpoints
      .publicDepartments()
      .then(setDepartments)
      .catch(() => setError(t('register.error_load_dept', 'Gagal memuat daftar departemen. Periksa koneksi.')));
  }, [t]);

  // Auto-lookup database: jika nama lengkap dan (nomor WhatsApp ATAU email) cocok dengan database,
  // panggil data lama & riwayat kunjungan terakhir secara otomatis (tetap aman tanpa ekspos foto KTP/NIK mentah).
  useEffect(() => {
    const trimmedName = (form.fullName || '').trim().toLowerCase();
    const cleanPhone = (form.phone || '').replace(/\D/g, '');
    const trimmedEmail = (form.email || '').trim().toLowerCase();
    const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
    const rawNik = (form.identityNumber || '').trim();
    const manualNik = rawNik && !rawNik.includes('*') && rawNik.length >= 6 ? rawNik.toUpperCase() : '';

    if (trimmedName.length < 3 || (cleanPhone.length < 8 && !hasValidEmail)) {
      if (returningVisitor) {
        setReturningVisitor(null);
        setUseExistingPhoto(false);
        lastLookupRef.current = '';
      }
      return;
    }

    const lookupKey = `${trimmedName}|${cleanPhone}|${hasValidEmail ? trimmedEmail : ''}|${manualNik}`;
    if (lastLookupRef.current === lookupKey) return;

    const timer = setTimeout(async () => {
      setLookupLoading(true);
      try {
        const res = await endpoints.publicLookupVisitor({
          fullName: form.fullName,
          phone: cleanPhone.length >= 8 ? form.phone : undefined,
          email: hasValidEmail ? trimmedEmail : undefined,
          identityNumber: manualNik || undefined
        });

        if (res?.found && res?.visitor) {
          const v = res.visitor;
          const lv = v.lastVisit || null;
          lastLookupRef.current = `${(v.fullName || '').trim().toLowerCase()}|${(v.phone || '').replace(/\D/g, '')}|${(v.email || '').trim().toLowerCase()}|${manualNik}`;
          setReturningVisitor(v);
          setUseExistingPhoto(Boolean(v.hasSavedIdentity));

          const gateVal = lv?.entryGate || 'POS 1';
          const isStandardGate = gateVal === 'POS 1' || gateVal === 'POS 2';

          setForm((curr) => {
            const nextCount = lv?.numberOfVisitors || curr.numberOfVisitors || 1;
            const nextGuests = Array.isArray(lv?.guestNames) && lv.guestNames.length > 0
              ? lv.guestNames.map((g, idx) => ({
                  ...emptyGuestEntry(),
                  name: idx === 0 ? (curr.fullName || g.name || '') : (g.name || '')
                }))
              : curr.guestNames;

            return {
              ...curr,
              phone: curr.phone || v.phone || '',
              email: curr.email || v.email || '',
              identityNumber: curr.identityNumber || v.identityHint || '',
              company: curr.company || v.company || '',
              departmentId: curr.departmentId || lv?.departmentId || '',
              picUserId: curr.picUserId || lv?.picUserId || '',
              purpose: curr.purpose || lv?.purpose || '',
              destinationArea: lv?.destinationArea || curr.destinationArea || 'OFFICE',
              workDescription: curr.workDescription || lv?.workDescription || '',
              entryGate: isStandardGate ? gateVal : 'OTHERS',
              entryGateOther: isStandardGate ? '' : gateVal,
              vehiclePlate: curr.vehiclePlate || lv?.vehiclePlate || '',
              numberOfVisitors: nextCount,
              guestNames: nextGuests
            };
          });

          if (lv?.departmentId) {
            endpoints.publicPics(lv.departmentId).then(setPics).catch(() => {});
          }
        } else {
          if (returningVisitor) {
            setReturningVisitor(null);
            setUseExistingPhoto(false);
            lastLookupRef.current = '';
          }
        }
      } catch (err) {
        console.error('[LookupVisitor Error]', err);
      } finally {
        setLookupLoading(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [form.fullName, form.phone, form.email, form.identityNumber]);

  const set = (k) => (e) => {
    let val = e.target.value;
    if (k === 'phone') {
      val = val.replace(/\D/g, '');
    } else if (k === 'identityNumber') {
      val = val.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
    }
    setForm((curr) => {
      const next = { ...curr, [k]: val };
      if (k === 'fullName' || k === 'identityNumber') {
        const names = [...(curr.guestNames || [emptyGuestEntry()])];
        const first = typeof names[0] === 'object' && names[0] ? { ...names[0] } : emptyGuestEntry();
        if (k === 'fullName') first.name = val;
        if (k === 'identityNumber') first.identityNumber = val;
        names[0] = first;
        next.guestNames = names;
      }
      return next;
    });
  };

  const handleVisitorsCountChange = (e) => {
    const raw = e.target.value;
    if (raw === '') {
      setForm((curr) => {
        const first = {
          ...emptyGuestEntry(),
          name: curr.fullName || '',
          identityNumber: curr.identityNumber || ''
        };
        return { ...curr, numberOfVisitors: '', guestNames: [first] };
      });
      return;
    }

    const parsed = parseInt(raw, 10);
    if (isNaN(parsed)) return;

    const val = Math.max(1, parsed);
    setForm((curr) => {
      const names = [...(curr.guestNames || [emptyGuestEntry()])].map((g) =>
        typeof g === 'object' && g ? { ...g } : { ...emptyGuestEntry(), name: String(g || '') }
      );
      names[0] = {
        ...(names[0] || emptyGuestEntry()),
        name: curr.fullName || '',
        identityNumber: curr.identityNumber || ''
      };
      while (names.length < val) {
        names.push(emptyGuestEntry());
      }
      if (names.length > val) {
        names.length = val;
      }
      return { ...curr, numberOfVisitors: val, guestNames: names };
    });
  };

  const handleVisitorsCountBlur = () => {
    setForm((curr) => {
      const val = parseInt(curr.numberOfVisitors, 10);
      if (!val || val < 1) {
        const first = {
          ...emptyGuestEntry(),
          name: curr.fullName || '',
          identityNumber: curr.identityNumber || ''
        };
        return { ...curr, numberOfVisitors: 1, guestNames: [first] };
      }
      return curr;
    });
  };

  const handleCompanionChange = (index, field, value) => {
    setForm((curr) => {
      const names = [...(curr.guestNames || [emptyGuestEntry()])].map((g) =>
        typeof g === 'object' && g ? { ...g } : { ...emptyGuestEntry(), name: String(g || '') }
      );
      while (names.length < (Number(curr.numberOfVisitors) || 1)) {
        names.push(emptyGuestEntry());
      }
      const entry = { ...(names[index] || emptyGuestEntry()) };
      if (field === 'identityNumber') {
        entry.identityNumber = entry.identityType === 'KTP' ? value.replace(/\D/g, '') : value;
      } else if (field === 'identityType') {
        entry.identityType = value;
        if (value !== 'Others') entry.identityTypeCustom = '';
        if (value === 'KTP') entry.identityNumber = (entry.identityNumber || '').replace(/\D/g, '');
      } else {
        entry[field] = value;
      }
      names[index] = entry;
      return { ...curr, guestNames: names };
    });
  };

  const selectDepartment = async (e) => {
    const departmentId = e.target.value;
    setForm((current) => ({ ...current, departmentId, picUserId: '' }));
    setPics([]);
    if (!departmentId) return;
    setPicsLoading(true);
    try {
      setPics(await endpoints.publicPics(departmentId));
    } catch {
      setError(t('register.error_load_pic', 'Gagal memuat daftar PIC. Silakan pilih departemen kembali.'));
    } finally {
      setPicsLoading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');

    const usingSaved = Boolean(returningVisitor && useExistingPhoto);

    if (!form.identityPhoto && !usingSaved) {
      setError(t('register.photo_required_alert', 'Foto identitas (KTP/SIM/Paspor) wajib dilampirkan.'));
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return;
    }

    if (!(form.identityNumber || '').trim() && !(usingSaved && returningVisitor?.identityHint)) {
      setError('No. Identitas (KTP/SIM/Paspor) wajib diisi.');
      window.scrollTo({ top: 240, behavior: 'smooth' });
      return;
    }

    if (!(form.company || '').trim()) {
      setError('Perusahaan / Instansi wajib diisi.');
      window.scrollTo({ top: 280, behavior: 'smooth' });
      return;
    }

    if (form.destinationArea === 'PLANT_WORK' && !(form.workDescription || '').trim()) {
      setError('Untuk kunjungan area pabrik/lapangan, rincian pekerjaan wajib diisi.');
      window.scrollTo({ top: 500, behavior: 'smooth' });
      return;
    }

    if (form.entryGate === 'OTHERS' && !(form.entryGateOther || '').trim()) {
      setError('Nama Gerbang POS Masuk (Others) wajib diisi.');
      window.scrollTo({ top: 520, behavior: 'smooth' });
      return;
    }

    const visitorsCount = parseInt(form.numberOfVisitors, 10);
    if (!visitorsCount || visitorsCount < 1) {
      setError('Jumlah orang wajib diisi (minimal 1 orang).');
      window.scrollTo({ top: 600, behavior: 'smooth' });
      return;
    }
    if (visitorsCount > 1) {
      for (let i = 1; i < visitorsCount; i++) {
        const entry = form.guestNames?.[i] || emptyGuestEntry();
        const companionName = (typeof entry === 'object' ? entry.name : entry || '').trim();

        if (!companionName) {
          setError(`Nama lengkap untuk Tamu ke-${i + 1} wajib diisi.`);
          window.scrollTo({ top: 600, behavior: 'smooth' });
          return;
        }
      }
    }

    setLoading(true);
    try {
      const cleanSubmitNik = (form.identityNumber || '').includes('*') ? '' : (form.identityNumber || '').trim();
      const payloadGuestNames = [
        {
          name: form.fullName.trim(),
          identityType: 'KTP',
          identityNumber: cleanSubmitNik
        }
      ];
      for (let i = 1; i < visitorsCount; i++) {
        const entry = form.guestNames?.[i] || emptyGuestEntry();
        payloadGuestNames.push({
          name: (typeof entry === 'object' ? entry.name : entry || '').trim()
        });
      }

      const data = await endpoints.publicRegister({
        ...form,
        identityNumber: cleanSubmitNik,
        useSavedIdentity: usingSaved,
        numberOfVisitors: visitorsCount,
        guestNames: payloadGuestNames
      });
      setResult(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(errMsg(err, t('register.error_submit', 'Gagal mengirim formulir pendaftaran')));
    } finally {
      setLoading(false);
    }
  };

  // ================= TAMPILAN HASIL REGISTRASI SUKSES (QR PASS) =================
  if (result) {
    return (
      <div className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-100 dark:bg-slate-950 py-6 sm:py-10 px-3 sm:px-4 text-slate-800 dark:text-slate-100 transition-colors flex flex-col justify-center items-center">
        <div className="max-w-md w-full min-w-0 mx-auto space-y-4">
          {/* Header Brand */}
          <div className="flex items-center justify-center gap-2.5 mb-2">
            <div className="bg-white dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs shrink-0">
              <img src="/logo.png" alt="Semen Merah Putih" className="h-8 w-auto" />
            </div>
            <div className="text-left">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight">
                Semen Merah Putih
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Plant Batam · {t('register.badge', 'Visitor Pass')}
              </div>
            </div>
          </div>

          <div className="card p-5 sm:p-7 text-center rounded-2xl shadow-md border-slate-200 dark:border-slate-800">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center shadow-xs">
              <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" size={30} />
            </div>

            <h1 className="mt-4 text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {checkOutPass
                ? 'Check-In Berhasil · Ini Barcode Check-Out Anda'
                : t('register.success_title', 'Pendaftaran Berhasil')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {checkOutPass
                ? 'Simpan atau screenshot barcode Check-Out di bawah ini untuk ditunjukkan kepada petugas Security saat keluar pabrik.'
                : t('register.success_subtitle', 'Tunjukkan barcode berikut kepada petugas Security di pos gerbang.')}
            </p>

            <div className="mt-5 inline-block p-3.5 bg-white rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
              <img
                src={checkOutPass ? checkOutPass.checkOutQrDataUrl : result.qrDataUrl}
                alt={checkOutPass ? 'Barcode Check-Out' : 'Barcode kunjungan'}
                className="w-52 h-52 sm:w-60 sm:h-60 mx-auto"
              />
            </div>

            {checkOutPass && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() =>
                    saveOrShareCheckOutPass({
                      qrDataUrl: checkOutPass.checkOutQrDataUrl,
                      visitNumber: checkOutPass.visitNumber || result.visitNumber,
                      visitorName: checkOutPass.visitorName || form.fullName,
                      badgeNumber: checkOutPass.badgeNumber,
                      checkInAt: checkOutPass.checkInAt
                    })
                  }
                  className="btn-primary w-full py-3 rounded-xl text-xs sm:text-sm font-bold shadow-sm"
                >
                  <Download size={16} />
                  Simpan QR Check-Out ke HP / Galeri
                </button>
              </div>
            )}

            <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <div className="text-slate-500 dark:text-slate-400 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
                {t('register.visit_number_label', 'No. Kunjungan')}
              </div>
              <div className="font-mono text-base sm:text-lg font-bold text-brand-600 dark:text-brand-400 mt-0.5">
                {result.visitNumber}
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 p-3 text-left">
              <p className="text-[11px] sm:text-xs text-amber-800 dark:text-amber-200 leading-relaxed flex items-start gap-1.5">
                <Sparkles size={14} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  {t(
                    'register.success_note',
                    'Simpan barcode ini dan tunjukan kepada petugas security untuk validasi akses masuk anda, Barcode untuk keluar akan dikirimkan setelah validasi check-in oleh petugas security, periksa whatsapp/email anda.'
                  )}
                </span>
              </p>
            </div>

            {(form.destinationArea === 'PLANT_WORK' || result.requiresInduction || result.destinationArea === 'PLANT_WORK') && (
              result?.visit?.inductionStatus === 'COMPLETED' ? (
                <div className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 p-3.5 text-left">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-xs font-extrabold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">
                        {t('register.induction_already_title', 'Tamu Sudah di Induction')}
                      </div>
                      <p className="text-[11px] sm:text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                        {t(
                          'register.induction_already_pass_desc',
                          'Safety Induction K3 Anda masih aktif dan berlaku. Tim SHE tidak perlu mendapatkan notifikasi induction ulang.'
                        )}
                        {result?.visit?.inductionValidUntil && (
                          <> ({t('register.valid_until', 'Berlaku s/d')}: <b>{fmtDate(result.visit.inductionValidUntil)}</b>)</>
                        )}
                      </p>
                      {form.workDescription && (
                        <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50">
                          {t('register.work_plan_label', 'Rencana Pekerjaan')}: {form.workDescription}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 p-3.5 text-left">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert size={18} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-xs font-extrabold uppercase tracking-wide text-red-800 dark:text-red-200">
                        {t('register.induction_required_title', 'Wajib Safety Induction K3 (Tim SHE)')}
                      </div>
                      <p className="text-[11px] sm:text-xs text-red-700 dark:text-red-300 leading-relaxed">
                        {t(
                          'register.induction_required_desc',
                          'Karena Anda akan melakukan pekerjaan di area pabrik/lapangan, Anda WAJIB melaksanakan Safety Induction K3 oleh Tim SHE terlebih dahulu. Selama belum di-induction oleh Tim SHE, Anda DILARANG untuk mulai bekerja.'
                        )}
                      </p>
                      {form.workDescription && (
                        <p className="text-[11px] font-semibold text-red-900 dark:text-red-200 pt-1 border-t border-red-200/70 dark:border-red-800/50">
                          {t('register.work_plan_label', 'Rencana Pekerjaan')}: {form.workDescription}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      </div>
    );
  }

  // ================= TAMPILAN FORMULIR PENDAFTARAN TAMU =================
  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-100 dark:bg-slate-950 py-3 sm:py-6 px-3 sm:px-4 text-slate-800 dark:text-slate-100 transition-colors">
      <div className="max-w-2xl w-full min-w-0 mx-auto">
        {/* ================= HEADER BRANDING PROPORSIONAL MOBILE ================= */}
        <header className="mb-3 sm:mb-5 flex items-center justify-between gap-2 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md p-2.5 sm:p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="bg-white dark:bg-slate-800 p-1 sm:p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs shrink-0">
              <img src="/logo.png" alt="Semen Merah Putih" className="h-7 sm:h-8 w-auto" />
            </div>
            <div className="min-w-0">
              <div className="text-[12px] sm:text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                Semen Merah Putih
              </div>
              <div className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Plant Batam · {t('register.badge', 'Pendaftaran Tamu')}
              </div>
            </div>
          </div>

          {/* Quick Actions (Bahasa, Theme, Login) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              className="btn-ghost text-xs px-2 py-1.5 sm:px-2.5 rounded-lg flex items-center gap-1"
              title="Ganti Bahasa (ID / EN / ZH)"
            >
              <Globe size={13} className="shrink-0" />
              <span className="font-bold text-[11px] sm:text-xs">{lang.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="btn-ghost text-xs p-1.5 sm:p-2 rounded-lg"
              title={isDark ? 'Mode Terang' : 'Mode Gelap'}
            >
              {isDark ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} />}
            </button>

            <Link
              to="/login"
              className="btn-ghost text-xs px-2 py-1.5 sm:px-2.5 rounded-lg flex items-center gap-1 text-brand-600 dark:text-brand-400 font-bold hover:text-brand-700"
              title={t('nav.login', 'Masuk')}
            >
              <LogIn size={13} />
              <span className="hidden xs:inline text-[11px] sm:text-xs">{t('nav.login', 'Masuk')}</span>
            </Link>
          </div>
        </header>

        {/* ================= KARTU FORMULIR GAYA NATIVE MOBILE ================= */}
        <div className="card rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {/* Judul Formulir */}
          <div className="px-4 py-4 sm:px-6 sm:py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
              {t('register.title', 'Formulir Kunjungan Tamu')}
            </h1>
            <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {t('register.subtitle', 'Isi data berikut sebelum memasuki kawasan pabrik. Petugas Security akan memvalidasi kedatangan Anda.')}
            </p>
          </div>

          <form onSubmit={submit} className="p-4 sm:p-6 space-y-5 sm:space-y-6">
            {/* ================= SECTION 1: DATA TAMU ================= */}
            <div className="space-y-3.5">
              <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                <User size={15} className="text-brand-500" />
                <h2 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {t('register.section_guest', 'Data Tamu')}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 w-full min-w-0">
                <div className="sm:col-span-2 min-w-0">
                  <label className="label">{t('register.full_name', 'Nama Lengkap (sesuai KTP) *')}</label>
                  <input
                    className="input text-sm py-2.5 px-3 rounded-xl"
                    value={form.fullName}
                    onChange={set('fullName')}
                    placeholder=""
                    required
                  />
                </div>

                <div className="sm:col-span-2 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                    <label className="label mb-0">{t('register.phone', 'Nomor WhatsApp *')}</label>
                    {lookupLoading && (
                      <span className="text-[11px] text-brand-600 dark:text-brand-400 flex items-center gap-1 font-medium">
                        <Loader2 size={12} className="animate-spin shrink-0" />
                        <span>Mengecek data tamu...</span>
                      </span>
                    )}
                    {!lookupLoading && returningVisitor && useExistingPhoto && (
                      <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                        <ShieldCheck size={13} className="shrink-0" />
                        <span>Tamu Terdaftar Ditemukan</span>
                      </span>
                    )}
                  </div>
                  <input
                    type="tel"
                    className="input text-sm py-2.5 px-3 rounded-xl font-mono"
                    value={form.phone}
                    onChange={set('phone')}
                    placeholder=""
                    inputMode="tel"
                    pattern="[0-9]*"
                    required
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {t('register.phone_hint', 'Barcode & notifikasi dikirim ke nomor ini.')}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="label">{t('register.email', 'Email Tamu (Opsional)')}</label>
                  <input
                    type="email"
                    className="input text-sm py-2.5 px-3 rounded-xl"
                    value={form.email}
                    onChange={set('email')}
                    placeholder=""
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {t('register.email_hint', 'Jika diisi, QR Code pass & notifikasi kunjungan juga dikirim ke email ini.')}
                  </p>
                </div>

                {/* Kolom Foto Identitas (Otomatis terisi jika tamu berulang dengan Nama & WhatsApp cocok) */}
                <div className="sm:col-span-2 min-w-0">
                  {returningVisitor && useExistingPhoto ? (
                    <div className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 sm:p-4 shadow-xs space-y-3 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-200">
                            Data Identitas Ditemukan
                          </span>
                        </div>
                        <span className="text-[10px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2.5 py-0.5 rounded-full shrink-0">
                          Tamu Terdaftar
                        </span>
                      </div>

                      <div className="flex items-start sm:items-center justify-between gap-2.5 sm:gap-3 bg-white dark:bg-slate-900/80 p-2.5 sm:p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 min-w-0">
                        <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
                          <div
                            className="w-14 h-11 sm:w-16 sm:h-12 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-100/80 dark:bg-emerald-900/60 flex items-center justify-center text-emerald-600 dark:text-emerald-300 shrink-0"
                            title="Identitas tersimpan dan terverifikasi secara aman"
                          >
                            <ShieldCheck size={22} />
                          </div>

                          <div className="flex-1 min-w-0">
                            <p className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white truncate">
                              {form.fullName}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              {form.identityNumber
                                ? `No. Identitas: ${form.identityNumber}`
                                : returningVisitor.identityHint
                                ? `No. Identitas: ${returningVisitor.identityHint}`
                                : 'Foto Identitas Tersedia'}
                            </p>
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium mt-0.5 break-words">
                              ✓ Foto KTP otomatis digunakan, tidak perlu foto manual lagi
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {form.identityPhoto && (
                            <button
                              type="button"
                              onClick={() => setPreviewPhotoModal(true)}
                              className="btn-ghost text-xs p-2 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1"
                              title="Lihat foto"
                            >
                              <Eye size={14} />
                              <span className="hidden sm:inline">Lihat</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setUseExistingPhoto(false);
                              setForm((curr) => ({ ...curr, identityPhoto: '' }));
                            }}
                            className="btn-ghost text-xs p-2 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1"
                            title="Foto Ulang atau Ganti Foto"
                          >
                            <RefreshCw size={14} />
                            <span className="hidden sm:inline">Foto Ulang</span>
                          </button>
                        </div>
                      </div>

                      {returningVisitor?.lastVisit && (
                        <div className="bg-white dark:bg-slate-900/80 p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                              <History size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>Riwayat Kunjungan Terakhir</span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              {returningVisitor.lastVisit.visitNumber} · {fmtDate(returningVisitor.lastVisit.createdAt)}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                            <div><span className="text-slate-400">Instansi:</span> <b>{returningVisitor.company || '-'}</b></div>
                            <div><span className="text-slate-400">Departemen:</span> <b>{returningVisitor.lastVisit.departmentName || '-'}</b></div>
                            <div><span className="text-slate-400">PIC Dituju:</span> <b>{returningVisitor.lastVisit.picName || '-'}</b></div>
                            <div><span className="text-slate-400">Gerbang Masuk:</span> <b>{returningVisitor.lastVisit.entryGate || 'POS 1'}</b></div>
                            <div className="sm:col-span-2"><span className="text-slate-400">Keperluan Terakhir:</span> <b>{returningVisitor.lastVisit.purpose || '-'}</b></div>
                          </div>
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 leading-snug pt-1 border-t border-emerald-100 dark:border-emerald-900/40">
                            Data tujuan di bawah telah diisi otomatis dari kunjungan terakhir. Jika tujuan sama, langsung klik <b>Kirim Pendaftaran</b>; jika berubah, silakan ubah manual kolom tujuan di bawah.
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {returningVisitor && !useExistingPhoto && (
                        <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-200">
                          <span>Mengambil / mengunggah foto baru untuk tamu ini.</span>
                          <button
                            type="button"
                            onClick={() => {
                              setUseExistingPhoto(true);
                              setForm((curr) => ({
                                ...curr,
                                email: curr.email || returningVisitor.email || '',
                                identityPhoto: returningVisitor.identityPhoto,
                                identityNumber: curr.identityNumber || returningVisitor.identityNumber || '',
                                company: curr.company || returningVisitor.company || ''
                              }));
                            }}
                            className="text-brand-600 dark:text-brand-400 font-bold hover:underline"
                          >
                            ← Gunakan Foto Tersimpan
                          </button>
                        </div>
                      )}
                      <IdentityPhotoCapture
                        value={form.identityPhoto}
                        onChange={(photo) => setForm((curr) => ({ ...curr, identityPhoto: photo }))}
                        required
                      />
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <label className="label">
                    {t('register.identity_number', 'No. Identitas (KTP/SIM/Paspor) *')}
                  </label>
                  <input
                    type="text"
                    className="input font-mono text-sm py-2.5 px-3 rounded-xl"
                    value={form.identityNumber}
                    onChange={set('identityNumber')}
                    placeholder=""
                    required
                  />
                </div>

                <div>
                  <label className="label">{t('register.company', 'Perusahaan / Instansi *')}</label>
                  <input
                    className="input text-sm py-2.5 px-3 rounded-xl"
                    value={form.company}
                    onChange={set('company')}
                    placeholder=""
                    required
                  />
                </div>
              </div>
            </div>

            {/* ================= SECTION 2: TUJUAN KUNJUNGAN ================= */}
            <div className="space-y-3.5 pt-2">
              <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                <Briefcase size={15} className="text-brand-500" />
                <h2 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {t('register.section_purpose', 'Tujuan Kunjungan')}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 w-full min-w-0">
                <div className="min-w-0">
                  <label className="label">{t('register.department', 'Departemen Tujuan *')}</label>
                  <select
                    className="input text-sm py-2.5 px-3 rounded-xl"
                    value={form.departmentId}
                    onChange={selectDepartment}
                    required
                  >
                    <option value="">{t('register.select_dept_placeholder', '— Pilih departemen —')}</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label">{t('register.pic', 'PIC / Orang yang Dituju *')}</label>
                  <select
                    className="input text-sm py-2.5 px-3 rounded-xl"
                    value={form.picUserId}
                    onChange={set('picUserId')}
                    disabled={!form.departmentId || picsLoading}
                    required
                  >
                    <option value="">
                      {!form.departmentId
                        ? t('register.select_dept_first', '— Pilih departemen terlebih dahulu —')
                        : picsLoading
                        ? t('register.loading_pic', 'Memuat PIC…')
                        : pics.length === 0
                        ? t('register.no_active_pic', '— Tidak ada PIC aktif —')
                        : t('register.select_pic_placeholder', '— Pilih PIC —')}
                    </option>
                    {pics.map((pic) => (
                      <option key={pic.id} value={pic.id}>
                        {pic.name}
                      </option>
                    ))}
                  </select>
                  {form.departmentId && !picsLoading && pics.length === 0 && (
                    <p className="text-[11px] text-brand-600 dark:text-brand-400 mt-1">
                      {t('register.no_pic_warning', 'Departemen ini belum memiliki PIC aktif. Hubungi petugas Security.')}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="label">{t('register.purpose', 'Keperluan Kunjungan *')}</label>
                  <textarea
                    className="input min-h-[76px] text-sm py-2.5 px-3 rounded-xl"
                    value={form.purpose}
                    onChange={set('purpose')}
                    placeholder=""
                    required
                  />
                </div>

                {/* Tujuan Area & Klasifikasi K3 */}
                {(() => {
                  const normWork = (form.workDescription || '').trim().replace(/\s+/g, ' ').toLowerCase();
                  const matchedInduction =
                    form.destinationArea === 'PLANT_WORK' &&
                    returningVisitor?.validInductions?.length > 0 &&
                    normWork
                      ? returningVisitor.validInductions.find((vi) => vi.normalizedWorkDescription === normWork)
                      : null;

                  return (
                    <div className="sm:col-span-2 space-y-2 pt-1">
                      <label className="label mb-1">Area / Tujuan Aktivitas di Kawasan Pabrik *</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {/* Opsi Kantor */}
                        <div
                          onClick={() => setForm((c) => ({ ...c, destinationArea: 'OFFICE' }))}
                          className={`cursor-pointer p-3 rounded-xl border text-left transition-all ${
                            form.destinationArea === 'OFFICE'
                              ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <Building2 size={16} className={form.destinationArea === 'OFFICE' ? 'text-brand-600' : 'text-slate-400'} />
                            <span className="text-xs font-bold text-slate-900 dark:text-white">Area Kantor (Office)</span>
                          </div>
                        </div>

                        {/* Opsi Pabrik / Lapangan */}
                        <div
                          onClick={() => setForm((c) => ({ ...c, destinationArea: 'PLANT_WORK' }))}
                          className={`cursor-pointer p-3 rounded-xl border text-left transition-all ${
                            form.destinationArea === 'PLANT_WORK'
                              ? matchedInduction
                                ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 ring-1 ring-emerald-500'
                                : 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30 ring-1 ring-amber-500'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <HardHat size={16} className={form.destinationArea === 'PLANT_WORK' ? (matchedInduction ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400') : 'text-slate-400'} />
                              <span className="text-xs font-bold text-slate-900 dark:text-white">Area Pabrik / Lapangan</span>
                            </div>
                            {matchedInduction ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300">
                                {t('register.badge_already_inducted', 'Sudah di Induction')}
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300">
                                Wajib Induction K3
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Input detail pekerjaan lapangan jika memilih Area Pabrik */}
                      {form.destinationArea === 'PLANT_WORK' && (
                        <div className="mt-3 p-3.5 rounded-xl border border-amber-200/70 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                            <ShieldAlert size={15} />
                            <span>Rincian Pekerjaan di Area Pabrik / Lapangan *</span>
                          </div>
                          <textarea
                            className="input min-h-[64px] text-xs py-2 px-3 rounded-lg bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-900/60"
                            placeholder=""
                            value={form.workDescription}
                            onChange={set('workDescription')}
                            required
                          />
                          {matchedInduction && (
                            <div className="mt-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/80 flex items-start gap-2.5">
                              <CheckCircle2 size={17} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <div className="text-xs space-y-0.5">
                                <div className="font-bold text-emerald-800 dark:text-emerald-200">
                                  {t('register.induction_already_title', 'Tamu Sudah di Induction')}
                                </div>
                                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed">
                                  {t(
                                    'register.induction_already_form_desc',
                                    'Data tamu (Nama, WhatsApp, NIK, dan Rincian Pekerjaan) sesuai dengan riwayat Safety Induction sebelumnya'
                                  )}{' '}
                                  (<b>{matchedInduction.visitNumber}</b>),{' '}
                                  {t('register.valid_until', 'berlaku s/d')}{' '}
                                  <b>{fmtDate(matchedInduction.inductionValidUntil)}</b>.{' '}
                                  {t(
                                    'register.induction_no_notif_desc',
                                    'Tim SHE tidak akan menerima notifikasi butuh induction lagi.'
                                  )}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Gerbang POS Masuk */}
                <div className="sm:col-span-2 space-y-2 pt-1">
                  <label className="label mb-1">Gerbang POS Masuk *</label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { value: 'POS 1', label: 'POS 1' },
                      { value: 'POS 2', label: 'POS 2' },
                      { value: 'OTHERS', label: 'Others' }
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setForm((c) => ({ ...c, entryGate: opt.value }))}
                        className={`p-3 rounded-xl border text-center text-xs font-bold transition-all ${
                          form.entryGate === opt.value
                            ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500 text-brand-700 dark:text-brand-300'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {form.entryGate === 'OTHERS' && (
                    <input
                      className="input text-xs mt-2"
                      placeholder="Masukkan nama gerbang / pos masuk..."
                      value={form.entryGateOther}
                      onChange={set('entryGateOther')}
                      required
                    />
                  )}
                </div>
              </div>
            </div>

            {/* ================= SECTION 3: LAINNYA ================= */}
            <div className="space-y-3.5 pt-2">
              <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                <Building2 size={15} className="text-brand-500" />
                <h2 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {t('register.section_other', 'Informasi Tambahan')}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="label mb-0">{t('register.visitors_count', 'Jumlah Tamu / Orang')} *</label>
                    <span className="text-[10px] font-semibold text-red-500 bg-red-50 dark:bg-red-950/60 px-2 py-0.5 rounded-full border border-red-200/60 dark:border-red-900/60">
                      Wajib Diisi
                    </span>
                  </div>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="1"
                    className="input text-sm py-2.5 px-3 rounded-xl font-bold text-brand-600 dark:text-brand-400"
                    value={form.numberOfVisitors}
                    onChange={handleVisitorsCountChange}
                    onBlur={handleVisitorsCountBlur}
                  />
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                    Total seluruh orang yang masuk dalam rombongan (min. 1 orang)
                  </p>
                </div>

                <div>
                  <label className="label">{t('register.vehicle_plate', 'Nomor Polisi Kendaraan')}</label>
                  <input
                    className="input text-sm py-2.5 px-3 rounded-xl uppercase font-mono"
                    value={form.vehiclePlate}
                    onChange={set('vehiclePlate')}
                    placeholder="Contoh: BP 1234 XX"
                  />
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                    Opsional jika membawa kendaraan bermotor
                  </p>
                </div>
              </div>

              {/* Rincian Nama Seluruh Tamu Yang Datang */}
              <div className="pt-2 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Users size={14} className="text-brand-500" />
                    Daftar Nama Seluruh Tamu Masuk ({form.numberOfVisitors || 1} Orang)
                  </label>
                </div>
                <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/70 space-y-2.5">
                  <div className="space-y-2.5">
                    {/* Tamu 1: Penanggung Jawab Kunjungan (Read-only) */}
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                          Tamu 1 (Penanggung Jawab Tamu)
                        </span>
                        <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                          Penanggung Jawab • Otomatis
                        </span>
                      </div>
                      <input
                        type="text"
                        readOnly
                        disabled
                        className="input text-xs py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 cursor-not-allowed border-dashed font-medium"
                        value={form.fullName || '(Isi Nama Lengkap pada form di bagian atas)'}
                      />
                    </div>

                    {/* Tamu 2 s/d N: Rekan Tamu */}
                    {Array.from({ length: Math.max(0, (Number(form.numberOfVisitors) || 1) - 1) }).map((_, idx) => {
                      const companionIndex = idx + 1;
                      const rawEntry = form.guestNames?.[companionIndex];
                      const entry =
                        typeof rawEntry === 'object' && rawEntry
                          ? rawEntry
                          : { ...emptyGuestEntry(), name: String(rawEntry || '') };

                      return (
                        <div
                          key={companionIndex}
                          className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                              Tamu {companionIndex + 1} (Nama Lengkap Rekan) <span className="text-red-500">*</span>
                            </span>
                            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              Rekan Tamu {companionIndex}
                            </span>
                          </div>

                          <input
                            type="text"
                            required
                            className="input text-xs py-2 px-3 rounded-lg"
                            placeholder={`Masukkan nama lengkap rekan tamu ke-${companionIndex + 1}`}
                            value={entry.name || ''}
                            onChange={(e) => handleCompanionChange(companionIndex, 'name', e.target.value)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Kotak Error Alert */}
            {error && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 p-3 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {/* Tombol Submit Full Width Gaya Native Mobile */}
            <button
              type="submit"
              className="btn-primary w-full py-3.5 sm:py-3 text-xs sm:text-sm font-bold rounded-xl shadow-lg shadow-brand-500/25 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>{t('register.submitting', 'Mengirim formulir…')}</span>
                </>
              ) : (
                <>
                  <FileCheck2 size={18} />
                  <span>{t('register.btn_submit', 'Kirim & Dapatkan Barcode')}</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Footer Hak Cipta */}
        <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 mt-4 sm:mt-6 pb-4">
          © {new Date().getFullYear()} Semen Merah Putih — Visitor Management System
        </p>
      </div>

      {/* Modal Preview Foto Identitas KTP */}
      {previewPhotoModal && (
        <PhotoPreviewModal
          photoUrl={form.identityPhoto || returningVisitor?.identityPhoto}
          visitorName={form.fullName}
          identityNumber={form.identityNumber}
          onClose={() => setPreviewPhotoModal(false)}
        />
      )}
    </div>
  );
}
