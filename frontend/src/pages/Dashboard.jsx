import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clock, Users, LogOut, CalendarDays, CalendarPlus, ScanLine, QrCode, UserCheck } from 'lucide-react';
import { endpoints, fmtTime, errMsg } from '../lib/api.js';
import StatusBadge from '../components/StatusBadge.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useDialog } from '../lib/dialog.jsx';
import WalkInQrModal from '../components/WalkInQrModal.jsx';

export default function Dashboard() {
  const { user, can, logout } = useAuth();
  const canCreate = can('visit.create');
  const { t, lang } = useI18n();
  const { confirm } = useDialog();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [showQrModal, setShowQrModal] = useState(false);

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'Konfirmasi Keluar',
      message: 'Apakah Anda yakin ingin keluar dari sistem Visitor Management?',
      confirmText: 'Ya, Keluar',
      cancelText: 'Batal',
      danger: true,
      icon: 'logout'
    });
    if (!ok) return;
    logout();
    navigate('/login');
  };

  useEffect(() => {
    endpoints
      .stats()
      .then(setData)
      .catch((e) => setError(errMsg(e, 'Gagal memuat dashboard')));
  }, []);

  // Selalu tampilkan 7 hari terakhir (zona waktu WIB / Asia/Jakarta), termasuk hari tanpa kunjungan
  const wibFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' });
  const todayWib = data?.todayDate || wibFormatter.format(new Date());
  const series = (() => {
    const map = Object.fromEntries((data?.trend || []).map((t) => [t.day, t.count]));
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(`${todayWib}T12:00:00+07:00`);
      d.setUTCDate(d.getUTCDate() - (6 - i));
      const key = wibFormatter.format(d);
      return { day: key, date: d, count: map[key] || 0 };
    });
  })();

  if (error) return <div className="card p-6 text-sm text-red-600 dark:text-red-400">{error}</div>;
  if (!data) return <div className="text-sm text-slate-500 dark:text-slate-400">Memuat dashboard…</div>;

  const maxTrend = Math.max(1, ...series.map((t) => t.count));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            {t('dashboard.title', 'Dashboard Kunjungan')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {t('dashboard.subtitle', 'Ringkasan aktivitas tamu dan operasional pabrik Semen Merah Putih — Plant Batam hari ini.')}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full sm:w-auto">
          {/* Tombol Buat Janji Temu (Pre-Registrasi) agar mudah ditemukan User/PIC */}
          {canCreate && can('page.visits') && (
            <Link
              to="/visits?create=1"
              className="col-span-2 sm:col-span-1 btn-primary py-2.5 px-4 min-h-[42px] text-xs font-bold rounded-xl justify-center shadow-xs active:scale-95 transition-all"
              title="Buat janji temu tamu baru (Pre-Registrasi)"
            >
              <CalendarPlus size={16} /> {t('visits.btn_preregister', 'Buat Janji Temu')}
            </Link>
          )}

          {/* Tombol QR Barcode Walk-In untuk Standee Pos Security */}
          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="btn-ghost text-xs font-bold text-brand-600 dark:text-brand-400 py-2.5 px-3 min-h-[42px] rounded-xl justify-center border border-slate-200 dark:border-slate-800 shadow-xs active:scale-95 transition-all"
            title="Tampilkan barcode statis untuk registrasi tamu walk-in"
          >
            <QrCode size={16} /> QR Walk-In
          </button>

          {/* Di Desktop: Muncul di header jika memiliki akses page.scan */}
          {can('page.scan') && (
            <Link
              to="/scan"
              className="hidden sm:inline-flex btn-primary py-2.5 px-4 text-xs font-bold rounded-xl justify-center shadow-xs active:scale-95 transition-all"
            >
              <ScanLine size={16} /> {t('dashboard.btn_scan', 'Scan Barcode')}
            </Link>
          )}

          <button
            className="btn-ghost py-2.5 px-3 min-h-[42px] text-xs font-bold text-slate-700 dark:text-slate-300 rounded-xl justify-center border border-slate-200 dark:border-slate-800 shadow-xs active:scale-95 transition-all"
            onClick={handleLogout}
            title="Keluar dari sistem"
          >
            <LogOut size={16} /> {t('nav.logout_btn', 'Keluar Sistem')}
          </button>
        </div>
      </div>

      {/* Modal QR Code Walk-in */}
      {showQrModal && <WalkInQrModal onClose={() => setShowQrModal(false)} />}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <Stat
          icon={Clock}
          label={t('dashboard.waiting_validation', 'Menunggu Validasi')}
          value={data.waiting}
          tone="amber"
          to={can('page.visits') ? '/visits?status=WAITING_VALIDATION' : undefined}
        />
        <Stat
          icon={Users}
          label={t('dashboard.inside_plant', 'Di Dalam Pabrik')}
          value={data.onsite}
          tone="emerald"
          to={can('page.visits') ? '/visits?status=CHECKED_IN' : undefined}
        />
        <Stat
          icon={LogOut}
          label={t('dashboard.completed_today', 'Selesai Hari Ini')}
          value={data.checkedOutToday}
          tone="slate"
          to={can('page.visits') ? `/visits?status=CHECKED_OUT&date=${todayWib}` : undefined}
        />
        <Stat
          icon={CalendarDays}
          label={t('dashboard.today_visitors', 'Total Hari Ini')}
          value={data.todayTotal}
          tone="red"
          to={can('page.visits') ? `/visits?date=${todayWib}` : undefined}
        />
        <Stat
          icon={UserCheck}
          label={t('dashboard.overall_visitors', 'Total Keseluruhan')}
          value={data.overallTotal ?? 0}
          tone="blue"
          to={can('page.visits') ? '/visits?status=ALL' : undefined}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card p-4 sm:p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {t('dashboard.trend_7d', 'Kunjungan 7 Hari Terakhir')}
            </h2>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Total 7 hari: <b className="text-slate-700 dark:text-slate-200 tabular-nums">{series.reduce((a, b) => a + b.count, 0)}</b>
            </span>
          </div>
          <div className="mt-5 flex items-end justify-between gap-1.5 sm:gap-2 h-44 border-b border-slate-200 dark:border-slate-800 pb-2">
            {series.map((item) => (
              <div key={item.day} className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full group">
                <div className="text-[11px] font-bold tabular-nums text-slate-600 dark:text-slate-300 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                  {item.count}
                </div>
                <div
                  className={`w-6 sm:w-8 md:w-10 rounded-t-md transition-all duration-300 ${
                    item.count > 0 ? 'bg-brand-500 group-hover:bg-brand-600' : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                  style={{ height: `${item.count > 0 ? Math.max(8, (item.count / maxTrend) * 108) : 4}px` }}
                />
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {item.date.toLocaleDateString(lang === 'en' ? 'en-US' : lang === 'zh' ? 'zh-CN' : 'id-ID', { day: '2-digit', month: 'short' })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {t('dashboard.by_department', 'Tamu per Departemen')}
          </h2>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{t('common.today', 'Hari ini')}</p>
          <div className="mt-4 space-y-3">
            {data.byDepartment.length === 0 && (
              <div className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">{t('dashboard.empty_dept', 'Belum ada tamu hari ini.')}</div>
            )}
            {data.byDepartment.slice(0, 6).map((d) => (
              <div key={d.name}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600 dark:text-slate-300 truncate pr-2">{d.name}</span>
                  <span className="text-slate-800 dark:text-slate-100 font-medium">{d.count}</span>
                </div>
                <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-brand-500 rounded-full"
                    style={{
                      width: `${(d.count / Math.max(1, data.byDepartment[0].count)) * 100}%`
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {t('dashboard.recent_activity', 'Aktivitas Kunjungan Terkini')}
          </h2>
          {can('page.visits') && (
            <Link
              to="/visits"
              className="text-xs text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300 font-bold transition-colors"
            >
              Lihat semua →
            </Link>
          )}
        </div>

        {/* ================= CARD LIST KHUSUS MOBILE VIEW (< md) ================= */}
        <div className="md:hidden p-3 space-y-2.5">
          {data.recent.length === 0 ? (
            <div className="text-xs text-slate-400 dark:text-slate-500 text-center py-6">
              Belum ada kunjungan hari ini.
            </div>
          ) : (
            data.recent.map((v) => (
              <div
                key={v.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400">
                    {v.visitNumber}
                  </span>
                  <StatusBadge status={v.status} visit={v} />
                </div>

                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                    {v.visitorName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {v.company || 'Pribadi / Perorangan'}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11.5px]">
                  <div>
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">
                      Departemen
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 truncate block">
                      {v.department?.name || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">
                      PIC
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 truncate block">
                      {v.picName || '-'}
                    </span>
                  </div>
                </div>

                {v.checkInAt && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 flex items-center justify-between">
                    <span>Masuk:</span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                      {fmtTime(v.checkInAt)} WIB
                    </span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* ================= TABEL DESKTOP (md:block) ================= */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-slate-800/80">
              <tr>
                <th className="th">{t('visits.col_number', 'No. Kunjungan')}</th>
                <th className="th">{t('visits.col_visitor', 'Tamu')}</th>
                <th className="th">{t('visits.col_dept', 'Departemen')}</th>
                <th className="th">{t('visits.col_pic', 'PIC')}</th>
                <th className="th">{t('visits.col_status', 'Status')}</th>
                <th className="th">{t('visits.col_in', 'Masuk')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {data.recent.length === 0 && (
                <tr>
                  <td className="td text-slate-400 dark:text-slate-500 text-center py-8" colSpan={6}>
                    Belum ada kunjungan.
                  </td>
                </tr>
              )}
              {data.recent.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                  <td className="td font-mono text-xs font-bold text-brand-600 dark:text-brand-400">{v.visitNumber}</td>
                  <td className="td">
                    <div className="font-medium text-slate-800 dark:text-slate-200">{v.visitorName}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{v.company || '-'}</div>
                  </td>
                  <td className="td text-slate-600 dark:text-slate-400">{v.department?.name || '-'}</td>
                  <td className="td text-slate-600 dark:text-slate-400">{v.picName}</td>
                  <td className="td">
                    <StatusBadge status={v.status} visit={v} />
                  </td>
                  <td className="td text-slate-600 dark:text-slate-400 font-mono text-xs">
                    {v.checkInAt ? fmtTime(v.checkInAt) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone, to }) {
  const tones = {
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200/70 dark:border-amber-900/50',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-900/50',
    slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700',
    red: 'bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-300 border border-brand-200/70 dark:border-brand-900/50',
    blue: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/70 dark:border-blue-900/50'
  };
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${tones[tone]}`}>
          <Icon size={17} />
        </div>
        {to && (
          <span className="text-[11px] font-semibold text-slate-400 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
            →
          </span>
        )}
      </div>
      <div className="mt-3 text-2xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">{value}</div>
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">{label}</div>
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="card p-4 group cursor-pointer hover:border-brand-300 dark:hover:border-brand-700 hover:shadow-sm active:scale-[0.99] transition-all block"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="card p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
      {content}
    </div>
  );
}
