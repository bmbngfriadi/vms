import express from 'express';
import prisma from '../db.js';
import { authenticate, allow } from '../middleware/auth.js';
import { wa, restartWhatsApp, resetWhatsApp, logoutWhatsApp, reconnectIfNeeded, sendText } from '../wa/client.js';
import { notify } from '../wa/notify.js';
import { notifyEmail } from '../mail/notify.js';
import { normalizeEmail } from '../mail/client.js';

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
  const where = channel && ['WHATSAPP', 'EMAIL'].includes(channel) ? { channel } : {};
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

export default router;
