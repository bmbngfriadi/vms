import fs from 'node:fs';
import path from 'node:path';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestWaWebVersion,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  Browsers,
  proto
} from '@whiskeysockets/baileys';
import NodeCache from '@cacheable/node-cache';
import QRCode from 'qrcode';
import pino from 'pino';
import prisma from '../db.js';

const AUTH_PATH = process.env.WA_AUTH_PATH || './wa_auth';
const logger = pino({ level: process.env.WA_LOG_LEVEL || 'warn' });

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

const jidCache = new NodeCache({
  stdTTL: 3600, // 1 jam
  maxKeys: 2000,
  useClones: false
});

/**
 * Cache daftar perangkat (linked devices) penerima selama 10 menit.
 * Mencegah stale device list saat penerima baru menautkan WhatsApp Web/Desktop.
 */
const userDevicesCache = new NodeCache({
  stdTTL: 600, // 10 menit
  maxKeys: 2000,
  useClones: false
});

const MSG_CACHE_FILE = path.join(AUTH_PATH, '_sent_messages.json');
let persistedMsgs = [];
let saveMsgTimer = null;

function encodeProtoMessage(rawPayload) {
  const obj = rawPayload?.message || rawPayload;
  if (!obj) return null;
  try {
    const msg = obj instanceof proto.Message ? obj : proto.Message.fromObject(obj);
    return Buffer.from(proto.Message.encode(msg).finish()).toString('base64');
  } catch {
    return null;
  }
}

function decodeProtoMessage(b64) {
  if (!b64) return null;
  try {
    return proto.Message.decode(Buffer.from(b64, 'base64'));
  } catch {
    return null;
  }
}

function loadPersistedMessages() {
  try {
    if (!fs.existsSync(MSG_CACHE_FILE)) return;
    const raw = fs.readFileSync(MSG_CACHE_FILE, 'utf8');
    const list = JSON.parse(raw);
    if (Array.isArray(list)) {
      persistedMsgs = list.slice(-500);
      for (const item of persistedMsgs) {
        if (!item?.id) continue;
        const decoded = item.b64
          ? decodeProtoMessage(item.b64)
          : (item.payload || null);
        if (decoded) {
          messageStore.set(item.id, decoded);
          if (item.jid) messageStore.set(`${item.jid}:${item.id}`, decoded);
          if (item.altJid) messageStore.set(`${item.altJid}:${item.id}`, decoded);
        }
      }
    }
  } catch {
    persistedMsgs = [];
  }
}

function flushPersistedMessagesSync() {
  if (saveMsgTimer) {
    clearTimeout(saveMsgTimer);
    saveMsgTimer = null;
  }
  try {
    fs.mkdirSync(AUTH_PATH, { recursive: true });
    fs.writeFileSync(MSG_CACHE_FILE, JSON.stringify(persistedMsgs.slice(-500)), 'utf8');
  } catch {
    /* ignore */
  }
}

function flushPersistedMessages() {
  if (saveMsgTimer) return;
  saveMsgTimer = setTimeout(() => {
    saveMsgTimer = null;
    flushPersistedMessagesSync();
  }, 250);
}

export function recordMessage(msg) {
  if (!msg) return;
  const id = msg.key?.id || msg.id;
  const rawPayload = msg.message || msg;
  if (!id || !rawPayload) return;

  let stored = rawPayload;
  try {
    stored = rawPayload instanceof proto.Message ? rawPayload : proto.Message.fromObject(rawPayload);
  } catch {
    stored = rawPayload;
  }

  messageStore.set(id, stored);
  if (msg.key?.remoteJid) {
    messageStore.set(`${msg.key.remoteJid}:${id}`, stored);
  }
  if (msg.key?.remoteJidAlt) {
    messageStore.set(`${msg.key.remoteJidAlt}:${id}`, stored);
  }

  if (msg.key?.fromMe !== false) {
    const b64 = encodeProtoMessage(stored);
    if (b64) {
      persistedMsgs = persistedMsgs.filter((x) => x.id !== id);
      persistedMsgs.push({
        id,
        jid: msg.key?.remoteJid || null,
        altJid: msg.key?.remoteJidAlt || null,
        b64
      });
      if (persistedMsgs.length > 500) persistedMsgs = persistedMsgs.slice(-500);
      flushPersistedMessages();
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
let manualLogout = false;
let cachedWaVersion = undefined;
let watchdogTimer = null;

const RECONNECT_BASE_MS = 3000;
const RECONNECT_MAX_MS = 60000;
const WATCHDOG_INTERVAL_MS = 30000;

function hasRegisteredSession() {
  if (wa.sock?.authState?.creds?.registered) return true;
  try {
    const credsFile = path.join(AUTH_PATH, 'creds.json');
    if (!fs.existsSync(credsFile)) return false;
    const creds = JSON.parse(fs.readFileSync(credsFile, 'utf8'));
    return Boolean(creds?.registered);
  } catch {
    return false;
  }
}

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
  jidCache.flushAll();
  userDevicesCache.flushAll();
  persistedMsgs = [];
}

/** Ambil versi WA Web terbaru agar tidak ditolak dengan error 405 Connection Failure. */
async function resolveWaVersion() {
  try {
    const waWeb = await fetchLatestWaWebVersion({ timeout: 8000 });
    if (waWeb?.isLatest && Array.isArray(waWeb.version) && waWeb.version.length === 3) {
      cachedWaVersion = waWeb.version;
      return waWeb.version;
    }
  } catch {
    /* fallback */
  }
  try {
    const baileys = await fetchLatestBaileysVersion({ timeout: 8000 });
    if (Array.isArray(baileys?.version) && baileys.version.length === 3) {
      cachedWaVersion = baileys.version;
      return baileys.version;
    }
  } catch {
    /* gunakan cache atau default bawaan Baileys */
  }
  return cachedWaVersion;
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

function startWatchdog() {
  if (watchdogTimer) return;
  watchdogTimer = setInterval(() => {
    if (manualLogout) return;

    // 1. Deteksi zombie socket: status CONNECTED tapi WebSocket sudah tertutup
    if (wa.status === 'CONNECTED' && wa.sock) {
      const ws = wa.sock.ws;
      const isClosed = ws && (ws.isClosed || ws.isClosing || (typeof ws.readyState === 'number' && ws.readyState > 1));
      if (isClosed) {
        console.warn('[WA] Watchdog: socket tertutup diam-diam, menyambung ulang…');
        restartWhatsApp().catch((e) => console.error('[WA] Watchdog restart error:', e.message));
      }
      return;
    }

    // 2. Jika sesi sudah pernah ditautkan (registered) tapi gateway terputus tanpa timer aktif, sambung ulang otomatis
    if (wa.status === 'DISCONNECTED' && !reconnectTimer && !openingGen && hasRegisteredSession()) {
      console.warn('[WA] Watchdog: sesi terdaftar dalam status DISCONNECTED, menyambung ulang…');
      startWhatsApp().catch((e) => console.error('[WA] Watchdog reconnect error:', e.message));
    }
  }, WATCHDOG_INTERVAL_MS);
  if (typeof watchdogTimer.unref === 'function') watchdogTimer.unref();
}

export async function startWhatsApp(expectedGen) {
  if (expectedGen !== undefined && expectedGen !== generation) return;
  if (wa.sock || (openingGen && openingGen === generation)) return;
  manualLogout = false;
  startWatchdog();
  const gen = expectedGen ?? ++generation;
  openingGen = gen;

  try {
    loadPersistedMessages();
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
      browser: Browsers.ubuntu('Chrome'),
      syncFullHistory: false,
      markOnlineOnConnect: false,
      connectTimeoutMs: 60000,
      keepAliveIntervalMs: 25000,
      shouldIgnoreJid: (jid) => jid?.endsWith('@broadcast') || jid === 'status@broadcast',
      msgRetryCounterCache,
      userDevicesCache,
      // Handler krusial untuk menyelesaikan "Waiting for this message"
      getMessage: async (key) => {
        if (!key) return undefined;
        // 1. Cek dari memory cache (cocokkan id, remoteJid:id, dan remoteJidAlt:id)
        let found = key.id ? messageStore.get(key.id) : null;
        if (!found && key.remoteJid && key.id) {
          found = messageStore.get(`${key.remoteJid}:${key.id}`);
        }
        if (!found && key.remoteJidAlt && key.id) {
          found = messageStore.get(`${key.remoteJidAlt}:${key.id}`);
        }
        if (found) {
          try {
            const raw = found.message || found;
            return raw instanceof proto.Message ? raw : proto.Message.fromObject(raw);
          } catch {
            return found.message || found;
          }
        }

        // 2. Fallback: ambil dari notificationLog jika service sempat restart
        try {
          let pnJid = key.remoteJidAlt?.endsWith('@s.whatsapp.net')
            ? key.remoteJidAlt
            : (key.remoteJid?.endsWith('@s.whatsapp.net') ? key.remoteJid : null);

          if (!pnJid && key.remoteJid?.endsWith('@lid') && wa.sock?.signalRepository?.lidMapping?.getPNForLID) {
            pnJid = await wa.sock.signalRepository.lidMapping.getPNForLID(key.remoteJid).catch(() => null);
          }

          const cleanPhone = pnJid ? String(pnJid).split('@')[0].split(':')[0] : null;
          if (cleanPhone && cleanPhone.length >= 8) {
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

    // Jika sesi belum pernah ditautkan (QR baru) dan 405 berulang >= 3x, hentikan agar user bisa Reset.
    // Namun jika sesi sudah terdaftar (registered), terus coba sambung ulang dengan backoff agar tidak mati permanen.
    if ((code === 405 || /connection failure/i.test(errMsgText)) && reconnectAttempt >= 3 && !hasRegisteredSession()) {
      wa.status = 'DISCONNECTED';
      wa.qrDataUrl = null;
      wa.qrRaw = null;
      wa.lastError = 'Koneksi ditolak WhatsApp (Connection Failure). Klik "Reset & Koneksi Ulang" untuk menghapus sesi lama dan scan QR baru.';
      console.warn('[WA] Connection Failure berulang pada sesi belum terdaftar — auto-reconnect dihentikan');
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
    manualLogout = true;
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

/**
 * Penutupan bersih saat container/proses berhenti (SIGTERM/SIGINT).
 * TIDAK melakukan logout agar sesi tetap aktif dan tidak bentrok (440) saat container hidup kembali.
 */
export async function shutdownWhatsApp() {
  clearReconnectTimer();
  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
  generation += 1;
  flushPersistedMessagesSync();
  const old = wa.sock;
  wa.sock = null;
  teardownSocket(old);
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

/**
 * Pastikan JID penerima valid di WhatsApp dan Signal E2EE session-nya siap
 * sebelum mengirim pesan (mencegah "Waiting for this message. This may take a while.").
 */
async function prepareRecipient(phone) {
  const jid = toJid(phone);
  if (!jid) throw new Error(`Nomor tidak valid: ${phone}`);

  let targetJid = jidCache.get(jid);
  if (!targetJid && typeof wa.sock.onWhatsApp === 'function') {
    try {
      const [check] = await wa.sock.onWhatsApp(jid);
      if (check && check.exists === false) {
        throw new Error(`Nomor ${phone} tidak terdaftar di WhatsApp`);
      }
      if (check?.jid) {
        targetJid = check.jid;
        jidCache.set(jid, targetJid);
      }
    } catch (err) {
      if (err.message?.includes('tidak terdaftar')) throw err;
    }
  }

  targetJid = targetJid || jid;

  if (typeof wa.sock.assertSessions === 'function') {
    try {
      await wa.sock.assertSessions([targetJid], false);
    } catch {
      /* lanjutkan pengiriman; sendMessage tetap mencoba assert internal */
    }
  }

  return targetJid;
}

async function sendWithSessionRecovery(phone, buildContent) {
  assertConnected();
  let targetJid = await prepareRecipient(phone);
  try {
    const result = await wa.sock.sendMessage(targetJid, buildContent());
    recordMessage(result);
    return result;
  } catch (err) {
    const msg = err?.message || '';
    if (/session|mac|prekey|decrypt|encrypt|no session/i.test(msg)) {
      console.warn(`[WA] Gangguan sesi Signal ke ${targetJid} (${msg}), menyegarkan sesi & mencoba ulang…`);
      const normJid = toJid(phone);
      if (normJid) jidCache.del(normJid);
      if (typeof wa.sock?.assertSessions === 'function') {
        await wa.sock.assertSessions([targetJid], true).catch(() => {});
      }
      targetJid = await prepareRecipient(phone);
      const retryResult = await wa.sock.sendMessage(targetJid, buildContent());
      recordMessage(retryResult);
      return retryResult;
    }
    throw err;
  }
}

export async function sendText(phone, text) {
  return sendWithSessionRecovery(phone, () => ({ text }));
}

export async function sendImage(phone, buffer, caption) {
  return sendWithSessionRecovery(phone, () => ({ image: buffer, caption }));
}
