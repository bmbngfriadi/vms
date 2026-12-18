import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, X, Loader2, CalendarPlus, Pencil, Trash2, QrCode, ShieldCheck, Eye, RefreshCw, Users, ShieldAlert, HardHat, Building2, CheckCircle2, Download, Share2, User, Briefcase, History, Send } from 'lucide-react';
import { endpoints, errMsg, fmtDateTime, fmtDate, fmtTime, todayISO } from '../lib/api.js';
import { downloadInvitationPassPng, shareInvitationPass } from '../lib/invitationPassImage.js';
import { downloadCheckOutPassPng, saveOrShareCheckOutPass } from '../lib/checkoutPassImage.js';
import StatusBadge, { TYPE_LABEL } from '../components/StatusBadge.jsx';
import VisitEditModal from '../components/VisitEditModal.jsx';
import PhotoPreviewModal from '../components/PhotoPreviewModal.jsx';
import WalkInQrModal from '../components/WalkInQrModal.jsx';
import IdentityPhotoCapture from '../components/IdentityPhotoCapture.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useDialog } from '../lib/dialog.jsx';

const STATUSES = [
  ['ALL', 'Semua Status'],
  ['WAITING_VALIDATION', 'Menunggu Validasi'],
  ['APPROVED', 'Terjadwal'],
  ['CHECKED_IN', 'Di Dalam Pabrik'],
  ['CHECKED_OUT', 'Selesai'],
  ['REJECTED', 'Ditolak'],
  ['CANCELLED', 'Dibatalkan']
];

export default function Visits() {
  const { user, can } = useAuth();
  const { t } = useI18n();
  const { confirm, alert: customAlert } = useDialog();
  const canCreate = can('visit.create');
  const canEdit = can('visit.edit');
  const canDelete = can('visit.delete');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState(() => searchParams.get('status') || 'ALL');
  const [date, setDate] = useState(() => searchParams.get('date') || '');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(null);
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [barcodeVisit, setBarcodeVisit] = useState(null);

  const userDeptId = user?.departmentId || user?.department?.id;
  const canViewBarcode = (v) =>
    can('visit.barcode') &&
    ( ['DEV', 'ADMIN'].includes(user?.role) || Boolean(userDeptId && v?.department?.id === userDeptId));

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    const paramDate = searchParams.get('date');
    if (paramStatus !== null) {
      setStatus(paramStatus || 'ALL');
      setPage(1);
    }
    if (paramDate !== null) {
      setDate(paramDate || '');
      setPage(1);
    }
    if (searchParams.get('create') === '1' && canCreate) {
      setShowCreate(true);
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, canCreate]);

  const removeRow = async (v) => {
    try {
      const ok = await confirm({
        title: 'Hapus Kunjungan Tamu',
        message: `Apakah Anda yakin ingin menghapus kunjungan ${v.visitNumber} (${v.visitorName})?\n\nData kunjungan dan token barcode-nya akan dihapus permanen dari sistem.`,
        confirmText: 'Ya, Hapus',
        cancelText: 'Batal',
        danger: true,
        icon: 'trash'
      });
      if (!ok) return;

      await endpoints.deleteVisit(v.id);
      setDetail(null);
      load();
    } catch (err) {
      customAlert({ title: 'Gagal Menghapus', message: errMsg(err, 'Gagal menghapus kunjungan'), type: 'error' });
    }
  };

  const load = useCallback(() => {
    setLoading(true);
    endpoints
      .visits({ status, date: date || undefined, search: search || undefined, page, limit: 20, lite: 1 })
      .then((d) => {
        setRows(d.data);
        setTotal(d.total);
        setPages(d.pages);
        setError('');
      })
      .catch((e) => setError(errMsg(e, 'Gagal memuat data')))
      .finally(() => setLoading(false));
  }, [status, date, search, page]);

  useEffect(() => {
    const timer = setTimeout(load, search ? 350 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            {t('visits.title', 'Data Kunjungan Tamu')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {total} {t('visits.subtitle', 'tamu tercatat dalam sistem')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Tombol QR Barcode Walk-In */}
          <button
            type="button"
            className="btn-ghost font-bold text-brand-600 dark:text-brand-400 py-2.5 px-3 min-h-[42px] rounded-xl"
            onClick={() => setShowQrModal(true)}
            title="Tampilkan & cetak barcode registrasi tamu walk-in"
          >
            <QrCode size={16} />
            <span className="hidden sm:inline">QR Walk-In</span>
          </button>
          {canCreate && (
            <button className="btn-primary py-2.5 px-3.5 min-h-[42px] rounded-xl font-bold" onClick={() => setShowCreate(true)}>
              <CalendarPlus size={16} /> {t('visits.btn_preregister', 'Buat Janji Temu')}
            </button>
          )}
        </div>
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 w-full min-w-0">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400 dark:text-slate-500" />
            <input
              className="input pl-9"
              placeholder={t('visits.search_placeholder', 'Cari nama, tanggal, badge, no. kunjungan...')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="input"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            {STATUSES.map(([v, l]) => (
              <option key={v} value={v}>
                {t(`status.${v}`, l)}
              </option>
            ))}
          </select>
          <input
            type="date"
            className="input w-full max-w-full min-w-0"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setPage(1);
            }}
          />
          <button
            className="btn-ghost"
            onClick={() => {
              setStatus('ALL');
              setDate('');
              setSearch('');
              setPage(1);
            }}
          >
            {t('visits.filter_reset', 'Reset Filter')}
          </button>
        </div>
      </div>

      {error && <div className="card p-4 text-sm text-red-600 dark:text-red-400">{error}</div>}

      <div className="card overflow-hidden">
        {/* ================= CARD LIST KHUSUS MOBILE VIEW (< md) ================= */}
        <div className="md:hidden p-3 space-y-3">
          {loading && (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500">
              <Loader2 className="animate-spin inline mr-2" size={18} />
              Memuat data kunjungan...
            </div>
          )}

          {!loading && rows.length === 0 && (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500 text-xs">
              {t('visits.empty', 'Tidak ada data kunjungan yang cocok.')}
            </div>
          )}

          {!loading &&
            rows.map((v) => (
              <div
                key={v.id}
                onClick={() => setDetail(v)}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-2.5 active:scale-[0.99] transition-transform cursor-pointer"
              >
                {/* Header Kartu: No. Kunjungan + Type + Status */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400">
                      {v.visitNumber}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                      {t(`type.${v.visitType}`, TYPE_LABEL[v.visitType] || v.visitType)}
                    </span>
                  </div>
                  <StatusBadge status={v.status} visit={v} />
                </div>

                {/* Info Tamu */}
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

                {/* Rincian Departemen & PIC */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11.5px]">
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

                {/* Tanggal, Waktu Masuk & Keluar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {t('visits.col_date', 'Tanggal')}:{' '}
                    <b className="text-slate-700 dark:text-slate-300 font-mono">
                      {fmtDate(v.checkInAt || v.scheduledDate || v.createdAt)}
                    </b>
                  </span>
                  <div className="flex items-center gap-3">
                    {v.checkInAt && (
                      <span>
                        Masuk: <b className="text-slate-700 dark:text-slate-300 font-mono">{fmtTime(v.checkInAt)}</b>
                      </span>
                    )}
                    {v.checkOutAt && (
                      <span>
                        Keluar: <b className="text-slate-700 dark:text-slate-300 font-mono">{fmtTime(v.checkOutAt)}</b>
                      </span>
                    )}
                  </div>
                </div>

                {/* Tombol Aksi Mobile */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {canViewBarcode(v) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBarcodeVisit(v);
                      }}
                      className="btn-ghost py-1.5 px-3 text-xs rounded-lg font-bold text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70 min-h-[34px]"
                    >
                      <QrCode size={13} /> Barcode
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDetail(v);
                    }}
                    className="btn-ghost py-1.5 px-3 text-xs rounded-lg font-bold min-h-[34px]"
                  >
                    Rincian
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditing(v);
                      }}
                      className="btn-ghost py-1.5 px-3 text-xs rounded-lg font-bold text-brand-600 dark:text-brand-400 min-h-[34px]"
                    >
                      <Pencil size={13} /> Edit
                    </button>
                  )}

                  {canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeRow(v);
                      }}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 min-h-[34px] min-w-[34px] flex items-center justify-center"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            ))}
        </div>

        {/* ================= TABEL DESKTOP VIEW (hidden md:block) ================= */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-slate-800/80">
              <tr>
                <th className="th">{t('visits.col_number', 'No. Kunjungan')}</th>
                <th className="th">{t('visits.col_visitor', 'Tamu')}</th>
                <th className="th">{t('visits.col_dept', 'Departemen')}</th>
                <th className="th">{t('visits.col_pic', 'PIC')}</th>
                <th className="th">{t('visits.col_type', 'Tipe')}</th>
                <th className="th">{t('visits.col_status', 'Status')}</th>
                <th className="th">{t('visits.col_date', 'Tanggal')}</th>
                <th className="th">{t('visits.col_in', 'Masuk')}</th>
                <th className="th">{t('visits.col_out', 'Keluar')}</th>
                <th className="th text-right">{t('visits.col_action', 'Aksi')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {loading && (
                <tr>
                  <td
                    className="td text-center py-10 text-slate-400 dark:text-slate-500"
                    colSpan={10}
                  >
                    <Loader2 className="animate-spin inline mr-2" size={16} />
                    Memuat data...
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td
                    className="td text-center py-10 text-slate-400 dark:text-slate-500"
                    colSpan={10}
                  >
                    {t('visits.empty', 'Tidak ada data kunjungan.')}
                  </td>
                </tr>
              )}
              {!loading &&
                rows.map((v) => (
                  <tr
                    key={v.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 cursor-pointer"
                    onClick={() => setDetail(v)}
                  >
                    <td className="td font-mono text-xs">{v.visitNumber}</td>
                    <td className="td">
                      <div className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5 flex-wrap">
                        <span>{v.visitorName}</span>
                        {(v.numberOfVisitors || 1) > 1 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                            +{v.numberOfVisitors - 1} ({v.numberOfVisitors} orang)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{v.company || '-'}</div>
                    </td>
                    <td className="td text-slate-600 dark:text-slate-300">{v.department?.name || '-'}</td>
                    <td className="td text-slate-600 dark:text-slate-300">{v.picName}</td>
                    <td className="td text-xs text-slate-600 dark:text-slate-400">
                      {t(`type.${v.visitType}`, TYPE_LABEL[v.visitType] || v.visitType)}
                    </td>
                    <td className="td">
                      <StatusBadge status={v.status} visit={v} />
                    </td>
                    <td className="td text-slate-600 dark:text-slate-400 font-mono text-xs whitespace-nowrap">
                      {fmtDate(v.checkInAt || v.scheduledDate || v.createdAt)}
                    </td>
                    <td className="td text-slate-600 dark:text-slate-400 font-mono text-xs">
                      {v.checkInAt ? fmtTime(v.checkInAt) : '-'}
                    </td>
                    <td className="td text-slate-600 dark:text-slate-400 font-mono text-xs">
                      {v.checkOutAt ? fmtTime(v.checkOutAt) : '-'}
                    </td>
                    <td className="td">
                      <div className="flex items-center justify-end gap-1">
                        {canViewBarcode(v) && (
                          <button
                            className="p-1.5 rounded text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                            title="Lihat & kirim ulang barcode"
                            onClick={(e) => {
                              e.stopPropagation();
                              setBarcodeVisit(v);
                            }}
                          >
                            <QrCode size={15} />
                          </button>
                        )}
                        {canEdit && (
                          <button
                            className="p-1.5 rounded text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Edit kunjungan"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditing(v);
                            }}
                          >
                            <Pencil size={15} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                            title="Hapus kunjungan"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeRow(v);
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {pages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Halaman {page} dari {pages}
            </span>
            <div className="flex gap-2">
              <button className="btn-ghost py-1 px-2.5" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Sebelumnya
              </button>
              <button
                className="btn-ghost py-1 px-2.5"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {detail && (
        <DetailModal
          visit={detail}
          onClose={() => setDetail(null)}
          onChanged={load}
          canEdit={canEdit}
          canDelete={canDelete}
          canViewBarcode={canViewBarcode(detail)}
          onViewBarcode={() => {
            setBarcodeVisit(detail);
            setDetail(null);
          }}
          onEdit={() => {
            setEditing(detail);
            setDetail(null);
          }}
          onDelete={() => removeRow(detail)}
          onViewPhoto={(url, name, nik) => setPreviewPhoto({ url, name, nik })}
        />
      )}
      {barcodeVisit && (
        <BarcodeModal
          visit={barcodeVisit}
          onClose={() => setBarcodeVisit(null)}
        />
      )}
      {editing && (
        <VisitEditModal
          visit={editing}
          onClose={() => setEditing(null)}
          onSaved={load}
          onDeleted={load}
        />
      )}
      {showCreate && (
        <CreateModal
          user={user}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            load();
          }}
        />
      )}

      {/* Modal Popup Foto Identitas di Halaman yang Sama */}
      {previewPhoto && (
        <PhotoPreviewModal
          photoUrl={previewPhoto.url}
          visitorName={previewPhoto.name}
          identityNumber={previewPhoto.nik}
          onClose={() => setPreviewPhoto(null)}
        />
      )}

      {/* Modal Barcode Statis Walk-In Tamu */}
      {showQrModal && <WalkInQrModal onClose={() => setShowQrModal(false)} />}
    </div>
  );
}

function DetailModal({ visit: initialVisit, onClose, onChanged, canEdit, canDelete, canViewBarcode, onViewBarcode, onEdit, onDelete, onViewPhoto }) {
  const { user, can } = useAuth();
  const { t } = useI18n();
  const { prompt, alert: customAlert } = useDialog();
  const [visit, setVisit] = useState(initialVisit);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setVisit(initialVisit);
    let alive = true;
    endpoints
      .visit(initialVisit.id)
      .then((d) => {
        if (alive && d) setVisit(d);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [initialVisit]);
  const isWaitingOwner = visit.status === 'WAITING_VALIDATION' ? visit.picUserId === user?.id : true;
  const isPicAllowed = user?.role === 'PIC' ? visit.picUserId === user?.id : true;
  const canCancel =
    can('visit.cancel') &&
    ['WAITING_VALIDATION', 'APPROVED'].includes(visit.status) &&
    isWaitingOwner &&
    isPicAllowed;

  const cancel = async () => {
    const reason = await prompt({
      title: 'Batalkan Kunjungan Tamu',
      message: `Masukkan alasan pembatalan untuk kunjungan ${visit.visitNumber}:`,
      placeholder: 'Contoh: Tamu berhalangan hadir / dibatalkan oleh PIC',
      defaultValue: 'Dibatalkan oleh PIC',
      confirmText: 'Batalkan Kunjungan',
      variant: 'warning'
    });
    if (!reason) return;

    setBusy(true);
    try {
      await endpoints.cancel(visit.id, reason);
      onChanged();
      onClose();
    } catch (err) {
      customAlert({ title: 'Gagal Membatalkan', message: errMsg(err, 'Gagal membatalkan kunjungan'), type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Detail Kunjungan" onClose={onClose}>
      <div className="space-y-2.5 text-sm">
        <Row label="No. Kunjungan" value={visit.visitNumber} mono />
        <Row label="Status" value={<StatusBadge status={visit.status} visit={visit} />} />
        <Row label="Tipe" value={t(`type.${visit.visitType}`, TYPE_LABEL[visit.visitType] || visit.visitType)} />
        <div className="h-px bg-slate-100 dark:bg-slate-800 my-3" />
        <Row label="Nama Tamu" value={visit.visitorName} />
        {visit.identityNumber && <Row label="No. Identitas" value={visit.identityNumber} mono />}
        <Row label="Perusahaan" value={visit.company || '-'} />
        {visit.phone && <Row label="WhatsApp" value={visit.phone} />}
        {visit.email && <Row label="Email" value={visit.email} />}
        {visit.identityPhoto && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img
                src={visit.identityPhoto}
                alt="Foto Identitas"
                className="w-16 h-11 object-cover rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:opacity-85 shadow-xs transition-opacity"
                onClick={() => onViewPhoto(visit.identityPhoto, visit.visitorName, visit.identityNumber)}
              />
              <span className="text-xs text-slate-700 dark:text-slate-300 font-semibold">
                Foto Identitas (KTP/SIM)
              </span>
            </div>
            <button
              type="button"
              className="btn-ghost text-xs py-1.5 px-3 rounded-lg font-bold text-brand-600 dark:text-brand-400"
              onClick={() => onViewPhoto(visit.identityPhoto, visit.visitorName, visit.identityNumber)}
            >
              Lihat Foto
            </button>
          </div>
        )}
        <Row label="Departemen" value={visit.department?.name || '-'} />
        <Row label="PIC" value={visit.picName} />
        <Row label="Keperluan" value={visit.purpose} />
        <Row
          label="Area Kunjungan"
          value={
            visit.destinationArea === 'PLANT_WORK' ? (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-bold">
                <HardHat size={13} /> Area Pabrik / Lapangan
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                <Building2 size={13} /> Area Kantor (Office)
              </span>
            )
          }
        />
        <Row label="Gerbang POS Masuk" value={visit.entryGate || 'POS 1'} />
        {visit.workDescription && <Row label="Rincian Kerja" value={visit.workDescription} />}
        {visit.requiresInduction && (
          <Row
            label="K3 / Tim SHE"
            value={
              visit.inductionStatus === 'COMPLETED' ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full text-[11px] border border-emerald-200 dark:border-emerald-800">
                  <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" /> Sudah Melakukan Induction
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-bold bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-full text-[11px] border border-amber-200 dark:border-amber-800/80">
                  <ShieldAlert size={12} /> Butuh Safety Induction (Sistem SHE)
                </span>
              )
            }
          />
        )}
        <Row label="Jumlah" value={`${visit.numberOfVisitors} orang`} />
        {Array.isArray(visit.guestNames) && visit.guestNames.length > 1 && (
          <div className="pt-2 pb-1">
            <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Users size={13} className="text-brand-500" />
              Daftar Rombongan Tamu ({visit.guestNames.length} Orang):
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2.5 border border-slate-100 dark:border-slate-800 space-y-1.5">
              {visit.guestNames.map((g, idx) => {
                const gName = typeof g === 'object' ? g.name : g;
                const gBadge = typeof g === 'object' ? g.badge : '';
                const gIdType = typeof g === 'object' ? g.identityType : '';
                const gIdNum = typeof g === 'object' ? g.identityNumber : '';
                const isLeader = typeof g === 'object' ? g.isLeader : idx === 0;
                return (
                  <div key={idx} className="text-xs text-slate-700 dark:text-slate-200 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium">{idx + 1}. {gName}</span>
                        {isLeader && (
                          <span className="text-[9px] bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300 px-1.5 py-0.5 rounded font-semibold shrink-0">
                            PJ
                          </span>
                        )}
                      </div>
                      {gIdNum ? (
                        <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 pl-3.5">
                          {gIdType ? `${gIdType}: ` : ''}{gIdNum}
                        </div>
                      ) : null}
                    </div>
                    {gBadge ? (
                      <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 px-2 py-0.5 rounded font-mono font-medium shrink-0">
                        Badge: {gBadge}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {visit.vehiclePlate && <Row label="Kendaraan" value={visit.vehiclePlate} />}
        <Row label="Rencana" value={`${fmtDate(visit.scheduledDate)} ${visit.expectedTime || ''}`} />
        <div className="h-px bg-slate-100 dark:bg-slate-800 my-3" />
        <Row label="Masuk" value={visit.checkInAt ? fmtDateTime(visit.checkInAt) : '-'} />
        <Row label="Keluar" value={visit.checkOutAt ? fmtDateTime(visit.checkOutAt) : '-'} />
        {visit.badgeNumber && <Row label="Badge" value={visit.badgeNumber} />}
        {visit.durationMinutes != null && (
          <Row
            label="Durasi"
            value={`${Math.floor(visit.durationMinutes / 60)} jam ${visit.durationMinutes % 60} menit`}
          />
        )}
        {visit.cancelReason && <Row label="Alasan" value={visit.cancelReason} />}
      </div>

      <div className="flex flex-wrap gap-2 mt-5">
        <button className="btn-ghost" onClick={onClose}>
          {t('action.close', 'Tutup')}
        </button>
        {canViewBarcode && (
          <button
            type="button"
            className="btn-ghost text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70"
            onClick={onViewBarcode}
          >
            <QrCode size={15} /> Lihat Barcode
          </button>
        )}
        {canDelete && (
          <button className="btn-ghost text-red-600 dark:text-red-400" onClick={onDelete}>
            <Trash2 size={15} /> {t('action.delete', 'Hapus')}
          </button>
        )}
        {canCancel && (
          <button className="btn-ghost" onClick={cancel} disabled={busy}>
            {t('visits.btn_cancel', 'Batalkan')}
          </button>
        )}
        {canEdit && (
          <button className="btn-primary flex-1" onClick={onEdit}>
            <Pencil size={15} /> {t('action.edit', 'Edit Kunjungan')}
          </button>
        )}
      </div>
    </Modal>
  );
}

function BarcodeModal({ visit, onClose }) {
  const { alert: customAlert } = useDialog();
  const [data, setData] = useState(null);
  const [activeType, setActiveType] = useState('CHECK_IN');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resending, setResending] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    endpoints
      .visitBarcode(visit.id)
      .then((d) => {
        setData(d);
        setActiveType(d.tokenType || (d.checkOut && d.status === 'CHECKED_IN' ? 'CHECK_OUT' : 'CHECK_IN'));
      })
      .catch((e) => setError(errMsg(e, 'Gagal memuat barcode kunjungan')))
      .finally(() => setLoading(false));
  }, [visit.id]);

  const canResend = data && !['CHECKED_OUT', 'REJECTED', 'CANCELLED'].includes(data.status);
  const activePass =
    activeType === 'CHECK_OUT' && data?.checkOut
      ? data.checkOut
      : data?.checkIn || data?.checkOut || (data ? { tokenType: data.tokenType, passUrl: data.passUrl, qrDataUrl: data.qrDataUrl } : null);
  const isCheckOut = activePass?.tokenType === 'CHECK_OUT';
  const hasCheckIn = Boolean(data?.checkIn);
  const hasCheckOut = Boolean(data?.checkOut);

  const handleDownload = async () => {
    if (!activePass?.qrDataUrl) return;
    const ok = isCheckOut
      ? await downloadCheckOutPassPng({
          qrDataUrl: activePass.qrDataUrl,
          visitNumber: data.visitNumber,
          visitorName: data.visitorName,
          badgeNumber: data.badgeNumber,
          checkInAt: data.checkInAt
        })
      : await downloadInvitationPassPng({
          qrDataUrl: activePass.qrDataUrl,
          passUrl: activePass.passUrl,
          visitNumber: data.visitNumber,
          visitorName: data.visitorName,
          company: data.company,
          departmentName: data.departmentName,
          picName: data.picName,
          scheduledDate: data.scheduledDate,
          expectedTime: data.expectedTime,
          entryGate: data.entryGate,
          numberOfVisitors: data.numberOfVisitors,
          destinationArea: data.destinationArea,
          inductionStatus: data.inductionStatus
        });
    if (ok) {
      setStatusMsg('Barcode berhasil diunduh.');
      setTimeout(() => setStatusMsg(''), 3000);
    }
  };

  const handleShare = async () => {
    if (!activePass?.qrDataUrl) return;
    setSharing(true);
    try {
      if (isCheckOut) {
        await saveOrShareCheckOutPass({
          qrDataUrl: activePass.qrDataUrl,
          visitNumber: data.visitNumber,
          visitorName: data.visitorName,
          badgeNumber: data.badgeNumber,
          checkInAt: data.checkInAt
        });
      } else {
        const res = await shareInvitationPass({
          qrDataUrl: activePass.qrDataUrl,
          passUrl: activePass.passUrl,
          visitNumber: data.visitNumber,
          visitorName: data.visitorName,
          company: data.company,
          departmentName: data.departmentName,
          picName: data.picName,
          scheduledDate: data.scheduledDate,
          expectedTime: data.expectedTime,
          entryGate: data.entryGate,
          numberOfVisitors: data.numberOfVisitors,
          destinationArea: data.destinationArea,
          inductionStatus: data.inductionStatus
        });
        if (res.method === 'clipboard') {
          setStatusMsg('Info & link barcode berhasil disalin ke clipboard.');
          setTimeout(() => setStatusMsg(''), 3000);
        }
      }
    } finally {
      setSharing(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      const res = await endpoints.visitResendBarcode(visit.id, activePass?.tokenType);
      customAlert({
        title: 'Barcode Terkirim Ulang',
        message: res.message || 'Barcode berhasil dikirim ulang ke tamu.',
        type: 'success'
      });
    } catch (err) {
      customAlert({
        title: 'Gagal Mengirim Ulang',
        message: errMsg(err, 'Gagal mengirim ulang barcode kunjungan'),
        type: 'error'
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <Modal title={`Barcode Kunjungan · ${visit.visitNumber}`} onClose={onClose}>
      {loading && (
        <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
          <Loader2 size={24} className="animate-spin text-brand-600" />
          <span>Memuat barcode kunjungan...</span>
        </div>
      )}

      {!loading && error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 text-center">
          {error}
        </div>
      )}

      {!loading && data && activePass && (
        <div className="space-y-4">
          {/* Tombol Pilih Barcode Check-In / Check-Out (Check-Out hanya muncul jika sudah check-in) */}
          <div className={`grid ${hasCheckIn && hasCheckOut ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
            {hasCheckIn && (
              <button
                type="button"
                onClick={() => setActiveType('CHECK_IN')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  !isCheckOut
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                }`}
              >
                <QrCode size={14} />
                <span>Barcode Check-In</span>
              </button>
            )}
            {hasCheckOut && (
              <button
                type="button"
                onClick={() => setActiveType('CHECK_OUT')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  isCheckOut
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                }`}
              >
                <QrCode size={14} />
                <span>Barcode Check-Out</span>
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-4 text-center space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400">
                {data.visitNumber}
              </span>
              <span className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full ${
                isCheckOut
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
              }`}>
                {isCheckOut ? 'BARCODE CHECK-OUT' : 'BARCODE CHECK-IN'}
              </span>
            </div>

            <div>
              <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {data.visitorName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {data.company || 'Pribadi / Perorangan'} · {data.departmentName} (PIC: {data.picName})
              </div>
            </div>

            <div className="flex justify-center pt-1">
              <div className="relative p-3.5 bg-white rounded-2xl border-2 border-slate-200 shadow-sm">
                <span className="absolute top-0 left-0 w-4 h-4 border-t-4 border-l-4 border-brand-600 rounded-tl-lg" />
                <span className="absolute top-0 right-0 w-4 h-4 border-t-4 border-r-4 border-brand-600 rounded-tr-lg" />
                <span className="absolute bottom-0 left-0 w-4 h-4 border-b-4 border-l-4 border-brand-600 rounded-bl-lg" />
                <span className="absolute bottom-0 right-0 w-4 h-4 border-b-4 border-r-4 border-brand-600 rounded-br-lg" />
                <img src={activePass.qrDataUrl} alt="QR Barcode Kunjungan" className="w-48 h-48 mx-auto" />
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isCheckOut
                ? 'Tunjukkan barcode ini ke petugas Security saat akan keluar pabrik.'
                : `Tunjukkan barcode ini ke petugas Security di ${data.entryGate || 'POS 1'} saat tiba.`}
            </p>
          </div>

          {statusMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300 text-center font-medium">
              {statusMsg}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              className="btn-ghost py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Download size={14} className="text-brand-600 dark:text-brand-400" />
              <span>Download</span>
            </button>
            <button
              type="button"
              disabled={sharing}
              onClick={handleShare}
              className="btn-ghost py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              {sharing ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} className="text-emerald-600 dark:text-emerald-400" />}
              <span>Share</span>
            </button>
          </div>

          {canResend && (
            <button
              type="button"
              disabled={resending}
              onClick={handleResend}
              className="btn-primary w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              {resending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              <span>{resending ? 'Mengirim ulang...' : 'Kirim Ulang Barcode ke Tamu (WA / Email)'}</span>
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}

const emptyGuestEntry = () => ({
  name: '',
  identityType: 'KTP',
  identityTypeCustom: '',
  identityNumber: ''
});

function CreateModal({ user, onClose, onCreated }) {
  const { t } = useI18n();
  const [departments, setDepartments] = useState([]);
  const [pics, setPics] = useState([]);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    company: '',
    identityNumber: '',
    identityPhoto: '',
    departmentId: ['DEV', 'ADMIN'].includes(user?.role) ? '' : user?.departmentId || user?.department?.id || '',
    picUserId: ['DEV', 'ADMIN'].includes(user?.role) ? '' : user?.id || '',
    purpose: '',
    destinationArea: 'OFFICE',
    entryGate: 'POS 1',
    entryGateOther: '',
    workDescription: '',
    scheduledDate: todayISO(),
    expectedTime: '09:00',
    numberOfVisitors: 1,
    guestNames: [emptyGuestEntry()],
    vehiclePlate: ''
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);

  // Status auto-lookup tamu berulang (returning visitor)
  const [returningVisitor, setReturningVisitor] = useState(null);
  const [useExistingPhoto, setUseExistingPhoto] = useState(true);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [previewPhotoModal, setPreviewPhotoModal] = useState(false);
  const lastLookupRef = useRef('');
  const [shareNote, setShareNote] = useState('');
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    endpoints.departments().then(setDepartments).catch(() => { });
    endpoints.pics().then(setPics).catch(() => { });
  }, []);

  // Auto-lookup database: sama seperti form Walk-In (cek nama, WA/email, NIK, riwayat kunjungan & validInductions)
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
              picUserId: curr.picUserId || (['DEV', 'ADMIN'].includes(user?.role) ? lv?.picUserId || '' : curr.picUserId),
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

  // Filter PIC agar hanya menampilkan staf di departemen yang dipilih
  const filteredPics = form.departmentId
    ? pics.filter(
      (p) => p.departmentId === form.departmentId || p.department?.id === form.departmentId
    )
    : pics;

  const handleDepartmentChange = (e) => {
    const newDeptId = e.target.value;
    setForm((prev) => {
      // Jika PIC yang dipilih sebelumnya bukan dari departemen baru ini, reset pilihan PIC
      const isPicStillValid = pics.some(
        (p) =>
          p.id === prev.picUserId &&
          (p.departmentId === newDeptId || p.department?.id === newDeptId)
      );
      return {
        ...prev,
        departmentId: newDeptId,
        picUserId: isPicStillValid ? prev.picUserId : ''
      };
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.destinationArea === 'PLANT_WORK' && !(form.workDescription || '').trim()) {
      setError('Untuk kunjungan area pabrik/lapangan, rincian pekerjaan wajib diisi.');
      return;
    }

    if (form.entryGate === 'OTHERS' && !(form.entryGateOther || '').trim()) {
      setError('Nama Gerbang POS Masuk (Others) wajib diisi.');
      return;
    }

    const visitorsCount = parseInt(form.numberOfVisitors, 10);
    if (!visitorsCount || visitorsCount < 1) {
      setError('Jumlah tamu wajib diisi (minimal 1 orang).');
      return;
    }
    if (visitorsCount > 1) {
      for (let i = 1; i < visitorsCount; i++) {
        const entry = form.guestNames?.[i] || emptyGuestEntry();
        const companionName = (typeof entry === 'object' ? entry.name : entry || '').trim();

        if (!companionName) {
          setError(`Nama lengkap untuk Tamu ke-${i + 1} wajib diisi.`);
          return;
        }
      }
    }

    setBusy(true);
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

      const data = await endpoints.createVisit({
        ...form,
        identityNumber: cleanSubmitNik || form.identityNumber,
        numberOfVisitors: visitorsCount,
        guestNames: payloadGuestNames,
        picUserId: form.picUserId || undefined
      });
      setCreated(data);
    } catch (err) {
      setError(errMsg(err, 'Gagal membuat janji temu'));
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    const selectedDeptName =
      created.department?.name ||
      departments.find((d) => d.id === form.departmentId)?.name ||
      '-';
    const selectedPicName =
      created.picName ||
      pics.find((p) => p.id === (form.picUserId || user?.id))?.name ||
      user?.name ||
      '-';
    const resolvedGate =
      form.entryGate === 'OTHERS' ? (form.entryGateOther || 'Others') : (created.entryGate || form.entryGate || 'POS 1');

    const invitationInfo = {
      qrDataUrl: created.qrDataUrl,
      passUrl: created.passUrl,
      visitNumber: created.visitNumber,
      visitorName: created.visitorName || form.fullName,
      company: created.company || form.company,
      departmentName: selectedDeptName,
      picName: selectedPicName,
      scheduledDate: created.scheduledDate || form.scheduledDate,
      expectedTime: created.expectedTime || form.expectedTime || '09:00',
      entryGate: resolvedGate,
      numberOfVisitors: created.numberOfVisitors || form.numberOfVisitors || 1,
      destinationArea: created.destinationArea || form.destinationArea,
      inductionStatus: created.inductionStatus
    };

    const handleDownloadPass = async () => {
      const ok = await downloadInvitationPassPng(invitationInfo);
      if (ok) {
        setShareNote('Kartu undangan PNG berhasil diunduh.');
        setTimeout(() => setShareNote(''), 3000);
      }
    };

    const handleSharePass = async () => {
      setSharing(true);
      try {
        const res = await shareInvitationPass(invitationInfo);
        if (res.method === 'clipboard') {
          setShareNote('Info & link undangan berhasil disalin ke clipboard.');
        } else if (res.method === 'share_file' || res.method === 'share_text') {
          setShareNote('Undangan berhasil dibagikan.');
        } else if (res.method === 'download') {
          setShareNote('Kartu undangan berhasil diunduh untuk dibagikan.');
        }
        setTimeout(() => setShareNote(''), 3000);
      } finally {
        setSharing(false);
      }
    };

    const isPlant = invitationInfo.destinationArea === 'PLANT_WORK';
    const isInducted = invitationInfo.inductionStatus === 'COMPLETED';

    return (
      <Modal title="Undangan Kunjungan Resmi" onClose={onCreated}>
        <div className="space-y-4">
          {/* Desain Kartu Undangan Premium */}
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg">
            {/* Header Merah Korporat */}
            <div className="bg-gradient-to-br from-red-900 via-brand-700 to-brand-600 px-5 py-4 text-center relative overflow-hidden">
              <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/10 pointer-events-none" />
              <div className="absolute -left-6 -bottom-6 w-20 h-20 rounded-full bg-white/10 pointer-events-none" />
              <div className="relative z-10">
                <div className="text-xs font-extrabold tracking-widest uppercase text-white">
                  PT Cemindo Gemilang Tbk
                </div>
                <div className="text-[11px] text-white/85 mt-0.5">
                  Semen Merah Putih · Plant Batam
                </div>
                <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950/35 border border-amber-200/50 text-[10.5px] font-bold tracking-wider uppercase text-amber-200">
                  <QrCode size={12} />
                  <span>Official Visitor Pass</span>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4 text-center">
              {/* Nama Tamu & No Kunjungan */}
              <div>
                <div className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                  {invitationInfo.visitorName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {invitationInfo.company || 'Pribadi / Perorangan'}
                </div>
                <div className="mt-2 inline-block px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 font-mono text-xs font-bold text-brand-700 dark:text-brand-300">
                  {invitationInfo.visitNumber}
                </div>
              </div>

              {/* Ringkasan Detail 2x2 */}
              <div className="grid grid-cols-2 gap-2.5 text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Jadwal</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {fmtDate(invitationInfo.scheduledDate)} · {invitationInfo.expectedTime} WIB
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Departemen & PIC</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {invitationInfo.departmentName} ({invitationInfo.picName})
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Gerbang & Tamu</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {invitationInfo.entryGate} · {invitationInfo.numberOfVisitors} Orang
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Area & Status K3</span>
                  {isPlant ? (
                    isInducted ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 size={12} /> INDUCTED
                      </span>
                    ) : (
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        Pabrik · Wajib Induction K3
                      </span>
                    )
                  ) : (
                    <span className="font-semibold text-blue-700 dark:text-blue-400">
                      Kantor · Induction Barcode SHE
                    </span>
                  )}
                </div>
              </div>

              {/* Bingkai QR Code */}
              <div className="flex flex-col items-center">
                <div className="relative p-3.5 bg-white rounded-2xl border-2 border-slate-200 shadow-sm">
                  <span className="absolute top-0 left-0 w-4 h-4 border-t-4 border-l-4 border-brand-600 rounded-tl-lg" />
                  <span className="absolute top-0 right-0 w-4 h-4 border-t-4 border-r-4 border-brand-600 rounded-tr-lg" />
                  <span className="absolute bottom-0 left-0 w-4 h-4 border-b-4 border-l-4 border-brand-600 rounded-bl-lg" />
                  <span className="absolute bottom-0 right-0 w-4 h-4 border-b-4 border-r-4 border-brand-600 rounded-br-lg" />
                  <img src={created.qrDataUrl} alt="Barcode Undangan" className="w-48 h-48 sm:w-52 sm:h-52 mx-auto" />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2.5">
                  Undangan &amp; barcode juga telah dikirim otomatis ke WhatsApp/Email tamu.
                </p>
              </div>
            </div>
          </div>

          {shareNote && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300 text-center font-medium">
              {shareNote}
            </div>
          )}

          {/* Tombol Download & Share */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPass}
              className="btn-ghost py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download size={15} className="text-brand-600 dark:text-brand-400" />
              <span>Download</span>
            </button>
            <button
              type="button"
              disabled={sharing}
              onClick={handleSharePass}
              className="btn-ghost py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {sharing ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} className="text-emerald-600 dark:text-emerald-400" />}
              <span>Share</span>
            </button>
          </div>

          <button className="btn-primary w-full py-2.5 rounded-xl text-xs sm:text-sm font-bold" onClick={onCreated}>
            Selesai
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={t('visits.btn_preregister', 'Buat Janji Temu Tamu')} onClose={onClose} maxWidth="max-w-2xl">
      <form onSubmit={submit} className="space-y-5">
        <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
          <User size={15} className="text-brand-500" />
          <h4 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            {t('register.section_guest', 'Data Tamu')}
          </h4>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 w-full min-w-0">
          <div className="sm:col-span-2 w-full min-w-0">
            <label className="label">{t('register.full_name', 'Nama Tamu *')}</label>
            <input className="input" value={form.fullName} onChange={set('fullName')} required />
          </div>
          <div className="w-full min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
              <label className="label mb-0">{t('register.phone', 'No. WhatsApp Tamu *')}</label>
              {lookupLoading && (
                <span className="text-[11px] text-brand-600 dark:text-brand-400 flex items-center gap-1 font-medium">
                  <Loader2 size={12} className="animate-spin" />
                  Mengecek data...
                </span>
              )}
              {!lookupLoading && returningVisitor && useExistingPhoto && (
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                  <ShieldCheck size={13} />
                  Tamu Terdaftar Ditemukan
                </span>
              )}
            </div>
            <input
              type="tel"
              className="input font-mono"
              value={form.phone}
              onChange={set('phone')}
              placeholder="0812xxxxxxx"
              inputMode="tel"
              pattern="[0-9]*"
              required
            />
          </div>
          <div className="w-full min-w-0">
            <label className="label">{t('register.company', 'Perusahaan / Instansi *')}</label>
            <input className="input" value={form.company} onChange={set('company')} required />
          </div>
          <div className="sm:col-span-2 w-full min-w-0">
            <label className="label">{t('register.email', 'Email Tamu (Opsional)')}</label>
            <input
              type="email"
              className="input"
              value={form.email}
              onChange={set('email')}
              placeholder=""
            />
          </div>

          {/* Foto Identitas Tamu (Otomatis tampil jika tamu berulang) */}
          <div className="sm:col-span-2 w-full min-w-0">
            {returningVisitor && useExistingPhoto ? (
              <div className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 sm:p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-200">
                      Data Identitas Ditemukan
                    </span>
                  </div>
                  <span className="text-[10px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2.5 py-0.5 rounded-full">
                    Tamu Terdaftar
                  </span>
                </div>

                <div className="flex items-start sm:items-center justify-between gap-3 bg-white dark:bg-slate-900/80 p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60">
                  <div className="flex items-center gap-3 min-w-0">
                    {form.identityPhoto ? (
                      <button
                        type="button"
                        onClick={() => setPreviewPhotoModal(true)}
                        className="relative group shrink-0 cursor-pointer overflow-hidden rounded-xl border border-emerald-300 dark:border-emerald-700 shadow-xs"
                        title="Klik untuk melihat foto lebih besar"
                      >
                        <img
                          src={form.identityPhoto}
                          alt="Foto Identitas Tersimpan"
                          className="w-16 h-12 sm:w-20 sm:h-14 object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <Eye size={15} />
                        </div>
                      </button>
                    ) : (
                      <div
                        className="w-14 h-11 sm:w-16 sm:h-12 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-100/80 dark:bg-emerald-900/60 flex items-center justify-center text-emerald-600 dark:text-emerald-300 shrink-0"
                        title="Identitas tersimpan dan terverifikasi secara aman"
                      >
                        <ShieldCheck size={22} />
                      </div>
                    )}

                    <div className="min-w-0">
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
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium mt-0.5">
                        ✓ Foto KTP & NIK otomatis digunakan, tidak perlu input manual lagi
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
                      <span className="hidden sm:inline">Ganti Foto</span>
                    </button>
                  </div>
                </div>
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
                      ← Gunakan Data Tersimpan
                    </button>
                  </div>
                )}
                <IdentityPhotoCapture
                  value={form.identityPhoto}
                  onChange={(photo) => setForm((c) => ({ ...c, identityPhoto: photo }))}
                  label="Foto Identitas (KTP/SIM/Paspor) — Opsional"
                  required={false}
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Jika belum ada foto, petugas Security akan mengambil foto fisik identitas saat tamu tiba di pos gerbang.
                </p>
              </div>
            )}
          </div>

          <div className="sm:col-span-2 w-full min-w-0">
            <label className="label">{t('register.identity_number', 'No. Identitas (KTP/SIM/Paspor) *')}</label>
            <input
              type="text"
              className="input font-mono"
              value={form.identityNumber}
              onChange={set('identityNumber')}
              placeholder="Masukkan nomor identitas..."
              required
            />
          </div>

          <div className="sm:col-span-2 flex items-center gap-2 pb-1.5 pt-2 border-b border-slate-100 dark:border-slate-800">
            <Briefcase size={15} className="text-brand-500" />
            <h4 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {t('register.section_purpose', 'Tujuan Kunjungan & Jadwal')}
            </h4>
          </div>
          <div className="w-full min-w-0">
            <label className="label">{t('register.department', 'Departemen *')}</label>
            <select
              className="input"
              value={form.departmentId}
              onChange={handleDepartmentChange}
              required
            >
              <option value="">— Pilih —</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="w-full min-w-0">
            <label className="label">
              PIC {['DEV', 'ADMIN'].includes(user.role) ? '(boleh pilih PIC lain)' : '(Anda)'}
            </label>
            <select
              className="input"
              value={form.picUserId}
              onChange={set('picUserId')}
              disabled={!['DEV', 'ADMIN'].includes(user.role)}
            >
              <option value="">
                {['DEV', 'ADMIN'].includes(user.role)
                  ? form.departmentId && filteredPics.length === 0
                    ? '— Tidak ada PIC aktif di departemen ini —'
                    : '— Pilih PIC —'
                  : user.name}
              </option>
              {['DEV', 'ADMIN'].includes(user.role) &&
                filteredPics.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {!form.departmentId && p.department ? ` · ${p.department.name}` : ''}
                  </option>
                ))}
            </select>
          </div>
          <div className="w-full min-w-0">
            <label className="label">Tanggal *</label>
            <input
              type="date"
              className="input w-full max-w-full min-w-0"
              value={form.scheduledDate}
              onChange={set('scheduledDate')}
              required
            />
          </div>
          <div className="w-full min-w-0">
            <label className="label">Perkiraan Jam</label>
            <input
              type="time"
              className="input w-full max-w-full min-w-0"
              value={form.expectedTime}
              onChange={set('expectedTime')}
            />
          </div>
          <div className="sm:col-span-2 w-full min-w-0">
            <label className="label">{t('register.purpose', 'Keperluan *')}</label>
            <textarea className="input min-h-[70px]" value={form.purpose} onChange={set('purpose')} required />
          </div>

          {/* Area Kunjungan & Standar K3 (Disamakan dengan Form Walk-In) */}
          {(() => {
            const normPurpose = (form.purpose || '').trim().replace(/\s+/g, ' ').toLowerCase();
            const normWork = (form.workDescription || '').trim().replace(/\s+/g, ' ').toLowerCase();
            const matchedInduction =
              form.destinationArea === 'PLANT_WORK' &&
              returningVisitor?.validInductions?.length > 0 &&
              normPurpose &&
              normWork
                ? returningVisitor.validInductions.find(
                    (vi) =>
                      vi.normalizedPurpose === normPurpose &&
                      vi.normalizedWorkDescription === normWork
                  )
                : null;

            return (
              <div className="sm:col-span-2 w-full min-w-0 space-y-2">
                <label className="label mb-1">Area / Tujuan Aktivitas di Kawasan Pabrik *</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div
                    onClick={() => setForm((c) => ({ ...c, destinationArea: 'OFFICE' }))}
                    className={`cursor-pointer p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 min-w-0 ${form.destinationArea === 'OFFICE'
                        ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                      }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 size={16} className={`shrink-0 ${form.destinationArea === 'OFFICE' ? 'text-brand-600' : 'text-slate-400'}`} />
                      <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug">Area Kantor (Office)</span>
                    </div>
                    <span className="self-start inline-flex items-center text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300">
                      {t('register.badge_office_barcode_she', 'Induction via Barcode SHE')}
                    </span>
                  </div>

                  <div
                    onClick={() => setForm((c) => ({ ...c, destinationArea: 'PLANT_WORK' }))}
                    className={`cursor-pointer p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 min-w-0 ${form.destinationArea === 'PLANT_WORK'
                        ? matchedInduction
                          ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 ring-1 ring-emerald-500'
                          : 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30 ring-1 ring-amber-500'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                      }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <HardHat size={16} className={`shrink-0 ${form.destinationArea === 'PLANT_WORK' ? (matchedInduction ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400') : 'text-slate-400'}`} />
                      <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug">Area Pabrik / Lapangan</span>
                    </div>
                    {matchedInduction ? (
                      <span className="self-start inline-flex items-center text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300">
                        {t('register.badge_already_inducted', 'Sudah di Induction')}
                      </span>
                    ) : (
                      <span className="self-start inline-flex items-center text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300">
                        Wajib Induction K3
                      </span>
                    )}
                  </div>
                </div>

                {form.destinationArea === 'PLANT_WORK' && (
                  <div className="mt-2 p-3 rounded-xl border border-amber-200/70 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                      <ShieldAlert size={14} />
                      <span>Rincian Pekerjaan di Area Pabrik / Lapangan *</span>
                    </div>
                    <textarea
                      className="input min-h-[58px] text-xs py-2 px-3 rounded-lg bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-900/60"
                      placeholder=""
                      value={form.workDescription}
                      onChange={set('workDescription')}
                      required
                    />
                    {matchedInduction && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/80 flex items-start gap-2">
                        <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <div className="text-xs space-y-0.5">
                          <div className="font-bold text-emerald-800 dark:text-emerald-200">
                            {t('register.induction_already_title', 'Tamu Sudah di Induction')}
                          </div>
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed">
                            {t(
                              'register.induction_already_form_desc',
                              'Data tamu (Nama, WhatsApp, NIK, Keperluan Kunjungan, dan Rincian Pekerjaan) sesuai dengan riwayat Safety Induction sebelumnya.'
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
          <div className="sm:col-span-2 w-full min-w-0 space-y-2">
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
          <div className="w-full min-w-0">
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
              className="input font-bold text-brand-600 dark:text-brand-400"
              value={form.numberOfVisitors}
              onChange={handleVisitorsCountChange}
              onBlur={handleVisitorsCountBlur}
            />
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
              Total seluruh orang yang masuk (min. 1 orang)
            </p>
          </div>
          <div className="w-full min-w-0">
            <label className="label">{t('register.vehicle_plate', 'No. Polisi')}</label>
            <input
              className="input uppercase font-mono"
              value={form.vehiclePlate}
              onChange={set('vehiclePlate')}
              placeholder="Contoh: BP 1234 XX"
            />
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
              Opsional jika membawa kendaraan
            </p>
          </div>

          {/* Rincian Nama Seluruh Tamu Yang Datang */}
          <div className="sm:col-span-2 w-full pt-1 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Users size={14} className="text-brand-500" />
                Daftar Nama Seluruh Tamu Yang Hadir ({form.numberOfVisitors || 1} Orang)
              </label>
            </div>
            <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/70 space-y-2.5">
              <div className="space-y-2">
                {/* Tamu 1: Penanggung Jawab Kunjungan (Read-only) */}
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      Tamu 1 (Penanggung Jawab Kunjungan)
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
                    value={form.fullName || '(Isi Nama Tamu pada kolom di atas)'}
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

        {error && (
          <div className="rounded-md bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="flex gap-2">
          <button type="button" className="btn-ghost flex-1" onClick={onClose}>
            {t('action.cancel', 'Batal')}
          </button>
          <button type="submit" className="btn-primary flex-1" disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Buat & Kirim
          </button>
        </div>
      </form>

      {/* Modal Preview Foto Dokumen KTP */}
      {previewPhotoModal && (
        <PhotoPreviewModal
          photoUrl={form.identityPhoto || returningVisitor?.identityPhoto}
          visitorName={form.fullName}
          identityNumber={form.identityNumber}
          onClose={() => setPreviewPhotoModal(false)}
        />
      )}
    </Modal>
  );
}

function Modal({ title, onClose, children, maxWidth = 'max-w-lg' }) {
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs" onClick={onClose} />
      <div className={`relative z-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full ${maxWidth} shadow-2xl my-auto max-h-[92vh] flex flex-col`}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg">
            <X size={18} />
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body
  );
}

function Row({ label, value, mono }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
      <span className={`text-right text-slate-800 dark:text-slate-200 ${mono ? 'font-mono text-xs' : ''}`}>{value}</span>
    </div>
  );
}
