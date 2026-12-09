import { createWorker } from 'tesseract.js';

let workerInstance = null;
let workerInitPromise = null;
let ocrQueue = Promise.resolve();

// Kode provinsi resmi Indonesia (2 digit pertama NIK)
const VALID_PROVINCE_CODES = new Set([
  '11', '12', '13', '14', '15', '16', '17', '18', '19', '21',
  '31', '32', '33', '34', '35', '36',
  '51', '52', '53',
  '61', '62', '63', '64', '65',
  '71', '72', '73', '74', '75', '76',
  '81', '82',
  '91', '92', '93', '94', '95', '96'
]);

async function getWorker() {
  if (workerInstance) return workerInstance;
  if (workerInitPromise) return workerInitPromise;

  workerInitPromise = (async () => {
    try {
      const worker = await createWorker('ind+eng');
      workerInstance = worker;
      console.log('[OCR] Tesseract worker siap (ind+eng)');
      return worker;
    } catch (err) {
      console.warn('[OCR] Gagal inisialisasi ind+eng, mencoba fallback eng...', err.message);
      const worker = await createWorker('eng');
      workerInstance = worker;
      return worker;
    } finally {
      workerInitPromise = null;
    }
  })();

  return workerInitPromise;
}

export function warmOcrWorker() {
  getWorker().catch((e) => console.warn('[OCR] Pre-warm dilewati:', e?.message));
}

/**
 * Konversi karakter OCR yang sering tertukar ke digit angka yang benar.
 */
function fixOcrDigits(str) {
  return String(str || '')
    .replace(/[OoDQ]/g, '0')
    .replace(/[lI|!\]\[i]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[A]/g, '4')
    .replace(/[Ss\$]/g, '5')
    .replace(/[Gb]/g, '6')
    .replace(/[T]/g, '7')
    .replace(/[B]/g, '8')
    .replace(/[gq]/g, '9')
    .replace(/\D/g, '');
}

/**
 * Validasi struktur NIK Indonesia 16 digit:
 * - 2 digit pertama: kode provinsi valid (11-96)
 * - digit 7-8: tanggal lahir (01-31 pria, 41-71 wanita)
 * - digit 9-10: bulan lahir (01-12)
 */
export function scoreNikCandidate(nik) {
  if (!/^[0-9]{16}$/.test(nik)) return 0;
  let score = 10;

  const prov = nik.slice(0, 2);
  const dd = parseInt(nik.slice(6, 8), 10);
  const mm = parseInt(nik.slice(8, 10), 10);
  const seq = nik.slice(12, 16);

  if (VALID_PROVINCE_CODES.has(prov)) score += 35;
  if ((dd >= 1 && dd <= 31) || (dd >= 41 && dd <= 71)) score += 30;
  if (mm >= 1 && mm <= 12) score += 20;
  if (seq !== '0000') score += 5;

  return score;
}

/**
 * Normalisasi dan ekstraksi Nomor Identitas (NIK KTP 16-digit, SIM, atau Paspor)
 * dari teks hasil OCR dengan toleransi spasi, tanda baca, & kesalahan optik huruf-angka.
 */
export function parseIdentityNumber(text) {
  if (!text || typeof text !== 'string') return null;

  const candidates = [];
  const DIGIT_LIKE_CHAR = '[0-9OoDQlI|!\\]\\[iZzASs\\$GbTBgq]';

  const pushNikCandidates = (rawToken, bonus = 0) => {
    if (!rawToken) return;
    // Pastikan token memang dominan angka (minimal 10 digit asli) agar teks biasa tidak salah dikonversi
    const rawDigitCount = (rawToken.match(/[0-9]/g) || []).length;
    if (rawDigitCount < 10) return;

    const digits = fixOcrDigits(rawToken);
    if (digits.length === 16) {
      const sc = scoreNikCandidate(digits);
      if (sc > 0) candidates.push({ number: digits, type: 'KTP', score: sc + bonus });
    } else if (digits.length > 16 && digits.length <= 20) {
      for (let start = 0; start <= digits.length - 16; start++) {
        const sub = digits.slice(start, start + 16);
        const sc = scoreNikCandidate(sub);
        if (sc > 0) candidates.push({ number: sub, type: 'KTP', score: sc + bonus - 5 });
      }
    }
  };

  // 1. Cari di baris yang mengandung label NIK (termasuk variasi salah baca OCR: N1K, NlK, HIK, WIK, MK)
  const lines = text.split(/\r?\n/);
  const nikLineRe = /(?:[NHWM]\s*[I1l!|]\s*[KR]|N1K|MK\s*[:;.\-=])/i;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (nikLineRe.test(line)) {
      const afterLabel = line.replace(/^.*?(?:[NHWM]\s*[I1l!|]\s*[KR]|N1K|MK)\s*[:;.\-=]?\s*/i, '');
      const combined = `${afterLabel} ${lines[i + 1] || ''}`;
      const re = new RegExp(`(${DIGIT_LIKE_CHAR}(?:[\\s\\-.,:;'_]*${DIGIT_LIKE_CHAR}){14,19})`, 'g');
      for (const m of combined.matchAll(re)) {
        pushNikCandidates(m[1], 25);
      }
    }
  }

  // 2. Cari urutan 16 digit di seluruh teks (mengizinkan spasi, strip, titik, atau tanda baca OCR)
  const globalRe = new RegExp(`(${DIGIT_LIKE_CHAR}(?:[\\s\\-.,:;'_]{0,2}${DIGIT_LIKE_CHAR}){15,19})`, 'g');
  for (const match of text.matchAll(globalRe)) {
    pushNikCandidates(match[1], 0);
  }

  // 3. Fallback per baris: jika satu baris memiliki >= 14 digit tersebar (mis. spasi lebar antar blok angka)
  for (const line of lines) {
    const onlyDigits = line.replace(/\D/g, '');
    if (onlyDigits.length >= 16 && onlyDigits.length <= 20) {
      pushNikCandidates(onlyDigits, -2);
    }
  }

  // 4. Pilih kandidat NIK dengan skor validasi struktur tertinggi
  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    if (best.score >= 45) {
      return { number: best.number, type: 'KTP', score: best.score };
    }
  }

  // 5. Deteksi Paspor (1 huruf + 7-8 digit angka, misal A1234567 atau C12345678)
  const mPassport = text.match(/\b([A-Z][0-9]{7,8})\b/i);
  if (mPassport) return { number: mPassport[1].toUpperCase(), type: 'PASSPORT', score: 60 };

  // 6. Deteksi SIM (12-14 digit angka, boleh dipisah strip/spasi)
  const mSim = text.match(/\b([0-9]{4}[\s\-]?[0-9]{4}[\s\-]?[0-9]{4,6})\b/);
  if (mSim) {
    const simDigits = mSim[1].replace(/\D/g, '');
    if (simDigits.length >= 12 && simDigits.length <= 14) {
      return { number: simDigits, type: 'SIM', score: 55 };
    }
  }

  if (candidates.length > 0 && candidates[0].score >= 35) {
    return { number: candidates[0].number, type: 'KTP', score: candidates[0].score };
  }

  return null;
}

function toBuffer(imageData) {
  if (!imageData) return null;
  if (Buffer.isBuffer(imageData)) return imageData;
  if (typeof imageData === 'string' && imageData.startsWith('data:image/')) {
    const base64Data = imageData.split(',')[1];
    return base64Data ? Buffer.from(base64Data, 'base64') : null;
  }
  return imageData;
}

async function runRecognize(worker, buf, psm = '3') {
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: psm
    });
  } catch {
    // ignore if parameter unsupported
  }
  const { data } = await worker.recognize(buf);
  return {
    text: data?.text || '',
    confidence: data?.confidence || 0
  };
}

/**
 * Proses pembacaan OCR multi-pass yang diserialisasi agar aman terhadap request paralel.
 * Menggunakan PSM 3 (auto page segmentation) untuk gambar penuh KTP agar foto & multi-kolom
 * tidak mengganggu deteksi baris NIK, serta PSM 6 untuk potongan khusus area NIK.
 */
export async function recognizeIdentityImage(imageData, options = {}) {
  const task = async () => {
    const t0 = Date.now();
    try {
      const worker = await getWorker();
      const origBuf = toBuffer(imageData);
      const enhancedBuf = toBuffer(options.ocrImage);
      const stripBuf = toBuffer(options.nikStripImage);

      let best = null;
      let rawTextSample = '';

      const consider = (parsed, text) => {
        if (!rawTextSample && text) rawTextSample = text;
        if (!parsed) return;
        if (!best || (parsed.score || 0) > (best.score || 0)) {
          best = parsed;
          if (text) rawTextSample = text;
        }
      };

      // Pass 1: Gambar asli bersih (PSM 3 — segmentasi otomatis penuh)
      if (origBuf) {
        const rOrig = await runRecognize(worker, origBuf, '3');
        consider(parseIdentityNumber(rOrig.text), rOrig.text);
        if (best?.type === 'KTP' && best.score >= 115) {
          console.log(`[OCR] Pass 1 (orig) OK: ${best.number} (${Date.now() - t0}ms)`);
          return {
            success: true,
            nik: best.number,
            idType: best.type,
            rawText: rawTextSample.slice(0, 500)
          };
        }
      }

      // Pass 2: Gambar hasil pra-proses kontras tinggi (blue-channel KTP wave removal, PSM 3)
      if (enhancedBuf) {
        const rEnh = await runRecognize(worker, enhancedBuf, '3');
        consider(parseIdentityNumber(rEnh.text), rEnh.text);
        if (best?.type === 'KTP' && best.score >= 100) {
          console.log(`[OCR] Pass 2 (enhanced) OK: ${best.number} (${Date.now() - t0}ms)`);
          return {
            success: true,
            nik: best.number,
            idType: best.type,
            rawText: rawTextSample.slice(0, 500)
          };
        }
      }

      // Pass 3: Potongan khusus pita baris NIK (PSM 6)
      if (stripBuf) {
        const rStrip = await runRecognize(worker, stripBuf, '6');
        consider(parseIdentityNumber(rStrip.text), rStrip.text);
        if (best?.type === 'KTP' && best.score >= 95) {
          console.log(`[OCR] Pass 3 (strip) OK: ${best.number} (${Date.now() - t0}ms)`);
          return {
            success: true,
            nik: best.number,
            idType: best.type,
            rawText: rawTextSample.slice(0, 500)
          };
        }
      }

      // Pass 4: Fallback PSM 11 (sparse text — efektif untuk kartu KTP dipegang tangan / latar ramai / sedikit miring)
      if (!best || (best.type === 'KTP' && best.score < 70)) {
        const fallbackBuf = enhancedBuf || origBuf;
        if (fallbackBuf) {
          const rSparse = await runRecognize(worker, fallbackBuf, '11');
          consider(parseIdentityNumber(rSparse.text), rSparse.text);
        }
      }

      console.log(
        `[OCR] Selesai (${Date.now() - t0}ms): ${best ? `${best.type} ${best.number} (score=${best.score})` : 'tidak terbaca'}`
      );

      return {
        success: true,
        nik: best ? best.number : null,
        idType: best ? best.type : null,
        rawText: rawTextSample.slice(0, 500)
      };
    } catch (err) {
      console.error('[OCR Error]', err);
      return {
        success: false,
        nik: null,
        idType: null,
        error: err.message
      };
    }
  };

  const resultPromise = ocrQueue.then(task, task);
  ocrQueue = resultPromise.catch(() => {});
  return resultPromise;
}
