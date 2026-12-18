import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  RotateCcw,
  Unplug,
  Power,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  QrCode,
  Mail,
  MessageCircle,
  Megaphone
} from 'lucide-react';
import { endpoints, errMsg, fmtDateTime } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useDialog } from '../lib/dialog.jsx';
import WaEmailBlast from '../components/WaEmailBlast.jsx';

export default function WhatsApp() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { confirm, alert: customAlert } = useDialog();
  const isAdmin = ['DEV', 'ADMIN'].includes(user.role);

  const [status, setStatus] = useState(null);
  const [waTemplates, setWaTemplates] = useState(null);
  const [mailStatus, setMailStatus] = useState(null);
  const [activeTab, setActiveTab] = useState('gateway');
  const [logs, setLogs] = useState([]);
  const [logChannel, setLogChannel] = useState('ALL');
  const [recipients, setRecipients] = useState([]);
  const [busyAction, setBusyAction] = useState(null);
  const busy = Boolean(busyAction);
  const [error, setError] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [testMsg, setTestMsg] = useState(
    '🏭 *Semen Merah Putih*\n📍 *Plant Batam — WhatsApp Gateway*\n─────────────────\n✅ *UJI COBA KONEKSI BERHASIL*\n─────────────────\n\nPesan ini merupakan verifikasi bahwa gateway WhatsApp terhubung aktif dan siap mengirimkan barcode kunjungan serta notifikasi otomatis.\n\n─────────────────\n_Pesan Otomatis, Visitor Management System_'
  );
  const [testResult, setTestResult] = useState(null);
  const [testEmail, setTestEmail] = useState('');
  const [testEmailMsg, setTestEmailMsg] = useState(
    'Email ini merupakan verifikasi bahwa layanan notifikasi Email (SMTP) pada Visitor Management System telah aktif dan siap mengirimkan notifikasi otomatis.'
  );
  const [testEmailResult, setTestEmailResult] = useState(null);
  const [newRecipient, setNewRecipient] = useState({ name: '', phone: '', email: '', title: '' });

  const loadStatus = () =>
    endpoints
      .waStatus()
      .then((d) => {
        setStatus(d);
        if (d?.provider === 'apicoid' && isAdmin) {
          endpoints.waTemplates().then(setWaTemplates).catch(() => {});
        }
      })
      .catch((e) => setError(errMsg(e, 'Gagal memuat status WhatsApp')));

  const syncTemplates = async () => {
    setBusyAction('sync_templates');
    setError('');
    try {
      await endpoints.waTemplatesSync();
      const fresh = await endpoints.waTemplates();
      setWaTemplates(fresh);
      customAlert({
        title: 'Template Disinkronkan',
        message: 'Daftar template Meta WhatsApp berhasil diperiksa & disinkronkan.',
        type: 'success'
      });
    } catch (err) {
      setError(errMsg(err, 'Gagal sinkronisasi template'));
    } finally {
      setBusyAction(null);
    }
  };

  const loadMailStatus = () =>
    endpoints
      .mailStatus()
      .then(setMailStatus)
      .catch(() => {});

  const loadLogs = (channel = logChannel) =>
    endpoints
      .waLogs(channel && channel !== 'ALL' ? { channel } : {})
      .then(setLogs)
      .catch(() => {});

  const loadAll = () => {
    loadStatus();
    loadMailStatus();
    loadLogs();
    endpoints.recipients().then(setRecipients).catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, []);

  const pollMs = status?.status === 'CONNECTING' ? 2000 : 6000;
  useEffect(() => {
    const id = setInterval(loadStatus, pollMs);
    return () => clearInterval(id);
  }, [pollMs]);

  const reconnect = async () => {
    setBusyAction('reconnect');
    setError('');
    try {
      await endpoints.waReconnect();
      await loadStatus();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusyAction(null);
    }
  };

  const hardRestart = async () => {
    const ok = await confirm({
      title: 'Restart Gateway WhatsApp',
      message: 'Restart gateway WhatsApp? Sesi aktif akan ditutup sementara lalu disambung ulang secara otomatis.',
      confirmText: 'Ya, Restart',
      cancelText: 'Batal',
      icon: 'refresh'
    });
    if (!ok) return;

    setBusyAction('restart');
    setError('');
    try {
      await endpoints.waRestart();
      await loadStatus();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusyAction(null);
    }
  };

  const resetAndReconnect = async () => {
    const ok = await confirm({
      title: t('wa.reset_confirm_title', 'Reset & Koneksi Ulang WhatsApp'),
      message: t(
        'wa.reset_confirm_msg',
        'Hapus seluruh data sesi WhatsApp yang tersimpan dan mulai koneksi baru? Anda perlu scan ulang kode QR dengan HP gateway.'
      ),
      confirmText: t('wa.reset_confirm_btn', 'Ya, Reset & Koneksi Ulang'),
      cancelText: t('action.cancel', 'Batal'),
      variant: 'warning'
    });
    if (!ok) return;

    setBusyAction('reset');
    setError('');
    try {
      await endpoints.waReset();
      await loadStatus();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusyAction(null);
    }
  };

  const logout = async () => {
    const ok = await confirm({
      title: 'Putuskan Sesi WhatsApp',
      message: 'Putuskan sesi WhatsApp saat ini? Anda harus scan kode QR lagi untuk menyambungkan kembali perangkat.',
      confirmText: 'Ya, Putuskan Sesi',
      cancelText: 'Batal',
      danger: true,
      icon: 'alert'
    });
    if (!ok) return;

    setBusyAction('logout');
    setError('');
    try {
      await endpoints.waLogout();
      await loadStatus();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusyAction(null);
    }
  };

  const sendTest = async (e) => {
    e.preventDefault();
    setBusyAction('test');
    setTestResult(null);
    try {
      await endpoints.waSendTest({ phone: testPhone, message: testMsg });
      setTestResult({ ok: true, msg: 'Pesan terkirim!' });
      loadLogs();
    } catch (err) {
      setTestResult({ ok: false, msg: errMsg(err) });
    } finally {
      setBusyAction(null);
    }
  };

  const verifyMail = async () => {
    setBusyAction('mail-verify');
    setTestEmailResult(null);
    try {
      const res = await endpoints.mailVerify();
      setMailStatus(res);
      setTestEmailResult({ ok: true, msg: 'Koneksi SMTP Email terverifikasi aktif.' });
    } catch (err) {
      await loadMailStatus();
      setTestEmailResult({ ok: false, msg: errMsg(err, 'Gagal verifikasi SMTP') });
    } finally {
      setBusyAction(null);
    }
  };

  const sendTestEmail = async (e) => {
    e.preventDefault();
    setBusyAction('mail-test');
    setTestEmailResult(null);
    try {
      const res = await endpoints.mailTest({ email: testEmail, message: testEmailMsg });
      setTestEmailResult({ ok: true, msg: res.message || 'Email uji coba terkirim!' });
      loadMailStatus();
      loadLogs();
    } catch (err) {
      setTestEmailResult({ ok: false, msg: errMsg(err, 'Gagal mengirim email uji coba') });
      loadLogs();
    } finally {
      setBusyAction(null);
    }
  };

  const addRecipient = async (e) => {
    e.preventDefault();
    try {
      await endpoints.addRecipient(newRecipient);
      setNewRecipient({ name: '', phone: '', email: '', title: '' });
      endpoints.recipients().then(setRecipients);
    } catch (err) {
      customAlert({
        title: 'Gagal Menambah Penerima',
        message: errMsg(err),
        type: 'error'
      });
    }
  };

  const toggleRecipient = async (r) => {
    try {
      const updated = await endpoints.updateRecipient(r.id, { isActive: !r.isActive });
      setRecipients((prev) => prev.map((item) => (item.id === r.id ? updated : item)));
    } catch (err) {
      customAlert({
        title: 'Gagal Memperbarui Status',
        message: errMsg(err),
        type: 'error'
      });
    }
  };

  const toggleAllRecipients = async (active) => {
    try {
      const targets = recipients.filter((r) => Boolean(r.isActive) !== active);
      await Promise.all(targets.map((r) => endpoints.updateRecipient(r.id, { isActive: active })));
      const fresh = await endpoints.recipients();
      setRecipients(fresh);
    } catch (err) {
      customAlert({
        title: 'Gagal Memperbarui Status',
        message: errMsg(err),
        type: 'error'
      });
    }
  };

  const removeRecipient = async (id) => {
    const ok = await confirm({
      title: 'Hapus Penerima Notifikasi',
      message: 'Hapus kontak penerima notifikasi ini dari daftar siaran otomatis?',
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true,
      icon: 'trash'
    });
    if (!ok) return;

    try {
      await endpoints.deleteRecipient(id);
      endpoints.recipients().then(setRecipients);
    } catch (err) {
      customAlert({
        title: 'Gagal Menghapus Penerima',
        message: errMsg(err),
        type: 'error'
      });
    }
  };

  const connected = status?.connected;
  const STATUS_LABEL = {
    CONNECTED: t('wa.status_connected', 'Terhubung'),
    QR: t('wa.status_qr', 'Menunggu Scan QR'),
    CONNECTING: t('wa.status_connecting', 'Menghubungkan…'),
    DISCONNECTED: t('wa.status_disconnected', 'Terputus')
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            {t('wa.title', 'Notifikasi Gateway (WhatsApp & Email)')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t('wa.subtitle', 'Koneksi WhatsApp & Email SMTP untuk pengiriman barcode kunjungan dan notifikasi otomatis.')}
          </p>
        </div>

        {isAdmin && (
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setActiveTab('gateway')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                activeTab === 'gateway'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <MessageCircle size={14} />
              {t('wa.tab_gateway', 'Gateway & Log')}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('blast')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                activeTab === 'blast'
                  ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Megaphone size={14} />
              {t('wa.tab_blast', 'Blasting WA & Email')}
            </button>
          </div>
        )}
      </div>

      {error && <div className="card p-4 text-sm text-red-600 dark:text-red-400">{error}</div>}

      {isAdmin && activeTab === 'blast' ? (
        <WaEmailBlast
          waStatus={status}
          mailStatus={mailStatus}
          onSent={() => loadLogs(logChannel)}
        />
      ) : (
        <>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Status Koneksi</h2>
              {status?.provider === 'apicoid' && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
                  Api.co.id WABA
                </span>
              )}
            </div>
            <span
              className={`badge border ${
                connected
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/50'
                  : status?.status === 'DISCONNECTED'
                  ? 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900/50'
                  : 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/50'
              }`}
            >
              {connected ? t('wa.status_connected', 'Terhubung') : STATUS_LABEL[status?.status] || 'Memuat'}
            </span>
          </div>

          {status?.provider === 'apicoid' ? (
            <div className="mt-4 space-y-3">
              {connected ? (
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" size={17} />
                  <div>
                    <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Official WhatsApp Business API ({status?.verifiedName || 'WABA'})
                    </div>
                    <div className="font-mono text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {status?.phone || '-'} · Lisensi: {status?.licenseStatus || 'ACTIVE'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-xs text-red-600 dark:text-red-400">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{status?.lastError || 'Api.co.id belum terhubung'}</span>
                </div>
              )}

              {waTemplates?.templates && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Template Meta VMS
                  </div>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {waTemplates.templates
                      .filter((tpl) => (waTemplates.required || []).includes(tpl.template_name || tpl.name))
                      .map((tpl) => {
                        const st = String(tpl.status || '').toUpperCase();
                        return (
                          <div key={tpl.id} className="flex items-center justify-between text-xs gap-2">
                            <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200 truncate">
                              {tpl.template_name || tpl.name}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                st === 'APPROVED'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                  : st === 'REJECTED'
                                  ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              }`}
                            >
                              {st}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {isAdmin && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    className="btn-ghost text-xs py-2.5 px-3 min-h-[40px] rounded-xl font-bold justify-center"
                    onClick={reconnect}
                    disabled={busy}
                  >
                    {busyAction === 'reconnect' ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                    Cek Koneksi
                  </button>
                  <button
                    className="btn-ghost text-xs py-2.5 px-3 min-h-[40px] rounded-xl font-bold justify-center"
                    onClick={syncTemplates}
                    disabled={busy}
                  >
                    {busyAction === 'sync_templates' ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
                    Sync Template
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {connected ? (
                <div className="mt-4 flex items-start gap-2">
                  <CheckCircle2 className="text-emerald-600 dark:text-emerald-400 mt-0.5" size={17} />
                  <div>
                    <div className="text-sm text-slate-700 dark:text-slate-200">Perangkat aktif</div>
                    <div className="font-mono text-xs text-slate-500 dark:text-slate-400 mt-0.5">{status?.phone || '-'}</div>
                  </div>
                </div>
              ) : status?.qrDataUrl ? (
                <div className="mt-4 text-center">
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
                    Buka WhatsApp di HP → Perangkat Tertaut → Tautkan Perangkat, lalu scan QR ini.
                  </p>
                  <div className="inline-block p-2 bg-white rounded-lg border border-slate-200 dark:border-slate-700">
                    <img
                      src={status.qrDataUrl}
                      alt="QR WhatsApp"
                      className="mx-auto w-52 h-52 rounded"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-2">
                    QR diperbarui otomatis setiap ±20 detik.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                    <AlertCircle className="text-amber-500 mt-0.5 shrink-0" size={16} />
                    <p className="text-xs leading-relaxed">
                      {status?.lastError
                        ? `Koneksi terputus: ${status.lastError}`
                        : 'Menunggu QR dari server…'}
                    </p>
                  </div>
                  {status?.lastError && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-2">
                      {t(
                        'wa.reset_hint',
                        'Jika koneksi gagal berulang kali, gunakan Reset & Koneksi Ulang untuk menghapus sesi lama dan memindai QR baru.'
                      )}
                    </p>
                  )}
                </div>
              )}

              {isAdmin && (
                <div className="mt-4 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      className="btn-ghost text-xs py-2.5 px-3 min-h-[42px] rounded-xl font-bold justify-center"
                      onClick={connected ? loadStatus : reconnect}
                      disabled={busy}
                    >
                      {busyAction === 'reconnect' ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                      {connected ? t('wa.btn_reload', 'Muat Ulang') : t('wa.btn_reconnect', 'Muat Ulang QR')}
                    </button>

                    <button
                      className="btn-ghost text-xs py-2.5 px-3 min-h-[42px] rounded-xl font-bold justify-center"
                      onClick={hardRestart}
                      disabled={busy}
                    >
                      {busyAction === 'restart' ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
                      {t('wa.btn_restart', 'Restart Gateway')}
                    </button>
                  </div>

                  {connected ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        className="btn text-xs py-2.5 px-3 min-h-[42px] rounded-xl font-bold justify-center border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-950/80 shadow-sm"
                        onClick={resetAndReconnect}
                        disabled={busy}
                      >
                        {busyAction === 'reset' ? <Loader2 size={15} className="animate-spin" /> : <Unplug size={15} />}
                        {t('wa.btn_reset', 'Reset & Koneksi Ulang')}
                      </button>

                      <button
                        className="btn-danger text-xs py-2.5 px-3 min-h-[42px] rounded-xl font-bold justify-center"
                        onClick={logout}
                        disabled={busy}
                      >
                        {busyAction === 'logout' ? <Loader2 size={15} className="animate-spin" /> : <Power size={15} />}
                        {t('wa.btn_logout', 'Putuskan Sesi')}
                      </button>
                    </div>
                  ) : (
                    <button
                      className="btn w-full text-xs py-2.5 px-3 min-h-[42px] rounded-xl font-bold justify-center border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-950/80 shadow-sm"
                      onClick={resetAndReconnect}
                      disabled={busy}
                    >
                      {busyAction === 'reset' ? <Loader2 size={15} className="animate-spin" /> : <Unplug size={15} />}
                      {t('wa.btn_reset', 'Reset & Koneksi Ulang')}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {t('wa.recipients_title', 'Penerima Notifikasi Management')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Nomor-nomor ini menerima laporan setiap tamu masuk dan keluar.
              </p>
            </div>
            {isAdmin && recipients.length > 0 && (
              <div className="flex items-center gap-1.5">
                {recipients.some((r) => r.isActive) ? (
                  <button
                    type="button"
                    onClick={() => toggleAllRecipients(false)}
                    className="btn-ghost text-[11px] py-1.5 px-2.5 min-h-[32px] rounded-lg font-semibold text-amber-700 dark:text-amber-300"
                    title="Nonaktifkan sementara seluruh penerima management"
                  >
                    Nonaktifkan Semua
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleAllRecipients(true)}
                    className="btn-ghost text-[11px] py-1.5 px-2.5 min-h-[32px] rounded-lg font-semibold text-emerald-700 dark:text-emerald-300"
                    title="Aktifkan kembali seluruh penerima management"
                  >
                    Aktifkan Semua
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mt-4 space-y-2">
            {recipients.map((r) => {
              const active = r.isActive !== false;
              return (
                <div
                  key={r.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 bg-slate-50/50 dark:bg-slate-800/40 transition-opacity ${
                    active ? '' : 'opacity-60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200">{r.name}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/50'
                            : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-800'
                        }`}
                      >
                        {active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {[r.title, r.phone, r.email].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={active}
                        onClick={() => toggleRecipient(r)}
                        title={active ? 'Nonaktifkan sementara penerima ini' : 'Aktifkan penerima ini'}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          active
                            ? 'bg-emerald-500 dark:bg-emerald-600'
                            : 'bg-slate-300 dark:bg-neutral-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            active ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                      <button
                        className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 p-1"
                        onClick={() => removeRecipient(r.id)}
                        title="Hapus penerima"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {recipients.length === 0 && (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-2">Belum ada penerima terdaftar.</p>
            )}
          </div>

          {isAdmin && (
            <form onSubmit={addRecipient} className="mt-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              <input
                className="input"
                placeholder="Nama Lengkap"
                value={newRecipient.name}
                onChange={(e) => setNewRecipient({ ...newRecipient, name: e.target.value })}
                required
              />
              <input
                className="input"
                placeholder="WhatsApp (62812…)"
                value={newRecipient.phone}
                onChange={(e) => setNewRecipient({ ...newRecipient, phone: e.target.value })}
              />
              <input
                type="email"
                className="input"
                placeholder="Email (opsional)"
                value={newRecipient.email}
                onChange={(e) => setNewRecipient({ ...newRecipient, email: e.target.value })}
              />
              <input
                className="input"
                placeholder="Jabatan"
                value={newRecipient.title}
                onChange={(e) => setNewRecipient({ ...newRecipient, title: e.target.value })}
              />
              <button className="btn-primary py-2.5 min-h-[42px] rounded-xl font-bold justify-center" type="submit">
                <Plus size={16} /> Tambah
              </button>
            </form>
          )}
        </div>
      </div>

      {/* ================= EMAIL NOTIFICATION (SMTP) CARD ================= */}
      <div className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Mail size={18} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Notifikasi Email (SMTP)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {mailStatus?.user
                  ? `${mailStatus.fromName || 'VMS System'} <${mailStatus.user}> · ${mailStatus.host}:${mailStatus.port}`
                  : 'Pengiriman notifikasi otomatis via Email (Gmail SMTP).'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`badge border ${
                mailStatus?.connected
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/50'
                  : mailStatus?.status === 'DISABLED'
                  ? 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                  : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900/50'
              }`}
            >
              {mailStatus?.connected
                ? 'Aktif & Terhubung'
                : mailStatus?.status === 'DISABLED'
                ? 'Nonaktif'
                : 'Belum Terhubung'}
            </span>

            {isAdmin && (
              <button
                type="button"
                className="btn-ghost text-xs py-1.5 px-3 rounded-lg font-semibold"
                onClick={verifyMail}
                disabled={busy}
              >
                {busyAction === 'mail-verify' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <RefreshCw size={14} />
                )}
                Verifikasi SMTP
              </button>
            )}
          </div>
        </div>

        {mailStatus?.lastError && !mailStatus?.connected && (
          <div className="flex items-start gap-2 text-xs text-red-600 dark:text-red-400 bg-red-50/70 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900/50 rounded-lg px-3 py-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{mailStatus.lastError}</span>
          </div>
        )}

        {isAdmin && (
          <form onSubmit={sendTestEmail} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-1">
            <input
              type="email"
              className="input"
              placeholder="Email tujuan uji coba…"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              required
            />
            <input
              className="input sm:col-span-2"
              value={testEmailMsg}
              onChange={(e) => setTestEmailMsg(e.target.value)}
              placeholder="Pesan uji coba email"
            />
            <button
              className="btn-primary py-2.5 min-h-[42px] rounded-xl font-bold justify-center"
              type="submit"
              disabled={busy}
            >
              {busyAction === 'mail-test' ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Kirim Email Tes
            </button>
          </form>
        )}

        {testEmailResult && (
          <p className={`text-xs ${testEmailResult.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
            {testEmailResult.msg}
          </p>
        )}
      </div>

      {isAdmin && (
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {t('wa.test_send', 'Kirim Pesan Uji Coba')}
          </h2>
          <form onSubmit={sendTest} className="mt-3 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              className="input"
              placeholder="Nomor tujuan (0812…)"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              required
            />
            <input
              className="input sm:col-span-2"
              value={testMsg}
              onChange={(e) => setTestMsg(e.target.value)}
            />
            <button
              className="btn-primary py-2.5 min-h-[42px] rounded-xl font-bold justify-center"
              type="submit"
              disabled={busy}
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Kirim
            </button>
          </form>
          {testResult && (
            <p className={`text-xs mt-2 ${testResult.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
              {testResult.msg}
            </p>
          )}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t('wa.logs_title', 'Riwayat Pengiriman Notifikasi')}
            </h2>
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-semibold">
              {[
                { key: 'ALL', label: 'Semua' },
                { key: 'WHATSAPP', label: 'WhatsApp' },
                { key: 'EMAIL', label: 'Email' }
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setLogChannel(tab.key);
                    loadLogs(tab.key);
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    logChannel === tab.key
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <button
            className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline min-h-[32px] px-2"
            onClick={() => loadLogs(logChannel)}
          >
            Muat ulang
          </button>
        </div>

        {/* ================= CARD LIST LOG NOTIFIKASI KHUSUS MOBILE (< md) ================= */}
        <div className="md:hidden p-3 space-y-2.5">
          {logs.length === 0 && (
            <div className="text-center py-8 text-xs text-slate-400 dark:text-slate-500">
              Belum ada riwayat pengiriman.
            </div>
          )}
          {logs.map((l) => (
            <div
              key={l.id}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      l.channel === 'EMAIL'
                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {l.channel === 'EMAIL' ? <Mail size={10} /> : <MessageCircle size={10} />}
                    {l.channel === 'EMAIL' ? 'EMAIL' : 'WA'}
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                    {l.type}
                  </span>
                </div>
                <span
                  className={`badge border shrink-0 ${
                    l.status === 'SENT'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/50'
                      : l.status === 'FAILED'
                      ? 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900/50'
                      : 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/50'
                  }`}
                >
                  {l.status}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">
                    Penerima
                  </span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {l.recipient}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">
                    Waktu
                  </span>
                  <span className="text-slate-600 dark:text-slate-400 text-[11px]">
                    {fmtDateTime(l.createdAt)}
                  </span>
                </div>
              </div>

              {(l.error || l.message) && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-100 dark:border-slate-800 leading-relaxed">
                  {l.error ? (
                    <span className="text-red-500 font-medium">Error: {l.error}</span>
                  ) : (
                    <span>{l.message?.slice(0, 100)}...</span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* ================= TABEL DESKTOP (hidden md:block) ================= */}
        <div className="hidden md:block overflow-x-auto max-h-[420px]">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0">
              <tr>
                <th className="th">Waktu</th>
                <th className="th">Kanal</th>
                <th className="th">Tipe</th>
                <th className="th">Penerima</th>
                <th className="th">Status</th>
                <th className="th">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                  <td className="td text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">{fmtDateTime(l.createdAt)}</td>
                  <td className="td whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                        l.channel === 'EMAIL'
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      }`}
                    >
                      {l.channel === 'EMAIL' ? <Mail size={11} /> : <MessageCircle size={11} />}
                      {l.channel === 'EMAIL' ? 'Email' : 'WA'}
                    </span>
                  </td>
                  <td className="td text-xs font-mono">{l.type}</td>
                  <td className="td text-xs font-mono">{l.recipient}</td>
                  <td className="td">
                    <span
                      className={`badge border ${
                        l.status === 'SENT'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/50'
                          : l.status === 'FAILED'
                          ? 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900/50'
                          : 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/50'
                      }`}
                    >
                      {l.status}
                    </span>
                  </td>
                  <td className="td text-xs text-slate-500 dark:text-slate-400 max-w-[280px] truncate">
                    {l.error || l.message?.slice(0, 80)}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td className="td text-center py-8 text-slate-400 dark:text-slate-500" colSpan={6}>
                    Belum ada riwayat pengiriman.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-4 flex gap-3 text-xs text-slate-500 dark:text-slate-400">
        <QrCode size={16} className="shrink-0 mt-0.5 text-slate-400 dark:text-slate-500" />
        <p className="leading-relaxed">
          Notifikasi otomatis dikirim saat tamu check-in (barcode check-out ke tamu, info ke PIC dan
          management) dan saat check-out (konfirmasi ke tamu, PIC, dan management). Pastikan sesi
          WhatsApp selalu terhubung.
        </p>
      </div>
        </>
      )}
    </div>
  );
}
