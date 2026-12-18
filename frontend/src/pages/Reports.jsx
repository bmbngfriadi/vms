import React, { useEffect, useState } from 'react';
import { Download, FileText, Loader2, Pencil, Trash2, FileSpreadsheet } from 'lucide-react';
import { api, endpoints, errMsg, fmtDateTime, fmtTime, todayISO } from '../lib/api.js';
import StatusBadge from '../components/StatusBadge.jsx';
import VisitEditModal, { confirmDeleteVisit } from '../components/VisitEditModal.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useDialog } from '../lib/dialog.jsx';

const firstOfMonth = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};

export default function Reports() {
  const { can } = useAuth();
  const { t } = useI18n();
  const { confirm, alert: customAlert } = useDialog();
  const canEdit = can('visit.edit');
  const canDelete = can('visit.delete');
  const canExport = can('report.export');
  const [editing, setEditing] = useState(null);
  const [startDate, setStartDate] = useState(firstOfMonth());
  const [endDate, setEndDate] = useState(todayISO());
  const [status, setStatus] = useState('ALL');
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [summary, setSummary] = useState({
    totalVisitors: 0,
    totalVisits: 0,
    totalOnsite: 0,
    avgDurationMinutes: null
  });
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  const load = (targetPage = page) => {
    const nextPage = typeof targetPage === 'number' ? targetPage : 1;
    setLoading(true);
    setError('');
    endpoints
      .visits({
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        status: status && status !== 'ALL' ? status : undefined,
        limit: 50,
        page: nextPage,
        lite: 1,
        includeStats: 1
      })
      .then((res) => {
        const list = res?.data || res?.rows || (Array.isArray(res) ? res : []);
        setRows(list);
        setPage(res?.page || nextPage);
        setPages(res?.pages || 1);
        if (res?.summary) {
          setSummary(res.summary);
        } else {
          setSummary({
            totalVisitors: res?.totalVisitors ?? list.reduce((a, r) => a + (r.numberOfVisitors || 1), 0),
            totalVisits: res?.totalVisits ?? list.length,
            totalOnsite: list.filter((r) => r.status === 'CHECKED_IN').reduce((a, r) => a + (r.numberOfVisitors || 1), 0),
            avgDurationMinutes: null
          });
        }
      })
      .catch((e) => setError(errMsg(e, 'Gagal memuat laporan')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const downloadExcel = async () => {
    setDownloading(true);
    try {
      const res = await api.get('/visits/export/excel', {
        params: { startDate, endDate, status },
        responseType: 'blob'
      });
      const url = URL.createObjectURL(
        new Blob([res.data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        })
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-kunjungan-batam-${startDate}_${endDate}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      customAlert({
        title: 'Gagal Unduh Laporan',
        message: errMsg(err, 'Gagal mengunduh laporan Excel'),
        type: 'error'
      });
    } finally {
      setDownloading(false);
    }
  };

  const totalVisitorsCount = summary.totalVisitors;
  const totalVisitsCount = summary.totalVisits;
  const totalOnsite = summary.totalOnsite;
  const avgDuration = (() => {
    if (summary.avgDurationMinutes == null) return '-';
    const avg = summary.avgDurationMinutes;
    return `${Math.floor(avg / 60)}j ${avg % 60}m`;
  })();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
          {t('reports.title', 'Laporan Kunjungan')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          {t('reports.subtitle', 'Rekapitulasi data tamu berdasarkan periode dan status.')}
        </p>
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end w-full min-w-0">
          <div className="w-full min-w-0">
            <label className="label">{t('reports.from_date', 'Dari tanggal')}</label>
            <input
              type="date"
              className="input w-full max-w-full min-w-0"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="w-full min-w-0">
            <label className="label">{t('reports.to_date', 'Sampai tanggal')}</label>
            <input
              type="date"
              className="input w-full max-w-full min-w-0"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div>
            <label className="label">{t('reports.status', 'Status')}</label>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="ALL">Semua</option>
              <option value="WAITING_VALIDATION">Menunggu Validasi</option>
              <option value="APPROVED">Terjadwal</option>
              <option value="WAITING_INDUCTION">Menunggu Induction</option>
              <option value="CHECKED_IN">Di Dalam Pabrik</option>
              <option value="CHECKED_OUT">Selesai</option>
              <option value="REJECTED">Ditolak</option>
              <option value="CANCELLED">Dibatalkan</option>
            </select>
          </div>
          <button className="btn-ghost py-2.5 min-h-[42px] rounded-xl font-bold justify-center" onClick={() => load(1)}>
            <FileText size={16} /> {t('reports.btn_apply', 'Terapkan Filter')}
          </button>
          {canExport && (
            <button className="btn-primary py-2.5 min-h-[42px] rounded-xl font-bold justify-center" onClick={downloadExcel} disabled={downloading}>
              {downloading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <FileSpreadsheet size={16} />
              )}
              {t('reports.btn_download_excel', 'Unduh Excel (.xlsx)')}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MiniStat label={t('reports.stat_total', 'Total Tamu Masuk')} value={`${totalVisitorsCount} orang`} />
        <MiniStat label={t('reports.stat_onsite', 'Masih di Dalam Pabrik')} value={`${totalOnsite} orang`} />
        <MiniStat label={t('reports.stat_duration', 'Rata-rata Durasi')} value={avgDuration} />
      </div>

      {error && <div className="card p-4 text-sm text-red-600 dark:text-red-400">{error}</div>}

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
          <span>{t('reports.details', 'Rincian Data')} ({totalVisitorsCount} orang tamu / {totalVisitsCount} sesi kunjungan)</span>
        </div>

        {/* ================= CARD LIST KHUSUS MOBILE VIEW (< md) ================= */}
        <div className="md:hidden p-3 space-y-3">
          {loading && (
            <div className="text-center py-10 text-slate-400 dark:text-slate-500 text-xs">
              <Loader2 className="animate-spin inline mr-2" size={16} />
              Memuat data laporan...
            </div>
          )}

          {!loading && rows.length === 0 && (
            <div className="text-center py-10 text-slate-400 dark:text-slate-500 text-xs">
              {t('reports.empty', 'Tidak ada data pada periode ini.')}
            </div>
          )}

          {!loading &&
            rows.map((v) => (
              <div
                key={v.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400">
                    {v.visitNumber}
                  </span>
                  <StatusBadge status={v.status} visit={v} />
                </div>

                <div>
                  <div className="text-[13.5px] font-bold text-slate-900 dark:text-white leading-tight flex items-center flex-wrap gap-1.5">
                    <span>{v.visitorName}</span>
                    {(v.numberOfVisitors || 1) > 1 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                        Total {v.numberOfVisitors} orang
                      </span>
                    )}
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

                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <span>Masuk: </span>
                    <b className="text-slate-700 dark:text-slate-300 font-mono">
                      {v.checkInAt ? fmtTime(v.checkInAt) : '-'}
                    </b>
                  </div>
                  <div>
                    <span>Keluar: </span>
                    <b className="text-slate-700 dark:text-slate-300 font-mono">
                      {v.checkOutAt ? fmtTime(v.checkOutAt) : '-'}
                    </b>
                  </div>
                  <div>
                    <span>Durasi: </span>
                    <b className="text-slate-700 dark:text-slate-300 font-mono">
                      {v.durationMinutes != null
                        ? `${Math.floor(v.durationMinutes / 60)}j ${v.durationMinutes % 60}m`
                        : '-'}
                    </b>
                  </div>
                </div>

                {(canEdit || canDelete) && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setEditing(v)}
                        className="btn-ghost py-1.5 px-3 text-xs rounded-lg font-bold text-brand-600 dark:text-brand-400 min-h-[34px]"
                      >
                        <Pencil size={13} /> Edit
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            if (await confirmDeleteVisit(v, confirm)) {
                              setRows((list) => list.filter((r) => r.id !== v.id));
                            }
                          } catch (err) {
                            customAlert({
                              title: 'Gagal Menghapus Kunjungan',
                              message: errMsg(err, 'Gagal menghapus kunjungan'),
                              type: 'error'
                            });
                          }
                        }}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 min-h-[34px] min-w-[34px] flex items-center justify-center"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
        </div>

        {/* ================= TABEL DESKTOP VIEW (hidden md:block) ================= */}
        <div className="hidden md:block overflow-x-auto max-h-[560px]">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 z-10">
              <tr>
                <th className="th">{t('visits.col_number', 'No. Kunjungan')}</th>
                <th className="th">{t('visits.col_visitor', 'Tamu')}</th>
                <th className="th">Perusahaan</th>
                <th className="th">{t('visits.col_dept', 'Departemen')}</th>
                <th className="th">{t('visits.col_pic', 'PIC')}</th>
                <th className="th">{t('visits.col_status', 'Status')}</th>
                <th className="th">{t('visits.col_in', 'Masuk')}</th>
                <th className="th">{t('visits.col_out', 'Keluar')}</th>
                <th className="th">Durasi</th>
                {(canEdit || canDelete) && <th className="th text-right">{t('visits.col_action', 'Aksi')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {loading && (
                <tr>
                  <td className="td text-center py-10 text-slate-400 dark:text-slate-500" colSpan={canEdit || canDelete ? 10 : 9}>
                    <Loader2 className="animate-spin inline mr-2" size={16} />
                    Memuat data...
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td className="td text-center py-10 text-slate-400 dark:text-slate-500" colSpan={canEdit || canDelete ? 10 : 9}>
                    {t('reports.empty', 'Tidak ada data pada periode ini.')}
                  </td>
                </tr>
              )}
              {!loading &&
                rows.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="td font-mono text-xs">{v.visitNumber}</td>
                    <td className="td font-medium text-slate-800 dark:text-slate-200">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{v.visitorName}</span>
                        {(v.numberOfVisitors || 1) > 1 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                            +{v.numberOfVisitors - 1} ({v.numberOfVisitors} orang)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="td text-slate-600 dark:text-slate-400">{v.company || '-'}</td>
                    <td className="td text-slate-600 dark:text-slate-400">{v.department?.name || '-'}</td>
                    <td className="td text-slate-600 dark:text-slate-400">{v.picName}</td>
                    <td className="td">
                      <StatusBadge status={v.status} visit={v} />
                    </td>
                    <td className="td text-slate-600 dark:text-slate-400">{v.checkInAt ? fmtTime(v.checkInAt) : '-'}</td>
                    <td className="td text-slate-600 dark:text-slate-400">{v.checkOutAt ? fmtTime(v.checkOutAt) : '-'}</td>
                    <td className="td text-slate-600 dark:text-slate-400">
                      {v.durationMinutes != null
                        ? `${Math.floor(v.durationMinutes / 60)}j ${v.durationMinutes % 60}m`
                        : '-'}
                    </td>
                    {(canEdit || canDelete) && (
                      <td className="td">
                        <div className="flex items-center justify-end gap-1">
                          {canEdit && (
                            <button
                              className="p-1.5 rounded text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Edit kunjungan"
                              onClick={() => setEditing(v)}
                            >
                              <Pencil size={15} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                              title="Hapus kunjungan"
                              onClick={async () => {
                                try {
                                  if (await confirmDeleteVisit(v, confirm)) {
                                    setRows((list) => list.filter((r) => r.id !== v.id));
                                  }
                                } catch (err) {
                                  customAlert({
                                    title: 'Gagal Menghapus Kunjungan',
                                    message: errMsg(err, 'Gagal menghapus kunjungan'),
                                    type: 'error'
                                  });
                                }
                              }}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {pages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>
              Halaman <b>{page}</b> dari <b>{pages}</b> ({totalVisitsCount} sesi)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-ghost py-1.5 px-3 text-xs rounded-lg"
                disabled={loading || page <= 1}
                onClick={() => load(page - 1)}
              >
                Sebelumnya
              </button>
              <button
                type="button"
                className="btn-ghost py-1.5 px-3 text-xs rounded-lg"
                disabled={loading || page >= pages}
                onClick={() => load(page + 1)}
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {editing && (
        <VisitEditModal
          visit={editing}
          onClose={() => setEditing(null)}
          onSaved={() => load(page)}
          onDeleted={(v) => setRows((list) => list.filter((r) => r.id !== v.id))}
        />
      )}
    </div>
  );
}

function MiniStat({ label, value }) {
  return (
    <div className="card p-4">
      <div className="text-2xl font-semibold text-slate-900 dark:text-white">{value}</div>
      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{label}</div>
    </div>
  );
}
