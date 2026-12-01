import fs from 'node:fs';
import path from 'node:path';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestWaWebVersion,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  proto
} from '@whiskeysockets/baileys';
import NodeCache from '@cacheable/node-cache';
import QRCode from 'qrcode';
import pino from 'pino';
import prisma from '../db.js';

const AUTH_PATH = process.env.WA_AUTH_PATH || './wa_auth';
const logger = pino({ level: 'silent' });

export const wa = {
  sock: null,
  status: 'DISCONNECTED', // DISCONNECTED | CONNECTING | QR | CONNECTED
  qrDataUrl: null,
  qrRaw: null,
  phone: null,
  lastError: null
};

/**
 * Cache retry counters untuk menangani negosiasi enkripsi Signal (E2EE) WhatsApp.
 * Wajib ada untuk mencegah masalah "Waiting for this message. This may take a while."
 */
const msgRetryCounterCache = new NodeCache({
  stdTTL: 3600, // 1 jam
  useClones: false
});

/**
 * Cache penyimpanan pesan (outgoing & incoming) untuk melayani permintaan retry (getMessage).
 * Ketika penerima belum memiliki session key yang sinkron, WhatsApp meminta pengirim mengirimkan ulang
 * payload pesan asli. getMessage mengembalikan proto.IMessage dari cache ini.
 */
const messageStore = new NodeCache({
  stdTTL: 24 * 3600, // 24 jam
  maxKeys: 5000,
  useClones: false
});

export function recordMessage(msg) {
  if (!msg) return;
  const id = msg.key?.id || msg.id;
  const payload = msg.message || msg;
  if (id && payload) {
    messageStore.set(id, payload);
    if (msg.key?.remoteJid) {
      messageStore.set(`${msg.key.remoteJid}:${id}`, payload);
    }
  }
}

/**
 * Hanya boleh ada SATU socket aktif. Setiap socket diberi nomor generasi;
 * event dari socket lama diabaikan agar tidak memicu koneksi ganda
 * (penyebab error 440 "Stream Errored (conflict)").
 */
let generation = 0;
let openingGen = 0;
let reconnectTimer = null;
let reconnectAttempt = 0;
let controlChain = Promise.resolve();

const RECONNECT_BASE_MS = 3000;
const RECONNECT_MAX_MS = 60000;

function runExclusive(fn) {
  const next = controlChain.then(fn, fn);
  controlChain = next.catch(() => {});
  return next;
}

/** Hapus isi folder kredensial WA tanpa menghapus mountpoint volume Docker. */
function clearAuthState() {
  try {
    fs.mkdirSync(AUTH_PATH, { recursive: true });
    for (const entry of fs.readdirSync(AUTH_PATH)) {
      fs.rmSync(path.join(AUTH_PATH, entry), { recursive: true, force: true });
    }
  } catch (e) {
    console.warn('[WA] Gagal membersihkan direktori auth:', e.message);
  }
  msgRetryCounterCache.flushAll();
  messageStore.flushAll();
}

/** Ambil versi WA Web terbaru agar tidak ditolak dengan error 405 Connection Failure. */
async function resolveWaVersion() {
  try {
    const waWeb = await fetchLatestWaWebVersion({ timeout: 8000 });
    if (waWeb?.isLatest && Array.isArray(waWeb.version) && waWeb.version.length === 3) {
      return waWeb.version;
    }
  } catch {
    /* fallback */
  }
  try {
    const baileys = await fetchLatestBaileysVersion({ timeout: 8000 });
    if (Array.isArray(baileys?.version) && baileys.version.length === 3) {
      return baileys.version;
    }
  } catch {
    /* gunakan default bawaan Baileys */
  }
  return undefined;
}

export function normalizePhone(input) {
  if (!input) return null;
  let d = String(input).replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('0')) d = `62${d.slice(1)}`;
  else if (d.startsWith('8')) d = `62${d}`;
  if (!d.startsWith('62')) return null;
  if (d.length < 10 || d.length > 15) return null;
  return d;
}

export function toJid(phone) {
  const p = normalizePhone(phone);
  return p ? `${p}@s.whatsapp.net` : null;
}

async function setQr(qr) {
  wa.qrRaw = qr;
  wa.status = 'QR';
  try {
    wa.qrDataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 320 });
  } catch {
    wa.qrDataUrl = null;
  }
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

/** Lepas semua listener lalu tutup socket, supaya penutupan tidak memicu reconnect. */
function teardownSocket(sock) {
  if (!sock) return;
  try {
    sock.ev.removeAllListeners('connection.update');
  } catch {
    /* ignore */
  }
  try {
    sock.ev.removeAllListeners('creds.update');
  } catch {
    /* ignore */
  }
  try {
    sock.ev.removeAllListeners('messages.upsert');
  } catch {
    /* ignore */
  }
  try {
    sock.end(undefined);
  } catch {
    /* ignore */
  }
}

function scheduleReconnect(reason, overrideDelayMs) {
  if (reconnectTimer) return;
  const attempt = reconnectAttempt;
  if (overrideDelayMs === undefined) {
    reconnectAttempt = Math.min(reconnectAttempt + 1, 10);
  }
  const delay = overrideDelayMs ?? Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** Math.min(attempt, 4));
  console.warn(`[WA] Menjadwalkan sambung ulang dalam ${Math.round(delay / 1000)}s — ${reason}`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    startWhatsApp().catch((e) => console.error('[WA] Reconnect gagal:', e.message));
  }, delay);
}

export async function startWhatsApp(expectedGen) {
  if (expectedGen !== undefined && expectedGen !== generation) return;
  if (wa.sock || (openingGen && openingGen === generation)) return;
  const gen = expectedGen ?? ++generation;
  openingGen = gen;

  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_PATH);
    const version = await resolveWaVersion();

    // Dibatalkan (mis. logout/restart/reset) selama menunggu state
    if (gen !== generation) return;

    // Cache Signal Keys di memori untuk performa enkripsi & mencegah kegagalan sesi
    const keys = makeCacheableSignalKeyStore(state.keys, logger);

    const sock = makeWASocket({
      version,
      auth: {
        creds: state.creds,
        keys
      },
      logger,
      printQRInTerminal: false,
      browser: ['VMS Cemindo Batam', 'Chrome', '1.0.0'],
      syncFullHistory: false,
      markOnlineOnConnect: false,
      msgRetryCounterCache,
      // Handler krusial untuk menyelesaikan "Waiting for this message"
      getMessage: async (key) => {
        if (!key) return undefined;
        // 1. Cek dari memory cache
        let found = key.id ? messageStore.get(key.id) : null;
        if (!found && key.remoteJid && key.id) {
          found = messageStore.get(`${key.remoteJid}:${key.id}`);
        }
        if (found) {
          try {
            return proto.Message.fromObject(found.message || found);
          } catch {
            return found.message || found;
          }
        }

        // 2. Fallback: ambil dari notificationLog jika service sempat restart
        try {
          if (key.remoteJid) {
            const cleanPhone = String(key.remoteJid).split('@')[0].split(':')[0];
            const log = await prisma.notificationLog.findFirst({
              where: {
                recipient: { contains: cleanPhone }
              },
              orderBy: { createdAt: 'desc' }
            });
            if (log?.message) {
              return proto.Message.fromObject({
                conversation: log.message
              });
            }
          }
        } catch (e) {
          console.warn('[WA] Fallback getMessage log error:', e.message);
        }
        return undefined;
      },
      patchMessageBeforeSending: (message) => {
        const requiresPatch = !!(
          message.buttonsMessage ||
          message.templateMessage ||
          message.listMessage
        );
        if (requiresPatch) {
          return {
            viewOnceMessage: {
              message: {
                messageContextInfo: {
                  deviceListMetadataVersion: 2,
                  deviceListMetadata: {}
                },
                ...message
              }
            }
          };
        }
        return message;
      }
    });

    if (gen !== generation) {
      teardownSocket(sock);
      return;
    }

    wa.sock = sock;
    wa.status = 'CONNECTING';

    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', (update) => {
      handleUpdate(update, gen, sock).catch((e) => console.error('[WA] update error:', e.message));
    });

    // Simpan pesan masuk & keluar ke messageStore agar selalu siap melayani getMessage (retry)
    sock.ev.on('messages.upsert', ({ messages }) => {
      if (Array.isArray(messages)) {
        for (const m of messages) {
          recordMessage(m);
        }
      }
    });
  } catch (err) {
    if (gen === generation) {
      wa.status = 'DISCONNECTED';
      wa.lastError = err.message;
      scheduleReconnect('gagal membuka koneksi');
    }
  } finally {
    if (openingGen === gen) openingGen = 0;
  }
}

async function handleUpdate(update, gen, sock) {
  // Abaikan event dari socket yang sudah tidak berlaku
  if (gen !== generation) return;

  const { connection, lastDisconnect, qr } = update;

  if (qr) await setQr(qr);

  if (connection === 'open') {
    wa.status = 'CONNECTED';
    wa.qrDataUrl = null;
    wa.qrRaw = null;
    wa.lastError = null;
    reconnectAttempt = 0;
    wa.phone = sock.user?.id ? String(sock.user.id).split(':')[0].split('@')[0] : null;
    console.log(`[WA] Terhubung sebagai ${wa.phone}`);
    return;
  }

  if (connection === 'close') {
    const code = lastDisconnect?.error?.output?.statusCode;
    const errMsgText = lastDisconnect?.error?.message || '';
    const loggedOut = code === DisconnectReason.loggedOut;

    teardownSocket(sock);
    if (wa.sock === sock) wa.sock = null;
    wa.phone = null;

    if (loggedOut) {
      clearAuthState();
      wa.status = 'DISCONNECTED';
      wa.qrDataUrl = null;
      wa.qrRaw = null;
      wa.lastError = 'Sesi WhatsApp telah dihentikan. Muat ulang QR atau Reset & Koneksi Ulang untuk menautkan perangkat.';
      console.warn('[WA] Logged out — auth dibersihkan, perlu scan QR ulang');
      return;
    }

    if (
      code === DisconnectReason.badSession ||
      code === DisconnectReason.multideviceMismatch ||
      code === DisconnectReason.forbidden
    ) {
      wa.status = 'DISCONNECTED';
      wa.qrDataUrl = null;
      wa.qrRaw = null;
      wa.lastError = `Sesi WhatsApp tidak valid (${code}). Gunakan "Reset & Koneksi Ulang" untuk membuat sesi QR baru.`;
      console.warn(`[WA] Terminal session error (${code}) — menunggu reset manual`);
      return;
    }

    if (code === DisconnectReason.restartRequired) {
      wa.status = 'CONNECTING';
      wa.lastError = 'Memulai ulang koneksi sesuai permintaan server WhatsApp…';
      reconnectAttempt = 0;
      scheduleReconnect('restartRequired', 1000);
      return;
    }

    // Hentikan loop jika Connection Failure (405) berulang >= 3 kali agar user bisa langsung Reset & Koneksi Ulang
    if ((code === 405 || /connection failure/i.test(errMsgText)) && reconnectAttempt >= 3) {
      wa.status = 'DISCONNECTED';
      wa.qrDataUrl = null;
      wa.qrRaw = null;
      wa.lastError = 'Koneksi ditolak WhatsApp (Connection Failure). Klik "Reset & Koneksi Ulang" untuk menghapus sesi lama dan scan QR baru.';
      console.warn('[WA] Connection Failure berulang — auto-reconnect dihentikan');
      return;
    }

    wa.status = 'CONNECTING';
    if (code === 440) {
      // Beri jeda lebih panjang: sesi lama di server butuh waktu dilepas
      reconnectAttempt = Math.max(reconnectAttempt, 2);
      wa.lastError = 'Sesi bentrok: sesi WhatsApp ini sedang dipakai proses lain.';
    } else if (code === 428) {
      wa.lastError = 'Koneksi ditutup oleh server, mencoba menyambung ulang…';
    } else {
      wa.lastError = errMsgText || `Koneksi ditutup (${code ?? 'tidak diketahui'})`;
    }

    console.warn(`[WA] Koneksi terputus (${code ?? 'unknown'}) — ${wa.lastError}`);
    scheduleReconnect(wa.lastError);
  }
}

/** Restart manual: tutup socket lama, beri jeda agar server melepas sesi, lalu buka satu socket baru. */
export function restartWhatsApp() {
  return runExclusive(async () => {
    clearReconnectTimer();
    reconnectAttempt = 0;
    const gen = ++generation; // batalkan seluruh handler socket lama

    const old = wa.sock;
    wa.sock = null;
    teardownSocket(old);

    wa.status = 'CONNECTING';
    wa.qrDataUrl = null;
    wa.qrRaw = null;
    wa.lastError = null;

    await new Promise((r) => setTimeout(r, 1500));
    await startWhatsApp(gen);
  });
}

/** Reset total: tutup socket, hapus seluruh kredensial sesi wa_auth, lalu sambung ulang untuk QR baru. */
export function resetWhatsApp() {
  return runExclusive(async () => {
    clearReconnectTimer();
    reconnectAttempt = 0;
    const gen = ++generation;

    const old = wa.sock;
    wa.sock = null;

    if (old) {
      await Promise.race([
        old.logout().catch(() => {}),
        new Promise((r) => setTimeout(r, 2000))
      ]);
      teardownSocket(old);
    }

    clearAuthState();

    wa.status = 'CONNECTING';
    wa.qrDataUrl = null;
    wa.qrRaw = null;
    wa.phone = null;
    wa.lastError = null;

    await new Promise((r) => setTimeout(r, 1000));
    await startWhatsApp(gen);
  });
}

export function logoutWhatsApp() {
  return runExclusive(async () => {
    clearReconnectTimer();
    reconnectAttempt = 0;
    generation += 1;

    const old = wa.sock;
    wa.sock = null;

    if (old) {
      await Promise.race([
        old.logout().catch(() => {}),
        new Promise((r) => setTimeout(r, 2000))
      ]);
      teardownSocket(old);
    }

    clearAuthState();

    wa.status = 'DISCONNECTED';
    wa.qrDataUrl = null;
    wa.qrRaw = null;
    wa.phone = null;
    wa.lastError = null;
  });
}

/** Dipakai tombol "Muat ulang QR": menyambung ulang jika belum terhubung atau macet tanpa QR. */
export function reconnectIfNeeded() {
  return runExclusive(async () => {
    if (wa.status === 'CONNECTED' && wa.sock) return false;
    if (wa.status === 'QR' && wa.qrDataUrl && wa.sock) return false;

    clearReconnectTimer();
    reconnectAttempt = 0;
    const gen = ++generation;

    const old = wa.sock;
    wa.sock = null;
    teardownSocket(old);

    wa.status = 'CONNECTING';
    wa.qrDataUrl = null;
    wa.qrRaw = null;
    wa.lastError = null;

    await startWhatsApp(gen);
    return true;
  });
}

function assertConnected() {
  if (wa.status !== 'CONNECTED' || !wa.sock) {
    throw new Error('WhatsApp gateway belum terhubung');
  }
}

export async function sendText(phone, text) {
  assertConnected();
  const jid = toJid(phone);
  if (!jid) throw new Error(`Nomor tidak valid: ${phone}`);
  const result = await wa.sock.sendMessage(jid, { text });
  recordMessage(result);
  return result;
}

export async function sendImage(phone, buffer, caption) {
  assertConnected();
  const jid = toJid(phone);
  if (!jid) throw new Error(`Nomor tidak valid: ${phone}`);
  const result = await wa.sock.sendMessage(jid, { image: buffer, caption });
  recordMessage(result);
  return result;
}
