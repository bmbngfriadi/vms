/**
 * Membuat gambar PNG kartu QR Check-Out beresolusi tinggi (720x920)
 * agar tamu mudah menyimpan ke galeri HP / folder Unduhan dan menunjukkannya ke Security saat keluar.
 */
export async function buildCheckOutPassPngDataUrl({ qrDataUrl, visitNumber, visitorName, badgeNumber, checkInAt }) {
  if (!qrDataUrl) return null;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = qrDataUrl;
  });

  const W = 720;
  const H = 960;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background putih bersih
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Header merah korporat
  ctx.fillStyle = '#b52025';
  ctx.fillRect(0, 0, W, 150);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px Poppins, Arial, sans-serif';
  ctx.fillText('PT CEMINDO GEMILANG Tbk', W / 2, 62);
  ctx.font = '600 18px Poppins, Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText('Semen Merah Putih · Plant Batam', W / 2, 94);
  ctx.font = 'bold 20px Poppins, Arial, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('BARCODE CHECK-OUT TAMU', W / 2, 128);

  // Nama & No Kunjungan
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px Poppins, Arial, sans-serif';
  ctx.fillText(String(visitorName || 'Tamu').slice(0, 30), W / 2, 205);

  ctx.fillStyle = '#b52025';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(String(visitNumber || '-'), W / 2, 242);

  // Tanggal & Jam Check-In
  const checkInDateObj = checkInAt ? new Date(checkInAt) : new Date();
  const checkInLabel = !isNaN(checkInDateObj.getTime())
    ? checkInDateObj.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta'
      }) + ' WIB'
    : '-';

  ctx.fillStyle = '#0f172a';
  ctx.font = '600 18px Poppins, Arial, sans-serif';
  ctx.fillText(`Check-In: ${checkInLabel}`, W / 2, 278);

  if (badgeNumber) {
    ctx.fillStyle = '#475569';
    ctx.font = '600 18px Poppins, Arial, sans-serif';
    ctx.fillText(`No. Badge: ${badgeNumber}`, W / 2, 308);
  }

  // Kotak QR Code
  const qrSize = 440;
  const qrX = (W - qrSize) / 2;
  const qrY = 345;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.strokeRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32);
  ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

  // Instruksi footer
  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 20px Poppins, Arial, sans-serif';
  ctx.fillText('Tunjukkan barcode ini kepada petugas Security', W / 2, 860);
  ctx.fillStyle = '#475569';
  ctx.font = 'normal 17px Poppins, Arial, sans-serif';
  ctx.fillText('saat akan keluar meninggalkan kawasan pabrik.', W / 2, 890);

  return canvas.toDataURL('image/png');
}

export async function downloadCheckOutPassPng(info) {
  try {
    const pngUrl = await buildCheckOutPassPngDataUrl(info);
    if (!pngUrl) return false;
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `QR-CheckOut-${info.visitNumber || 'VMS'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    return false;
  }
}

export async function saveOrShareCheckOutPass(info) {
  try {
    const pngUrl = await buildCheckOutPassPngDataUrl(info);
    if (!pngUrl) return false;

    if (navigator.share && navigator.canShare) {
      const res = await fetch(pngUrl);
      const blob = await res.blob();
      const file = new File([blob], `QR-CheckOut-${info.visitNumber || 'VMS'}.png`, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `QR Check-Out ${info.visitNumber || ''}`,
          text: 'Simpan QR Check-Out ini untuk ditunjukkan ke Security saat keluar pabrik.',
          files: [file]
        });
        return true;
      }
    }

    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `QR-CheckOut-${info.visitNumber || 'VMS'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    return downloadCheckOutPassPng(info);
  }
}
