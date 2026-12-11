function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

/**
 * Render the Walk-In QR Standee poster onto an offscreen A4/A5-ratio canvas
 * and return a PNG data URL ready for download.
 */
export async function generateStandeeDataUrl({ qrDataUrl, registerUrl, logoUrl = '/logo.png' }) {
  const W = 1240;
  const H = 1754;
  const FONT = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
  const MONO = '"JetBrains Mono", "Consolas", "Courier New", monospace';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // 1. Top Brand Header Banner
  const headerH = 180;
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#b91c1c');
  grad.addColorStop(0.55, '#991b1b');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, headerH);

  // Logo white box
  const logoBoxX = 64;
  const logoBoxY = 38;
  const logoBoxSize = 104;
  drawRoundedRect(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  try {
    const logoImg = await loadImage(logoUrl);
    const pad = 14;
    const avail = logoBoxSize - pad * 2;
    const scale = Math.min(avail / logoImg.width, avail / logoImg.height);
    const dw = logoImg.width * scale;
    const dh = logoImg.height * scale;
    ctx.drawImage(
      logoImg,
      logoBoxX + (logoBoxSize - dw) / 2,
      logoBoxY + (logoBoxSize - dh) / 2,
      dw,
      dh
    );
  } catch {
    // Fallback if logo fails to load
  }

  // Brand Title & Subtitle
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText('SEMEN MERAH PUTIH', logoBoxX + logoBoxSize + 28, 74);

  ctx.fillStyle = '#fee2e2';
  ctx.font = `600 19px ${FONT}`;
  ctx.fillText('PLANT BATAM · VISITOR MANAGEMENT SYSTEM', logoBoxX + logoBoxSize + 28, 114);

  // Security Gate Badge (right)
  const badgeText = 'SECURITY GATE';
  ctx.font = `700 18px ${FONT}`;
  const badgeW = ctx.measureText(badgeText).width + 40;
  const badgeH = 44;
  const badgeX = W - 64 - badgeW;
  const badgeY = (headerH - badgeH) / 2;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 14);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);

  // 2. Pill Badge: REGISTRASI TAMU • WALK-IN
  const pillText = 'REGISTRASI TAMU  •  WALK-IN';
  ctx.font = `800 19px ${FONT}`;
  const pillW = ctx.measureText(pillText).width + 52;
  const pillH = 44;
  const pillX = (W - pillW) / 2;
  const pillY = 248;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 22);
  ctx.fillStyle = '#fef2f2';
  ctx.fill();
  ctx.strokeStyle = '#fecaca';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#b91c1c';
  ctx.textAlign = 'center';
  ctx.fillText(pillText, W / 2, pillY + pillH / 2 + 1);

  // 3. Main Heading & Subtitle
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 46px ${FONT}`;
  ctx.fillText('SCAN UNTUK DAFTAR KUNJUNGAN', W / 2, 344);

  ctx.fillStyle = '#475569';
  ctx.font = `400 25px ${FONT}`;
  const subtitleLines = wrapTextLines(
    ctx,
    'Pindai QR Code di bawah menggunakan kamera smartphone Anda untuk mengisi formulir kedatangan sebelum memasuki area pabrik.',
    920
  );
  subtitleLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, 404 + idx * 36);
  });

  // 4. QR Code Scanner Frame
  const qrCardSize = 560;
  const qrCardX = (W - qrCardSize) / 2;
  const qrCardY = 516;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, qrCardX, qrCardY, qrCardSize, qrCardSize, 42);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, qrCardX, qrCardY, qrCardSize, qrCardSize, 42);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Corner Scanner Brackets
  const bOff = 26;
  const bLen = 48;
  const bRad = 14;
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';

  // Top-left
  ctx.beginPath();
  ctx.moveTo(qrCardX + bOff, qrCardY + bOff + bLen);
  ctx.lineTo(qrCardX + bOff, qrCardY + bOff + bRad);
  ctx.arcTo(qrCardX + bOff, qrCardY + bOff, qrCardX + bOff + bRad, qrCardY + bOff, bRad);
  ctx.lineTo(qrCardX + bOff + bLen, qrCardY + bOff);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(qrCardX + qrCardSize - bOff - bLen, qrCardY + bOff);
  ctx.lineTo(qrCardX + qrCardSize - bOff - bRad, qrCardY + bOff);
  ctx.arcTo(
    qrCardX + qrCardSize - bOff,
    qrCardY + bOff,
    qrCardX + qrCardSize - bOff,
    qrCardY + bOff + bRad,
    bRad
  );
  ctx.lineTo(qrCardX + qrCardSize - bOff, qrCardY + bOff + bLen);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(qrCardX + bOff, qrCardY + qrCardSize - bOff - bLen);
  ctx.lineTo(qrCardX + bOff, qrCardY + qrCardSize - bOff - bRad);
  ctx.arcTo(
    qrCardX + bOff,
    qrCardY + qrCardSize - bOff,
    qrCardX + bOff + bRad,
    qrCardY + qrCardSize - bOff,
    bRad
  );
  ctx.lineTo(qrCardX + bOff + bLen, qrCardY + qrCardSize - bOff);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(qrCardX + qrCardSize - bOff - bLen, qrCardY + qrCardSize - bOff);
  ctx.lineTo(qrCardX + qrCardSize - bOff - bRad, qrCardY + qrCardSize - bOff);
  ctx.arcTo(
    qrCardX + qrCardSize - bOff,
    qrCardY + qrCardSize - bOff,
    qrCardX + qrCardSize - bOff,
    qrCardY + qrCardSize - bOff - bRad,
    bRad
  );
  ctx.lineTo(qrCardX + qrCardSize - bOff, qrCardY + qrCardSize - bOff - bLen);
  ctx.stroke();

  // Draw QR Image
  const qrImg = await loadImage(qrDataUrl);
  const qrSize = 460;
  ctx.drawImage(
    qrImg,
    qrCardX + (qrCardSize - qrSize) / 2,
    qrCardY + (qrCardSize - qrSize) / 2,
    qrSize,
    qrSize
  );

  // 5. SCAN ME • NO APP NEEDED pill
  const scanMeText = 'SCAN ME   •   NO APP NEEDED';
  ctx.font = `700 20px ${FONT}`;
  const scanMeW = ctx.measureText(scanMeText).width + 64;
  const scanMeH = 46;
  const scanMeX = (W - scanMeW) / 2;
  const scanMeY = qrCardY + qrCardSize + 38;
  drawRoundedRect(ctx, scanMeX, scanMeY, scanMeW, scanMeH, 23);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(scanMeText, W / 2, scanMeY + scanMeH / 2 + 1);

  // 6. 3-Step Visitor Guide
  const steps = [
    { title: '1. Scan QR', desc: 'Buka kamera HP atau Google Lens' },
    { title: '2. Isi Data', desc: 'Lengkapi data diri & tujuan kunjungan' },
    { title: '3. Tunjukkan', desc: 'Tunjukkan pass ke petugas Security' }
  ];
  const cardGap = 24;
  const marginX = 64;
  const stepCardW = (W - marginX * 2 - cardGap * 2) / 3;
  const stepCardH = 176;
  const stepCardY = 1234;

  steps.forEach((step, idx) => {
    const cx = marginX + idx * (stepCardW + cardGap);
    drawRoundedRect(ctx, cx, stepCardY, stepCardW, stepCardH, 22);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#b91c1c';
    ctx.font = `800 23px ${FONT}`;
    ctx.fillText(step.title, cx + 28, stepCardY + 46);

    ctx.fillStyle = '#475569';
    ctx.font = `400 20px ${FONT}`;
    const descLines = wrapTextLines(ctx, step.desc, stepCardW - 56);
    descLines.forEach((line, lIdx) => {
      ctx.fillText(line, cx + 28, stepCardY + 90 + lIdx * 30);
    });
  });

  // 7. URL Bar
  ctx.font = `500 22px ${MONO}`;
  const urlW = Math.min(W - marginX * 2, ctx.measureText(registerUrl).width + 64);
  const urlH = 56;
  const urlX = (W - urlW) / 2;
  const urlY = 1492;
  drawRoundedRect(ctx, urlX, urlY, urlW, urlH, 16);
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.textAlign = 'center';
  ctx.fillText(registerUrl, W / 2, urlY + urlH / 2 + 1, urlW - 32);

  // 8. Standee Footer
  const footerH = 90;
  const footerY = H - footerH;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, footerY, W, footerH);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 21px ${FONT}`;
  ctx.fillText('Pos Keamanan / Security Gate', 64, footerY + footerH / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `400 21px ${FONT}`;
  ctx.fillText('Semen Merah Putih — Plant Batam', W - 64, footerY + footerH / 2);

  return canvas.toDataURL('image/png');
}
