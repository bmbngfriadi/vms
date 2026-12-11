import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Printer,
  Download,
  ImageDown,
  ExternalLink,
  X,
  Loader2,
  QrCode,
  CheckCircle2,
  Camera,
  FileText,
  ShieldCheck,
  Copy,
  Check
} from 'lucide-react';
import { endpoints } from '../lib/api.js';
import { useI18n } from '../lib/i18n.jsx';
import { generateStandeeDataUrl } from '../lib/standeeCanvas.js';

export default function WalkInQrModal({ onClose }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloadingStandee, setDownloadingStandee] = useState(false);
  const [copied, setCopied] = useState(false);

  const basePath = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  const registerUrl = `${window.location.origin}${basePath}/register`;

  useEffect(() => {
    document.body.classList.add('printing-standee');
    return () => {
      document.body.classList.remove('printing-standee');
    };
  }, []);

  useEffect(() => {
    endpoints
      .publicWalkInQr(registerUrl)
      .then(setData)
      .catch(() => {
        setData({
          url: registerUrl,
          qrDataUrl: ''
        });
      })
      .finally(() => setLoading(false));
  }, [registerUrl]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    if (!data?.qrDataUrl) return;
    const a = document.createElement('a');
    a.href = data.qrDataUrl;
    a.download = 'QR-Registrasi-Tamu-Semen-Merah-Putih.png';
    a.click();
  };

  const handleDownloadStandee = async () => {
    if (!data?.qrDataUrl || downloadingStandee) return;
    setDownloadingStandee(true);
    try {
      const standeeDataUrl = await generateStandeeDataUrl({
        qrDataUrl: data.qrDataUrl,
        registerUrl
      });
      const a = document.createElement('a');
      a.href = standeeDataUrl;
      a.download = 'Standee-QR-Registrasi-Tamu-Semen-Merah-Putih.png';
      a.click();
    } finally {
      setDownloadingStandee(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(registerUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return createPortal(
    <div className="standee-print-portal fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 print:p-0">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs print:hidden"
        onClick={onClose}
      />

      {/* Modal Wrapper */}
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto bg-slate-100 dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 print:max-h-none print:overflow-visible print:bg-white print:border-none print:shadow-none print:w-full print:max-w-none print:p-0">
        {/* Modal Top Bar (Screen only) */}
        <div className="flex items-center justify-between mb-3.5 print:hidden">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-sm">
              <QrCode size={16} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                {t('standee.modal_title', 'Pratinjau Standee QR Walk-In')}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('standee.modal_subtitle', 'Desain siap cetak ukuran A4 / A5 untuk meja Pos Security')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-white dark:hover:bg-slate-800 transition-colors"
            title={t('action.close', 'Tutup')}
          >
            <X size={20} />
          </button>
        </div>

        {/* ============================================================
            READY-TO-PRINT STANDEE POSTER (Always crisp light-mode)
            ============================================================ */}
        <div className="bg-white text-slate-900 rounded-2xl border-2 border-slate-200 shadow-lg overflow-hidden print:w-[175mm] print:min-h-[252mm] print:mx-auto print:rounded-2xl print:border-2 print:border-slate-300 print:shadow-none print:flex print:flex-col print:justify-between">
          {/* Top Brand Header Banner */}
          <div className="bg-gradient-to-r from-red-700 via-red-800 to-slate-900 text-white px-5 py-4 sm:px-6 sm:py-5 print:px-8 print:py-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="bg-white p-1.5 rounded-xl shadow-md shrink-0">
                  <img
                    src="/logo.png"
                    alt="Semen Merah Putih"
                    className="h-9 w-auto sm:h-10 print:h-12 object-contain"
                  />
                </div>
                <div>
                  <div className="text-sm sm:text-base print:text-xl font-extrabold tracking-tight leading-tight">
                    SEMEN MERAH PUTIH
                  </div>
                  <div className="text-[10.5px] sm:text-[11px] print:text-xs font-medium text-red-100 tracking-wide uppercase">
                    Plant Batam · Visitor Management System
                  </div>
                </div>
              </div>
              <span className="shrink-0 px-2.5 py-1 rounded-lg bg-white/15 border border-white/25 text-[10px] print:text-xs font-bold tracking-wider uppercase">
                Security Gate
              </span>
            </div>
          </div>

          {/* Main Standee Content */}
          <div className="px-5 py-5 sm:px-7 sm:py-6 print:px-10 print:py-8 text-center flex-1 flex flex-col justify-center">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] print:text-xs font-extrabold uppercase tracking-widest bg-red-50 text-red-700 border border-red-200">
                Registrasi Tamu • Walk-In
              </span>
              <h2 className="text-lg sm:text-xl print:text-3xl font-black text-slate-900 tracking-tight mt-2.5 leading-tight">
                SCAN UNTUK DAFTAR KUNJUNGAN
              </h2>
              <p className="text-xs sm:text-[13px] print:text-sm text-slate-600 max-w-md mx-auto mt-1.5 leading-relaxed">
                Pindai QR Code di bawah menggunakan kamera smartphone Anda untuk mengisi formulir kedatangan sebelum memasuki area pabrik.
              </p>
            </div>

            {/* QR Code Scanner Frame */}
            <div className="my-5 sm:my-6 print:my-8 flex flex-col items-center">
              {loading ? (
                <div className="w-52 h-52 sm:w-56 sm:h-56 print:w-64 print:h-64 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50">
                  <Loader2 size={32} className="animate-spin text-red-600" />
                  <span className="text-xs text-slate-500 mt-2 font-medium">
                    {t('standee.generating_qr', 'Membuat barcode resolusi tinggi…')}
                  </span>
                </div>
              ) : (
                <div className="relative p-4 sm:p-5 print:p-6 bg-white rounded-3xl border border-slate-200 shadow-md print:shadow-none">
                  {/* Corner Scanner Brackets */}
                  <span className="absolute top-2.5 left-2.5 w-6 h-6 border-t-[3px] border-l-[3px] border-red-600 rounded-tl-lg" />
                  <span className="absolute top-2.5 right-2.5 w-6 h-6 border-t-[3px] border-r-[3px] border-red-600 rounded-tr-lg" />
                  <span className="absolute bottom-2.5 left-2.5 w-6 h-6 border-b-[3px] border-l-[3px] border-red-600 rounded-bl-lg" />
                  <span className="absolute bottom-2.5 right-2.5 w-6 h-6 border-b-[3px] border-r-[3px] border-red-600 rounded-br-lg" />

                  <img
                    src={data?.qrDataUrl}
                    alt="QR Code Pendaftaran Tamu"
                    className="w-48 h-48 sm:w-56 sm:h-56 print:w-72 print:h-72 object-contain mx-auto"
                  />
                </div>
              )}

              <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-slate-900 text-white text-[10px] print:text-xs font-bold tracking-widest uppercase">
                <span>SCAN ME</span>
                <span className="text-slate-400">•</span>
                <span>NO APP NEEDED</span>
              </div>
            </div>

            {/* 3-Step Visitor Guide */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 print:gap-4 text-left mt-1">
              <div className="p-2.5 sm:p-3 print:p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-1.5 text-red-700 font-extrabold text-[11px] print:text-xs mb-0.5">
                  <Camera size={13} className="shrink-0" />
                  <span>1. Scan QR</span>
                </div>
                <p className="text-[10px] print:text-[11px] text-slate-600 leading-snug">
                  Buka kamera HP atau Google Lens
                </p>
              </div>
              <div className="p-2.5 sm:p-3 print:p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-1.5 text-red-700 font-extrabold text-[11px] print:text-xs mb-0.5">
                  <FileText size={13} className="shrink-0" />
                  <span>2. Isi Data</span>
                </div>
                <p className="text-[10px] print:text-[11px] text-slate-600 leading-snug">
                  Lengkapi data diri & tujuan kunjungan
                </p>
              </div>
              <div className="p-2.5 sm:p-3 print:p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-1.5 text-red-700 font-extrabold text-[11px] print:text-xs mb-0.5">
                  <ShieldCheck size={13} className="shrink-0" />
                  <span>3. Tunjukkan</span>
                </div>
                <p className="text-[10px] print:text-[11px] text-slate-600 leading-snug">
                  Tunjukkan pass ke petugas Security
                </p>
              </div>
            </div>

            {/* URL Bar */}
            <div className="mt-4 print:mt-6 flex items-center justify-center gap-2">
              <span className="font-mono text-[10.5px] sm:text-xs print:text-xs text-slate-600 bg-slate-100 border border-slate-200 px-3 py-1 rounded-lg truncate max-w-[260px] sm:max-w-sm print:max-w-none">
                {registerUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 hover:text-red-800 px-2 py-1 rounded-lg hover:bg-red-50 transition-colors print:hidden"
                title={t('standee.copy_link', 'Salin tautan')}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? t('standee.copied', 'Tersalin!') : t('standee.copy', 'Salin')}</span>
              </button>
            </div>
          </div>

          {/* Standee Footer */}
          <div className="bg-slate-900 text-slate-300 px-5 py-2.5 print:px-8 print:py-3.5 text-[10px] print:text-xs flex items-center justify-between gap-2">
            <span className="font-semibold text-white">Pos Keamanan / Security Gate</span>
            <span>Semen Merah Putih — Plant Batam</span>
          </div>
        </div>

        {/* Petunjuk Pos Security (Screen only) */}
        <div className="mt-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 p-3.5 text-left text-[11px] sm:text-xs text-amber-800 dark:text-amber-200 leading-relaxed print:hidden">
          <p className="font-bold flex items-center gap-1.5 mb-0.5">
            <CheckCircle2 size={14} className="text-amber-600 shrink-0" />
            {t('standee.guide_title', 'Petunjuk Standee Pos Security:')}
          </p>
          {t(
            'standee.guide_desc',
            'Klik "Cetak Standee" (disarankan aktifkan Background Graphics pada dialog print browser) lalu letakkan pada acrylic standee di meja Pos Security.'
          )}
        </div>

        {/* Action Buttons (Screen only) */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 print:hidden">
          <button
            type="button"
            onClick={handlePrint}
            className="btn-primary py-2.5 px-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 min-h-[42px]"
          >
            <Printer size={16} className="shrink-0" />
            <span>{t('standee.btn_print', 'Cetak Standee')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadStandee}
            disabled={!data?.qrDataUrl || downloadingStandee}
            className="btn-ghost bg-white dark:bg-slate-800 py-2.5 px-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 min-h-[42px]"
          >
            {downloadingStandee ? (
              <Loader2 size={16} className="animate-spin shrink-0" />
            ) : (
              <ImageDown size={16} className="shrink-0" />
            )}
            <span>{t('standee.btn_download_standee', 'Unduh Standee')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!data?.qrDataUrl}
            className="btn-ghost bg-white dark:bg-slate-800 py-2.5 px-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 min-h-[42px]"
          >
            <Download size={16} className="shrink-0" />
            <span>{t('standee.btn_download', 'Unduh QR')}</span>
          </button>

          <a
            href={registerUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-ghost bg-white dark:bg-slate-800 py-2.5 px-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 min-h-[42px] text-brand-600 dark:text-brand-400"
          >
            <ExternalLink size={15} className="shrink-0" />
            <span>{t('standee.btn_open_form', 'Buka Formulir')}</span>
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
}
