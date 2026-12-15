import express from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../db.js';
import { authenticate, allow } from '../middleware/auth.js';
import { wa, restartWhatsApp, resetWhatsApp, logoutWhatsApp, reconnectIfNeeded, sendText } from '../wa/client.js';
import { notify } from '../wa/notify.js';
import { notifyEmail } from '../mail/notify.js';
import { normalizeEmail } from '../mail/client.js';
import { blastInfoEmailTemplate } from '../mail/templates.js';

const router = express.Router();

router.get('/status', authenticate, (_req, res) => {
  res.json({
    status: wa.status,
    connected: wa.status === 'CONNECTED',
    phone: wa.phone,
    qrDataUrl: wa.qrDataUrl,
    lastError: wa.lastError
  });
});

router.post('/reconnect', authenticate, allow(['ADMIN']), async (_req, res) => {
  try {
    // Aman dipanggil berulang: menyambung bila belum terhubung atau belum ada QR
    const started = await reconnectIfNeeded();
    res.json({ ok: true, status: wa.status, started });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Gagal memuat ulang koneksi WhatsApp' });
  }
});

router.post('/restart', authenticate, allow(['ADMIN']), async (_req, res) => {
  try {
    // Paksa tutup sesi lalu sambung ulang (untuk kondisi macet)
    await restartWhatsApp();
    res.json({ ok: true, status: wa.status });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Gagal me-restart gateway WhatsApp' });
  }
});

router.post('/reset', authenticate, allow(['ADMIN']), async (_req, res) => {
  try {
    // Hapus kredensial sesi lama lalu sambung ulang untuk generate QR baru
    await resetWhatsApp();
    res.json({ ok: true, status: wa.status });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Gagal mereset sesi WhatsApp' });
  }
});

router.post('/logout', authenticate, allow(['ADMIN']), async (_req, res) => {
  try {
    await logoutWhatsApp();
    res.json({ ok: true, status: wa.status });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Gagal memutuskan sesi WhatsApp' });
  }
});

router.post('/test', authenticate, allow(['ADMIN']), async (req, res) => {
  try {
    const { phone, message } = req.body || {};
    if (!phone) return res.status(400).json({ error: 'Nomor tujuan wajib diisi' });
    await sendText(phone, message || 'Tes koneksi WhatsApp dari Visitor Management System.');
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/logs', authenticate, allow(['ADMIN', 'MANAGEMENT']), async (req, res) => {
  const take = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
  const channel = req.query.channel ? String(req.query.channel).toUpperCase() : null;
  const where = {
    ...(channel && ['WHATSAPP', 'EMAIL'].includes(channel) ? { channel } : {}),
    ...(req.user.role !== 'ADMIN' ? { type: { not: 'PASSWORD_RESET' } } : {})
  };
  const logs = await prisma.notificationLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take
  });
  res.json(logs);
});

router.post('/logs/:id/resend', authenticate, allow(['ADMIN']), async (req, res) => {
  const log = await prisma.notificationLog.findUnique({ where: { id: req.params.id } });
  if (!log) return res.status(404).json({ error: 'Log tidak ditemukan' });
  if (log.channel === 'EMAIL') {
    notifyEmail({
      visitId: log.visitId,
      recipient: log.recipient,
      type: log.type,
      subject: `[VMS] Pengiriman Ulang Notifikasi (${log.type})`,
      text: log.message
    });
  } else {
    notify({ visitId: log.visitId, recipient: log.recipient, type: log.type, message: log.message });
  }
  res.json({ ok: true });
});

// ------------------------------------------------------------
// Penerima notifikasi Management
// ------------------------------------------------------------

router.get('/recipients', authenticate, async (_req, res) => {
  const rows = await prisma.managementRecipient.findMany({ orderBy: { createdAt: 'asc' } });
  res.json(rows);
});

router.post('/recipients', authenticate, allow(['ADMIN']), async (req, res) => {
  try {
    const { name, phone, email, title } = req.body || {};
    const cleanPhone = phone ? String(phone).replace(/\D/g, '') : '';
    const cleanEmail = email ? normalizeEmail(email) : null;
    if (email && !cleanEmail) {
      return res.status(400).json({ error: 'Format alamat email tidak valid' });
    }
    if (!name || (!cleanPhone && !cleanEmail)) {
      return res.status(400).json({ error: 'Nama serta minimal nomor WhatsApp atau alamat email wajib diisi' });
    }
    const row = await prisma.managementRecipient.create({
      data: {
        name: name.trim(),
        phone: cleanPhone || null,
        email: cleanEmail,
        title: title ? String(title).trim() : null
      }
    });
    res.status(201).json(row);
  } catch {
    res.status(500).json({ error: 'Gagal menambah penerima' });
  }
});

router.put('/recipients/:id', authenticate, allow(['ADMIN']), async (req, res) => {
  try {
    const { name, phone, email, title, isActive } = req.body || {};
    let emailPatch = {};
    if (email !== undefined) {
      const cleanEmail = email ? normalizeEmail(email) : null;
      if (email && !cleanEmail) {
        return res.status(400).json({ error: 'Format alamat email tidak valid' });
      }
      emailPatch = { email: cleanEmail };
    }
    const row = await prisma.managementRecipient.update({
      where: { id: req.params.id },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(phone !== undefined ? { phone: phone ? String(phone).replace(/\D/g, '') : null } : {}),
        ...emailPatch,
        ...(title !== undefined ? { title: title ? String(title).trim() : null } : {}),
        ...(typeof isActive === 'boolean' ? { isActive } : {})
      }
    });
    res.json(row);
  } catch {
    res.status(500).json({ error: 'Gagal memperbarui penerima' });
  }
});

router.delete('/recipients/:id', authenticate, allow(['ADMIN']), async (req, res) => {
  try {
    await prisma.managementRecipient.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal menghapus penerima' });
  }
});

// ------------------------------------------------------------
// Blasting WhatsApp & Email ke PIC / User Master Data
// ------------------------------------------------------------

function renderBlastTemplate(template, vars) {
  if (!template) return '';
  return String(template).replace(/\{\{\s*(nama|username|email|phone|password|departemen|role|app_url)\s*\}\}/gi, (_, key) => {
    const k = key.toLowerCase();
    return vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : '-';
  });
}

router.get('/blast/config', authenticate, allow(['ADMIN']), (_req, res) => {
  res.json({
    appUrl: process.env.PUBLIC_APP_URL || ''
  });
});

router.post('/blast', authenticate, allow(['ADMIN']), async (req, res) => {
  try {
    const {
      channels = {},
      emailSubject = '',
      waMessage = '',
      emailMessage = '',
      applyPasswordReset = false,
      recipients = []
    } = req.body || {};

    const sendWa = Boolean(channels.whatsapp);
    const sendEmail = Boolean(channels.email);

    if (!sendWa && !sendEmail) {
      return res.status(400).json({ error: 'Pilih minimal satu kanal pengiriman (WhatsApp atau Email).' });
    }
    if (!Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({ error: 'Pilih minimal satu PIC / User tujuan.' });
    }
    if (sendWa && !String(waMessage).trim()) {
      return res.status(400).json({ error: 'Isi pesan WhatsApp wajib diisi.' });
    }
    if (sendEmail && (!String(emailSubject).trim() || !String(emailMessage).trim())) {
      return res.status(400).json({ error: 'Subjek dan isi pesan Email wajib diisi.' });
    }

    const userIds = [...new Set(recipients.map((r) => r?.userId).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      include: { department: { select: { name: true, code: true } } }
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    const appUrl = process.env.PUBLIC_APP_URL || 'http://localhost';
    let waQueued = 0;
    let emailQueued = 0;
    let skippedWa = 0;
    let skippedEmail = 0;
    let passwordUpdated = 0;

    for (const item of recipients) {
      const user = userMap.get(item?.userId);
      if (!user) continue;

      const rawPassword = item?.password ? String(item.password).trim() : '';
      if (applyPasswordReset && rawPassword.length >= 6) {
        const hashed = await bcrypt.hash(rawPassword, 10);
        await prisma.user.update({
          where: { id: user.id },
          data: { password: hashed }
        });
        passwordUpdated += 1;
      }

      const passwordDisplay = rawPassword || 'Gunakan password Anda saat ini (atau gunakan fitur Lupa Password di halaman login)';
      const vars = {
        nama: user.name || '-',
        username: user.username || '-',
        email: user.email || '-',
        phone: user.phone || '-',
        password: passwordDisplay,
        departemen: user.department?.name || '-',
        role: user.role || 'PIC',
        app_url: appUrl
      };

      if (sendWa) {
        if (user.phone) {
          const msg = renderBlastTemplate(waMessage, vars);
          const ok = notify({
            visitId: null,
            recipient: user.phone,
            type: 'BLAST_PIC_INFO',
            message: msg
          });
          if (ok) waQueued += 1;
          else skippedWa += 1;
        } else {
          skippedWa += 1;
        }
      }

      if (sendEmail) {
        const cleanEmail = user.email ? normalizeEmail(user.email) : null;
        if (cleanEmail) {
          const renderedSubject = renderBlastTemplate(emailSubject, vars);
          const renderedBody = renderBlastTemplate(emailMessage, vars);
          const tpl = blastInfoEmailTemplate({
            subject: renderedSubject,
            bodyText: renderedBody,
            appUrl,
            accountRows: [
              { label: 'Nama Lengkap', value: vars.nama },
              { label: 'Username', value: vars.username },
              { label: 'Email', value: vars.email },
              { label: 'No. HP / WhatsApp', value: vars.phone },
              { label: 'Password', value: passwordDisplay },
              { label: 'Role / Departemen', value: `${vars.role} — ${vars.departemen}` }
            ]
          });
          const ok = notifyEmail({
            visitId: null,
            recipient: cleanEmail,
            type: 'BLAST_PIC_INFO',
            subject: tpl.subject,
            text: tpl.text,
            html: tpl.html
          });
          if (ok) emailQueued += 1;
          else skippedEmail += 1;
        } else {
          skippedEmail += 1;
        }
      }
    }

    res.json({
      ok: true,
      totalUsers: userMap.size,
      waQueued,
      emailQueued,
      skippedWa,
      skippedEmail,
      passwordUpdated
    });
  } catch (err) {
    console.error('[WA Blast] Error:', err);
    res.status(500).json({ error: err.message || 'Gagal memproses blasting notifikasi' });
  }
});

export default router;
