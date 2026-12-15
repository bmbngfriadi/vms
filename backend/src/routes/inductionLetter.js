import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { authenticate, requireFeature } from '../middleware/auth.js';

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATE_PATH = path.resolve(__dirname, '../../assets/FM-SHE-36.pdf');

// Koordinat presisi sel tabel FM-SHE-36 (diukur langsung dari stream PDF asli 612x792pt)
const TABLE_COLS = [
  { key: 'no', x: 58.825, w: 20.8, align: 'center' },
  { key: 'nama', x: 80.225, w: 72.625, align: 'left' },
  { key: 'perusahaan', x: 153.25, w: 67.025, align: 'left' },
  { key: 'jabatan', x: 220.88, w: 58.025, align: 'left' },
  { key: 'areaKerja', x: 279.3, w: 58.0, align: 'left' },
  { key: 'namaPengawas', x: 337.9, w: 71.425, align: 'left' },
  { key: 'statusKaryawan', x: 409.93, w: 112.05, align: 'center' },
  { key: 'ket', x: 522.38, w: 67.0, align: 'left' }
];

const TABLE_ROWS = [
  { y: 551.35, h: 23.4 },
  { y: 528.53, h: 22.425 },
  { y: 506.32, h: 21.6 },
  { y: 483.52, h: 22.4 },
  { y: 461.32, h: 21.6 }
];

// Koordinat teks pilihan kategori peserta untuk dicoret (strikethrough) bila tidak dipilih
const CATEGORY_STRIKES = {
  karyawan_baru: [{ x1: 67.6, x2: 143.5, y: 627.3 }],
  training: [{ x1: 149.8, x2: 190.5, y: 627.3 }],
  mutasi: [{ x1: 194.2, x2: 227.5, y: 627.3 }],
  subcont: [{ x1: 231.0, x2: 270.0, y: 627.3 }],
  tamu: [{ x1: 276.5, x2: 304.5, y: 627.3 }],
  dll: [{ x1: 313.5, x2: 326.5, y: 627.3 }]
};

// Koordinat teks pilihan dokumen lampiran untuk dicoret (strikethrough) bila tidak dipilih
const DOC_STRIKES = {
  surat_tugas: [{ x1: 292.0, x2: 349.5, y: 369.6 }],
  surat_kesepakatan_kerja: [{ x1: 353.5, x2: 473.0, y: 369.6 }],
  berkas_lamaran: [
    { x1: 481.5, x2: 515.0, y: 369.6 },
    { x1: 67.6, x2: 109.5, y: 355.8 }
  ],
  id: [{ x1: 113.5, x2: 126.0, y: 355.8 }],
  surat_keterangan_sehat: [{ x1: 135.5, x2: 249.0, y: 355.8 }],
  dll: [{ x1: 255.0, x2: 268.0, y: 355.8 }]
};

const TEXT_COLOR = rgb(0.05, 0.05, 0.08);
const STRIKE_COLOR = rgb(0.1, 0.1, 0.1);

function cleanStr(v) {
  if (v === null || v === undefined) return '';
  // WinAnsi (pdf-lib StandardFonts) aman terhadap karakter ASCII & Latin-1
  return String(v)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
}

/**
 * Bungkus teks hingga maksimal 2 baris agar muat rapi di dalam sel tabel FM-SHE-36.
 */
function wrapText(text, font, fontSize, maxWidth, maxLines = 2) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        // Satu kata lebih panjang dari sel: potong dengan rapi
        let cut = word;
        while (cut.length > 1 && font.widthOfTextAtSize(`${cut}…`, fontSize) > maxWidth) {
          cut = cut.slice(0, -1);
        }
        lines.push(cut);
        current = '';
      }
      if (lines.length === maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  // Pastikan baris terakhir tidak melewati batas kanan sel
  if (lines.length > 0) {
    let last = lines[lines.length - 1];
    if (font.widthOfTextAtSize(last, fontSize) > maxWidth) {
      while (last.length > 1 && font.widthOfTextAtSize(`${last}.`, fontSize) > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[lines.length - 1] = last;
    }
  }

  return lines;
}

function drawFittedLine(page, text, { x, y, maxWidth, font, size = 10.5, minSize = 7.5, align = 'left' }) {
  const val = cleanStr(text);
  if (!val) return;
  let fontSize = size;
  while (fontSize > minSize && font.widthOfTextAtSize(val, fontSize) > maxWidth) {
    fontSize -= 0.5;
  }
  const textWidth = font.widthOfTextAtSize(val, fontSize);
  let drawX = x;
  if (align === 'center') {
    drawX = x + Math.max(0, (maxWidth - textWidth) / 2);
  } else if (align === 'right') {
    drawX = x + Math.max(0, maxWidth - textWidth);
  }
  page.drawText(val, { x: drawX, y, size: fontSize, font, color: TEXT_COLOR });
}

function drawCellText(page, text, cell, font) {
  const val = cleanStr(text);
  if (!val) return;

  const padX = cell.align === 'center' ? 1.5 : 3;
  const maxWidth = Math.max(8, cell.w - padX * 2);

  // Coba 1 baris di ukuran 8.5 -> 7.5, jika masih panjang gunakan 2 baris ukuran 7.2 -> 6.5
  let fontSize = 8.5;
  let lines = [val];

  if (font.widthOfTextAtSize(val, fontSize) > maxWidth) {
    if (font.widthOfTextAtSize(val, 7.5) <= maxWidth) {
      fontSize = 7.5;
      lines = [val];
    } else {
      fontSize = 7.2;
      lines = wrapText(val, font, fontSize, maxWidth, 2);
      if (lines.length === 2 && font.widthOfTextAtSize(lines[1], fontSize) > maxWidth) {
        fontSize = 6.6;
        lines = wrapText(val, font, fontSize, maxWidth, 2);
      }
    }
  }

  const lineHeight = fontSize + 1.5;
  const totalHeight = lines.length * lineHeight;
  const startY = cell.y + (cell.h + totalHeight) / 2 - fontSize;

  lines.forEach((line, idx) => {
    const w = font.widthOfTextAtSize(line, fontSize);
    const drawX =
      cell.align === 'center'
        ? cell.x + Math.max(1, (cell.w - w) / 2)
        : cell.x + padX;
    const drawY = startY - idx * lineHeight;
    page.drawText(line, { x: drawX, y: drawY, size: fontSize, font, color: TEXT_COLOR });
  });
}

function drawStrikes(page, segments) {
  for (const seg of segments) {
    page.drawLine({
      start: { x: seg.x1, y: seg.y },
      end: { x: seg.x2, y: seg.y },
      thickness: 0.85,
      color: STRIKE_COLOR
    });
  }
}

async function embedSignatureImage(pdfDoc, dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/(png|jpe?g);base64,(.+)$/i);
  if (!match) return null;
  const kind = match[1].toLowerCase();
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0) return null;
  return kind === 'png' ? pdfDoc.embedPng(buf) : pdfDoc.embedJpg(buf);
}

function drawSignatureInBox(page, img, { x, y, w, h }) {
  if (!img) return;
  const scale = Math.min(w / img.width, h / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const drawX = x + (w - drawW) / 2;
  const drawY = y + (h - drawH) / 2;
  page.drawImage(img, {
    x: drawX,
    y: drawY,
    width: drawW,
    height: drawH
  });
}

router.post(
  '/generate',
  authenticate,
  requireFeature('page.induction_letter', 'Anda tidak memiliki akses untuk membuat Surat Pengantar Induksi K3L'),
  async (req, res) => {
    try {
      if (!fs.existsSync(TEMPLATE_PATH)) {
        return res.status(500).json({ error: 'Template PDF FM-SHE-36 tidak ditemukan di server.' });
      }

      const {
        site = '',
        categories = [],
        participants = [],
        apdSafetyHelmet = '',
        apdSafetyShoes = '',
        apdOther = '',
        documents = [],
        city = '',
        dateDay = '',
        dateMonth = '',
        dateYear = '',
        preparedByName = '',
        approvedByName = '',
        preparedBySignature = '',
        approvedBySignature = ''
      } = req.body || {};

      const templateBytes = fs.readFileSync(TEMPLATE_PATH);

      // Siapkan daftar peserta; jika > 5 orang, buat halaman tambahan dengan template FM-SHE-36 yang sama persis
      const validParticipants = Array.isArray(participants)
        ? participants.slice(0, 100).filter(
            (p) =>
              p &&
              (cleanStr(p.nama) ||
                cleanStr(p.perusahaan) ||
                cleanStr(p.jabatan) ||
                cleanStr(p.areaKerja) ||
                cleanStr(p.namaPengawas) ||
                cleanStr(p.statusKaryawan) ||
                cleanStr(p.ket))
          )
        : [];

      const pageCount = Math.max(1, Math.ceil(validParticipants.length / 5));

      const outDoc = await PDFDocument.create();
      outDoc.setTitle('FM-SHE-36 Surat Pengantar Induksi K3L');
      outDoc.setAuthor('VMS System — Semen Merah Putih');
      outDoc.setCreator('VMS System');

      const font = await outDoc.embedFont(StandardFonts.TimesRoman);
      const [preparedSigImg, approvedSigImg] = await Promise.all([
        embedSignatureImage(outDoc, preparedBySignature).catch(() => null),
        embedSignatureImage(outDoc, approvedBySignature).catch(() => null)
      ]);

      const selectedCats = Array.isArray(categories) ? new Set(categories) : new Set();
      const selectedDocs = Array.isArray(documents) ? new Set(documents) : new Set();

      // Normalisasi tahun menjadi 2 digit setelah "20"
      const cleanYear = cleanStr(dateYear).replace(/\D/g, '');
      const yearTwoDigits = cleanYear.length >= 4 ? cleanYear.slice(-2) : cleanYear.slice(0, 2);

      for (let pageIdx = 0; pageIdx < pageCount; pageIdx++) {
        const srcDoc = await PDFDocument.load(templateBytes);
        const [copiedPage] = await outDoc.copyPages(srcDoc, [0]);
        outDoc.addPage(copiedPage);

        // 1. SHE Section Site
        drawFittedLine(copiedPage, site, {
          x: 155,
          y: 668.2,
          maxWidth: 165,
          font,
          size: 11,
          minSize: 8.5,
          align: 'left'
        });

        // 2. Coret kategori peserta yang tidak dipilih (jika minimal 1 dipilih)
        if (selectedCats.size > 0) {
          for (const [key, segs] of Object.entries(CATEGORY_STRIKES)) {
            if (!selectedCats.has(key)) {
              drawStrikes(copiedPage, segs);
            }
          }
        }

        // 3. Isi 5 baris tabel peserta pada halaman ini
        const slice = validParticipants.slice(pageIdx * 5, pageIdx * 5 + 5);
        slice.forEach((p, rowIdx) => {
          const rowBox = TABLE_ROWS[rowIdx];
          if (!rowBox) return;
          const rowData = {
            no: cleanStr(p.no) || String(pageIdx * 5 + rowIdx + 1),
            nama: p.nama,
            perusahaan: p.perusahaan,
            jabatan: p.jabatan,
            areaKerja: p.areaKerja,
            namaPengawas: p.namaPengawas,
            statusKaryawan: p.statusKaryawan,
            ket: p.ket
          };

          TABLE_COLS.forEach((col) => {
            drawCellText(
              copiedPage,
              rowData[col.key],
              { x: col.x, y: rowBox.y, w: col.w, h: rowBox.h, align: col.align },
              font
            );
          });
        });

        // 4. APD yang perlu disediakan
        drawFittedLine(copiedPage, apdSafetyHelmet, {
          x: 256,
          y: 431.2,
          maxWidth: 192,
          font,
          size: 10.5,
          minSize: 8
        });
        drawFittedLine(copiedPage, apdSafetyShoes, {
          x: 313,
          y: 416.6,
          maxWidth: 140,
          font,
          size: 10.5,
          minSize: 8
        });
        drawFittedLine(copiedPage, apdOther, {
          x: 256,
          y: 401.8,
          maxWidth: 192,
          font,
          size: 10.5,
          minSize: 8
        });

        // 5. Coret dokumen lampiran yang tidak dipilih (jika minimal 1 dipilih)
        if (selectedDocs.size > 0) {
          for (const [key, segs] of Object.entries(DOC_STRIKES)) {
            if (!selectedDocs.has(key)) {
              drawStrikes(copiedPage, segs);
            }
          }
        }

        // 6. Kota & Tanggal (______________ , ____ - ____ - 20_____)
        drawFittedLine(copiedPage, city, {
          x: 68,
          y: 251.8,
          maxWidth: 83,
          font,
          size: 10.5,
          minSize: 8,
          align: 'center'
        });
        drawFittedLine(copiedPage, dateDay, {
          x: 160.5,
          y: 251.8,
          maxWidth: 24,
          font,
          size: 10.5,
          minSize: 8,
          align: 'center'
        });
        drawFittedLine(copiedPage, dateMonth, {
          x: 194.5,
          y: 251.8,
          maxWidth: 24,
          font,
          size: 10.5,
          minSize: 8,
          align: 'center'
        });
        drawFittedLine(copiedPage, yearTwoDigits, {
          x: 241,
          y: 251.8,
          maxWidth: 28,
          font,
          size: 10.5,
          minSize: 8,
          align: 'center'
        });

        // 7. Tanda Tangan (gambar proporsional di tengah kolom) & Nama Penandatangan (HCGA Dept. & SHE Dept.)
        const hasPreparedName = Boolean(cleanStr(preparedByName));
        const hasApprovedName = Boolean(cleanStr(approvedByName));

        if (preparedSigImg) {
          drawSignatureInBox(copiedPage, preparedSigImg, {
            x: 74,
            y: hasPreparedName ? 170 : 158,
            w: 98,
            h: hasPreparedName ? 46 : 56
          });
        }
        if (approvedSigImg) {
          drawSignatureInBox(copiedPage, approvedSigImg, {
            x: 288,
            y: hasApprovedName ? 170 : 158,
            w: 98,
            h: hasApprovedName ? 46 : 56
          });
        }

        drawFittedLine(copiedPage, preparedByName, {
          x: 74,
          y: 158.5,
          maxWidth: 98,
          font,
          size: 10,
          minSize: 7.5,
          align: 'center'
        });
        drawFittedLine(copiedPage, approvedByName, {
          x: 288,
          y: 158.5,
          maxWidth: 98,
          font,
          size: 10,
          minSize: 7.5,
          align: 'center'
        });
      }

      const pdfBytes = await outDoc.save();
      const safeSite = cleanStr(site || 'Batam').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const todayStamp = new Date().toISOString().slice(0, 10);
      const filename = `FM-SHE-36_Surat_Pengantar_Induksi_K3L_${safeSite}_${todayStamp}.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(Buffer.from(pdfBytes));
    } catch (err) {
      console.error('[InductionLetter] generate error:', err);
      res.status(500).json({ error: 'Gagal membuat PDF Surat Pengantar Induksi K3L: ' + err.message });
    }
  }
);

export default router;
