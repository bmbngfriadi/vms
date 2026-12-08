import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, AlertTriangle, LogIn } from 'lucide-react';

export default function PublicScan() {
  const scannerRef = useRef(null);
  const startingRef = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');

  const stop = async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    setScanning(false);
    if (!scanner) return;
    try {
      await scanner.stop();
    } catch {
      /* scanner already stopped */
    }
    try {
      scanner.clear();
    } catch {
      /* elemen sudah dibersihkan */
    }
  };

  const redirectFromCode = async (decoded) => {
    await stop();
    const code = String(decoded || '').trim();
    if (!code) return;

    try {
      if (code.startsWith('http://') || code.startsWith('https://')) {
        window.location.href = code;
        return;
      }
    } catch {
      /* token mentah */
    }

    // Kompatibilitas barcode jika hanya berisi token teks mentah
    const basePath = (import.meta.env.VITE_BASE_PATH || '/vms/').replace(/\/$/, '');
    window.location.href = `${basePath}/pass/${encodeURIComponent(code)}`;
  };

  const start = async () => {
    if (startingRef.current || scannerRef.current) return;
    startingRef.current = true;
    setError('');
    try {
      const scanner = new Html5Qrcode('public-qr-reader', { verbose: false });
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 12, qrbox: { width: 250, height: 250 } },
        redirectFromCode,
        () => {}
      );
      setScanning(true);
    } catch {
      const scanner = scannerRef.current;
      scannerRef.current = null;
      try {
        await scanner?.stop();
      } catch {
        /* belum berjalan */
      }
      try {
        scanner?.clear();
      } catch {
        /* tidak ada yang perlu dibersihkan */
      }
      setScanning(false);
      setError('Kamera tidak dapat diakses. Buka halaman melalui HTTPS dan izinkan akses kamera.');
    } finally {
      startingRef.current = false;
    }
  };

  useEffect(() => () => {
    if (scannerRef.current) scannerRef.current.stop().catch(() => {});
  }, []);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-100 dark:bg-slate-950 px-4 py-6 text-slate-800 dark:text-slate-100 transition-colors">
      <div className="max-w-md w-full min-w-0 mx-auto">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs shrink-0">
              <img src="/logo.png" alt="Logo" className="h-9 w-auto" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight">Scan Visitor Pass</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Semen Merah Putih · Plant Batam</div>
            </div>
          </div>
          <Link to="/login" className="btn-ghost text-xs shrink-0 rounded-xl min-h-[38px]">
            <LogIn size={15} /> Login
          </Link>
        </div>

        <div className="card p-5">
          <h1 className="text-base font-bold text-slate-900 dark:text-white">Scan Barcode Tamu</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            Tidak perlu login. Arahkan kamera ke barcode tamu dan halaman pass akan terbuka otomatis.
          </p>

          {/* html5-qrcode memiliki isi container ini sepenuhnya — jangan render
              anak React di dalam #public-qr-reader (penyebab error removeChild). */}
          <div
            className={`relative mt-4 rounded-xl overflow-hidden bg-black ${
              scanning ? '' : 'h-72'
            }`}
          >
            <div id="public-qr-reader" className="w-full" />
            {!scanning && (
              <div className="absolute inset-0 flex items-center justify-center px-8 text-center text-white/60">
                <div>
                  <Camera size={34} className="mx-auto mb-3 opacity-70" />
                  <p className="text-xs font-semibold">Kamera belum aktif</p>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 flex gap-2 text-xs text-red-700 dark:text-red-300">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" /> <span>{error}</span>
            </div>
          )}

          <button className="btn-primary w-full mt-4 py-3 min-h-[46px] rounded-xl font-bold flex items-center justify-center gap-2 shadow-xs" onClick={scanning ? stop : start}>
            {scanning ? <CameraOff size={18} /> : <Camera size={18} />}
            <span>{scanning ? 'Hentikan Kamera' : 'Aktifkan Kamera'}</span>
          </button>
        </div>

        <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 mt-4 leading-relaxed">
          Untuk validasi check-in/check-out oleh Security, gunakan menu Scan Barcode setelah login ke sistem.
        </p>
      </div>
    </div>
  );
}
