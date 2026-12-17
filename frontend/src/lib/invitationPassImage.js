/**
 * Membuat gambar PNG Kartu Undangan Kunjungan Resmi (760x1080)
 * dengan desain korporat Semen Merah Putih untuk diunduh atau dibagikan ke tamu.
 */
function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx, text, maxWidth) {
  const str = String(text || '-');
  if (ctx.measureText(str).width <= maxWidth) return str;
  let out = str;
  while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) {
    out = out.slice(0, -1);
  }
  return out + '…';
}

export async function buildInvitationPassPngDataUrl({
  qrDataUrl,
  visitNumber,
  visitorName,
  company,
  departmentName,
  picName,
  scheduledDate,
  expectedTime,
  entryGate,
  numberOfVisitors,
  destinationArea,
  inductionStatus
}) {
  if (!qrDataUrl) return null;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = qrDataUrl;
  });

  const W = 760;
  const H = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Latar belakang luar lembut
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, W, H);

  // Kartu utama putih
  roundRectPath(ctx, 24, 24, W - 48, H - 48, 28);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  // Clipping kartu utama untuk header
  ctx.save();
  roundRectPath(ctx, 24, 24, W - 48, H - 48, 28);
  ctx.clip();

  // Header gradien korporat
  const grad = ctx.createLinearGradient(24, 24, W - 24, 210);
  grad.addColorStop(0, '#7f1d1d');
  grad.addColorStop(0.55, '#b91c1c');
  grad.addColorStop(1, '#dc2626');
  ctx.fillStyle = grad;
  ctx.fillRect(24, 24, W - 48, 195);

  // Aksen lingkaran dekoratif di header
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.arc(W - 70, 55, 95, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(85, 200, 65, 0, Math.PI * 2);
  ctx.fill();

  // Teks header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PT CEMINDO GEMILANG Tbk', W / 2, 78);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = '600 17px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Semen Merah Putih  ·  Plant Batam', W / 2, 108);

  // Pill badge undangan
  roundRectPath(ctx, W / 2 - 175, 132, 350, 40, 20);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.65)';
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
  ctx.fillText('UNDANGAN KUNJUNGAN RESMI', W / 2, 158);
  ctx.restore();

  // Nama Tamu & Instansi
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
  ctx.fillText(truncateText(ctx, visitorName || 'Tamu Undangan', 620), W / 2, 268);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
  ctx.fillText(truncateText(ctx, company || 'Pribadi / Perorangan', 600), W / 2, 298);

  // Pill Nomor Kunjungan
  roundRectPath(ctx, W / 2 - 135, 318, 270, 38, 19);
  ctx.fillStyle = '#fef2f2';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#fecaca';
  ctx.stroke();

  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 19px monospace';
  ctx.fillText(String(visitNumber || '-'), W / 2, 343);

  // Kotak Info Detail (2x2)
  const boxX = 54;
  const boxY = 376;
  const boxW = W - 108;
  const boxH = 148;
  roundRectPath(ctx, boxX, boxY, boxW, boxH, 16);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  const dateObj = scheduledDate ? new Date(scheduledDate) : new Date();
  const dateLabel = !isNaN(dateObj.getTime())
    ? dateObj.toLocaleDateString('id-ID', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Jakarta'
      })
    : '-';

  const areaLabel =
    destinationArea === 'PLANT_WORK'
      ? inductionStatus === 'COMPLETED'
        ? 'Area Pabrik · INDUCTED'
        : 'Area Pabrik · Wajib Induction K3'
      : 'Area Kantor · Induction Barcode SHE';

  const col1X = boxX + 22;
  const col2X = boxX + boxW / 2 + 12;
  const colMaxW = boxW / 2 - 36;

  ctx.textAlign = 'left';
  // Baris 1
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('JADWAL KUNJUNGAN', col1X, boxY + 28);
  ctx.fillText('DEPARTEMEN & PIC', col2X, boxY + 28);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
  ctx.fillText(truncateText(ctx, `${dateLabel} · ${expectedTime || '09:00'} WIB`, colMaxW), col1X, boxY + 52);
  ctx.fillText(truncateText(ctx, `${departmentName || '-'} (${picName || '-'})`, colMaxW), col2X, boxY + 52);

  // Garis pemisah tipis
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(boxX + 18, boxY + 74);
  ctx.lineTo(boxX + boxW - 18, boxY + 74);
  ctx.stroke();

  // Baris 2
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('GERBANG & ROMBONGAN', col1X, boxY + 98);
  ctx.fillText('AREA & STATUS K3', col2X, boxY + 98);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
  ctx.fillText(truncateText(ctx, `${entryGate || 'POS 1'} · ${numberOfVisitors || 1} Orang`, colMaxW), col1X, boxY + 122);
  ctx.fillStyle = destinationArea === 'PLANT_WORK' && inductionStatus === 'COMPLETED' ? '#047857' : '#0f172a';
  ctx.fillText(truncateText(ctx, areaLabel, colMaxW), col2X, boxY + 122);

  // Bingkai QR Code
  const qrSize = 330;
  const qrX = (W - qrSize) / 2;
  const qrY = 556;

  roundRectPath(ctx, qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#cbd5e1';
  ctx.stroke();

  // Sudut aksen merah pada frame QR
  const cLen = 28;
  const fx = qrX - 24;
  const fy = qrY - 24;
  const fw = qrSize + 48;
  const fh = qrSize + 48;
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  // Kiri atas
  ctx.moveTo(fx, fy + cLen);
  ctx.lineTo(fx, fy);
  ctx.lineTo(fx + cLen, fy);
  // Kanan atas
  ctx.moveTo(fx + fw - cLen, fy);
  ctx.lineTo(fx + fw, fy);
  ctx.lineTo(fx + fw, fy + cLen);
  // Kiri bawah
  ctx.moveTo(fx, fy + fh - cLen);
  ctx.lineTo(fx, fy + fh);
  ctx.lineTo(fx + cLen, fy + fh);
  // Kanan bawah
  ctx.moveTo(fx + fw - cLen, fy + fh);
  ctx.lineTo(fx + fw, fy + fh);
  ctx.lineTo(fx + fw, fy + fh - cLen);
  ctx.stroke();

  ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

  // Instruksi Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 19px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Tunjukkan QR Code ini kepada petugas Security', W / 2, 974);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 15px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`saat tiba di ${entryGate || 'POS 1'} · Semen Merah Putih Plant Batam`, W / 2, 1002);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Visitor Management System (VMS) — Official Digital Pass', W / 2, 1032);

  return canvas.toDataURL('image/png');
}

export async function downloadInvitationPassPng(info) {
  try {
    const pngUrl = await buildInvitationPassPngDataUrl(info);
    if (!pngUrl) return false;
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `Undangan-${info.visitNumber || 'VMS'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    return false;
  }
}

export async function shareInvitationPass(info) {
  const shareText = `Undangan Kunjungan Resmi — Semen Merah Putih Plant Batam\nNo. Kunjungan: ${info.visitNumber || '-'}\nNama Tamu: ${info.visitorName || '-'}${info.passUrl ? `\nLink Pass: ${info.passUrl}` : ''}`;

  try {
    const pngUrl = await buildInvitationPassPngDataUrl(info);
    if (pngUrl && navigator.share && navigator.canShare) {
      const res = await fetch(pngUrl);
      const blob = await res.blob();
      const file = new File([blob], `Undangan-${info.visitNumber || 'VMS'}.png`, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Undangan Kunjungan ${info.visitNumber || ''}`,
          text: shareText,
          files: [file]
        });
        return { method: 'share_file' };
      }
    }

    if (navigator.share) {
      await navigator.share({
        title: `Undangan Kunjungan ${info.visitNumber || ''}`,
        text: shareText,
        url: info.passUrl || undefined
      });
      return { method: 'share_text' };
    }

    if (info.passUrl && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareText);
      return { method: 'clipboard' };
    }

    await downloadInvitationPassPng(info);
    return { method: 'download' };
  } catch (err) {
    if (err?.name === 'AbortError') return { method: 'cancelled' };
    if (info.passUrl && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareText).catch(() => {});
      return { method: 'clipboard' };
    }
    return { method: 'failed' };
  }
}
