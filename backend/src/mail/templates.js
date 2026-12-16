const fmtDate = (d) =>
  new Date(d).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta'
  });

const fmtTime = (d) =>
  new Date(d).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  });

function esc(str) {
  return String(str ?? '-')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDuration(checkInAt, checkOutAt) {
  const mins = Math.max(0, Math.round((new Date(checkOutAt) - new Date(checkInAt)) / 60000));
  return `${Math.floor(mins / 60)} jam ${mins % 60} menit`;
}

function formatGuestHtml(guestNames, fallbackName = '', badgeNumber = '') {
  let list = [];
  if (Array.isArray(guestNames) && guestNames.length > 0) {
    list = guestNames
      .map((g, idx) => {
        if (typeof g === 'string') {
          return { name: g.trim(), badge: idx === 0 ? badgeNumber || '' : '', isLeader: idx === 0 };
        }
        return {
          name: (g?.name || '').trim(),
          badge: g?.badge || (idx === 0 ? badgeNumber || '' : ''),
          isLeader: g?.isLeader !== undefined ? g.isLeader : idx === 0
        };
      })
      .filter((item) => item.name);
  } else if (fallbackName) {
    list = [{ name: String(fallbackName).trim(), badge: badgeNumber || '', isLeader: true }];
  }

  if (list.length === 0) return esc(fallbackName || '-');
  if (list.length === 1) {
    const item = list[0];
    return `${esc(item.name)}${item.badge ? ` <span style="color:#64748b;font-size:12px;">(Badge: <b>${esc(item.badge)}</b>)</span>` : ''}`;
  }

  return `<ol style="margin:0;padding-left:18px;">${list
    .map((item, idx) => {
      const leader = idx === 0 || item.isLeader ? ' <span style="color:#64748b;font-size:11px;">(Penanggung Jawab)</span>' : '';
      const badge = item.badge ? ` — Badge: <b>${esc(item.badge)}</b>` : '';
      return `<li><b>${esc(item.name)}</b>${leader}${badge}</li>`;
    })
    .join('')}</ol>`;
}

function renderLayout({ badgeText, badgeColor = '#b91c1c', title, intro, rows = [], noteHtml = '', qrCid = null, ctaUrl = null, ctaLabel = null }) {
  const tableRows = rows
    .filter((r) => r && r.label)
    .map(
      (r, idx) => `
      <tr>
        <td width="38%" valign="top" bgcolor="${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}" style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-family:'Segoe UI',Arial,sans-serif;font-size:13px;line-height:1.45;width:38%;vertical-align:top;">${esc(r.label)}</td>
        <td width="62%" valign="top" bgcolor="${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}" style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-family:'Segoe UI',Arial,sans-serif;font-size:13px;font-weight:600;line-height:1.45;vertical-align:top;">${r.rawHtml ? r.value : esc(r.value)}</td>
      </tr>`
    )
    .join('');

  const qrBlock = qrCid
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:20px;margin-bottom:20px;border-collapse:collapse;">
        <tr>
          <td align="center" bgcolor="#f8fafc" style="padding:20px 16px;background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;">
            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
              <tr>
                <td align="center" bgcolor="#ffffff" style="padding:10px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;">
                  <img src="cid:${qrCid}" alt="QR Code Kunjungan" width="200" height="200" style="display:block;border:0;outline:none;text-decoration:none;width:200px;height:200px;" />
                </td>
              </tr>
            </table>
            <p style="margin:12px 0 0;font-family:'Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.4;color:#475569;text-align:center;">
              Tunjukkan QR Code ini kepada petugas Security di Pos Gerbang.
            </p>
          </td>
        </tr>
      </table>`
    : '';

  const ctaText = esc(ctaLabel || 'Buka Aplikasi VMS');
  const ctaBlock = ctaUrl
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:20px;margin-bottom:20px;border-collapse:collapse;">
        <tr>
          <td align="center">
            <!--[if mso]>
            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${esc(ctaUrl)}" style="height:42px;v-text-anchor:middle;width:230px;" arcsize="18%" stroke="f" fillcolor="${badgeColor}">
              <w:anchorlock/>
              <center style="color:#ffffff;font-family:'Segoe UI',Arial,sans-serif;font-size:13px;font-weight:bold;">${ctaText}</center>
            </v:roundrect>
            <![endif]-->
            <!--[if !mso]><!-->
            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
              <tr>
                <td align="center" bgcolor="${badgeColor}" style="background-color:${badgeColor};border-radius:8px;">
                  <a href="${esc(ctaUrl)}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:'Segoe UI',Arial,sans-serif;font-size:13px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">
                    ${ctaText}
                  </a>
                </td>
              </tr>
            </table>
            <!--<![endif]-->
          </td>
        </tr>
      </table>`
    : '';

  const noteBlock = noteHtml
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:18px;border-collapse:collapse;">
        <tr>
          <td bgcolor="#f8fafc" style="padding:14px 16px;background-color:#f8fafc;border-left:4px solid ${badgeColor};border-top:1px solid #e2e8f0;border-right:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;font-family:'Segoe UI',Arial,sans-serif;font-size:12.5px;line-height:1.6;color:#334155;">
            ${noteHtml}
          </td>
        </tr>
      </table>`
    : '';

  return `<!DOCTYPE html>
<html lang="id" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${esc(title)}</title>
  <!--[if gte mso 9]>
  <xml>
    <o:OfficeDocumentSettings>
      <o:AllowPNG/>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
  <![endif]-->
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
    table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }
    img { -ms-interpolation-mode:bicubic; border:0; height:auto; line-height:100%; outline:none; text-decoration:none; }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#eef2f7;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#eef2f7" style="background-color:#eef2f7;border-collapse:collapse;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <!--[if mso]>
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" align="center" style="width:600px;">
        <tr><td>
        <![endif]-->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;border-collapse:collapse;">
          <!-- Top Brand Accent Strip -->
          <tr>
            <td height="5" bgcolor="#b91c1c" style="background-color:#b91c1c;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <!-- Header -->
          <tr>
            <td bgcolor="#0f172a" style="background-color:#0f172a;padding:20px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td align="left" valign="middle">
                    <div style="font-family:'Segoe UI',Arial,sans-serif;font-size:16px;font-weight:700;color:#ffffff;letter-spacing:0.3px;line-height:1.3;">
                      Semen Merah Putih
                    </div>
                    <div style="font-family:'Segoe UI',Arial,sans-serif;font-size:12px;color:#cbd5e1;margin-top:3px;line-height:1.3;">
                      Plant Batam &mdash; Visitor Management System (VMS)
                    </div>
                  </td>
                  <td align="right" valign="middle">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
                      <tr>
                        <td bgcolor="#1e293b" style="background-color:#1e293b;border:1px solid #334155;padding:4px 10px;border-radius:6px;font-family:'Segoe UI',Arial,sans-serif;font-size:10px;font-weight:700;color:#f8fafc;letter-spacing:0.6px;text-transform:uppercase;">
                          VMS NOTIFIKASI
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:24px;">
              <!-- Status Badge (Outlook-safe table pill) -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td bgcolor="${badgeColor}" style="background-color:${badgeColor};padding:5px 12px;border-radius:4px;font-family:'Segoe UI',Arial,sans-serif;font-size:11px;font-weight:700;color:#ffffff;letter-spacing:0.6px;text-transform:uppercase;">
                    ${esc(badgeText)}
                  </td>
                </tr>
              </table>

              <h1 style="margin:14px 0 8px;font-family:'Segoe UI',Arial,sans-serif;font-size:20px;font-weight:700;line-height:1.3;color:#0f172a;">
                ${esc(title)}
              </h1>
              <p style="margin:0 0 18px;font-family:'Segoe UI',Arial,sans-serif;font-size:14px;line-height:1.6;color:#334155;">
                ${intro}
              </p>

              ${
                rows.length > 0
                  ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;border:1px solid #cbd5e1;">${tableRows}</table>`
                  : ''
              }

              ${qrBlock}
              ${ctaBlock}
              ${noteBlock}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td bgcolor="#f8fafc" style="background-color:#f8fafc;padding:16px 24px;border-top:1px solid #e2e8f0;text-align:center;">
              <div style="font-family:'Segoe UI',Arial,sans-serif;font-size:11.5px;color:#475569;line-height:1.5;">
                Pesan Otomatis &bull; <b>VMS System</b> &mdash; Semen Merah Putih, Plant Batam
              </div>
              <div style="font-family:'Segoe UI',Arial,sans-serif;font-size:11px;color:#94a3b8;margin-top:3px;line-height:1.4;">
                Mohon tidak membalas langsung email ini.
              </div>
            </td>
          </tr>
        </table>
        <!--[if mso]>
        </td></tr></table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function guestWalkInPassEmail({ name, company, visitNumber, department, purpose, guestNames, passUrl, qrBuffer, requiresInduction, inductionStatus, inductionValidUntil, workDescription }) {
  const subject = `[VMS] Pendaftaran Kunjungan Walk-In — ${visitNumber}`;
  const alreadyInducted = requiresInduction && inductionStatus === 'COMPLETED';
  const validStr = inductionValidUntil ? ` (berlaku s/d ${fmtDate(inductionValidUntil)})` : '';
  const inductionText = alreadyInducted
    ? ` STATUS K3: Safety Induction Anda sudah aktif${validStr}.`
    : requiresInduction
    ? ' PERHATIAN K3: Anda WAJIB mengikuti Safety Induction oleh Tim SHE terlebih dahulu. Selama belum di-induction, Anda DILARANG untuk mulai bekerja.'
    : '';
  const text = `Halo ${name}, pendaftaran kunjungan Anda (${visitNumber}) di Semen Merah Putih - Plant Batam telah berhasil. Departemen: ${department}. Keperluan: ${purpose || '-'}. Tunjukkan QR Code terlampir kepada petugas Security di POS 1.${inductionText}`;
  const inductionNoteHtml = alreadyInducted
    ? `<div style="margin-top:12px;padding:10px 12px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;color:#065f46;"><b>✅ SUDAH DI-INDUCTION K3:</b><br/>Safety Induction Anda untuk pekerjaan ini${workDescription ? ` (${esc(workDescription)})` : ''} masih aktif/berlaku${esc(validStr)}.</div>`
    : requiresInduction
    ? `<div style="margin-top:12px;padding:10px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;color:#991b1b;"><b>⛔ WAJIB SAFETY INDUCTION K3 (DILARANG MULAI BEKERJA):</b><br/>Kunjungan Anda mencakup <b>Pekerjaan Lapangan / Area Pabrik</b>${workDescription ? ` (${esc(workDescription)})` : ''}. Anda <b>WAJIB mengikuti Safety Induction oleh Tim SHE</b> terlebih dahulu. Selama belum di-induction, Anda <b>DILARANG</b> untuk memulai pekerjaan.</div>`
    : '';
  const html = renderLayout({
    badgeText: 'Pendaftaran Walk-In',
    badgeColor: '#059669',
    title: 'Pendaftaran Kunjungan Berhasil',
    intro: `Halo <b>${esc(name)}</b>, pendaftaran kedatangan Anda di kawasan pabrik <b>Semen Merah Putih - Plant Batam</b> telah tercatat.`,
    rows: [
      { label: 'No. Registrasi', value: visitNumber },
      { label: 'Nama Tamu', value: formatGuestHtml(guestNames, name), rawHtml: true },
      { label: 'Instansi', value: company || 'Pribadi / Perorangan' },
      { label: 'Departemen', value: department },
      { label: 'Keperluan', value: purpose || '-' },
      ...(alreadyInducted
        ? [{ label: 'Status K3', value: `Sudah di Induction${validStr}` }]
        : requiresInduction
        ? [{ label: 'Status K3', value: 'Wajib Safety Induction Tim SHE (Dilarang Bekerja Sebelum Induction)' }]
        : [])
    ],
    qrCid: qrBuffer ? 'qrcode' : null,
    ctaUrl: passUrl || null,
    ctaLabel: 'Buka Pass Kunjungan Digital',
    noteHtml:
      '<b>Panduan Pos Security:</b><br/>1. Tunjukkan QR Code di atas kepada petugas Security di POS 1.<br/>2. Petugas akan memindai QR Code dan menyerahkan Badge Tamu.<br/>3. Wajib mematuhi standar K3 selama berada di kawasan pabrik.' +
      inductionNoteHtml
  });
  const attachments = qrBuffer ? [{ filename: `QR-${visitNumber}.png`, content: qrBuffer, cid: 'qrcode' }] : [];
  return { subject, text, html, attachments };
}

export function guestPreRegisteredPassEmail({ name, company, visitNumber, department, picName, purpose, date, time, guestNames, passUrl, qrBuffer, requiresInduction, inductionStatus, inductionValidUntil, workDescription }) {
  const subject = `[VMS] Undangan Kunjungan Resmi — ${visitNumber}`;
  const alreadyInducted = requiresInduction && inductionStatus === 'COMPLETED';
  const validStr = inductionValidUntil ? ` (berlaku s/d ${fmtDate(inductionValidUntil)})` : '';
  const inductionText = alreadyInducted
    ? ` STATUS K3: Safety Induction Anda sudah aktif${validStr}.`
    : requiresInduction
    ? ' PERHATIAN K3: Anda WAJIB mengikuti Safety Induction oleh Tim SHE terlebih dahulu setelah tiba. Selama belum di-induction, Anda DILARANG untuk mulai bekerja.'
    : '';
  const text = `Halo ${name}, Anda dijadwalkan berkunjung ke Semen Merah Putih - Plant Batam pada ${fmtDate(date)} pukul ${time || '09:00'} WIB. No. Kunjungan: ${visitNumber}, Departemen: ${department}, PIC: ${picName || '-'}.${inductionText}`;
  const inductionNoteHtml = alreadyInducted
    ? `<div style="margin-top:12px;padding:10px 12px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;color:#065f46;"><b>✅ SUDAH DI-INDUCTION K3:</b><br/>Safety Induction Anda untuk pekerjaan ini${workDescription ? ` (${esc(workDescription)})` : ''} masih aktif/berlaku${esc(validStr)}.</div>`
    : requiresInduction
    ? `<div style="margin-top:12px;padding:10px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;color:#991b1b;"><b>⛔ WAJIB SAFETY INDUCTION K3 (DILARANG MULAI BEKERJA):</b><br/>Jadwal kunjungan Anda mencakup <b>Pekerjaan Lapangan / Area Pabrik</b>${workDescription ? ` (${esc(workDescription)})` : ''}. Anda <b>WAJIB mengikuti Safety Induction oleh Tim SHE</b> terlebih dahulu. Selama belum di-induction, Anda <b>DILARANG</b> untuk memulai pekerjaan.</div>`
    : '';
  const html = renderLayout({
    badgeText: 'Undangan Kunjungan',
    badgeColor: '#2563eb',
    title: 'Undangan Kunjungan Resmi',
    intro: `Halo <b>${esc(name)}</b>, Anda telah dijadwalkan berkunjung ke kawasan pabrik <b>Semen Merah Putih - Plant Batam</b>.`,
    rows: [
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu', value: formatGuestHtml(guestNames, name), rawHtml: true },
      { label: 'Hari, Tanggal', value: fmtDate(date) },
      { label: 'Waktu Rencana', value: `${time || '09:00'} WIB` },
      { label: 'Departemen', value: department },
      { label: 'PIC Dituju', value: picName || '-' },
      { label: 'Keperluan', value: purpose || '-' },
      { label: 'Instansi', value: company || 'Pribadi / Perorangan' },
      ...(alreadyInducted
        ? [{ label: 'Status K3', value: `Sudah di Induction${validStr}` }]
        : requiresInduction
        ? [{ label: 'Status K3', value: 'Wajib Safety Induction Tim SHE (Dilarang Bekerja Sebelum Induction)' }]
        : [])
    ],
    qrCid: qrBuffer ? 'qrcode' : null,
    ctaUrl: passUrl || null,
    ctaLabel: 'Buka Pass Kunjungan Digital',
    noteHtml:
      '<b>Petunjuk Kedatangan:</b><br/>1. Tunjukkan QR Code di atas kepada petugas Security saat tiba di gerbang pabrik.<br/>2. Harap hadir tepat waktu sesuai jadwal kunjungan.<br/>3. Gunakan pakaian rapi, sepatu tertutup, dan patuhi standar K3 pabrik.' +
      inductionNoteHtml
  });
  const attachments = qrBuffer ? [{ filename: `QR-${visitNumber}.png`, content: qrBuffer, cid: 'qrcode' }] : [];
  return { subject, text, html, attachments };
}

export function guestCheckOutPassEmail({ name, visitNumber, checkInAt, purpose, guestNames, badge, passUrl, qrBuffer, requiresInduction, inductionStatus, workDescription, entryGate }) {
  const needsInduction = requiresInduction && inductionStatus !== 'COMPLETED';
  const subject = needsInduction
    ? `[VMS] Check-In Berhasil (Wajib Induction SHE Sebelum Bekerja) — ${visitNumber}`
    : `[VMS] Check-In Berhasil & QR Check-Out — ${visitNumber}`;
  const inductionText = needsInduction
    ? ' PERHATIAN K3: Anda WAJIB mengikuti Safety Induction K3 oleh Tim SHE terlebih dahulu. Selama belum di-induction oleh Tim SHE, Anda DILARANG untuk mulai bekerja.'
    : '';
  const text = `Halo ${name}, kedatangan Anda (${visitNumber}) telah divalidasi masuk pada ${fmtTime(checkInAt)} WIB. Simpan QR Code terlampir untuk proses Check-Out saat meninggalkan kawasan pabrik.${inductionText}`;
  const inductionNoteHtml = needsInduction
    ? `<div style="margin-top:12px;padding:10px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;color:#991b1b;"><b>⛔ DILARANG MULAI BEKERJA SEBELUM SAFETY INDUCTION K3:</b><br/>Kunjungan Anda terdaftar untuk <b>Pekerjaan Lapangan / Area Pabrik</b>${workDescription ? ` (${esc(workDescription)})` : ''}. Anda <b>WAJIB menerima Safety Induction oleh Tim SHE</b> terlebih dahulu. Selama belum di-induction oleh Tim SHE, Anda <b>DILARANG</b> untuk memulai pekerjaan. Notifikasi izin mulai bekerja akan dikirim otomatis setelah Tim SHE menyelesaikan induction Anda.</div>`
    : '';
  const html = renderLayout({
    badgeText: needsInduction ? 'Check-In · Wajib Induction K3' : 'Check-In Berhasil',
    badgeColor: needsInduction ? '#d97706' : '#059669',
    title: 'Validasi Masuk (Check-In) Berhasil',
    intro: needsInduction
      ? `Halo <b>${esc(name)}</b>, kedatangan Anda telah divalidasi di Pos Security. Mohon segera mengikuti <b>Safety Induction K3 bersama Tim SHE</b> sebelum memulai pekerjaan.`
      : `Halo <b>${esc(name)}</b>, kedatangan Anda telah berhasil divalidasi oleh petugas Security. Selamat beraktivitas di kawasan pabrik Semen Merah Putih.`,
    rows: [
      { label: 'Status', value: 'Di Dalam Pabrik (Check-In)' },
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu', value: formatGuestHtml(guestNames, name, badge), rawHtml: true },
      { label: 'Waktu Masuk', value: `${fmtTime(checkInAt)} WIB` },
      { label: 'Gerbang Masuk', value: entryGate || 'POS 1' },
      { label: 'Keperluan', value: purpose || '-' },
      { label: 'Lokasi', value: 'Kawasan Pabrik Plant Batam' },
      ...(needsInduction ? [{ label: 'Status K3', value: 'Belum Induction — Dilarang Mulai Bekerja' }] : [])
    ],
    qrCid: qrBuffer ? 'qrcode' : null,
    ctaUrl: passUrl || null,
    ctaLabel: 'Buka QR Check-Out',
    noteHtml:
      '<b>Panduan Keluar (Check-Out):</b><br/>1. Simpan QR Code di atas dengan baik.<br/>2. QR Code ini <b>WAJIB</b> ditunjukkan kepada petugas Security saat keluar meninggalkan kawasan pabrik.<br/>3. Kembalikan Badge Tamu kepada petugas Security sebelum meninggalkan gerbang.' +
      inductionNoteHtml
  });
  const attachments = qrBuffer ? [{ filename: `QR-OUT-${visitNumber}.png`, content: qrBuffer, cid: 'qrcode' }] : [];
  return { subject, text, html, attachments };
}

export function guestCheckedOutEmail({ name, visitNumber, checkInAt, checkOutAt, purpose, guestNames, badge, entryGate }) {
  const dur = formatDuration(checkInAt, checkOutAt);
  const subject = `[VMS] Konfirmasi Check-Out Selesai — ${visitNumber}`;
  const text = `Halo ${name}, kunjungan Anda (${visitNumber}) di Semen Merah Putih - Plant Batam telah selesai. Masuk: ${fmtTime(checkInAt)} WIB, Keluar: ${fmtTime(checkOutAt)} WIB, Durasi: ${dur}. Terima kasih atas kunjungan Anda.`;
  const html = renderLayout({
    badgeText: 'Check-Out Selesai',
    badgeColor: '#dc2626',
    title: 'Kunjungan Anda Telah Selesai',
    intro: `Halo <b>${esc(name)}</b>, kunjungan Anda di <b>Semen Merah Putih - Plant Batam</b> telah resmi selesai.`,
    rows: [
      { label: 'Status', value: 'Telah Check-Out (Keluar)' },
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu', value: formatGuestHtml(guestNames, name, badge), rawHtml: true },
      { label: 'Keperluan', value: purpose || '-' },
      { label: 'Waktu Masuk', value: `${fmtTime(checkInAt)} WIB` },
      { label: 'Waktu Keluar', value: `${fmtTime(checkOutAt)} WIB` },
      { label: 'Total Durasi', value: dur }
    ],
    noteHtml: 'Terima kasih atas kunjungan Anda. Semoga urusan dan pertemuan Anda berjalan lancar. Utamakan selalu keselamatan dalam perjalanan.'
  });
  return { subject, text, html };
}

export function picGuestArrivedEmail({ picName, guestName, company, department, visitNumber, checkInAt, badge, purpose, guestNames, requiresInduction, inductionStatus, workDescription, entryGate }) {
  const needsInduction = requiresInduction && inductionStatus !== 'COMPLETED';
  const subject = needsInduction
    ? `[VMS] Tamu Pekerjaan Tiba (Wajib Induction SHE): ${guestName} (${visitNumber})`
    : `[VMS] Tamu Anda Telah Tiba: ${guestName} (${visitNumber})`;
  const inductionText = needsInduction
    ? ' PERHATIAN K3: Tamu ini bertujuan melakukan pekerjaan lapangan dan WAJIB mengikuti Safety Induction oleh Tim SHE terlebih dahulu. Tamu DILARANG mulai bekerja sebelum di-induction.'
    : '';
  const text = `Halo ${picName}, tamu Anda ${guestName} (${company || 'Pribadi'}) telah check-in pada ${fmtTime(checkInAt)} WIB. No. Kunjungan: ${visitNumber}, Keperluan: ${purpose || '-'}.${inductionText}`;
  const inductionNoteHtml = needsInduction
    ? `<div style="margin-top:12px;padding:10px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;color:#991b1b;"><b>⛔ PERHATIAN K3 — DILARANG MULAI BEKERJA SEBELUM INDUCTION:</b><br/>Tamu ini terdaftar untuk <b>Pekerjaan Lapangan / Area Pabrik</b>${workDescription ? ` (${esc(workDescription)})` : ''}. Tamu <b>WAJIB mengikuti Safety Induction oleh Tim SHE</b> terlebih dahulu dan <b>DILARANG mulai bekerja</b> sebelum mendapat konfirmasi induction selesai dari Tim SHE.</div>`
    : '';
  const html = renderLayout({
    badgeText: needsInduction ? 'Tamu Tiba · Wajib Induction K3' : 'Tamu Telah Tiba',
    badgeColor: needsInduction ? '#d97706' : '#059669',
    title: 'Notifikasi Kedatangan Tamu',
    intro: `Halo <b>${esc(picName)}</b>, tamu kunjungan Anda telah menyelesaikan validasi di Pos Security dan saat ini telah memasuki kawasan pabrik:`,
    rows: [
      { label: 'Status', value: 'Di Dalam Pabrik (Masuk)' },
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu', value: formatGuestHtml(guestNames, guestName, badge), rawHtml: true },
      { label: 'Instansi', value: company || 'Pribadi / Perorangan' },
      { label: 'Departemen', value: department },
      { label: 'PIC Dituju', value: picName },
      { label: 'Keperluan', value: purpose || '-' },
      { label: 'Waktu Masuk', value: `${fmtTime(checkInAt)} WIB` },
      { label: 'Gerbang Masuk', value: entryGate || 'POS 1' },
      ...(needsInduction ? [{ label: 'Status K3', value: 'Belum Induction — Belum Diizinkan Bekerja' }] : [])
    ],
    noteHtml:
      (needsInduction
        ? '<b>Tindakan Anda:</b> Mohon arahkan/dampingi tamu untuk menyelesaikan Safety Induction bersama Tim SHE sebelum pekerjaan dimulai.'
        : '<b>Tindakan Anda:</b> Mohon segera menemui atau berkoordinasi dengan tamu Anda di area lobi resepsionis.') +
      inductionNoteHtml
  });
  return { subject, text, html };
}

export function picGuestDepartedEmail({ picName, guestName, company, department, visitNumber, checkInAt, checkOutAt, purpose, guestNames, badge, entryGate }) {
  const dur = formatDuration(checkInAt, checkOutAt);
  const subject = `[VMS] Tamu Anda Telah Keluar: ${guestName} (${visitNumber})`;
  const text = `Halo ${picName}, tamu Anda ${guestName} (${company || 'Pribadi'}) telah check-out pada ${fmtTime(checkOutAt)} WIB (durasi ${dur}). No. Kunjungan: ${visitNumber}.`;
  const html = renderLayout({
    badgeText: 'Tamu Telah Keluar',
    badgeColor: '#dc2626',
    title: 'Notifikasi Tamu Keluar Pabrik',
    intro: `Halo <b>${esc(picName)}</b>, kunjungan tamu Anda telah selesai dan tamu telah resmi meninggalkan kawasan pabrik:`,
    rows: [
      { label: 'Status', value: 'Telah Keluar Pabrik' },
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu', value: formatGuestHtml(guestNames, guestName, badge), rawHtml: true },
      { label: 'Instansi', value: company || 'Pribadi / Perorangan' },
      { label: 'Departemen', value: department || '-' },
      { label: 'PIC Dituju', value: picName },
      { label: 'Keperluan', value: purpose || '-' },
      { label: 'Waktu Masuk', value: `${fmtTime(checkInAt)} WIB` },
      { label: 'Waktu Keluar', value: `${fmtTime(checkOutAt)} WIB` },
      { label: 'Total Durasi', value: dur }
    ],
    noteHtml: 'Seluruh riwayat kunjungan telah diarsipkan ke dalam sistem VMS.'
  });
  return { subject, text, html };
}

export function managementArrivalEmail({ guestName, company, department, picName, visitNumber, checkInAt, count, purpose, guestNames, badge, entryGate }) {
  const subject = `[VMS Monitoring] Tamu Masuk: ${guestName} — ${department} (${visitNumber})`;
  const text = `Monitoring VMS: Tamu ${guestName} (${company || 'Pribadi'}, ${count || 1} orang) telah masuk kawasan pabrik pada ${fmtTime(checkInAt)} WIB menuju ${department} (PIC: ${picName || '-'}).`;
  const html = renderLayout({
    badgeText: 'Monitoring Masuk',
    badgeColor: '#059669',
    title: 'Laporan Operasional: Tamu Masuk Pabrik',
    intro: 'Pemberitahuan operasional kedatangan tamu di kawasan pabrik Semen Merah Putih - Plant Batam:',
    rows: [
      { label: 'Status', value: 'Masuk Kawasan Pabrik' },
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu', value: formatGuestHtml(guestNames, guestName, badge), rawHtml: true },
      { label: 'Instansi', value: company || 'Pribadi / Perorangan' },
      { label: 'Jumlah Orang', value: `${count || 1} orang` },
      { label: 'Departemen', value: department },
      { label: 'PIC Dituju', value: picName || '-' },
      { label: 'Keperluan', value: purpose || '-' },
      { label: 'Waktu Masuk', value: `${fmtTime(checkInAt)} WIB` },
      { label: 'Lokasi Area', value: entryGate || 'POS 1' }
    ]
  });
  return { subject, text, html };
}

export function managementDepartureEmail({ guestName, company, department, picName, visitNumber, checkInAt, checkOutAt, count, purpose, guestNames, badge, entryGate }) {
  const dur = formatDuration(checkInAt, checkOutAt);
  const subject = `[VMS Monitoring] Tamu Keluar: ${guestName} — ${department} (${visitNumber})`;
  const text = `Monitoring VMS: Tamu ${guestName} (${company || 'Pribadi'}, ${count || 1} orang) telah check-out pada ${fmtTime(checkOutAt)} WIB (durasi ${dur}).`;
  const html = renderLayout({
    badgeText: 'Monitoring Keluar',
    badgeColor: '#dc2626',
    title: 'Laporan Operasional: Tamu Telah Keluar',
    intro: 'Pemberitahuan operasional tamu telah check-out dari kawasan pabrik Semen Merah Putih - Plant Batam:',
    rows: [
      { label: 'Status', value: 'Telah Check-Out (Keluar)' },
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu', value: formatGuestHtml(guestNames, guestName, badge), rawHtml: true },
      { label: 'Instansi', value: company || 'Pribadi / Perorangan' },
      { label: 'Jumlah Orang', value: `${count || 1} orang` },
      { label: 'Departemen', value: department },
      { label: 'PIC Dituju', value: picName || '-' },
      { label: 'Keperluan', value: purpose || '-' },
      { label: 'Waktu Masuk', value: `${fmtTime(checkInAt)} WIB` },
      { label: 'Waktu Keluar', value: `${fmtTime(checkOutAt)} WIB` },
      { label: 'Durasi Total', value: dur },
      { label: 'Lokasi Area', value: entryGate || 'POS 1' }
    ]
  });
  return { subject, text, html };
}

export function sheInductionAlertEmail({
  visitNumber,
  guestName,
  guestNames,
  company,
  department,
  picName,
  purpose,
  workDescription,
  checkInAt,
  badge,
  sheUrl,
  entryGate
}) {
  const subject = `[VMS K3 / SHE] Wajib Safety Induction: ${guestName} (${visitNumber})`;
  const text = `Notifikasi K3 Tim SHE: Tamu pekerjaan lapangan ${guestName} (${company || 'Pribadi'}) telah check-in pada ${fmtTime(checkInAt)} WIB dan memerlukan Safety Induction. Pekerjaan: ${workDescription || 'Pekerjaan Area Pabrik'}. Konfirmasi: ${sheUrl || ''}`;
  const html = renderLayout({
    badgeText: 'Wajib Safety Induction K3',
    badgeColor: '#d97706',
    title: 'Notifikasi K3: Tamu Memerlukan Safety Induction',
    intro: 'Pemberitahuan kepada <b>Tim SHE</b>: Tamu dengan tujuan <b>Pekerjaan Lapangan / Area Pabrik</b> telah tiba dan memerlukan Safety Induction K3 sebelum memasuki area kerja.',
    rows: [
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu', value: formatGuestHtml(guestNames, guestName, badge), rawHtml: true },
      { label: 'Instansi / Perusahaan', value: company || 'Pribadi / Perorangan' },
      { label: 'Departemen Tujuan', value: department || '-' },
      { label: 'PIC Dituju', value: picName || '-' },
      { label: 'Keperluan', value: purpose || '-' },
      { label: 'Rencana Pekerjaan', value: workDescription || 'Pekerjaan di Area Pabrik / Lapangan' },
      { label: 'Lokasi Masuk', value: entryGate || 'POS 1' },
      { label: 'Waktu Check-In', value: `${fmtTime(checkInAt)} WIB` },
      { label: 'Status K3', value: 'Wajib Safety Induction (Sistem SHE)' }
    ],
    ctaUrl: sheUrl || null,
    ctaLabel: 'Konfirmasi Safety Induction Selesai',
    noteHtml:
      '<b>Tindakan Tim SHE:</b><br/>1. Segera lakukan briefing / Safety Induction dan verifikasi kelengkapan APD tamu.<br/>2. Setelah selesai, klik tombol di atas untuk menandai status <b>Induction Selesai</b>.'
  });
  return { subject, text, html };
}

export function sheDepartureAlertEmail({
  visitNumber,
  guestName,
  guestNames,
  company,
  department,
  picName,
  purpose,
  workDescription,
  checkInAt,
  checkOutAt,
  badge,
  entryGate
}) {
  const dur = formatDuration(checkInAt, checkOutAt);
  const subject = `[VMS K3 / SHE] Tamu Pekerjaan Keluar Pabrik: ${guestName} (${visitNumber})`;
  const text = `Informasi K3 Tim SHE: Tamu pekerjaan lapangan ${guestName} (${company || 'Pribadi'}) telah check-out pada ${fmtTime(checkOutAt)} WIB (durasi ${dur}).`;
  const html = renderLayout({
    badgeText: 'K3 · Tamu Pekerjaan Keluar',
    badgeColor: '#dc2626',
    title: 'Tamu Pekerjaan Lapangan Telah Keluar Pabrik',
    intro: 'Pemberitahuan kepada <b>Tim SHE</b>: Tamu yang melakukan pekerjaan di area pabrik telah menyelesaikan kunjungan dan resmi keluar (check-out) melalui Pos Security.',
    rows: [
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu', value: formatGuestHtml(guestNames, guestName, badge), rawHtml: true },
      { label: 'Instansi / Perusahaan', value: company || 'Pribadi / Perorangan' },
      { label: 'Departemen Tujuan', value: department || '-' },
      { label: 'PIC Dituju', value: picName || '-' },
      { label: 'Keperluan', value: purpose || '-' },
      { label: 'Rencana Pekerjaan', value: workDescription || 'Pekerjaan di Area Pabrik / Lapangan' },
      { label: 'Waktu Masuk', value: `${fmtTime(checkInAt)} WIB` },
      { label: 'Waktu Keluar', value: `${fmtTime(checkOutAt)} WIB` },
      { label: 'Total Durasi', value: dur }
    ],
    noteHtml: 'Data headcount lapangan telah diperbarui secara otomatis di sistem VMS.'
  });
  return { subject, text, html };
}

export function guestInductionCompletedEmail({
  name,
  visitNumber,
  company,
  department,
  picName,
  workDescription,
  inductionAt,
  sheOfficerName,
  inductionNotes,
  guestNames,
  badge
}) {
  const subject = `[VMS K3 / SHE] Safety Induction Selesai — Diizinkan Mulai Bekerja (${visitNumber})`;
  const text = `Halo ${name}, Anda telah menyelesaikan Safety Induction K3 oleh Tim SHE (${sheOfficerName || 'Tim SHE'}) pada ${fmtDate(inductionAt)}, ${fmtTime(inductionAt)} WIB. Anda SUDAH DIIZINKAN untuk mulai melakukan pekerjaan (${workDescription || 'Pekerjaan Area Pabrik'}).`;
  const html = renderLayout({
    badgeText: 'Induction Selesai · Diizinkan Bekerja',
    badgeColor: '#059669',
    title: 'Safety Induction K3 Selesai — Anda Diizinkan Mulai Bekerja',
    intro: `Halo <b>${esc(name)}</b>, Anda telah menyelesaikan <b>Safety Induction K3</b> oleh Tim SHE <b>Semen Merah Putih - Plant Batam</b>. Dengan ini Anda <b>SUDAH DIIZINKAN untuk mulai melakukan pekerjaan</b> di area lapangan/pabrik.`,
    rows: [
      { label: 'Status K3', value: 'Sudah di-Induction (Diizinkan Mulai Bekerja)' },
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu / Pekerja', value: formatGuestHtml(guestNames, name, badge), rawHtml: true },
      { label: 'Instansi / Perusahaan', value: company || 'Pribadi / Perorangan' },
      { label: 'Departemen Tujuan', value: department || '-' },
      { label: 'PIC / Penanggung Jawab', value: picName || '-' },
      { label: 'Rencana Pekerjaan', value: workDescription || 'Pekerjaan di Area Pabrik / Lapangan' },
      { label: 'Petugas Induction (Tim SHE)', value: sheOfficerName || 'Tim SHE' },
      { label: 'Waktu Selesai Induction', value: `${fmtDate(inductionAt)}, ${fmtTime(inductionAt)} WIB` },
      ...(inductionNotes ? [{ label: 'Catatan Tim SHE', value: inductionNotes }] : [])
    ],
    noteHtml:
      '<b>Pengingat Keselamatan Kerja (K3):</b> Selalu gunakan APD lengkap sesuai standar, patuhi seluruh rambu keselamatan, dan utamakan keselamatan kerja selama berada di area pabrik.'
  });
  return { subject, text, html };
}

export function picInductionCompletedEmail({
  picName,
  guestName,
  visitNumber,
  company,
  department,
  workDescription,
  inductionAt,
  sheOfficerName,
  inductionNotes,
  guestNames,
  badge
}) {
  const subject = `[VMS K3 / SHE] Tamu Sudah di-Induction & Boleh Bekerja: ${guestName} (${visitNumber})`;
  const text = `Halo ${picName || 'PIC'}, tamu/pekerja Anda ${guestName} (${company || 'Pribadi'}) telah menyelesaikan Safety Induction K3 oleh Tim SHE (${sheOfficerName || 'Tim SHE'}) pada ${fmtDate(inductionAt)}, ${fmtTime(inductionAt)} WIB dan SUDAH DIIZINKAN untuk mulai melakukan pekerjaan.`;
  const html = renderLayout({
    badgeText: 'Induction Selesai · Diizinkan Bekerja',
    badgeColor: '#059669',
    title: 'Tamu Sudah di-Induction K3 & Diizinkan Mulai Bekerja',
    intro: `Halo <b>${esc(picName || 'PIC')}</b>, tamu / pekerja di bawah tanggung jawab Anda telah menyelesaikan <b>Safety Induction K3</b> oleh Tim SHE dan <b>SUDAH DIIZINKAN untuk mulai melakukan pekerjaan</b> di area lapangan/pabrik:`,
    rows: [
      { label: 'Status K3', value: 'Sudah di-Induction (Diizinkan Mulai Bekerja)' },
      { label: 'No. Kunjungan', value: visitNumber },
      { label: 'Nama Tamu / Pekerja', value: formatGuestHtml(guestNames, guestName, badge), rawHtml: true },
      { label: 'Instansi / Perusahaan', value: company || 'Pribadi / Perorangan' },
      { label: 'Departemen', value: department || '-' },
      { label: 'PIC / Penanggung Jawab', value: picName || '-' },
      { label: 'Rencana Pekerjaan', value: workDescription || 'Pekerjaan di Area Pabrik / Lapangan' },
      { label: 'Petugas Induction (Tim SHE)', value: sheOfficerName || 'Tim SHE' },
      { label: 'Waktu Selesai Induction', value: `${fmtDate(inductionAt)}, ${fmtTime(inductionAt)} WIB` },
      ...(inductionNotes ? [{ label: 'Catatan Tim SHE', value: inductionNotes }] : [])
    ],
    noteHtml:
      '<b>Informasi:</b> Pekerjaan sudah dapat dimulai dengan tetap mematuhi standar K3 dan penggunaan APD lengkap di area kerja.'
  });
  return { subject, text, html };
}

export function passwordResetOtpEmail({ name, otp }) {
  const subject = `[VMS] Kode Keamanan (OTP) Reset Kata Sandi: ${otp}`;
  const text = `Halo ${name}, kode OTP untuk reset kata sandi akun VMS Anda adalah: ${otp}. Kode berlaku selama 15 menit. Jangan bagikan kode ini kepada siapapun.`;
  const html = renderLayout({
    badgeText: 'Keamanan Akun · OTP',
    badgeColor: '#b91c1c',
    title: 'Kode Verifikasi Reset Kata Sandi',
    intro: `Halo <b>${esc(name)}</b>, kami menerima permintaan untuk mengatur ulang kata sandi akun Visitor Management System (VMS) Anda.`,
    rows: [
      {
        label: 'Kode Verifikasi (OTP)',
        value: `<span style="font-family:monospace;font-size:24px;letter-spacing:6px;color:#b91c1c;font-weight:800;">${esc(otp)}</span>`,
        rawHtml: true
      },
      { label: 'Masa Berlaku', value: '15 Menit' }
    ],
    noteHtml:
      '<b>Peringatan Keamanan:</b> Jangan membagikan kode OTP ini kepada siapapun, termasuk pihak Security atau IT Support. Jika Anda tidak merasa melakukan permintaan ini, abaikan email ini.'
  });
  return { subject, text, html };
}

export function passwordResetSuccessEmail({ name, timeStr }) {
  const subject = '[VMS] Kata Sandi Akun Anda Berhasil Diperbarui';
  const text = `Halo ${name}, kata sandi akun VMS Anda telah berhasil diperbarui pada ${timeStr} WIB. Jika Anda tidak melakukan perubahan ini, segera hubungi Administrator Sistem.`;
  const html = renderLayout({
    badgeText: 'Keamanan Akun',
    badgeColor: '#059669',
    title: 'Kata Sandi Berhasil Diperbarui',
    intro: `Halo <b>${esc(name)}</b>, kata sandi akun Visitor Management System (VMS) Anda telah berhasil diperbarui.`,
    rows: [
      { label: 'Nama Akun', value: name },
      { label: 'Waktu Perubahan', value: `${timeStr} WIB` },
      { label: 'Sistem', value: 'VMS Plant Batam' }
    ],
    noteHtml: 'Jika Anda <b>TIDAK</b> merasa melakukan perubahan ini, segera hubungi Administrator Sistem atau Departemen IT untuk mengamankan akun Anda.'
  });
  return { subject, text, html };
}

export function testEmailTemplate({ message }) {
  const nowStr = new Date().toLocaleString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  });
  const bodyMsg =
    message ||
    'Email ini merupakan verifikasi bahwa layanan notifikasi Email (SMTP) pada Visitor Management System telah aktif dan siap mengirimkan notifikasi otomatis.';
  const subject = '[VMS] Uji Coba Koneksi Notifikasi Email Berhasil';
  const text = `${bodyMsg}\n\nWaktu pengujian: ${nowStr} WIB\nVMS System — Semen Merah Putih, Plant Batam`;
  const html = renderLayout({
    badgeText: 'Uji Coba Koneksi',
    badgeColor: '#059669',
    title: 'Notifikasi Email Aktif & Terhubung',
    intro: esc(bodyMsg),
    rows: [
      { label: 'Status Layanan', value: 'Aktif (SMTP Terhubung)' },
      { label: 'Pengirim', value: process.env.SMTP_FROM_NAME || 'VMS System' },
      { label: 'Waktu Pengujian', value: `${nowStr} WIB` }
    ]
  });
  return { subject, text, html };
}

export function blastInfoEmailTemplate({ subject, bodyText, appUrl, accountRows = [] }) {
  const formattedBody = esc(bodyText || '').replace(/\n/g, '<br />');
  const html = renderLayout({
    badgeText: 'Informasi Sistem & Akun VMS',
    badgeColor: '#b91c1c',
    title: subject || 'Informasi Penggunaan Visitor Management System (VMS)',
    intro: `<div style="line-height:1.65;color:#1e293b;">${formattedBody}</div>`,
    rows: accountRows,
    ctaUrl: appUrl || process.env.PUBLIC_APP_URL || null,
    ctaLabel: 'Buka Aplikasi VMS',
    noteHtml:
      '<b>Catatan Keamanan:</b> Simpan informasi akun Anda dengan aman dan segera ubah kata sandi Anda melalui menu <b>Profil</b> setelah berhasil masuk ke sistem.'
  });
  return {
    subject: subject || '[VMS] Informasi Akun & Panduan Penggunaan Sistem',
    text: bodyText || '',
    html
  };
}
