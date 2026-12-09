import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  SwitchCamera,
  Zap,
  ZapOff,
  Focus,
  Smartphone
} from 'lucide-react';
import { endpoints } from '../lib/api.js';
import { useI18n } from '../lib/i18n.jsx';
import { useDialog } from '../lib/dialog.jsx';

/**
 * Hitung skor ketajaman gambar (Laplacian variance) pada ukuran sampel 320px.
 * Nilai rendah (< 45) menandakan foto cukup buram/tidak fokus.
 */
function measureSharpness(sourceCanvas) {
  try {
    const sampleW = 320;
    const sampleH = Math.max(80, Math.round((sourceCanvas.height / sourceCanvas.width) * sampleW));
    const c = document.createElement('canvas');
    c.width = sampleW;
    c.height = sampleH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(sourceCanvas, 0, 0, sampleW, sampleH);
    const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

    const gray = new Float32Array(sampleW * sampleH);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }

    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = 1; y < sampleH - 1; y++) {
      for (let x = 1; x < sampleW - 1; x++) {
        const idx = y * sampleW + x;
        const lap =
          -4 * gray[idx] +
          gray[idx - 1] +
          gray[idx + 1] +
          gray[idx - sampleW] +
          gray[idx + sampleW];
        sum += lap;
        sumSq += lap * lap;
        count++;
      }
    }
    const mean = sum / Math.max(1, count);
    return sumSq / Math.max(1, count) - mean * mean;
  } catch {
    return 100;
  }
}

/**
 * Pra-proses 1 (Clean Blue-Channel Grayscale + Center-Weighted Contrast Stretch):
 * - Menggunakan kanal Biru dominan agar motif biru/cyan e-KTP memudar.
 * - Histogram p3..p97 dihitung dari area tengah (15%..85%) agar latar gelap jari/laptop
 *   di tepi foto tidak merusak kontras tinta NIK.
 */
function buildBlueGrayOcrDataUrl(sourceCanvas, targetWidth = 1100) {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  if (sw < 20 || sh < 20) return null;

  const scale = targetWidth / sw;
  const dw = Math.min(1400, Math.max(Math.min(sw, targetWidth), Math.round(sw * Math.min(2.0, Math.max(0.7, scale)))));
  const dh = Math.round((sh / sw) * dw);

  const c = document.createElement('canvas');
  c.width = dw;
  c.height = dh;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, 0, 0, sw, sh, 0, 0, dw, dh);

  const imgData = ctx.getImageData(0, 0, dw, dh);
  const d = imgData.data;
  const len = dw * dh;
  const gray = new Uint8Array(len);
  const hist = new Uint32Array(256);

  const xMin = Math.floor(dw * 0.15);
  const xMax = Math.ceil(dw * 0.85);
  const yMin = Math.floor(dh * 0.12);
  const yMax = Math.ceil(dh * 0.85);
  let centerCount = 0;

  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const p = y * dw + x;
      const o = p * 4;
      const val = Math.min(255, Math.round(0.12 * d[o] + 0.23 * d[o + 1] + 0.65 * d[o + 2]));
      gray[p] = val;
      if (x >= xMin && x < xMax && y >= yMin && y < yMax) {
        hist[val]++;
        centerCount++;
      }
    }
  }

  const lowCut = Math.floor(centerCount * 0.03);
  const highCut = Math.floor(centerCount * 0.96);
  let acc = 0;
  let minVal = 0;
  let maxVal = 255;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= lowCut) {
      minVal = i;
      break;
    }
  }
  acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= highCut) {
      maxVal = i;
      break;
    }
  }
  const range = Math.max(30, maxVal - minVal);
  for (let p = 0; p < len; p++) {
    const norm = ((gray[p] - minVal) * 255) / range;
    const v = norm < 0 ? 0 : norm > 255 ? 255 : Math.round(norm);
    const o = p * 4;
    d[o] = v;
    d[o + 1] = v;
    d[o + 2] = v;
    d[o + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/jpeg', 0.84);
}

/**
 * Pra-proses 2 (Adaptive Thresholding Lokal berbasis Integral Image):
 * - Ambang batas (diff 20..50) membersihkan gelombang biru, goresan plastik, dan grain kamera HP
 *   menjadi putih bersih (#FFF) sambil mempertahankan tinta NIK tetap hitam pekat (#000).
 */
function buildAdaptiveOcrDataUrl(sourceCanvas, cropRect = null, targetWidth = 1050) {
  const sx = cropRect ? Math.max(0, Math.round(cropRect.x)) : 0;
  const sy = cropRect ? Math.max(0, Math.round(cropRect.y)) : 0;
  const sw = cropRect ? Math.min(sourceCanvas.width - sx, Math.round(cropRect.w)) : sourceCanvas.width;
  const sh = cropRect ? Math.min(sourceCanvas.height - sy, Math.round(cropRect.h)) : sourceCanvas.height;

  if (sw < 20 || sh < 20) return null;

  const scale = targetWidth / sw;
  const dw = Math.min(1400, Math.max(Math.min(sw, targetWidth), Math.round(sw * Math.min(2.2, Math.max(0.7, scale)))));
  const dh = Math.round((sh / sw) * dw);

  const c = document.createElement('canvas');
  c.width = dw;
  c.height = dh;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, dw, dh);

  const imgData = ctx.getImageData(0, 0, dw, dh);
  const d = imgData.data;
  const len = dw * dh;
  const gray = new Uint8Array(len);

  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    gray[p] = Math.min(255, Math.round(0.12 * d[i] + 0.23 * d[i + 1] + 0.65 * d[i + 2]));
  }

  const stride = dw + 1;
  const integral = new Float64Array(stride * (dh + 1));
  for (let y = 0; y < dh; y++) {
    let rowSum = 0;
    const rowOff = (y + 1) * stride;
    const prevOff = y * stride;
    const gOff = y * dw;
    for (let x = 0; x < dw; x++) {
      rowSum += gray[gOff + x];
      integral[rowOff + x + 1] = integral[prevOff + x + 1] + rowSum;
    }
  }

  const r = Math.max(14, Math.min(36, Math.round(dw / 36)));
  for (let y = 0; y < dh; y++) {
    const y1 = Math.max(0, y - r);
    const y2 = Math.min(dh - 1, y + r);
    const iY1 = y1 * stride;
    const iY2 = (y2 + 1) * stride;
    for (let x = 0; x < dw; x++) {
      const x1 = Math.max(0, x - r);
      const x2 = Math.min(dw - 1, x + r);
      const area = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[iY2 + x2 + 1] -
        integral[iY1 + x2 + 1] -
        integral[iY2 + x1] +
        integral[iY1 + x1];
      const localMean = sum / area;
      const p = y * dw + x;
      const diff = localMean - gray[p];
      let v;
      if (diff <= 18) {
        v = 255;
      } else if (diff >= 48) {
        v = 0;
      } else {
        v = Math.round(255 - ((diff - 18) / 30) * 255);
      }
      const o = p * 4;
      d[o] = v;
      d[o + 1] = v;
      d[o + 2] = v;
      d[o + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/jpeg', 0.82);
}

/**
 * Siapkan gambar warna bersih (untuk disimpan) + paket gambar ringan khusus OCR
 * (total payload < 280KB agar cepat dan aman di balik reverse proxy).
 */
function preparePhotoBundle(sourceDrawable, srcW, srcH, maxDim = 1280) {
  let w = srcW || sourceDrawable.width;
  let h = srcH || sourceDrawable.height;
  if (w > maxDim || h > maxDim) {
    const ratio = Math.min(maxDim / w, maxDim / h);
    w = Math.round(w * ratio);
    h = Math.round(h * ratio);
  }

  // Gambar langsung ke ukuran target (menghindari alokasi canvas 12MP-48MP yang gagal di iOS Safari)
  const cleanCanvas = document.createElement('canvas');
  cleanCanvas.width = w;
  cleanCanvas.height = h;
  const ctx = cleanCanvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceDrawable, 0, 0, w, h);

  const sharpness = measureSharpness(cleanCanvas);
  const displayDataUrl = cleanCanvas.toDataURL('image/jpeg', 0.85);

  // Versi warna ringkas (maks 1000px) untuk fallback OCR
  const ocrBaseW = Math.min(1000, w);
  const ocrBaseH = Math.round((h / w) * ocrBaseW);
  const ocrBaseCanvas = document.createElement('canvas');
  ocrBaseCanvas.width = ocrBaseW;
  ocrBaseCanvas.height = ocrBaseH;
  const bCtx = ocrBaseCanvas.getContext('2d');
  bCtx.imageSmoothingEnabled = true;
  bCtx.imageSmoothingQuality = 'high';
  bCtx.drawImage(cleanCanvas, 0, 0, ocrBaseW, ocrBaseH);
  const ocrBaseImage = ocrBaseCanvas.toDataURL('image/jpeg', 0.82);

  // Pass 1: Blue-channel clean grayscale (center-weighted contrast)
  const ocrImage = buildBlueGrayOcrDataUrl(cleanCanvas, 1100);

  // Pass 2 & 3: Adaptive threshold khusus area atas KTP (termasuk foto portrait maupun handheld)
  const stripRect =
    w >= h
      ? { x: w * 0.02, y: h * 0.06, w: w * 0.96, h: h * 0.56 }
      : { x: w * 0.02, y: h * 0.1, w: w * 0.96, h: h * 0.65 };
  const nikStripImage = buildAdaptiveOcrDataUrl(cleanCanvas, stripRect, 1050);

  return { displayDataUrl, ocrBaseImage, ocrImage, nikStripImage, sharpness };
}

function loadImageFileToBundle(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        const bundle = preparePhotoBundle(img, natW, natH, 1280);
        URL.revokeObjectURL(objectUrl);
        resolve(bundle);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.src = objectUrl;
  });
}

export default function IdentityPhotoCapture({
  value,
  onChange,
  onNikDetected,
  label,
  required = true
}) {
  const { t } = useI18n();
  const { alert: customAlert } = useDialog();
  const [preview, setPreview] = useState(value || '');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrStatus, setOcrStatus] = useState(null);
  const [blurWarning, setBlurWarning] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomCaps, setZoomCaps] = useState(null); // { min, max, step }
  const [zoomVal, setZoomVal] = useState(1);
  const [focusReticle, setFocusReticle] = useState(null); // { x, y }

  const fileInputRef = useRef(null);
  const cameraFallbackInputRef = useRef(null);
  const videoRef = useRef(null);
  const viewportRef = useRef(null);
  const guideRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    if (value && value !== preview) {
      setPreview(value);
    }
  }, [value]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
    setTorchOn(false);
    setTorchSupported(false);
    setZoomCaps(null);
    setZoomVal(1);
    setFocusReticle(null);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const applyTrackAutofocus = async (track) => {
    if (!track || typeof track.getCapabilities !== 'function') return;
    try {
      const caps = track.getCapabilities();
      const advanced = [];

      if (Array.isArray(caps.focusMode)) {
        if (caps.focusMode.includes('continuous')) {
          advanced.push({ focusMode: 'continuous' });
        } else if (caps.focusMode.includes('single-shot')) {
          advanced.push({ focusMode: 'single-shot' });
        }
      }
      if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
        advanced.push({ exposureMode: 'continuous' });
      }
      if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes('continuous')) {
        advanced.push({ whiteBalanceMode: 'continuous' });
      }

      if (caps.torch) {
        setTorchSupported(true);
      }
      if (caps.zoom && caps.zoom.max > caps.zoom.min) {
        const min = Number(caps.zoom.min) || 1;
        const max = Math.min(4, Number(caps.zoom.max) || 1);
        const step = Number(caps.zoom.step) || 0.1;
        setZoomCaps({ min, max, step });
        // Zoom awal sedikit (1.3x jika tersedia) membantu menjaga jarak fokus optimal ~20cm agar KTP tidak blur
        const initialZoom = min <= 1.3 && max >= 1.3 ? 1.3 : min;
        setZoomVal(initialZoom);
        if (initialZoom > min) {
          advanced.push({ zoom: initialZoom });
        }
      }

      if (advanced.length > 0) {
        await track.applyConstraints({ advanced });
      }
    } catch (e) {
      console.debug('[Camera] Autofocus constraint skipped:', e?.message);
    }
  };

  const startCamera = async (mode = facingMode) => {
    setCameraOpen(true);
    setTorchOn(false);
    setTorchSupported(false);
    setZoomCaps(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraOpen(false);
      cameraFallbackInputRef.current?.click();
      return;
    }

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 2560, min: 1280 },
          height: { ideal: 1440, min: 720 },
          focusMode: { ideal: 'continuous' }
        },
        audio: false
      });

      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      // Terapkan constraint autofocus, exposure, & zoom setelah stream aktif
      setTimeout(() => applyTrackAutofocus(track), 250);
    } catch (err) {
      console.warn('[Camera] getUserMedia gagal, beralih ke kamera native:', err.message);
      setCameraOpen(false);
      cameraFallbackInputRef.current?.click();
    }
  };

  const switchCamera = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    startCamera(nextMode);
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch (e) {
      console.debug('[Camera] Toggle torch gagal:', e?.message);
    }
  };

  const handleZoomChange = async (val) => {
    const z = Number(val);
    setZoomVal(z);
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ zoom: z }] });
    } catch {
      // ignore
    }
  };

  // Tap-to-focus pada area video kamera
  const handleTapToFocus = async (e) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (rect) {
      setFocusReticle({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      });
      setTimeout(() => setFocusReticle(null), 900);
    }

    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track || typeof track.getCapabilities !== 'function') return;
    try {
      const caps = track.getCapabilities();
      if (Array.isArray(caps.focusMode)) {
        if (caps.focusMode.includes('single-shot')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
        }
        if (caps.focusMode.includes('continuous')) {
          setTimeout(() => {
            track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
          }, 400);
        }
      }
    } catch {
      // ignore
    }
  };

  /**
   * Potong gambar tepat sesuai bingkai panduan KTP (guideRef) pada viewport object-cover
   * agar area KTP memenuhi gambar secara maksimal dan tulisan NIK jauh lebih besar & tajam.
   */
  const cropToGuideFrame = (sourceDrawable, srcW, srcH) => {
    const vp = viewportRef.current?.getBoundingClientRect();
    const guide = guideRef.current?.getBoundingClientRect();

    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;

    if (vp && guide && vp.width > 0 && vp.height > 0) {
      // Hitung pemetaan object-cover video ke viewport
      const vpRatio = vp.width / vp.height;
      const srcRatio = srcW / srcH;

      let visW = srcW;
      let visH = srcH;
      let offsetX = 0;
      let offsetY = 0;

      if (srcRatio > vpRatio) {
        visW = srcH * vpRatio;
        offsetX = (srcW - visW) / 2;
      } else {
        visH = srcW / vpRatio;
        offsetY = (srcH - visH) / 2;
      }

      const relX = (guide.left - vp.left) / vp.width;
      const relY = (guide.top - vp.top) / vp.height;
      const relW = guide.width / vp.width;
      const relH = guide.height / vp.height;

      // Tambah margin aman 5% di tiap sisi agar tepi kartu tidak terpotong
      const padX = relW * 0.05;
      const padY = relH * 0.05;

      sx = Math.max(0, Math.round(offsetX + (relX - padX) * visW));
      sy = Math.max(0, Math.round(offsetY + (relY - padY) * visH));
      sw = Math.min(srcW - sx, Math.round((relW + padX * 2) * visW));
      sh = Math.min(srcH - sy, Math.round((relH + padY * 2) * visH));
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(320, sw);
    canvas.height = Math.max(200, sh);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(sourceDrawable, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas;
  };

  // Jepret foto beresolusi penuh (ImageCapture shutter bila tersedia, fallback canvas)
  const capturePhoto = async () => {
    if (!videoRef.current || capturing) return;
    setCapturing(true);
    try {
      const video = videoRef.current;
      const track = streamRef.current?.getVideoTracks?.()[0];
      let croppedCanvas = null;

      // Gunakan hardware still-camera shutter (ImageCapture) jika orientasi cocok dengan video preview
      if (track && typeof window !== 'undefined' && typeof window.ImageCapture === 'function') {
        try {
          const imageCapture = new window.ImageCapture(track);
          const blob = await imageCapture.takePhoto();
          const bitmap = await createImageBitmap(blob);
          const vidRatio = (video.videoWidth || 1280) / Math.max(1, video.videoHeight || 720);
          const bmpRatio = bitmap.width / Math.max(1, bitmap.height);
          // Pastikan orientasi still photo sama dengan video preview agar crop bingkai KTP akurat
          if (Math.abs(vidRatio - bmpRatio) < 0.35) {
            croppedCanvas = cropToGuideFrame(bitmap, bitmap.width, bitmap.height);
          }
          bitmap.close?.();
        } catch (icErr) {
          console.debug('[Camera] ImageCapture fallback ke frame video:', icErr?.message);
        }
      }

      if (!croppedCanvas) {
        const vw = video.videoWidth || 1280;
        const vh = video.videoHeight || 720;
        croppedCanvas = cropToGuideFrame(video, vw, vh);
      }

      const bundle = preparePhotoBundle(croppedCanvas);
      stopCamera();
      handleNewPhotoBundle(bundle);
    } finally {
      setCapturing(false);
    }
  };

  const handleNewPhotoBundle = async (bundle) => {
    setPreview(bundle.displayDataUrl);
    onChange(bundle.displayDataUrl);
    setOcrStatus(null);
    setBlurWarning(bundle.sharpness < 42);
    setOcrLoading(true);

    try {
      let res = null;
      try {
        res = await endpoints.ocrId(bundle.ocrBaseImage || bundle.displayDataUrl, {
          ocrImage: bundle.ocrImage,
          nikStripImage: bundle.nikStripImage
        });
      } catch (firstErr) {
        console.warn('[OCR Client] Percobaan 1 gagal, mencoba payload ringan...', firstErr?.response?.status || firstErr?.message);
        res = await endpoints.ocrId(bundle.ocrImage || bundle.ocrBaseImage || bundle.displayDataUrl);
      }

      if (res && res.nik) {
        setOcrStatus({
          type: 'success',
          msg: res.nik,
          nik: res.nik
        });
        if (onNikDetected) {
          onNikDetected(res.nik);
        }
      } else {
        setOcrStatus({
          type: 'warn',
          msg:
            bundle.sharpness < 42
              ? t(
                  'register.ocr_blur_warn',
                  'Foto terdeteksi agak buram sehingga NIK belum terbaca. Silakan Foto Ulang dari jarak ±20 cm atau ketik nomor identitas secara manual.'
                )
              : t(
                  'register.ocr_warn',
                  'Foto berhasil disimpan. Silakan periksa dan ketik nomor identitas Anda secara manual.'
                )
        });
      }
    } catch (err) {
      console.warn('[OCR Client error]', err?.response?.status || err?.message);
      setOcrStatus({
        type: 'warn',
        msg: t('register.ocr_warn', 'Foto berhasil disimpan. Silakan periksa dan ketik nomor identitas Anda secara manual.')
      });
    } finally {
      setOcrLoading(false);
    }
  };

  const onFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const bundle = await loadImageFileToBundle(file);
      handleNewPhotoBundle(bundle);
    } catch (err) {
      customAlert({
        title: 'Gagal Memproses Gambar',
        message: err.message || 'Format gambar tidak didukung atau file rusak.',
        type: 'error'
      });
    } finally {
      e.target.value = '';
    }
  };

  const removePhoto = () => {
    setPreview('');
    onChange('');
    setOcrStatus(null);
    setBlurWarning(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const displayLabel = label || t('register.identity_photo', 'Foto Identitas (KTP/SIM/Paspor) *');

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="label mb-0">{displayLabel}</label>
        {required && !preview && (
          <span className="text-[11px] font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 px-2 py-0.5 rounded">
            {t('register.required_tag', 'Wajib Diisi')}
          </span>
        )}
      </div>

      {/* Input file tersembunyi */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onFileChange}
      />
      {/* Input kamera native tersembunyi (kamera bawaan HP — autofokus makro paling stabil) */}
      <input
        ref={cameraFallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={onFileChange}
      />

      {!preview ? (
        <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-3 sm:p-4 bg-slate-50/80 dark:bg-slate-900/60 transition-colors">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => startCamera('environment')}
              className="flex items-center justify-center gap-2 rounded-xl bg-brand-500 text-white px-4 py-3 sm:py-2.5 text-xs font-bold hover:bg-brand-600 active:scale-[0.98] shadow-sm transition-all text-center"
            >
              <Camera size={18} strokeWidth={2.2} />
              <span>{t('register.photo_btn_camera', 'Buka Kamera Langsung')}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-4 py-3 sm:py-2.5 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-750 active:scale-[0.98] shadow-sm transition-all text-center"
            >
              <Upload size={18} strokeWidth={2.2} className="text-slate-500 dark:text-slate-400" />
              <span>{t('register.photo_btn_file', 'Pilih dari File / Galeri')}</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center mt-3 leading-relaxed">
            {t('register.photo_hint', 'Foto KTP, SIM, atau Paspor asli yang jelas dan tidak buram.')}
          </p>
        </div>
      ) : (
        <div className="card p-3 space-y-3 bg-white dark:bg-slate-900 shadow-sm border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="relative rounded-lg overflow-hidden bg-slate-900/5 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center min-h-[140px] max-h-56">
            <img
              src={preview}
              alt="Foto Identitas"
              className="w-full h-auto max-h-56 object-contain"
            />
          </div>

          {ocrLoading && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-900 text-xs text-brand-700 dark:text-brand-300 animate-pulse font-medium">
              <Loader2 size={16} className="animate-spin text-brand-600 dark:text-brand-400 shrink-0" />
              <span>{t('register.ocr_scanning', 'Memindai dan membaca NIK dari foto KTP secara otomatis...')}</span>
            </div>
          )}

          {!ocrLoading && ocrStatus?.type === 'success' && (
            <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
              <div className="leading-tight">
                <span className="font-bold">{t('register.ocr_success', 'NIK Terbaca Otomatis:')}</span>{' '}
                <span className="font-mono font-bold tracking-wider">{ocrStatus.nik}</span>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {t('register.ocr_success_hint', 'Nomor telah otomatis diisikan ke kolom No. Identitas di bawah. Silakan verifikasi/koreksi bila perlu.')}
                </p>
              </div>
            </div>
          )}

          {!ocrLoading && blurWarning && ocrStatus?.type === 'success' && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-300">
              <AlertCircle size={14} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <span>Foto sedikit kurang tajam — pastikan angka NIK di atas sudah sesuai dengan KTP fisik.</span>
            </div>
          )}

          {!ocrLoading && ocrStatus?.type === 'warn' && (
            <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
              <AlertCircle size={16} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <span className="text-[11.5px] leading-tight">{ocrStatus.msg}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startCamera('environment')}
                className="btn-ghost text-xs px-2.5 py-1.5 inline-flex items-center gap-1.5 rounded-lg"
                title={t('register.retake_photo', 'Foto Ulang')}
              >
                <Camera size={14} />
                <span>{t('register.retake_photo', 'Foto Ulang')}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-ghost text-xs px-2.5 py-1.5 inline-flex items-center gap-1.5 rounded-lg"
                title={t('register.change_file', 'Ganti File')}
              >
                <Upload size={14} />
                <span>{t('register.change_file', 'Ganti File')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={removePhoto}
              className="text-xs text-red-600 dark:text-red-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 px-2 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium transition-colors"
            >
              <Trash2 size={14} />
              <span>{t('register.delete_photo', 'Hapus')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Modal Kamera Interaktif Langsung dengan Autofocus, Tap-to-Focus, Flash & Zoom */}
      {cameraOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-xs">
            <div className="bg-slate-900 rounded-2xl overflow-hidden shadow-2xl max-w-lg w-full border border-slate-800 flex flex-col max-h-[92vh]">
              {/* Header Modal Kamera */}
              <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-white">
                <div className="flex items-center gap-2 min-w-0">
                  <Camera size={18} className="text-brand-400 shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider truncate">
                    {t('camera.modal_title', 'Arahkan KTP / Identitas')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {torchSupported && (
                    <button
                      type="button"
                      onClick={toggleTorch}
                      className={`p-1.5 rounded-lg transition-colors ${
                        torchOn
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700'
                      }`}
                      title="Lampu Flash"
                    >
                      {torchOn ? <Zap size={16} /> : <ZapOff size={16} />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={switchCamera}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700"
                    title={t('camera.switch_cam', 'Ganti kamera depan / belakang')}
                  >
                    <SwitchCamera size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Video Viewport (ketuk layar untuk fokus) */}
              <div
                ref={viewportRef}
                onClick={handleTapToFocus}
                className="relative bg-black flex items-center justify-center overflow-hidden aspect-[4/3] sm:aspect-[16/10] cursor-crosshair select-none"
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />

                {/* Indikator Tap-to-Focus */}
                {focusReticle && (
                  <div
                    className="absolute pointer-events-none w-14 h-14 -ml-7 -mt-7 rounded-full border-2 border-amber-400 flex items-center justify-center animate-ping"
                    style={{ left: focusReticle.x, top: focusReticle.y }}
                  >
                    <Focus size={18} className="text-amber-300" />
                  </div>
                )}

                {/* Garis Bingkai Pembantu KTP (rasio e-KTP 85.6 x 53.98 ≈ 1.586) */}
                <div
                  ref={guideRef}
                  className="absolute inset-x-5 inset-y-6 sm:inset-x-9 sm:inset-y-7 border-2 border-brand-400/90 rounded-xl pointer-events-none flex flex-col justify-between p-2.5 shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
                >
                  <div className="flex justify-between text-[10px] text-brand-300 font-mono font-semibold uppercase">
                    <span>{t('camera.guideline_title', 'KTP / SIM')}</span>
                    <span>{t('camera.guideline_pos', 'Ketuk layar untuk fokus')}</span>
                  </div>
                  <div className="text-center text-[10.5px] sm:text-[11px] text-white/95 bg-slate-900/85 py-1 px-3 rounded-full mx-auto backdrop-blur-xs font-medium">
                    {t('camera.guideline_hint', 'Jarak ±20 cm · Pastikan tulisan NIK tajam & tidak silau')}
                  </div>
                </div>
              </div>

              {/* Kontrol Zoom (bila didukung kamera HP) */}
              {zoomCaps && (
                <div className="px-4 py-2 bg-slate-900/95 border-t border-slate-800 flex items-center gap-3 text-[11px] text-slate-300">
                  <span className="font-mono font-bold shrink-0">Zoom {zoomVal.toFixed(1)}x</span>
                  <input
                    type="range"
                    min={zoomCaps.min}
                    max={zoomCaps.max}
                    step={zoomCaps.step}
                    value={zoomVal}
                    onChange={(e) => handleZoomChange(e.target.value)}
                    className="flex-1 accent-brand-500"
                  />
                </div>
              )}

              {/* Footer Kontrol Pengambilan Foto */}
              <div className="p-3 sm:p-4 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    cameraFallbackInputRef.current?.click();
                  }}
                  className="btn-ghost text-xs text-slate-200 border-slate-700 bg-slate-800 hover:bg-slate-700 hover:text-white rounded-xl px-2.5 py-2"
                  title="Gunakan aplikasi kamera bawaan HP jika fokus WebRTC kurang tajam"
                >
                  <Smartphone size={15} />
                  <span className="hidden xs:inline">Kamera HP</span>
                </button>

                <button
                  type="button"
                  onClick={capturePhoto}
                  disabled={capturing}
                  className="btn-primary px-5 sm:px-6 py-2.5 text-xs font-bold shadow-lg flex items-center gap-2 rounded-xl"
                >
                  {capturing ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
                  <span>{capturing ? 'Memproses…' : t('camera.btn_capture', 'Ambil Foto')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    fileInputRef.current?.click();
                  }}
                  className="btn-ghost text-xs text-slate-300 border-slate-700 bg-slate-800 hover:bg-slate-700 hover:text-white rounded-xl px-3 py-2"
                >
                  {t('camera.btn_file', 'Dari File')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
