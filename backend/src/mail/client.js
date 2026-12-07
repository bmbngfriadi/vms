import nodemailer from 'nodemailer';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw) {
  if (!raw) return null;
  const email = String(raw).trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) return null;
  return email;
}

export const mailState = {
  status: 'IDLE', // IDLE | CONNECTED | DISCONNECTED | DISABLED
  lastError: null,
  lastVerifiedAt: null
};

let transporter = null;

export function getMailConfig() {
  const enabled = String(process.env.SMTP_ENABLED ?? 'true').toLowerCase() !== 'false';
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = parseInt(process.env.SMTP_PORT || '587', 10) || 587;
  const secure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const fromName = (process.env.SMTP_FROM_NAME || 'VMS System').trim();

  return {
    enabled,
    configured: Boolean(user && pass),
    host,
    port,
    secure,
    user,
    pass,
    fromName,
    from: user ? `"${fromName.replace(/"/g, '')}" <${user}>` : ''
  };
}

function getTransporter() {
  const cfg = getMailConfig();
  if (!cfg.enabled || !cfg.configured) return null;

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass
      },
      pool: true,
      maxConnections: 3,
      maxMessages: 100,
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000
    });
  }
  return transporter;
}

export function resetMailTransporter() {
  if (transporter) {
    try {
      transporter.close();
    } catch {
      // ignore
    }
    transporter = null;
  }
}

export async function verifyEmailConnection() {
  const cfg = getMailConfig();
  if (!cfg.enabled) {
    mailState.status = 'DISABLED';
    mailState.lastError = 'Notifikasi email dinonaktifkan (SMTP_ENABLED=false)';
    return { ok: false, ...getMailStatus() };
  }
  if (!cfg.configured) {
    mailState.status = 'DISCONNECTED';
    mailState.lastError = 'Konfigurasi SMTP_USER atau SMTP_PASS belum diisi di .env';
    return { ok: false, ...getMailStatus() };
  }

  try {
    resetMailTransporter();
    const tx = getTransporter();
    await tx.verify();
    mailState.status = 'CONNECTED';
    mailState.lastError = null;
    mailState.lastVerifiedAt = new Date().toISOString();
    console.log(`[Mail] SMTP terhubung: ${cfg.fromName} <${cfg.user}> via ${cfg.host}:${cfg.port}`);
    return { ok: true, ...getMailStatus() };
  } catch (err) {
    mailState.status = 'DISCONNECTED';
    mailState.lastError = err.message || String(err);
    console.error('[Mail] Gagal verifikasi SMTP:', mailState.lastError);
    return { ok: false, ...getMailStatus() };
  }
}

export function getMailStatus() {
  const cfg = getMailConfig();
  return {
    enabled: cfg.enabled,
    configured: cfg.configured,
    connected: mailState.status === 'CONNECTED',
    status: cfg.enabled ? (cfg.configured ? mailState.status : 'DISCONNECTED') : 'DISABLED',
    host: cfg.host,
    port: cfg.port,
    user: cfg.user || null,
    fromName: cfg.fromName,
    lastError: mailState.lastError,
    lastVerifiedAt: mailState.lastVerifiedAt
  };
}

export async function sendMail({ to, subject, text, html, attachments = [] }) {
  const cfg = getMailConfig();
  if (!cfg.enabled) {
    throw new Error('Notifikasi email sedang dinonaktifkan');
  }
  if (!cfg.configured) {
    throw new Error('Konfigurasi SMTP belum lengkap (SMTP_USER / SMTP_PASS kosong)');
  }

  const recipient = normalizeEmail(to);
  if (!recipient) {
    throw new Error(`Alamat email tidak valid: ${to}`);
  }

  const tx = getTransporter();
  const info = await tx.sendMail({
    from: cfg.from,
    to: recipient,
    subject,
    text,
    html,
    attachments
  });

  mailState.status = 'CONNECTED';
  mailState.lastError = null;
  mailState.lastVerifiedAt = new Date().toISOString();
  return info;
}
