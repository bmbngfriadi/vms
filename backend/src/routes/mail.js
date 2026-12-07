import express from 'express';
import prisma from '../db.js';
import { authenticate, allow } from '../middleware/auth.js';
import { getMailStatus, verifyEmailConnection, sendMail, normalizeEmail } from '../mail/client.js';
import { testEmailTemplate } from '../mail/templates.js';

const router = express.Router();

router.get('/status', authenticate, (_req, res) => {
  res.json(getMailStatus());
});

router.post('/verify', authenticate, allow(['ADMIN']), async (_req, res) => {
  const result = await verifyEmailConnection();
  res.status(result.ok ? 200 : 400).json(result);
});

router.post('/test', authenticate, allow(['ADMIN']), async (req, res) => {
  try {
    const { email, message } = req.body || {};
    const target = normalizeEmail(email);
    if (!target) {
      return res.status(400).json({ error: 'Alamat email tujuan tidak valid' });
    }

    const tpl = testEmailTemplate({ message });
    await sendMail({
      to: target,
      subject: tpl.subject,
      text: tpl.text,
      html: tpl.html
    });

    await prisma.notificationLog.create({
      data: {
        channel: 'EMAIL',
        recipient: target,
        type: 'TEST_EMAIL',
        message: `[${tpl.subject}] ${tpl.text}`,
        status: 'SENT',
        attempts: 1
      }
    }).catch(() => {});

    res.json({ ok: true, message: `Email uji coba berhasil dikirim ke ${target}` });
  } catch (err) {
    const target = normalizeEmail(req.body?.email) || String(req.body?.email || '-');
    await prisma.notificationLog.create({
      data: {
        channel: 'EMAIL',
        recipient: target,
        type: 'TEST_EMAIL',
        message: req.body?.message || 'Tes koneksi email',
        status: 'FAILED',
        error: err.message || String(err),
        attempts: 1
      }
    }).catch(() => {});

    res.status(400).json({ error: err.message || 'Gagal mengirim email uji coba' });
  }
});

export default router;
