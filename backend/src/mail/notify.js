import prisma from '../db.js';
import { sendMail, normalizeEmail, getMailConfig } from './client.js';

/**
 * Antrian pengiriman Email asinkron (in-process, non-blocking).
 * Setiap pengiriman dicatat ke notification_logs dengan channel = 'EMAIL'.
 */
const queue = [];
let running = false;

const MAX_ATTEMPTS = 3;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function drain() {
  if (running) return;
  running = true;

  while (queue.length > 0) {
    const job = queue.shift();
    const cfg = getMailConfig();

    if (!cfg.enabled || !cfg.configured) {
      try {
        await prisma.notificationLog.create({
          data: {
            visitId: job.visitId || null,
            channel: 'EMAIL',
            recipient: job.recipient,
            type: job.type,
            message: job.logMessage || `[${job.subject}] ${job.text || ''}`.trim(),
            status: 'FAILED',
            error: !cfg.enabled
              ? 'Notifikasi email dinonaktifkan (SMTP_ENABLED=false)'
              : 'Konfigurasi SMTP belum lengkap (SMTP_USER / SMTP_PASS kosong)',
            attempts: 1
          }
        });
      } catch (e) {
        console.error('[MailNotify] Gagal menulis log notifikasi email:', e.message);
      }
      continue;
    }

    let attempt = 0;
    let lastError = null;
    let sent = false;

    while (attempt < MAX_ATTEMPTS && !sent) {
      attempt += 1;
      try {
        await sendMail({
          to: job.recipient,
          subject: job.subject,
          text: job.text,
          html: job.html,
          attachments: job.attachments || []
        });
        sent = true;
      } catch (err) {
        lastError = err.message || String(err);
        if (attempt < MAX_ATTEMPTS) await sleep(1500 * attempt);
      }
    }

    try {
      await prisma.notificationLog.create({
        data: {
          visitId: job.visitId || null,
          channel: 'EMAIL',
          recipient: job.recipient,
          type: job.type,
          message: job.logMessage || `[${job.subject}] ${job.text || ''}`.trim(),
          status: sent ? 'SENT' : 'FAILED',
          error: sent ? null : lastError,
          attempts: attempt
        }
      });
    } catch (e) {
      console.error('[MailNotify] Gagal menulis log notifikasi email:', e.message);
    }

    if (!sent) {
      console.warn(`[MailNotify] GAGAL kirim email ${job.type} ke ${job.recipient}: ${lastError}`);
    }

    if (queue.length > 0) {
      await sleep(300);
    }
  }

  running = false;
}

/**
 * Kirim notifikasi email secara asinkron (tidak memblokir response HTTP).
 */
export function notifyEmail({ visitId, recipient, type, subject, text, html, attachments = [], logMessage = null }) {
  const email = normalizeEmail(recipient);
  if (!email) {
    return false;
  }

  const cfg = getMailConfig();
  if (!cfg.enabled) {
    return false;
  }

  queue.push({
    visitId: visitId || null,
    recipient: email,
    type,
    subject: subject || 'Notifikasi VMS System',
    text: text || '',
    html: html || '',
    attachments,
    logMessage
  });
  drain().catch((e) => console.error('[MailNotify] Queue error:', e.message));
  return true;
}
