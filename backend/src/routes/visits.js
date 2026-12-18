import express from 'express';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import QRCode from 'qrcode';
import ExcelJS from 'exceljs';
import prisma from '../db.js';
import { authenticate, optionalAuthenticate, allow, requireFeature } from '../middleware/auth.js';
import { normalizePhone } from '../wa/client.js';
import { notify } from '../wa/notify.js';
import * as msg from '../wa/messages.js';
import { normalizeEmail } from '../mail/client.js';
import { notifyEmail } from '../mail/notify.js';
import * as mailTpl from '../mail/templates.js';
import { wibDayRange, wibTodayRange, wibTodayStr, buildVisitSearchOR } from '../lib/visitSearch.js';
import {
  findValidInduction,
  findAllValidInductionsForVisitor,
  normalizeIdentityNumber,
  ensureVisitInductionStatus
} from '../lib/induction.js';

const router = express.Router();
export const publicRouter = express.Router();

const APP_URL = (process.env.PUBLIC_APP_URL || 'http://localhost').replace(/\/$/, '');

// ============================================================
// HELPERS
// ============================================================

const newToken = () => crypto.randomBytes(24).toString('base64url');

function maskPhone(phone) {
  const s = String(phone || '').trim();
  if (s.length <= 6) return s ? '***' : '';
  return `${s.slice(0, 4)}****${s.slice(-3)}`;
}

function maskIdentity(num) {
  const s = String(num || '').trim();
  if (!s) return '';
  if (s.length <= 6) return '****';
  return `${s.slice(0, 4)}${'*'.repeat(Math.max(4, s.length - 8))}${s.slice(-4)}`;
}

function sanitizeSpreadsheetCell(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function validateIdentityPhoto(photo) {
  if (!photo) return { ok: true, value: null };
  const s = String(photo).trim();
  const match = s.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    return { ok: false, error: 'Format foto identitas harus berupa gambar JPEG, PNG, atau WEBP yang valid' };
  }
  const approxBytes = Math.floor((match[2].length * 3) / 4);
  if (approxBytes > 10 * 1024 * 1024) {
    return { ok: false, error: 'Ukuran foto identitas melebihi batas maksimal 10 MB' };
  }
  return { ok: true, value: s };
}

function requestBaseUrl(req) {
  if (APP_URL && !/localhost|127\.0\.0\.1/i.test(APP_URL)) return APP_URL;
  if (process.env.NODE_ENV !== 'production' && req?.get('host')) {
    return `${req.protocol}://${req.get('host')}`;
  }
  return APP_URL;
}

const passUrl = (token, req = null) => `${requestBaseUrl(req)}/pass/${token}`;
const sheInductionUrl = (visitNumber, req = null) =>
  `${requestBaseUrl(req)}/she?search=${encodeURIComponent(visitNumber)}`;

async function qrDataUrl(text) {
  return QRCode.toDataURL(text, { margin: 1, width: 480, errorCorrectionLevel: 'M' });
}

async function qrImageBuffer(text) {
  return QRCode.toBuffer(text, { type: 'png', margin: 2, width: 720, errorCorrectionLevel: 'M' });
}

async function generateVisitNumber() {
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  for (let i = 0; i < 8; i += 1) {
    const num = `VMS-${ym}-${String(Math.floor(Math.random() * 9000) + 1000)}`;
    const exists = await prisma.visit.findUnique({ where: { visitNumber: num }, select: { id: true } });
    if (!exists) return num;
  }
  return `VMS-${ym}-${Date.now().toString().slice(-6)}`;
}

const VISIT_INCLUDE = {
  visitor: true,
  department: { select: { id: true, name: true, code: true } },
  picUser: { select: { id: true, name: true, phone: true, email: true } },
  checkInBy: { select: { id: true, name: true } },
  checkOutBy: { select: { id: true, name: true } },
  inductionBy: { select: { id: true, name: true } },
  tokens: { orderBy: { createdAt: 'desc' } }
};

// Select ringan untuk daftar laporan & ekspor (tanpa base64 identityPhoto dan tokens)
export const VISIT_LITE_SELECT = {
  id: true,
  visitNumber: true,
  visitType: true,
  status: true,
  departmentId: true,
  picUserId: true,
  picNameManual: true,
  purpose: true,
  scheduledDate: true,
  expectedTime: true,
  numberOfVisitors: true,
  guestNames: true,
  vehiclePlate: true,
  badgeNumber: true,
  checkInAt: true,
  checkOutAt: true,
  cancelReason: true,
  note: true,
  destinationArea: true,
  entryGate: true,
  workDescription: true,
  requiresInduction: true,
  inductionStatus: true,
  inductionAt: true,
  inductionValidUntil: true,
  inductionNotes: true,
  createdAt: true,
  updatedAt: true,
  visitor: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      company: true,
      identityNumber: true
    }
  },
  department: { select: { id: true, name: true, code: true } },
  picUser: { select: { id: true, name: true, phone: true, email: true } },
  checkInBy: { select: { id: true, name: true } },
  checkOutBy: { select: { id: true, name: true } },
  inductionBy: { select: { id: true, name: true } }
};

const activeToken = (visit, type) => {
  const list = (visit.tokens || []).filter((t) => t.type === type && !t.isUsed);
  return list.length ? list[0] : null;
};

export function normalizeGuestNames(
  guestNames,
  fallbackName = '',
  fallbackBadge = '',
  count = 1,
  fallbackIdentityNumber = ''
) {
  const targetCount = Math.max(1, parseInt(count, 10) || 1);
  let list = [];

  if (Array.isArray(guestNames) && guestNames.length > 0) {
    list = guestNames.map((g, idx) => {
      if (typeof g === 'string') {
        let clean = g.trim();
        if (clean === '[object Object]' || clean === 'null' || clean === 'undefined') clean = '';
        return {
          name: clean || (idx === 0 ? (fallbackName || 'Tamu 1') : `Tamu ${idx + 1}`),
          badge: idx === 0 ? (fallbackBadge || '') : '',
          identityType: idx === 0 && fallbackIdentityNumber ? 'KTP' : '',
          identityNumber: idx === 0 ? (fallbackIdentityNumber || '') : '',
          isLeader: idx === 0
        };
      }
      let rawName = (g?.name || '').trim();
      if (rawName === '[object Object]' || rawName === 'null' || rawName === 'undefined') rawName = '';
      const idNum = String(g?.identityNumber || '').trim() || (idx === 0 ? (fallbackIdentityNumber || '') : '');
      const idType = String(g?.identityType || '').trim() || (idNum ? 'KTP' : '');
      return {
        name: rawName || (idx === 0 ? (fallbackName || 'Tamu 1') : `Tamu ${idx + 1}`),
        badge: g?.badge || (idx === 0 ? (fallbackBadge || '') : ''),
        identityType: idType,
        identityNumber: idNum,
        isLeader: g?.isLeader !== undefined ? g.isLeader : idx === 0
      };
    });
  } else if (fallbackName) {
    list = [{
      name: String(fallbackName).trim(),
      badge: fallbackBadge || '',
      identityType: fallbackIdentityNumber ? 'KTP' : '',
      identityNumber: fallbackIdentityNumber || '',
      isLeader: true
    }];
  }

  // Lengkapi jika jumlah tamu (numberOfVisitors) lebih banyak dari daftar nama yang tersimpan
  while (list.length < targetCount) {
    list.push({
      name: `Tamu ${list.length + 1}`,
      badge: '',
      identityType: '',
      identityNumber: '',
      isLeader: list.length === 0
    });
  }

  return list;
}

function processCheckInBadges(existing, badgeNumber, badges, inputGuestNames) {
  const totalCount = Math.max(
    1,
    existing.numberOfVisitors || 1,
    Array.isArray(badges) ? badges.length : 0,
    Array.isArray(inputGuestNames) ? inputGuestNames.length : 0
  );

  const existingList = Array.isArray(existing.guestNames) ? existing.guestNames : [];
  let namesSource = [];
  if (Array.isArray(inputGuestNames) && inputGuestNames.length > 0) {
    namesSource = inputGuestNames;
  } else if (existingList.length > 0) {
    namesSource = existingList;
  } else if (existing.visitor?.fullName) {
    namesSource = [existing.visitor.fullName];
  }

  const updatedGuestNames = [];
  for (let i = 0; i < totalCount; i++) {
    const raw = namesSource[i];
    const prev = existingList[i];
    let name = '';
    let existingBadge = '';
    let identityType = typeof prev === 'object' && prev ? (prev.identityType || '') : '';
    let identityNumber = typeof prev === 'object' && prev ? (prev.identityNumber || '') : '';
    let isLeader = i === 0;

    if (typeof raw === 'string') {
      name = raw.trim();
    } else if (typeof raw === 'object' && raw) {
      name = (raw.name || '').trim();
      existingBadge = raw.badge || '';
      if (raw.identityType) identityType = String(raw.identityType).trim();
      if (raw.identityNumber) identityNumber = String(raw.identityNumber).trim();
      if (raw.isLeader !== undefined) isLeader = raw.isLeader;
    }

    if (i === 0 && !identityNumber && existing.visitor?.identityNumber) {
      identityNumber = existing.visitor.identityNumber;
      if (!identityType) identityType = 'KTP';
    }

    if (!name) {
      name = i === 0 ? (existing.visitor?.fullName || 'Penanggung Jawab') : `Tamu ${i + 1}`;
    }

    let badge = '';
    if (Array.isArray(badges) && badges[i] !== undefined && badges[i] !== null) {
      badge = String(badges[i]).trim();
    } else if (i === 0 && badgeNumber) {
      badge = String(badgeNumber).trim();
    } else {
      badge = existingBadge;
    }

    updatedGuestNames.push({
      name,
      badge,
      identityType,
      identityNumber,
      isLeader
    });
  }

  const validBadges = updatedGuestNames.map((g) => g.badge).filter(Boolean);
  const finalBadgeNumber = validBadges.length > 0
    ? validBadges.join(', ')
    : (badgeNumber ? String(badgeNumber).trim() : null);

  return { finalBadgeNumber, updatedGuestNames };
}

function resolveEntryGate(entryGate, entryGateOther) {
  const raw = String(entryGate || '').trim();
  if (raw === 'POS 2') return 'POS 2';
  if (raw === 'OTHERS' || raw === 'Others') {
    const custom = String(entryGateOther || '').trim();
    return custom || 'Others';
  }
  if (raw && raw !== 'POS 1') return raw;
  return 'POS 1';
}

function formatVisit(visit, viewer) {
  if (!visit) return null;
  const canSeeContact = ['DEV', 'ADMIN', 'SECURITY'].includes(viewer?.role);
  const checkInToken = activeToken(visit, 'CHECK_IN');
  const checkOutToken = activeToken(visit, 'CHECK_OUT');

  let durationMinutes = null;
  if (visit.checkInAt) {
    const end = visit.checkOutAt ? new Date(visit.checkOutAt) : new Date();
    durationMinutes = Math.max(0, Math.floor((end - new Date(visit.checkInAt)) / 60000));
  }

  const normalizedGuests = normalizeGuestNames(
    visit.guestNames,
    visit.visitor?.fullName,
    visit.badgeNumber,
    visit.numberOfVisitors,
    visit.visitor?.identityNumber || ''
  ).map((g) =>
    canSeeContact
      ? g
      : {
          ...g,
          identityNumber: ''
        }
  );

  return {
    id: visit.id,
    visitNumber: visit.visitNumber,
    visitType: visit.visitType,
    status: visit.status,
    visitorName: visit.visitor?.fullName || '-',
    company: visit.visitor?.company || null,
    phone: canSeeContact ? visit.visitor?.phone : null,
    email: canSeeContact ? visit.visitor?.email || null : null,
    identityNumber: canSeeContact ? visit.visitor?.identityNumber : null,
    identityPhoto: canSeeContact ? (visit.identityPhoto || visit.visitor?.identityPhoto || null) : null,
    department: visit.department,
    picUser: visit.picUser,
    picNameManual: visit.picNameManual,
    picName: visit.picUser?.name || visit.picNameManual || '-',
    purpose: visit.purpose,
    scheduledDate: visit.scheduledDate,
    expectedTime: visit.expectedTime,
    numberOfVisitors: visit.numberOfVisitors || (normalizedGuests.length > 0 ? normalizedGuests.length : 1),
    guestNames: normalizedGuests,
    vehiclePlate: visit.vehiclePlate,
    badgeNumber: visit.badgeNumber,
    checkInAt: visit.checkInAt,
    checkOutAt: visit.checkOutAt,
    checkInBy: visit.checkInBy?.name || null,
    checkOutBy: visit.checkOutBy?.name || null,
    cancelReason: visit.cancelReason,
    note: visit.note,
    durationMinutes,
    passToken: (checkOutToken || checkInToken)?.token || null,
    destinationArea: visit.destinationArea || 'OFFICE',
    entryGate: visit.entryGate || 'POS 1',
    workDescription: visit.workDescription || null,
    requiresInduction: !!visit.requiresInduction,
    inductionStatus:
      visit.inductionStatus && visit.inductionStatus !== 'NOT_REQUIRED'
        ? visit.inductionStatus
        : (visit.requiresInduction ? 'PENDING' : 'NOT_REQUIRED'),
    inductionAt: visit.inductionAt || null,
    inductionValidUntil: visit.inductionValidUntil || null,
    inductionBy: visit.inductionBy ? { id: visit.inductionBy.id, name: visit.inductionBy.name } : null,
    inductionNotes: visit.inductionNotes || null,
    createdAt: visit.createdAt
  };
}

async function managementRecipients() {
  return prisma.managementRecipient.findMany({ where: { isActive: true } });
}

/** Susun seluruh notifikasi untuk sebuah kunjungan. */
async function notifyCheckIn(rawVisit, req) {
  const visit = await ensureVisitInductionStatus(rawVisit);
  const guest = visit.visitor;
  const dept = visit.department?.name || '-';
  const picName = visit.picUser?.name || visit.picNameManual || '-';

  const outToken = activeToken(visit, 'CHECK_OUT');
  if (outToken && (guest?.phone || guest?.email)) {
    const outUrl = passUrl(outToken.token, req);
    const outQrBuf = await qrImageBuffer(outUrl);

    if (guest?.phone) {
      notify({
        visitId: visit.id,
        recipient: guest.phone,
        type: 'GUEST_CHECKIN_PASS',
        message: msg.guestCheckOutPass({
          name: guest.fullName,
          visitNumber: visit.visitNumber,
          checkInAt: visit.checkInAt,
          purpose: visit.purpose,
          passUrl: outUrl,
          guestNames: visit.guestNames,
          badge: visit.badgeNumber,
          requiresInduction: !!visit.requiresInduction,
          inductionStatus: visit.inductionStatus,
          workDescription: visit.workDescription
        }),
        imageBuffer: outQrBuf
      });
    }

    if (guest?.email) {
      const tpl = mailTpl.guestCheckOutPassEmail({
        name: guest.fullName,
        visitNumber: visit.visitNumber,
        checkInAt: visit.checkInAt,
        purpose: visit.purpose,
        passUrl: outUrl,
        guestNames: visit.guestNames,
        badge: visit.badgeNumber,
        qrBuffer: outQrBuf,
        requiresInduction: !!visit.requiresInduction,
        inductionStatus: visit.inductionStatus,
        workDescription: visit.workDescription
      });
      notifyEmail({
        visitId: visit.id,
        recipient: guest.email,
        type: 'GUEST_CHECKIN_PASS',
        ...tpl
      });
    }
  }

  if (visit.picUser?.phone) {
    notify({
      visitId: visit.id,
      recipient: visit.picUser.phone,
      type: 'PIC_ARRIVAL',
      message: msg.picGuestArrived({
        picName,
        guestName: guest.fullName,
        company: guest.company,
        department: dept,
        purpose: visit.purpose,
        visitNumber: visit.visitNumber,
        checkInAt: visit.checkInAt,
        badge: visit.badgeNumber,
        guestNames: visit.guestNames,
        requiresInduction: !!visit.requiresInduction,
        inductionStatus: visit.inductionStatus,
        workDescription: visit.workDescription,
        entryGate: visit.entryGate || 'POS 1'
      })
    });
  }

  if (visit.picUser?.email) {
    const tpl = mailTpl.picGuestArrivedEmail({
      picName,
      guestName: guest.fullName,
      company: guest.company,
      department: dept,
      purpose: visit.purpose,
      visitNumber: visit.visitNumber,
      checkInAt: visit.checkInAt,
      badge: visit.badgeNumber,
      guestNames: visit.guestNames,
      requiresInduction: !!visit.requiresInduction,
      inductionStatus: visit.inductionStatus,
      workDescription: visit.workDescription,
      entryGate: visit.entryGate || 'POS 1'
    });
    notifyEmail({
      visitId: visit.id,
      recipient: visit.picUser.email,
      type: 'PIC_ARRIVAL',
      ...tpl
    });
  }

  const mgmt = await managementRecipients();
  const mgmtPayload = {
    guestName: guest.fullName,
    company: guest.company,
    department: dept,
    picName,
    purpose: visit.purpose,
    visitNumber: visit.visitNumber,
    checkInAt: visit.checkInAt,
    count: visit.numberOfVisitors,
    guestNames: visit.guestNames,
    badge: visit.badgeNumber,
    entryGate: visit.entryGate || 'POS 1'
  };
  const mgmtMailTpl = mailTpl.managementArrivalEmail(mgmtPayload);
  mgmt.forEach((m) => {
    if (m.phone) {
      notify({
        visitId: visit.id,
        recipient: m.phone,
        type: 'MGMT_ARRIVAL',
        message: msg.managementArrival(mgmtPayload)
      });
    }
    if (m.email) {
      notifyEmail({
        visitId: visit.id,
        recipient: m.email,
        type: 'MGMT_ARRIVAL',
        ...mgmtMailTpl
      });
    }
  });

  // Notifikasi K3 khusus Tim SHE jika tamu memasuki area pabrik / melakukan pekerjaan lapangan
  // dan BELUM berstatus Sudah di Induction (inductionStatus !== 'COMPLETED')
  if (visit.requiresInduction && visit.inductionStatus !== 'COMPLETED') {
    try {
      const sheUsers = await prisma.user.findMany({
        where: {
          isActive: true,
          department: { code: 'SHE' }
        },
        select: { phone: true, email: true, name: true }
      });

      const [sheSetting, sheEmailSetting] = await Promise.all([
        prisma.setting.findUnique({ where: { key: 'she_notification_phone' } }),
        prisma.setting.findUnique({ where: { key: 'she_notification_email' } })
      ]);

      const phoneRecipients = new Set();
      if (sheSetting?.value) {
        sheSetting.value.split(',').map((p) => p.trim()).filter(Boolean).forEach((p) => phoneRecipients.add(p));
      }
      sheUsers.forEach((u) => {
        if (u.phone) phoneRecipients.add(u.phone);
      });

      const emailRecipients = new Set();
      if (sheEmailSetting?.value) {
        sheEmailSetting.value.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean).forEach((e) => emailRecipients.add(e));
      }
      sheUsers.forEach((u) => {
        if (u.email) emailRecipients.add(u.email.trim().toLowerCase());
      });

      const shePayload = {
        visitNumber: visit.visitNumber,
        guestName: guest.fullName,
        guestNames: visit.guestNames,
        company: guest.company,
        department: dept,
        picName,
        purpose: visit.purpose,
        workDescription: visit.workDescription,
        checkInAt: visit.checkInAt,
        badge: visit.badgeNumber,
        sheUrl: sheInductionUrl(visit.visitNumber, req),
        entryGate: visit.entryGate || 'POS 1'
      };

      phoneRecipients.forEach((phone) => {
        notify({
          visitId: visit.id,
          recipient: phone,
          type: 'SHE_INDUCTION_ALERT',
          message: msg.sheInductionAlert(shePayload)
        });
      });

      const sheMail = mailTpl.sheInductionAlertEmail(shePayload);
      emailRecipients.forEach((email) => {
        notifyEmail({
          visitId: visit.id,
          recipient: email,
          type: 'SHE_INDUCTION_ALERT',
          ...sheMail
        });
      });
    } catch (sheErr) {
      console.error('[Notify SHE] error:', sheErr.message);
    }
  }
}

async function notifyCheckOut(visit) {
  const guest = visit.visitor;
  const dept = visit.department?.name || '-';
  const picName = visit.picUser?.name || visit.picNameManual || '-';

  if (guest?.phone) {
    notify({
      visitId: visit.id,
      recipient: guest.phone,
      type: 'GUEST_CHECKOUT',
      message: msg.guestCheckedOut({
        name: guest.fullName,
        visitNumber: visit.visitNumber,
        purpose: visit.purpose,
        checkInAt: visit.checkInAt,
        checkOutAt: visit.checkOutAt,
        guestNames: visit.guestNames,
        badge: visit.badgeNumber
      })
    });
  }

  if (guest?.email) {
    const tpl = mailTpl.guestCheckedOutEmail({
      name: guest.fullName,
      visitNumber: visit.visitNumber,
      purpose: visit.purpose,
      checkInAt: visit.checkInAt,
      checkOutAt: visit.checkOutAt,
      guestNames: visit.guestNames,
      badge: visit.badgeNumber
    });
    notifyEmail({
      visitId: visit.id,
      recipient: guest.email,
      type: 'GUEST_CHECKOUT',
      ...tpl
    });
  }

  if (visit.picUser?.phone) {
    notify({
      visitId: visit.id,
      recipient: visit.picUser.phone,
      type: 'PIC_DEPARTURE',
      message: msg.picGuestDeparted({
        picName,
        guestName: guest.fullName,
        company: guest.company,
        department: dept,
        purpose: visit.purpose,
        visitNumber: visit.visitNumber,
        checkInAt: visit.checkInAt,
        checkOutAt: visit.checkOutAt,
        guestNames: visit.guestNames,
        badge: visit.badgeNumber
      })
    });
  }

  if (visit.picUser?.email) {
    const tpl = mailTpl.picGuestDepartedEmail({
      picName,
      guestName: guest.fullName,
      company: guest.company,
      department: dept,
      purpose: visit.purpose,
      visitNumber: visit.visitNumber,
      checkInAt: visit.checkInAt,
      checkOutAt: visit.checkOutAt,
      guestNames: visit.guestNames,
      badge: visit.badgeNumber
    });
    notifyEmail({
      visitId: visit.id,
      recipient: visit.picUser.email,
      type: 'PIC_DEPARTURE',
      ...tpl
    });
  }

  const mgmt = await managementRecipients();
  const mgmtOutPayload = {
    guestName: guest.fullName,
    company: guest.company,
    department: dept,
    picName,
    purpose: visit.purpose,
    visitNumber: visit.visitNumber,
    checkInAt: visit.checkInAt,
    checkOutAt: visit.checkOutAt,
    count: visit.numberOfVisitors,
    guestNames: visit.guestNames,
    badge: visit.badgeNumber,
    entryGate: visit.entryGate || 'POS 1'
  };
  const mgmtOutMailTpl = mailTpl.managementDepartureEmail(mgmtOutPayload);
  mgmt.forEach((m) => {
    if (m.phone) {
      notify({
        visitId: visit.id,
        recipient: m.phone,
        type: 'MGMT_DEPARTURE',
        message: msg.managementDeparture(mgmtOutPayload)
      });
    }
    if (m.email) {
      notifyEmail({
        visitId: visit.id,
        recipient: m.email,
        type: 'MGMT_DEPARTURE',
        ...mgmtOutMailTpl
      });
    }
  });

  // Notifikasi khusus Tim SHE jika tamu pekerjaan lapangan telah check-out (meninggalkan pabrik)
  if (visit.requiresInduction) {
    try {
      const sheUsers = await prisma.user.findMany({
        where: {
          isActive: true,
          department: { code: 'SHE' }
        },
        select: { phone: true, email: true, name: true }
      });

      const [sheSetting, sheEmailSetting] = await Promise.all([
        prisma.setting.findUnique({ where: { key: 'she_notification_phone' } }),
        prisma.setting.findUnique({ where: { key: 'she_notification_email' } })
      ]);

      const phoneRecipients = new Set();
      if (sheSetting?.value) {
        sheSetting.value.split(',').map((p) => p.trim()).filter(Boolean).forEach((p) => phoneRecipients.add(p));
      }
      sheUsers.forEach((u) => {
        if (u.phone) phoneRecipients.add(u.phone);
      });

      const emailRecipients = new Set();
      if (sheEmailSetting?.value) {
        sheEmailSetting.value.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean).forEach((e) => emailRecipients.add(e));
      }
      sheUsers.forEach((u) => {
        if (u.email) emailRecipients.add(u.email.trim().toLowerCase());
      });

      const sheOutPayload = {
        visitNumber: visit.visitNumber,
        guestName: guest.fullName,
        guestNames: visit.guestNames,
        company: guest.company,
        department: dept,
        picName,
        purpose: visit.purpose,
        workDescription: visit.workDescription,
        checkInAt: visit.checkInAt,
        checkOutAt: visit.checkOutAt,
        badge: visit.badgeNumber
      };

      phoneRecipients.forEach((phone) => {
        notify({
          visitId: visit.id,
          recipient: phone,
          type: 'SHE_DEPARTURE_ALERT',
          message: msg.sheDepartureAlert(sheOutPayload)
        });
      });

      const sheOutMail = mailTpl.sheDepartureAlertEmail(sheOutPayload);
      emailRecipients.forEach((email) => {
        notifyEmail({
          visitId: visit.id,
          recipient: email,
          type: 'SHE_DEPARTURE_ALERT',
          ...sheOutMail
        });
      });
    } catch (sheErr) {
      console.error('[Notify SHE Departure] error:', sheErr.message);
    }
  }
}

// ============================================================
// PUBLIC: master data untuk form tamu
// ============================================================

publicRouter.get('/walkin-qr', async (req, res) => {
  try {
    const base = requestBaseUrl(req);
    const defaultUrl = `${base}/register`;
    const requested = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const origin =
      requested && (requested.startsWith(base) || requested.startsWith(APP_URL))
        ? requested
        : defaultUrl;
    const qr = await QRCode.toDataURL(origin, {
      margin: 2,
      width: 600,
      errorCorrectionLevel: 'H'
    });
    res.json({
      url: origin,
      qrDataUrl: qr
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal membuat QR Code Walk-In' });
  }
});

publicRouter.get('/departments', async (_req, res) => {
  const departments = await prisma.department.findMany({
    where: { isActive: true },
    select: { id: true, name: true, code: true },
    orderBy: { name: 'asc' }
  });
  res.json(departments);
});

publicRouter.get('/pics', async (req, res) => {
  const { departmentId } = req.query;
  if (!departmentId) return res.json([]);
  const pics = await prisma.user.findMany({
    where: {
      departmentId,
      isActive: true,
      canReceiveVisits: true,
      role: { in: ['PIC', 'ADMIN', 'MANAGEMENT'] }
    },
    select: { id: true, name: true },
    orderBy: { name: 'asc' }
  });
  res.json(pics);
});

// ============================================================
// PUBLIC: auto-lookup data tamu berulang berdasarkan nama & WhatsApp
// ============================================================

const lookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan pencarian. Coba lagi nanti.' }
});

publicRouter.post('/lookup-visitor', lookupLimiter, async (req, res) => {
  try {
    const { fullName, phone, email, identityNumber } = req.body || {};
    const cleanInputName = String(fullName || '').trim().toLowerCase();
    if (cleanInputName.length < 2) {
      return res.json({ found: false });
    }

    const cleanPhone = phone ? normalizePhone(phone) : '';
    const cleanEmail = email ? normalizeEmail(email) : null;
    if (!cleanPhone && !cleanEmail) {
      return res.json({ found: false });
    }

    const contactOR = [];
    if (cleanPhone) contactOR.push({ phone: cleanPhone });
    if (cleanEmail) contactOR.push({ email: { equals: cleanEmail, mode: 'insensitive' } });

    const visitors = await prisma.visitor.findMany({
      where: {
        OR: contactOR,
        visits: { some: {} }
      },
      include: {
        visits: {
          orderBy: { createdAt: 'desc' },
          take: 3,
          select: {
            visitNumber: true,
            createdAt: true,
            identityPhoto: true,
            departmentId: true,
            department: { select: { id: true, name: true } },
            picUserId: true,
            picUser: { select: { id: true, name: true } },
            picNameManual: true,
            purpose: true,
            destinationArea: true,
            entryGate: true,
            workDescription: true,
            vehiclePlate: true,
            numberOfVisitors: true,
            guestNames: true
          }
        }
      }
    });

    const matched = visitors.find(
      (v) => (v.fullName || '').trim().toLowerCase() === cleanInputName
    );

    if (!matched || !matched.visits || matched.visits.length === 0) {
      return res.json({ found: false });
    }

    const storedPhoto =
      matched.visits?.find((vi) => !!vi.identityPhoto)?.identityPhoto ||
      matched.identityPhoto ||
      null;

    const latest = matched.visits[0] || null;
    const safeGuests = latest
      ? normalizeGuestNames(
          latest.guestNames,
          matched.fullName,
          '',
          latest.numberOfVisitors || 1
        ).map((g) => ({ name: g.name, isLeader: g.isLeader }))
      : [];

    const rawNikInput = identityNumber && !String(identityNumber).includes('*')
      ? normalizeIdentityNumber(identityNumber)
      : '';
    const nikMatches = !rawNikInput || normalizeIdentityNumber(matched.identityNumber) === rawNikInput;
    const validInductions = nikMatches && matched.identityNumber
      ? await findAllValidInductionsForVisitor({
          fullName: matched.fullName,
          phone: matched.phone,
          identityNumber: matched.identityNumber
        })
      : [];

    return res.json({
      found: true,
      visitor: {
        fullName: matched.fullName,
        phone: matched.phone || '',
        email: matched.email || '',
        company: matched.company || '',
        hasSavedIdentity: Boolean(storedPhoto),
        identityHint: maskIdentity(matched.identityNumber),
        validInductions,
        lastVisit: latest
          ? {
              visitNumber: latest.visitNumber,
              createdAt: latest.createdAt,
              departmentId: latest.departmentId || '',
              departmentName: latest.department?.name || '',
              picUserId: latest.picUserId || '',
              picName: latest.picUser?.name || latest.picNameManual || '',
              purpose: latest.purpose || '',
              destinationArea: latest.destinationArea || 'OFFICE',
              entryGate: latest.entryGate || 'POS 1',
              workDescription: latest.workDescription || '',
              vehiclePlate: latest.vehiclePlate || '',
              numberOfVisitors: latest.numberOfVisitors || 1,
              guestNames: safeGuests
            }
          : null
      }
    });
  } catch (err) {
    console.error('[LookupVisitor Error]', err.message);
    return res.json({ found: false });
  }
});

// ============================================================
// PUBLIC: pendaftaran tamu walk-in (tanpa janji)
// ============================================================

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak pendaftaran dari perangkat ini. Silakan coba lagi nanti.' }
});

// Helper parsing & validasi daftar nama & identitas tamu rombongan
function parseGuestNames(leaderName, count, inputGuestNames, leaderIdentityNumber = '') {
  const total = Math.max(1, parseInt(count, 10) || 1);
  let rawList = [];

  if (Array.isArray(inputGuestNames)) {
    rawList = inputGuestNames;
  } else if (typeof inputGuestNames === 'string') {
    try {
      const parsed = JSON.parse(inputGuestNames);
      if (Array.isArray(parsed)) rawList = parsed;
    } catch {
      rawList = inputGuestNames.split('\n');
    }
  }

  const rawLeader = rawList[0];
  const leaderIdNum =
    String(leaderIdentityNumber || (typeof rawLeader === 'object' ? rawLeader?.identityNumber : '') || '').trim();
  const leaderIdType =
    (typeof rawLeader === 'object' && rawLeader?.identityType ? String(rawLeader.identityType).trim() : '') ||
    (leaderIdNum ? 'KTP' : '');

  const result = [
    {
      name: String(leaderName || '').trim(),
      badge: '',
      identityType: leaderIdType,
      identityNumber: leaderIdNum,
      isLeader: true
    }
  ];

  for (let i = 1; i < total; i++) {
    const rawItem = rawList[i];
    const isObj = typeof rawItem === 'object' && rawItem !== null;
    let nameStr = typeof rawItem === 'string' ? rawItem.trim() : (rawItem?.name ? String(rawItem.name).trim() : '');
    if (nameStr === '[object Object]' || nameStr === 'null' || nameStr === 'undefined') {
      nameStr = `Tamu ${i + 1}`;
    }
    if (!nameStr) {
      throw new Error(`Nama lengkap untuk Tamu ke-${i + 1} wajib diisi`);
    }

    let idType = isObj && rawItem.identityType ? String(rawItem.identityType).trim() : '';
    if (idType.toLowerCase() === 'others') {
      idType = rawItem.identityTypeCustom ? String(rawItem.identityTypeCustom).trim() : '';
    }

    const idNum = isObj && rawItem.identityNumber ? String(rawItem.identityNumber).trim() : '';

    result.push({
      name: nameStr,
      badge: '',
      identityType: idType || (idNum ? 'KTP' : ''),
      identityNumber: idNum,
      isLeader: false
    });
  }

  return { total, guestNames: result };
}

publicRouter.post('/register', registerLimiter, async (req, res) => {
  try {
    const {
      fullName,
      phone,
      email,
      company,
      identityNumber,
      identityPhoto,
      departmentId,
      picUserId,
      purpose,
      numberOfVisitors,
      guestNames,
      vehiclePlate,
      destinationArea,
      entryGate,
      entryGateOther,
      workDescription,
      useSavedIdentity
    } = req.body || {};

    if (!fullName || !phone || !String(company || '').trim() || !departmentId || !picUserId || !purpose) {
      return res.status(400).json({
        error: 'Nama, nomor WhatsApp, perusahaan/instansi, departemen, PIC, dan keperluan wajib diisi'
      });
    }

    const photoCheck = validateIdentityPhoto(identityPhoto);
    if (!photoCheck.ok) {
      return res.status(400).json({ error: photoCheck.error });
    }

    const cleanEmail = email ? normalizeEmail(email) : null;
    if (email && !cleanEmail) {
      return res.status(400).json({ error: 'Format alamat email tidak valid' });
    }

    let parsedVisitors;
    try {
      parsedVisitors = parseGuestNames(fullName, numberOfVisitors, guestNames, identityNumber);
    } catch (valErr) {
      return res.status(400).json({ error: valErr.message });
    }

    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone) {
      return res.status(400).json({ error: 'Nomor WhatsApp tidak valid. Contoh: 081234567890' });
    }

    const cleanName = String(fullName).trim().toLowerCase();

    // Verifikasi apakah tamu sudah pernah berkunjung sebelumnya dengan nama & WA atau Email sama
    const contactMatchOR = [{ phone: cleanPhone }];
    if (cleanEmail) {
      contactMatchOR.push({ email: { equals: cleanEmail, mode: 'insensitive' } });
    }
    const existingVisitors = await prisma.visitor.findMany({
      where: { OR: contactMatchOR },
      include: {
        visits: {
          orderBy: { createdAt: 'desc' },
          take: 2,
          select: { identityPhoto: true }
        }
      }
    });

    const matchedVisitor = existingVisitors.find(
      (v) => (v.fullName || '').trim().toLowerCase() === cleanName
    );

    const rawNikInput = identityNumber && !String(identityNumber).includes('*')
      ? String(identityNumber).replace(/[^0-9A-Za-z]/g, '').toUpperCase()
      : '';
    let finalPhoto = photoCheck.value || null;
    let finalNik = rawNikInput || null;

    if (matchedVisitor) {
      // Tamu berulang terverifikasi
      if (!finalPhoto && (useSavedIdentity || !identityPhoto)) {
        finalPhoto =
          matchedVisitor.identityPhoto ||
          matchedVisitor.visits?.find((vi) => !!vi.identityPhoto)?.identityPhoto ||
          null;
      }
      if (!finalNik) {
        finalNik = matchedVisitor.identityNumber || null;
      }
    } else {
      // Tamu baru atau nama berbeda dengan data yang ada pada nomor WhatsApp ini
      if (!finalPhoto || !finalNik) {
        return res.status(400).json({
          error:
            'Nama lengkap atau nomor WhatsApp belum terdaftar / berbeda. Tamu diwajibkan mengisi nomor identitas dan mengambil/mengunggah foto identitas.'
        });
      }
    }

    if (!finalNik) {
      return res.status(400).json({ error: 'Nomor identitas wajib diisi.' });
    }
    if (Array.isArray(parsedVisitors?.guestNames) && parsedVisitors.guestNames[0]) {
      parsedVisitors.guestNames[0].identityNumber = finalNik;
      if (!parsedVisitors.guestNames[0].identityType) parsedVisitors.guestNames[0].identityType = 'KTP';
    }

    const dept = await prisma.department.findUnique({ where: { id: departmentId } });
    if (!dept || !dept.isActive) {
      return res.status(400).json({ error: 'Departemen tujuan tidak valid' });
    }

    const pic = await prisma.user.findFirst({
      where: {
        id: picUserId,
        departmentId,
        isActive: true,
        canReceiveVisits: true,
        role: { in: ['PIC', 'ADMIN', 'MANAGEMENT'] }
      }
    });
    if (!pic) {
      return res.status(400).json({ error: 'PIC tidak valid atau tidak berada di departemen yang dipilih' });
    }

    let visitor;
    if (matchedVisitor) {
      visitor = await prisma.visitor.update({
        where: { id: matchedVisitor.id },
        data: {
          email: cleanEmail || matchedVisitor.email,
          company: company ? company.trim() : matchedVisitor.company,
          identityNumber: finalNik || matchedVisitor.identityNumber,
          identityPhoto: finalPhoto || matchedVisitor.identityPhoto
        }
      });
    } else {
      visitor = await prisma.visitor.create({
        data: {
          fullName: fullName.trim(),
          phone: cleanPhone,
          email: cleanEmail,
          company: company ? company.trim() : null,
          identityNumber: finalNik,
          identityPhoto: finalPhoto
        }
      });
    }

    const visitNumber = await generateVisitNumber();
    const token = newToken();

    const isPlantWork = destinationArea === 'PLANT_WORK';
    const cleanWorkDesc = isPlantWork && workDescription ? String(workDescription).trim() : null;
    const matchedInduction = isPlantWork
      ? await findValidInduction({
          fullName: visitor.fullName,
          phone: visitor.phone,
          identityNumber: visitor.identityNumber,
          purpose: purpose.trim(),
          workDescription: cleanWorkDesc
        })
      : null;

    const visit = await prisma.visit.create({
      data: {
        visitNumber,
        visitorId: visitor.id,
        visitType: 'WALK_IN',
        status: 'WAITING_VALIDATION',
        departmentId: dept.id,
        picUserId: pic.id,
        picNameManual: pic.name,
        purpose: purpose.trim(),
        scheduledDate: new Date(),
        numberOfVisitors: parsedVisitors.total,
        guestNames: parsedVisitors.guestNames,
        vehiclePlate: vehiclePlate ? String(vehiclePlate).trim().toUpperCase() : null,
        identityPhoto: finalPhoto,
        destinationArea: isPlantWork ? 'PLANT_WORK' : 'OFFICE',
        entryGate: resolveEntryGate(entryGate, entryGateOther),
        workDescription: cleanWorkDesc,
        requiresInduction: isPlantWork,
        inductionStatus: isPlantWork ? (matchedInduction ? 'COMPLETED' : 'WAITING_INDUCTION') : 'NOT_REQUIRED',
        inductionAt: isPlantWork && matchedInduction ? matchedInduction.visit.inductionAt : null,
        inductionValidUntil: isPlantWork && matchedInduction ? matchedInduction.validUntil : null,
        inductionById: isPlantWork && matchedInduction ? matchedInduction.visit.inductionById : null,
        inductionNotes: isPlantWork && matchedInduction
          ? `Otomatis valid dari kunjungan ${matchedInduction.visit.visitNumber}`
          : null,
        tokens: { create: { token, type: 'CHECK_IN' } }
      },
      include: VISIT_INCLUDE
    });

    const url = passUrl(token, req);
    const dataUrl = await qrDataUrl(url);
    const walkInQrBuf = await qrImageBuffer(url);

    notify({
      visitId: visit.id,
      recipient: cleanPhone,
      type: 'GUEST_WALKIN_PASS',
      message: msg.guestWalkInPass({
        name: visitor.fullName,
        company: visitor.company,
        visitNumber: visit.visitNumber,
        department: dept.name,
        purpose: visit.purpose,
        passUrl: url,
        guestNames: visit.guestNames,
        requiresInduction: !!visit.requiresInduction,
        inductionStatus: visit.inductionStatus,
        inductionValidUntil: visit.inductionValidUntil,
        workDescription: visit.workDescription
      }),
      imageBuffer: walkInQrBuf
    });

    if (visitor.email) {
      const tpl = mailTpl.guestWalkInPassEmail({
        name: visitor.fullName,
        company: visitor.company,
        visitNumber: visit.visitNumber,
        department: dept.name,
        purpose: visit.purpose,
        passUrl: url,
        guestNames: visit.guestNames,
        qrBuffer: walkInQrBuf,
        requiresInduction: !!visit.requiresInduction,
        inductionStatus: visit.inductionStatus,
        inductionValidUntil: visit.inductionValidUntil,
        workDescription: visit.workDescription
      });
      notifyEmail({
        visitId: visit.id,
        recipient: visitor.email,
        type: 'GUEST_WALKIN_PASS',
        ...tpl
      });
    }

    res.status(201).json({
      visitNumber: visit.visitNumber,
      passToken: token,
      passUrl: url,
      qrDataUrl: dataUrl,
      visit: formatVisit(visit, null)
    });
  } catch (err) {
    console.error('[Register] error:', err);
    res.status(500).json({ error: 'Gagal memproses pendaftaran tamu' });
  }
});

// ============================================================
// PUBLIC: halaman pass tamu (berdasarkan token acak, bukan nomor kunjungan)
// ============================================================

publicRouter.get('/pass/:token', optionalAuthenticate, async (req, res) => {
  try {
    const tokenRow = await prisma.qrToken.findUnique({
      where: { token: req.params.token },
      include: { visit: { include: VISIT_INCLUDE } }
    });

    if (!tokenRow) return res.status(404).json({ error: 'Barcode pass tidak valid atau tidak ditemukan' });
    if (tokenRow.expiresAt && new Date(tokenRow.expiresAt) < new Date()) {
      return res.status(410).json({ error: 'Barcode pass telah kedaluwarsa' });
    }

    const canSeePii = ['DEV', 'ADMIN', 'SECURITY'].includes(req.user?.role);

    const visit = tokenRow.visit;
    const tokenType = tokenRow.type; // 'CHECK_IN' | 'CHECK_OUT'

    let action = 'NONE';
    if (tokenType === 'CHECK_IN') {
      if (['WAITING_VALIDATION', 'APPROVED'].includes(visit.status) && !tokenRow.isUsed) {
        action = 'CHECK_IN';
      } else if (visit.status === 'CHECKED_IN') {
        action = 'ALREADY_CHECKED_IN';
      } else if (visit.status === 'CHECKED_OUT') {
        action = 'ALREADY_CHECKED_OUT';
      }
    } else if (tokenType === 'CHECK_OUT') {
      if (visit.status === 'CHECKED_IN' && !tokenRow.isUsed) {
        action = 'CHECK_OUT';
      } else if (visit.status === 'CHECKED_OUT' || tokenRow.isUsed) {
        action = 'CHECKOUT_SUCCESS';
      } else {
        action = 'INVALID';
      }
    }

    // Ambil daftar PIC departemen untuk validasi langsung jika status check-in
    let pics = [];
    if (visit.departmentId && action === 'CHECK_IN') {
      pics = await prisma.user.findMany({
        where: {
          departmentId: visit.departmentId,
          isActive: true,
          canReceiveVisits: true,
          role: { in: ['PIC', 'ADMIN', 'MANAGEMENT'] }
        },
        select: { id: true, name: true },
        orderBy: { name: 'asc' }
      });
    }

    const rawPhoto = visit.identityPhoto || visit.visitor.identityPhoto || null;
    const rawGuests = normalizeGuestNames(
      visit.guestNames,
      visit.visitor?.fullName,
      visit.badgeNumber,
      visit.numberOfVisitors,
      canSeePii ? (visit.visitor?.identityNumber || '') : ''
    );
    const safeGuests = canSeePii
      ? rawGuests
      : rawGuests.map(({ identityNumber: _id, ...rest }) => rest);

    let checkOutData = {};
    if (visit.status === 'CHECKED_IN') {
      const outTokenRow = activeToken(visit, 'CHECK_OUT');
      if (outTokenRow) {
        const outUrl = passUrl(outTokenRow.token, req);
        checkOutData = {
          checkOutToken: outTokenRow.token,
          checkOutUrl: outUrl,
          checkOutQrDataUrl: await qrDataUrl(outUrl)
        };
      }
    }

    res.json({
      id: visit.id,
      token: req.params.token,
      tokenType,
      isUsed: tokenRow.isUsed,
      visitNumber: visit.visitNumber,
      visitorName: visit.visitor.fullName,
      company: visit.visitor.company,
      phone: canSeePii ? visit.visitor.phone : maskPhone(visit.visitor.phone),
      identityNumber: canSeePii ? visit.visitor.identityNumber : maskIdentity(visit.visitor.identityNumber),
      identityPhoto: canSeePii ? rawPhoto : null,
      hasIdentityPhoto: Boolean(rawPhoto),
      department: visit.department.name,
      departmentId: visit.departmentId,
      picUserId: visit.picUserId,
      picName: visit.picUser?.name || visit.picNameManual,
      purpose: visit.purpose,
      scheduledDate: visit.scheduledDate,
      expectedTime: visit.expectedTime,
      numberOfVisitors: visit.numberOfVisitors || 1,
      guestNames: safeGuests,
      vehiclePlate: visit.vehiclePlate,
      badgeNumber: visit.badgeNumber,
      note: visit.note,
      status: visit.status,
      action,
      pics,
      destinationArea: visit.destinationArea || 'OFFICE',
      entryGate: visit.entryGate || 'POS 1',
      workDescription: visit.workDescription || null,
      requiresInduction: !!visit.requiresInduction,
      inductionStatus:
        visit.inductionStatus && visit.inductionStatus !== 'NOT_REQUIRED'
          ? visit.inductionStatus
          : (visit.requiresInduction ? 'PENDING' : 'NOT_REQUIRED'),
      inductionAt: visit.inductionAt || null,
      inductionValidUntil: visit.inductionValidUntil || null,
      inductionByName: visit.inductionBy?.name || null,
      qrDataUrl: await qrDataUrl(passUrl(tokenRow.token, req)),
      ...checkOutData,
      checkInAt: visit.checkInAt,
      checkOutAt: visit.checkOutAt
    });
  } catch (err) {
    console.error('[Pass] error:', err.message);
    res.status(500).json({ error: 'Gagal memuat pass' });
  }
});

// ============================================================
// PUBLIC VALIDATION: Check-In langsung dari scan open camera
// ============================================================
publicRouter.post('/pass/:token/check-in', async (req, res) => {
  try {
    const tokenRow = await prisma.qrToken.findUnique({
      where: { token: req.params.token },
      include: { visit: { include: VISIT_INCLUDE } }
    });

    if (!tokenRow) return res.status(404).json({ error: 'Barcode pass tidak valid atau tidak ditemukan' });

    // ATURAN KETAT: Hanya token tipe CHECK_IN dan belum pernah digunakan yang boleh validasi masuk
    if (tokenRow.type !== 'CHECK_IN') {
      return res.status(400).json({ error: 'Barcode ini bukan barcode validasi masuk (Check-In)' });
    }

    if (tokenRow.isUsed) {
      return res.status(409).json({ error: 'Barcode check-in ini sudah pernah divalidasi sebelumnya' });
    }

    const existing = tokenRow.visit;

    if (!['WAITING_VALIDATION', 'APPROVED'].includes(existing.status)) {
      return res.status(409).json({
        error:
          existing.status === 'CHECKED_IN'
            ? 'Tamu sudah tercatat check-in di dalam pabrik'
            : `Kunjungan berstatus ${existing.status} tidak dapat divalidasi`
      });
    }

    const { picUserId, badgeNumber, badges, guestNames, note, identityNumber, identityPhoto } = req.body || {};
    const picId = picUserId || existing.picUserId;
    if (!picId) return res.status(400).json({ error: 'PIC / Orang yang dituju wajib dipilih' });

    const pic = await prisma.user.findUnique({ where: { id: picId } });
    if (!pic || !pic.isActive) return res.status(400).json({ error: 'PIC tidak valid atau tidak aktif' });

    // Validasi identitas tamu: jika PIC belum melampirkan foto identitas, Security wajib melampirkannya saat check-in
    const photoCheck = validateIdentityPhoto(identityPhoto);
    if (!photoCheck.ok) {
      return res.status(400).json({ error: photoCheck.error });
    }
    const existingPhoto = existing.identityPhoto || existing.visitor?.identityPhoto;
    const finalPhoto = photoCheck.value || existingPhoto || null;
    const finalNumber =
      identityNumber && !String(identityNumber).includes('*')
        ? String(identityNumber).replace(/[^0-9A-Za-z]/g, '').toUpperCase()
        : (existing.visitor?.identityNumber || null);

    if (!finalPhoto) {
      return res.status(400).json({
        error: 'Foto identitas tamu (KTP/SIM/Paspor) belum ada. Petugas Security wajib mengambil foto identitas tamu.'
      });
    }

    const { finalBadgeNumber, updatedGuestNames } = processCheckInBadges(existing, badgeNumber, badges, guestNames);

    const checkOutToken = newToken();
    const now = new Date();

    const visit = await prisma.$transaction(async (tx) => {
      await tx.qrToken.updateMany({
        where: { visitId: existing.id, type: 'CHECK_IN', isUsed: false },
        data: { isUsed: true, usedAt: now }
      });

      await tx.qrToken.create({
        data: { visitId: existing.id, token: checkOutToken, type: 'CHECK_OUT' }
      });

      if (identityPhoto || identityNumber) {
        await tx.visitor.update({
          where: { id: existing.visitorId },
          data: {
            ...(identityNumber ? { identityNumber: finalNumber } : {}),
            ...(identityPhoto ? { identityPhoto: finalPhoto } : {})
          }
        });
      }

      return tx.visit.update({
        where: { id: existing.id },
        data: {
          status: 'CHECKED_IN',
          checkInAt: now,
          identityPhoto: finalPhoto,
          picUserId: pic.id,
          badgeNumber: finalBadgeNumber,
          guestNames: updatedGuestNames || existing.guestNames,
          note: note || existing.note
        },
        include: VISIT_INCLUDE
      });
    });

    await notifyCheckIn(visit, req);

    const outUrl = passUrl(checkOutToken, req);
    const outQr = await qrDataUrl(outUrl);

    res.json({
      ok: true,
      status: 'CHECKED_IN',
      action: 'CHECKIN_SUCCESS',
      checkInAt: visit.checkInAt,
      badgeNumber: visit.badgeNumber,
      checkOutToken,
      checkOutUrl: outUrl,
      checkOutQrDataUrl: outQr,
      message: 'Validasi Check-In Berhasil! Tamu resmi diizinkan memasuki kawasan pabrik.'
    });
  } catch (err) {
    console.error('[PublicCheckIn] error:', err);
    res.status(500).json({ error: 'Gagal memproses check-in' });
  }
});

// ============================================================
// PUBLIC VALIDATION: Check-Out langsung dari scan open camera
// ============================================================
publicRouter.post('/pass/:token/check-out', async (req, res) => {
  try {
    const tokenRow = await prisma.qrToken.findUnique({
      where: { token: req.params.token },
      include: { visit: { include: VISIT_INCLUDE } }
    });

    if (!tokenRow) return res.status(404).json({ error: 'Barcode pass tidak valid atau tidak ditemukan' });

    // ATURAN KETAT: Hanya token tipe CHECK_OUT dan belum pernah digunakan yang boleh validasi keluar
    if (tokenRow.type !== 'CHECK_OUT') {
      return res.status(400).json({
        error: 'Barcode ini bukan barcode check-out. Harap scan barcode khusus check-out yang dikirimkan ke WhatsApp tamu saat keluar.'
      });
    }

    if (tokenRow.isUsed) {
      return res.status(409).json({ error: 'Barcode check-out ini sudah pernah digunakan' });
    }

    const existing = tokenRow.visit;

    if (existing.status !== 'CHECKED_IN') {
      return res.status(409).json({ error: 'Tamu belum check-in atau sudah menyelesaikan check-out' });
    }

    const now = new Date();

    const visit = await prisma.$transaction(async (tx) => {
      await tx.qrToken.updateMany({
        where: { visitId: existing.id, type: 'CHECK_OUT', isUsed: false },
        data: { isUsed: true, usedAt: now }
      });

      return tx.visit.update({
        where: { id: existing.id },
        data: { status: 'CHECKED_OUT', checkOutAt: now },
        include: VISIT_INCLUDE
      });
    });

    await notifyCheckOut(visit);

    res.json({
      ok: true,
      status: 'CHECKED_OUT',
      action: 'CHECKOUT_SUCCESS',
      checkOutAt: visit.checkOutAt,
      message: 'Check-Out Berhasil! Kunjungan tamu telah selesai.'
    });
  } catch (err) {
    console.error('[PublicCheckOut] error:', err);
    res.status(500).json({ error: 'Gagal memproses check-out' });
  }
});

// ============================================================
// PIC / ADMIN: pendaftaran tamu dengan janji (pre-registration)
// ============================================================

router.post('/', authenticate, requireFeature('visit.create', 'Anda tidak dapat membuat janji temu'), async (req, res) => {
  try {
    const {
      fullName,
      phone,
      email,
      company,
      identityNumber,
      identityPhoto,
      departmentId,
      picUserId,
      purpose,
      scheduledDate,
      expectedTime,
      numberOfVisitors,
      guestNames,
      vehiclePlate,
      destinationArea,
      entryGate,
      entryGateOther,
      workDescription
    } = req.body || {};

    if (!fullName || !phone || !String(identityNumber || '').trim() || !String(company || '').trim() || !purpose || !scheduledDate) {
      return res.status(400).json({
        error: 'Nama tamu, nomor WhatsApp, nomor identitas, perusahaan/instansi, keperluan, dan tanggal wajib diisi'
      });
    }

    const cleanEmail = email ? normalizeEmail(email) : null;
    if (email && !cleanEmail) {
      return res.status(400).json({ error: 'Format alamat email tamu tidak valid' });
    }

    let parsedVisitors;
    try {
      parsedVisitors = parseGuestNames(fullName, numberOfVisitors, guestNames, identityNumber);
    } catch (valErr) {
      return res.status(400).json({ error: valErr.message });
    }

    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone) return res.status(400).json({ error: 'Nomor WhatsApp tamu tidak valid' });

    // PIC hanya boleh membuat janji untuk dirinya sendiri; ADMIN / DEV boleh memilih PIC lain
    const resolvedPicId = ['DEV', 'ADMIN'].includes(req.user.role) ? picUserId || req.user.id : req.user.id;
    const pic = await prisma.user.findUnique({ where: { id: resolvedPicId } });
    if (!pic || !pic.isActive) return res.status(400).json({ error: 'PIC tidak valid' });
    if (!pic.phone) return res.status(400).json({ error: 'PIC belum memiliki nomor WhatsApp' });

    const deptId = departmentId || pic.departmentId;
    if (!deptId) return res.status(400).json({ error: 'Departemen tujuan wajib dipilih' });
    const dept = await prisma.department.findUnique({ where: { id: deptId } });
    if (!dept || !dept.isActive) return res.status(400).json({ error: 'Departemen tujuan tidak valid' });

    const cleanName = String(fullName).trim().toLowerCase();

    // Verifikasi apakah tamu sudah pernah berkunjung sebelumnya dengan nama & WA atau Email sama
    const contactMatchOR = [{ phone: cleanPhone }];
    if (cleanEmail) {
      contactMatchOR.push({ email: { equals: cleanEmail, mode: 'insensitive' } });
    }
    const existingVisitors = await prisma.visitor.findMany({
      where: { OR: contactMatchOR },
      include: {
        visits: {
          orderBy: { createdAt: 'desc' },
          take: 2,
          select: { identityPhoto: true }
        }
      }
    });

    const matchedVisitor = existingVisitors.find(
      (v) => (v.fullName || '').trim().toLowerCase() === cleanName
    );

    const rawNikInput = identityNumber && !String(identityNumber).includes('*')
      ? String(identityNumber).replace(/[^0-9A-Za-z]/g, '').toUpperCase()
      : '';
    let finalPhoto = identityPhoto || null;
    let finalNik = rawNikInput || null;

    if (matchedVisitor) {
      if (!finalPhoto) {
        finalPhoto =
          matchedVisitor.identityPhoto ||
          matchedVisitor.visits?.find((vi) => !!vi.identityPhoto)?.identityPhoto ||
          null;
      }
      if (!finalNik) {
        finalNik = matchedVisitor.identityNumber || null;
      }
    }
    if (finalNik && Array.isArray(parsedVisitors?.guestNames) && parsedVisitors.guestNames[0]) {
      parsedVisitors.guestNames[0].identityNumber = finalNik;
      if (!parsedVisitors.guestNames[0].identityType) parsedVisitors.guestNames[0].identityType = 'KTP';
    }

    let visitor;
    if (matchedVisitor) {
      visitor = await prisma.visitor.update({
        where: { id: matchedVisitor.id },
        data: {
          email: cleanEmail || matchedVisitor.email,
          company: company ? company.trim() : matchedVisitor.company,
          identityNumber: finalNik || matchedVisitor.identityNumber,
          identityPhoto: finalPhoto || matchedVisitor.identityPhoto
        }
      });
    } else {
      visitor = await prisma.visitor.create({
        data: {
          fullName: fullName.trim(),
          phone: cleanPhone,
          email: cleanEmail,
          company: company ? company.trim() : null,
          identityNumber: finalNik,
          identityPhoto: finalPhoto
        }
      });
    }

    const visitNumber = await generateVisitNumber();
    const token = newToken();
    const when = new Date(scheduledDate);

    const isPlantWork = destinationArea === 'PLANT_WORK';
    const cleanWorkDesc = isPlantWork && workDescription ? String(workDescription).trim() : null;
    const matchedInduction = isPlantWork
      ? await findValidInduction({
          fullName: visitor.fullName,
          phone: visitor.phone,
          identityNumber: visitor.identityNumber,
          purpose: purpose.trim(),
          workDescription: cleanWorkDesc
        })
      : null;

    const visit = await prisma.visit.create({
      data: {
        visitNumber,
        visitorId: visitor.id,
        visitType: 'PRE_REGISTERED',
        status: 'APPROVED',
        identityPhoto: finalPhoto,
        departmentId: dept.id,
        picUserId: pic.id,
        purpose: purpose.trim(),
        scheduledDate: when,
        expectedTime: expectedTime || '09:00',
        numberOfVisitors: parsedVisitors.total,
        guestNames: parsedVisitors.guestNames,
        vehiclePlate: vehiclePlate ? String(vehiclePlate).trim().toUpperCase() : null,
        destinationArea: isPlantWork ? 'PLANT_WORK' : 'OFFICE',
        entryGate: resolveEntryGate(entryGate, entryGateOther),
        workDescription: cleanWorkDesc,
        requiresInduction: isPlantWork,
        inductionStatus: isPlantWork ? (matchedInduction ? 'COMPLETED' : 'WAITING_INDUCTION') : 'NOT_REQUIRED',
        inductionAt: isPlantWork && matchedInduction ? matchedInduction.visit.inductionAt : null,
        inductionValidUntil: isPlantWork && matchedInduction ? matchedInduction.validUntil : null,
        inductionById: isPlantWork && matchedInduction ? matchedInduction.visit.inductionById : null,
        inductionNotes: isPlantWork && matchedInduction
          ? `Otomatis valid dari kunjungan ${matchedInduction.visit.visitNumber}`
          : null,
        tokens: { create: { token, type: 'CHECK_IN' } }
      },
      include: VISIT_INCLUDE
    });

    const url = passUrl(token, req);
    const preRegQrBuf = await qrImageBuffer(url);
    notify({
      visitId: visit.id,
      recipient: cleanPhone,
      type: 'GUEST_PREREGISTER_PASS',
      message: msg.guestPreRegisteredPass({
        name: visitor.fullName,
        company: visitor.company,
        visitNumber: visit.visitNumber,
        department: dept.name,
        picName: pic.name,
        purpose: visit.purpose,
        date: when,
        time: visit.expectedTime,
        passUrl: url,
        guestNames: visit.guestNames,
        requiresInduction: !!visit.requiresInduction,
        inductionStatus: visit.inductionStatus,
        inductionValidUntil: visit.inductionValidUntil,
        workDescription: visit.workDescription
      }),
      imageBuffer: preRegQrBuf
    });

    if (visitor.email) {
      const tpl = mailTpl.guestPreRegisteredPassEmail({
        name: visitor.fullName,
        company: visitor.company,
        visitNumber: visit.visitNumber,
        department: dept.name,
        picName: pic.name,
        purpose: visit.purpose,
        date: when,
        time: visit.expectedTime,
        passUrl: url,
        guestNames: visit.guestNames,
        qrBuffer: preRegQrBuf,
        requiresInduction: !!visit.requiresInduction,
        inductionStatus: visit.inductionStatus,
        inductionValidUntil: visit.inductionValidUntil,
        workDescription: visit.workDescription
      });
      notifyEmail({
        visitId: visit.id,
        recipient: visitor.email,
        type: 'GUEST_PREREGISTER_PASS',
        ...tpl
      });
    }

    res.status(201).json({ ...formatVisit(visit, req.user), passUrl: url, qrDataUrl: await qrDataUrl(url) });
  } catch (err) {
    console.error('[PreRegister] error:', err);
    res.status(500).json({ error: 'Gagal membuat janji kunjungan' });
  }
});

// ============================================================
// SECURITY: scan barcode
// ============================================================

const scanLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak scan. Mohon tunggu sebentar.' }
});

router.post('/scan', authenticate, allow(['ADMIN', 'SECURITY']), scanLimiter, async (req, res) => {
  try {
    const raw = String(req.body?.code || '').trim();
    if (!raw) return res.status(400).json({ error: 'Kode barcode kosong' });

    // QR bisa berisi URL pass (?token=) atau token mentah
    let token = raw;
    try {
      if (raw.startsWith('http')) token = new URL(raw).pathname.split('/').pop();
    } catch {
      /* pakai raw */
    }

    let tokenRow = await prisma.qrToken.findUnique({
      where: { token },
      include: { visit: { include: VISIT_INCLUDE } }
    });

    let visit = tokenRow?.visit || null;

    // Fallback: security mengetik nomor kunjungan secara manual
    if (!visit) {
      visit = await prisma.visit.findUnique({ where: { visitNumber: raw.toUpperCase() }, include: VISIT_INCLUDE });
    }

    if (!visit) return res.status(404).json({ error: 'Barcode tidak dikenali atau kunjungan tidak ditemukan' });

    const warnings = [];
    let action = 'NONE';

    if (visit.status === 'WAITING_VALIDATION' || visit.status === 'APPROVED') {
      action = 'CHECK_IN';
    } else if (visit.status === 'CHECKED_IN') {
      action = 'CHECK_OUT';
      if (tokenRow && tokenRow.type === 'CHECK_IN') {
        warnings.push('Barcode yang dipindai adalah barcode check-in, bukan barcode check-out.');
      }
    } else if (visit.status === 'CHECKED_OUT') {
      action = 'DONE';
      warnings.push('Tamu ini sudah menyelesaikan check-out.');
    } else if (visit.status === 'REJECTED' || visit.status === 'CANCELLED') {
      action = 'BLOCKED';
      warnings.push(`Kunjungan berstatus ${visit.status} — tamu tidak boleh masuk.`);
    }

    if (tokenRow?.isUsed) warnings.push('Barcode ini sudah pernah dipakai.');
    if (tokenRow?.expiresAt && new Date() > new Date(tokenRow.expiresAt)) {
      warnings.push('Barcode sudah kedaluwarsa.');
    }

    res.json({ visit: formatVisit(visit, req.user), action, warnings });
  } catch (err) {
    console.error('[Scan] error:', err);
    res.status(500).json({ error: 'Gagal memverifikasi barcode' });
  }
});

// ============================================================
// SECURITY: check-in (validasi + pilih PIC + notifikasi WhatsApp)
// ============================================================

router.post('/:id/check-in', authenticate, allow(['ADMIN', 'SECURITY']), async (req, res) => {
  try {
    const { picUserId, badgeNumber, badges, guestNames, note } = req.body || {};

    const existing = await prisma.visit.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Kunjungan tidak ditemukan' });

    if (!['WAITING_VALIDATION', 'APPROVED'].includes(existing.status)) {
      return res.status(409).json({
        error:
          existing.status === 'CHECKED_IN'
            ? 'Tamu sudah tercatat check-in'
            : `Kunjungan berstatus ${existing.status} tidak dapat di-check-in`
      });
    }

    // PIC wajib dipilih agar notifikasi WhatsApp dapat dikirim
    const picId = picUserId || existing.picUserId;
    if (!picId) return res.status(400).json({ error: 'PIC / user yang dituju wajib dipilih' });

    const pic = await prisma.user.findUnique({ where: { id: picId } });
    if (!pic || !pic.isActive) return res.status(400).json({ error: 'PIC tidak valid atau tidak aktif' });
    if (!pic.phone) return res.status(400).json({ error: `PIC ${pic.name} belum memiliki nomor WhatsApp` });

    const { finalBadgeNumber, updatedGuestNames } = processCheckInBadges(existing, badgeNumber, badges, guestNames);

    const checkOutToken = newToken();
    const now = new Date();

    const visit = await prisma.$transaction(async (tx) => {
      await tx.qrToken.updateMany({
        where: { visitId: existing.id, type: 'CHECK_IN', isUsed: false },
        data: { isUsed: true, usedAt: now }
      });

      await tx.qrToken.create({
        data: { visitId: existing.id, token: checkOutToken, type: 'CHECK_OUT' }
      });

      return tx.visit.update({
        where: { id: existing.id },
        data: {
          status: 'CHECKED_IN',
          checkInAt: now,
          checkInById: req.user.id,
          picUserId: pic.id,
          badgeNumber: finalBadgeNumber,
          guestNames: updatedGuestNames || existing.guestNames,
          note: note || existing.note
        },
        include: VISIT_INCLUDE
      });
    });

    await notifyCheckIn(visit, req);

    const outUrl = passUrl(checkOutToken, req);
    const outQr = await qrDataUrl(outUrl);

    res.json({
      ...formatVisit(visit, req.user),
      guestPassUrl: outUrl,
      checkOutToken,
      checkOutUrl: outUrl,
      checkOutQrDataUrl: outQr,
      picNotified: pic.name
    });
  } catch (err) {
    console.error('[CheckIn] error:', err);
    res.status(500).json({ error: 'Gagal memproses check-in' });
  }
});

// ============================================================
// SECURITY: check-out
// ============================================================

router.post('/:id/check-out', authenticate, allow(['ADMIN', 'SECURITY']), async (req, res) => {
  try {
    const existing = await prisma.visit.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Kunjungan tidak ditemukan' });
    if (existing.status !== 'CHECKED_IN') {
      return res.status(409).json({ error: 'Tamu belum check-in atau sudah check-out' });
    }

    const now = new Date();

    const visit = await prisma.$transaction(async (tx) => {
      await tx.qrToken.updateMany({
        where: { visitId: existing.id, type: 'CHECK_OUT', isUsed: false },
        data: { isUsed: true, usedAt: now }
      });

      return tx.visit.update({
        where: { id: existing.id },
        data: { status: 'CHECKED_OUT', checkOutAt: now, checkOutById: req.user.id },
        include: VISIT_INCLUDE
      });
    });

    await notifyCheckOut(visit);
    res.json(formatVisit(visit, req.user));
  } catch (err) {
    console.error('[CheckOut] error:', err);
    res.status(500).json({ error: 'Gagal memproses check-out' });
  }
});

// ============================================================
// SECURITY: tolak tamu walk-in
// ============================================================

router.post('/:id/reject', authenticate, allow(['ADMIN', 'SECURITY']), async (req, res) => {
  try {
    const { reason } = req.body || {};
    const existing = await prisma.visit.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Kunjungan tidak ditemukan' });
    if (!['WAITING_VALIDATION', 'APPROVED'].includes(existing.status)) {
      return res.status(409).json({ error: 'Kunjungan ini tidak dapat ditolak' });
    }

    const visit = await prisma.visit.update({
      where: { id: existing.id },
      data: { status: 'REJECTED', cancelReason: reason || 'Ditolak oleh Security' },
      include: VISIT_INCLUDE
    });
    res.json(formatVisit(visit, req.user));
  } catch {
    res.status(500).json({ error: 'Gagal menolak kunjungan' });
  }
});

// ============================================================
// PIC / ADMIN: batalkan janji sebelum tamu datang
// ============================================================

router.post('/:id/cancel', authenticate, requireFeature('visit.cancel', 'Anda tidak dapat membatalkan kunjungan'), async (req, res) => {
  try {
    const { reason } = req.body || {};
    const existing = await prisma.visit.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Kunjungan tidak ditemukan' });
    if (existing.status === 'WAITING_VALIDATION') {
      if (existing.picUserId !== req.user.id) {
        return res.status(403).json({
          error: 'Kunjungan berstatus Menunggu Validasi hanya dapat dibatalkan oleh PIC/user yang dituju.'
        });
      }
    } else if (req.user.role === 'PIC' && existing.picUserId !== req.user.id) {
      return res.status(403).json({ error: 'Anda hanya dapat membatalkan janji kunjungan Anda sendiri' });
    }
    if (!['WAITING_VALIDATION', 'APPROVED'].includes(existing.status)) {
      return res.status(409).json({ error: 'Kunjungan yang sudah check-in tidak dapat dibatalkan' });
    }

    const visit = await prisma.visit.update({
      where: { id: existing.id },
      data: { status: 'CANCELLED', cancelReason: reason || 'Dibatalkan oleh PIC' },
      include: VISIT_INCLUDE
    });
    res.json(formatVisit(visit, req.user));
  } catch {
    res.status(500).json({ error: 'Gagal membatalkan kunjungan' });
  }
});

// ============================================================
// LIST & DETAIL
// ============================================================

router.get('/', authenticate, async (req, res) => {
  try {
    if (!req.user.features?.['page.visits'] && !req.user.features?.['page.reports']) {
      return res.status(403).json({ error: 'Fitur Data Kunjungan tidak aktif untuk akun Anda' });
    }

    const { status, date, startDate, endDate, search, departmentId, page = 1, limit = 25, lite, includeStats } = req.query;
    const take = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 1000);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;
    const isLite = lite === '1' || lite === 'true';
    const wantStats = includeStats === '1' || includeStats === 'true';

    const where = {};
    if (req.user.role === 'PIC') {
      where.picUserId = req.user.id;
    }
    const andClauses = [];

    if (status && status !== 'ALL') {
      if (status === 'WAITING_INDUCTION') {
        where.status = 'CHECKED_IN';
        where.requiresInduction = true;
        where.inductionStatus = { not: 'COMPLETED' };
      } else {
        where.status = status;
      }
    }
    if (departmentId) where.departmentId = departmentId;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        where.createdAt.gte = wibDayRange(startDate).start;
      }
      if (endDate) {
        where.createdAt.lte = wibDayRange(endDate).end;
      }
    } else if (date) {
      const { start, end } = wibDayRange(date);
      andClauses.push({
        OR: [
          { createdAt: { gte: start, lte: end } },
          { scheduledDate: { gte: start, lte: end } },
          { checkInAt: { gte: start, lte: end } }
        ]
      });
    }

    if (search && String(search).trim()) {
      const searchOr = await buildVisitSearchOR(search);
      if (searchOr) {
        andClauses.push({ OR: searchOr });
      }
    }

    if (andClauses.length > 0) {
      where.AND = andClauses;
    }

    const listQuery = isLite
      ? prisma.visit.findMany({
          where,
          select: VISIT_LITE_SELECT,
          orderBy: { createdAt: 'desc' },
          take,
          skip
        })
      : prisma.visit.findMany({
          where,
          include: VISIT_INCLUDE,
          orderBy: { createdAt: 'desc' },
          take,
          skip
        });

    const onsiteQuery = wantStats
      ? where.status && where.status !== 'CHECKED_IN'
        ? Promise.resolve({ _sum: { numberOfVisitors: 0 } })
        : prisma.visit.aggregate({
            where: { ...where, status: 'CHECKED_IN' },
            _sum: { numberOfVisitors: true }
          })
      : Promise.resolve(null);

    const durationQuery = wantStats
      ? prisma.visit.findMany({
          where: { ...where, checkInAt: { not: null } },
          select: { checkInAt: true, checkOutAt: true }
        })
      : Promise.resolve(null);

    const [rows, totalVisits, aggr, onsiteAggr, durationRows] = await Promise.all([
      listQuery,
      prisma.visit.count({ where }),
      prisma.visit.aggregate({
        where,
        _sum: { numberOfVisitors: true }
      }),
      onsiteQuery,
      durationQuery
    ]);

    const totalVisitors = aggr._sum?.numberOfVisitors || totalVisits;
    let summary;
    if (wantStats) {
      const nowMs = Date.now();
      let avgDurationMinutes = null;
      if (durationRows && durationRows.length > 0) {
        const totalMins = durationRows.reduce((acc, r) => {
          const endMs = r.checkOutAt ? new Date(r.checkOutAt).getTime() : nowMs;
          return acc + Math.max(0, Math.floor((endMs - new Date(r.checkInAt).getTime()) / 60000));
        }, 0);
        avgDurationMinutes = Math.round(totalMins / durationRows.length);
      }
      summary = {
        totalVisitors,
        totalVisits,
        totalOnsite: onsiteAggr?._sum?.numberOfVisitors || 0,
        avgDurationMinutes
      };
    }

    res.json({
      data: rows.map((v) => formatVisit(v, req.user)),
      total: totalVisitors,
      totalVisitors,
      totalVisits,
      page: currentPage,
      pages: Math.ceil(totalVisits / take) || 1,
      ...(summary ? { summary } : {})
    });
  } catch (err) {
    console.error('[Visits] list error:', err.message);
    res.status(500).json({ error: 'Gagal memuat daftar kunjungan' });
  }
});

router.get('/:id', authenticate, async (req, res) => {
  if (!req.user.features?.['page.visits'] && !req.user.features?.['page.reports'] && !req.user.features?.['page.dashboard']) {
    return res.status(403).json({ error: 'Fitur Data Kunjungan tidak aktif untuk akun Anda' });
  }
  const visit = await prisma.visit.findUnique({ where: { id: req.params.id }, include: VISIT_INCLUDE });
  if (!visit) return res.status(404).json({ error: 'Kunjungan tidak ditemukan' });
  if (req.user.role === 'PIC' && visit.picUserId !== req.user.id) {
    return res.status(403).json({ error: 'Anda tidak memiliki akses ke kunjungan ini' });
  }
  res.json(formatVisit(visit, req.user));
});

// ============================================================
// BARCODE KUNJUNGAN (KHUSUS DEPARTEMEN TERKAIT / ADMIN)
// ============================================================

function resolveVisitBarcodeToken(visit) {
  if (visit.status === 'CHECKED_IN') {
    const outTok = activeToken(visit, 'CHECK_OUT');
    if (outTok) return { tokenRow: outTok, tokenType: 'CHECK_OUT' };
  }
  const inTok = activeToken(visit, 'CHECK_IN');
  if (inTok) return { tokenRow: inTok, tokenType: 'CHECK_IN' };
  const fallback = (visit.tokens || [])[0] || null;
  return fallback ? { tokenRow: fallback, tokenType: fallback.type || 'CHECK_IN' } : null;
}

function findTokenByType(visit, type) {
  const list = (visit.tokens || []).filter((t) => t.type === type);
  return list.find((t) => !t.isUsed) || list[0] || null;
}

router.get('/:id/barcode', authenticate, async (req, res) => {
  try {
    if (!req.user.features?.['page.visits'] || !req.user.features?.['visit.barcode']) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses fitur Lihat & Kirim Ulang Barcode' });
    }
    const visit = await prisma.visit.findUnique({ where: { id: req.params.id }, include: VISIT_INCLUDE });
    if (!visit) return res.status(404).json({ error: 'Kunjungan tidak ditemukan' });

    const isAdmin = ['DEV', 'ADMIN'].includes(req.user.role);
    const isSameDept = Boolean(req.user.departmentId && req.user.departmentId === visit.departmentId);
    if (!isAdmin && !isSameDept) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses untuk melihat barcode departemen lain' });
    }

    const inTok = findTokenByType(visit, 'CHECK_IN');
    const outTok = findTokenByType(visit, 'CHECK_OUT');

    if (!inTok && !outTok) {
      return res.status(404).json({ error: 'Barcode tidak tersedia untuk kunjungan ini' });
    }

    const checkIn = inTok
      ? {
          tokenType: 'CHECK_IN',
          isUsed: inTok.isUsed,
          passUrl: passUrl(inTok.token, req),
          qrDataUrl: await qrDataUrl(passUrl(inTok.token, req))
        }
      : null;

    const checkOut = outTok
      ? {
          tokenType: 'CHECK_OUT',
          isUsed: outTok.isUsed,
          passUrl: passUrl(outTok.token, req),
          qrDataUrl: await qrDataUrl(passUrl(outTok.token, req))
        }
      : null;

    const defaultPass = visit.status === 'CHECKED_IN' && checkOut ? checkOut : checkIn || checkOut;

    res.json({
      ok: true,
      id: visit.id,
      visitNumber: visit.visitNumber,
      visitType: visit.visitType,
      status: visit.status,
      tokenType: defaultPass.tokenType,
      isUsed: defaultPass.isUsed,
      passUrl: defaultPass.passUrl,
      qrDataUrl: defaultPass.qrDataUrl,
      checkIn,
      checkOut,
      visitorName: visit.visitor?.fullName || '-',
      company: visit.visitor?.company || null,
      departmentName: visit.department?.name || '-',
      picName: visit.picUser?.name || visit.picNameManual || '-',
      scheduledDate: visit.scheduledDate,
      expectedTime: visit.expectedTime,
      entryGate: visit.entryGate || 'POS 1',
      numberOfVisitors: visit.numberOfVisitors || 1,
      destinationArea: visit.destinationArea || 'OFFICE',
      inductionStatus: visit.inductionStatus || 'NOT_REQUIRED',
      badgeNumber: visit.badgeNumber || null,
      checkInAt: visit.checkInAt || null,
      hasPhone: Boolean(visit.visitor?.phone),
      hasEmail: Boolean(visit.visitor?.email)
    });
  } catch (err) {
    console.error('[Visit Barcode] error:', err.message);
    res.status(500).json({ error: 'Gagal memuat barcode kunjungan' });
  }
});

router.post('/:id/resend-barcode', authenticate, async (req, res) => {
  try {
    if (!req.user.features?.['page.visits'] || !req.user.features?.['visit.barcode']) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses fitur Lihat & Kirim Ulang Barcode' });
    }
    const visit = await prisma.visit.findUnique({ where: { id: req.params.id }, include: VISIT_INCLUDE });
    if (!visit) return res.status(404).json({ error: 'Kunjungan tidak ditemukan' });

    const isAdmin = ['DEV', 'ADMIN'].includes(req.user.role);
    const isSameDept = Boolean(req.user.departmentId && req.user.departmentId === visit.departmentId);
    if (!isAdmin && !isSameDept) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses untuk mengirim ulang barcode departemen lain' });
    }

    if (['CHECKED_OUT', 'REJECTED', 'CANCELLED'].includes(visit.status)) {
      return res.status(400).json({ error: 'Barcode tidak dapat dikirim ulang karena kunjungan sudah selesai atau dibatalkan' });
    }

    const requestedType = req.body?.tokenType;
    let resolved = null;
    if (requestedType === 'CHECK_IN' || requestedType === 'CHECK_OUT') {
      const tok = findTokenByType(visit, requestedType);
      if (tok) resolved = { tokenRow: tok, tokenType: requestedType };
    }
    if (!resolved) {
      resolved = resolveVisitBarcodeToken(visit);
    }
    if (!resolved) {
      return res.status(404).json({ error: 'Barcode tidak tersedia untuk kunjungan ini' });
    }

    const guest = visit.visitor;
    if (!guest?.phone && !guest?.email) {
      return res.status(400).json({ error: 'Tamu tidak memiliki nomor WhatsApp atau alamat email' });
    }

    const url = passUrl(resolved.tokenRow.token, req);
    const qrBuf = await qrImageBuffer(url);
    const deptName = visit.department?.name || '-';
    const picName = visit.picUser?.name || visit.picNameManual || '-';

    if (resolved.tokenType === 'CHECK_OUT') {
      if (guest.phone) {
        notify({
          visitId: visit.id,
          recipient: guest.phone,
          type: 'GUEST_CHECKOUT_PASS',
          message: msg.guestCheckOutPass({
            name: guest.fullName,
            visitNumber: visit.visitNumber,
            checkInAt: visit.checkInAt,
            purpose: visit.purpose,
            guestNames: visit.guestNames,
            badge: visit.badgeNumber,
            requiresInduction: !!visit.requiresInduction,
            inductionStatus: visit.inductionStatus,
            workDescription: visit.workDescription
          }),
          imageBuffer: qrBuf
        });
      }
      if (guest.email) {
        const tpl = mailTpl.guestCheckOutPassEmail({
          name: guest.fullName,
          visitNumber: visit.visitNumber,
          checkInAt: visit.checkInAt,
          purpose: visit.purpose,
          guestNames: visit.guestNames,
          badge: visit.badgeNumber,
          passUrl: url,
          qrBuffer: qrBuf,
          requiresInduction: !!visit.requiresInduction,
          inductionStatus: visit.inductionStatus,
          workDescription: visit.workDescription,
          entryGate: visit.entryGate || 'POS 1'
        });
        notifyEmail({
          visitId: visit.id,
          recipient: guest.email,
          type: 'GUEST_CHECKOUT_PASS',
          ...tpl
        });
      }
    } else if (visit.visitType === 'PRE_REGISTERED') {
      if (guest.phone) {
        notify({
          visitId: visit.id,
          recipient: guest.phone,
          type: 'GUEST_PREREGISTER_PASS',
          message: msg.guestPreRegisteredPass({
            name: guest.fullName,
            company: guest.company,
            visitNumber: visit.visitNumber,
            department: deptName,
            picName,
            purpose: visit.purpose,
            date: visit.scheduledDate,
            time: visit.expectedTime,
            passUrl: url,
            guestNames: visit.guestNames,
            requiresInduction: !!visit.requiresInduction,
            inductionStatus: visit.inductionStatus,
            inductionValidUntil: visit.inductionValidUntil,
            workDescription: visit.workDescription
          }),
          imageBuffer: qrBuf
        });
      }
      if (guest.email) {
        const tpl = mailTpl.guestPreRegisteredPassEmail({
          name: guest.fullName,
          company: guest.company,
          visitNumber: visit.visitNumber,
          department: deptName,
          picName,
          purpose: visit.purpose,
          date: visit.scheduledDate,
          time: visit.expectedTime,
          passUrl: url,
          guestNames: visit.guestNames,
          qrBuffer: qrBuf,
          requiresInduction: !!visit.requiresInduction,
          inductionStatus: visit.inductionStatus,
          inductionValidUntil: visit.inductionValidUntil,
          workDescription: visit.workDescription
        });
        notifyEmail({
          visitId: visit.id,
          recipient: guest.email,
          type: 'GUEST_PREREGISTER_PASS',
          ...tpl
        });
      }
    } else {
      if (guest.phone) {
        notify({
          visitId: visit.id,
          recipient: guest.phone,
          type: 'GUEST_WALKIN_PASS',
          message: msg.guestWalkInPass({
            name: guest.fullName,
            company: guest.company,
            visitNumber: visit.visitNumber,
            department: deptName,
            purpose: visit.purpose,
            passUrl: url,
            guestNames: visit.guestNames,
            requiresInduction: !!visit.requiresInduction,
            inductionStatus: visit.inductionStatus,
            inductionValidUntil: visit.inductionValidUntil,
            workDescription: visit.workDescription
          }),
          imageBuffer: qrBuf
        });
      }
      if (guest.email) {
        const tpl = mailTpl.guestWalkInPassEmail({
          name: guest.fullName,
          company: guest.company,
          visitNumber: visit.visitNumber,
          department: deptName,
          purpose: visit.purpose,
          passUrl: url,
          guestNames: visit.guestNames,
          qrBuffer: qrBuf,
          requiresInduction: !!visit.requiresInduction,
          inductionStatus: visit.inductionStatus,
          inductionValidUntil: visit.inductionValidUntil,
          workDescription: visit.workDescription
        });
        notifyEmail({
          visitId: visit.id,
          recipient: guest.email,
          type: 'GUEST_WALKIN_PASS',
          ...tpl
        });
      }
    }

    const sentChannels = [];
    if (guest.phone) sentChannels.push('WhatsApp');
    if (guest.email) sentChannels.push('Email');

    res.json({
      ok: true,
      message: `Barcode berhasil dikirim ulang ke ${sentChannels.join(' & ')} tamu.`
    });
  } catch (err) {
    console.error('[Visit Resend Barcode] error:', err.message);
    res.status(500).json({ error: 'Gagal mengirim ulang barcode kunjungan' });
  }
});

// ============================================================
// ADMIN: edit & hapus kunjungan (hak diatur di Manajemen Fitur)
// ============================================================

const EDITABLE_STATUSES = [
  'WAITING_VALIDATION',
  'APPROVED',
  'CHECKED_IN',
  'CHECKED_OUT',
  'REJECTED',
  'CANCELLED'
];

router.patch(
  '/:id',
  authenticate,
  requireFeature('visit.edit', 'Anda tidak dapat mengubah data kunjungan'),
  async (req, res) => {
    try {
      const existing = await prisma.visit.findUnique({
        where: { id: req.params.id },
        include: { visitor: true }
      });
      if (!existing) return res.status(404).json({ error: 'Kunjungan tidak ditemukan' });

      const b = req.body || {};
      const visitorData = {};
      const visitData = {};
      const has = (k) => Object.prototype.hasOwnProperty.call(b, k);

      if (has('fullName')) {
        const name = String(b.fullName || '').trim();
        if (!name) return res.status(400).json({ error: 'Nama tamu wajib diisi' });
        visitorData.fullName = name;
      }
      if (has('company')) visitorData.company = b.company ? String(b.company).trim() : null;
      if (has('identityNumber'))
        visitorData.identityNumber = b.identityNumber ? String(b.identityNumber).replace(/\D/g, '') : null;
      if (has('identityPhoto')) {
        visitorData.identityPhoto = b.identityPhoto || null;
        visitData.identityPhoto = b.identityPhoto || null;
      }
      if (has('phone')) {
        const cleanPhone = normalizePhone(b.phone);
        if (!cleanPhone) return res.status(400).json({ error: 'Nomor WhatsApp tamu tidak valid' });
        visitorData.phone = cleanPhone;
      }

      if (has('departmentId')) {
        const dept = await prisma.department.findUnique({ where: { id: b.departmentId } });
        if (!dept) return res.status(400).json({ error: 'Departemen tidak valid' });
        visitData.departmentId = dept.id;
      }

      if (has('picUserId')) {
        if (b.picUserId) {
          const pic = await prisma.user.findUnique({ where: { id: b.picUserId } });
          if (!pic) return res.status(400).json({ error: 'PIC tidak valid' });
          visitData.picUserId = pic.id;
          visitData.picNameManual = null;
        } else {
          visitData.picUserId = null;
          visitData.picNameManual = b.picNameManual ? String(b.picNameManual).trim() : null;
        }
      } else if (has('picNameManual')) {
        visitData.picNameManual = b.picNameManual ? String(b.picNameManual).trim() : null;
      }

      if (has('purpose')) {
        const purpose = String(b.purpose || '').trim();
        if (!purpose) return res.status(400).json({ error: 'Keperluan wajib diisi' });
        visitData.purpose = purpose;
      }
      if (has('scheduledDate')) {
        const when = new Date(b.scheduledDate);
        if (Number.isNaN(when.getTime())) return res.status(400).json({ error: 'Tanggal tidak valid' });
        visitData.scheduledDate = when;
      }
      if (has('expectedTime')) visitData.expectedTime = b.expectedTime || null;
      if (has('numberOfVisitors') || has('guestNames')) {
        const n = has('numberOfVisitors') ? Number(b.numberOfVisitors) : existing.numberOfVisitors;
        const total = Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
        visitData.numberOfVisitors = total;
        if (has('guestNames')) {
          const leader = b.fullName || existing.visitor?.fullName || '';
          try {
            const parsed = parseGuestNames(leader, total, b.guestNames);
            visitData.guestNames = parsed.guestNames;
          } catch {
            // Lewati jika tidak ada perubahan list
          }
        }
      }
      if (has('vehiclePlate'))
        visitData.vehiclePlate = b.vehiclePlate ? String(b.vehiclePlate).trim().toUpperCase() : null;
      if (has('badgeNumber')) visitData.badgeNumber = b.badgeNumber ? String(b.badgeNumber).trim() : null;
      if (has('note')) visitData.note = b.note ? String(b.note).trim() : null;
      if (has('cancelReason'))
        visitData.cancelReason = b.cancelReason ? String(b.cancelReason).trim() : null;

      // Perubahan status ikut menjaga konsistensi timestamp check-in/out.
      if (has('status') && b.status !== existing.status) {
        if (!EDITABLE_STATUSES.includes(b.status)) {
          return res.status(400).json({ error: 'Status tidak valid' });
        }
        visitData.status = b.status;
        const now = new Date();
        if (b.status === 'CHECKED_IN') {
          visitData.checkInAt = existing.checkInAt || now;
          visitData.checkInById = existing.checkInById || req.user.id;
          visitData.checkOutAt = null;
          visitData.checkOutById = null;
        } else if (b.status === 'CHECKED_OUT') {
          visitData.checkInAt = existing.checkInAt || now;
          visitData.checkInById = existing.checkInById || req.user.id;
          visitData.checkOutAt = existing.checkOutAt || now;
          visitData.checkOutById = existing.checkOutById || req.user.id;
        } else if (b.status === 'WAITING_VALIDATION' || b.status === 'APPROVED') {
          visitData.checkInAt = null;
          visitData.checkInById = null;
          visitData.checkOutAt = null;
          visitData.checkOutById = null;
          visitData.cancelReason = null;
        } else if (b.status === 'REJECTED' || b.status === 'CANCELLED') {
          visitData.checkOutAt = existing.checkOutAt || null;
        }
      }

      const [, visit] = await prisma.$transaction([
        prisma.visitor.update({ where: { id: existing.visitorId }, data: visitorData }),
        prisma.visit.update({
          where: { id: existing.id },
          data: visitData,
          include: VISIT_INCLUDE
        })
      ]);

      res.json(formatVisit(visit, req.user));
    } catch (err) {
      console.error('[Visits] update error:', err.message);
      res.status(500).json({ error: 'Gagal menyimpan perubahan kunjungan' });
    }
  }
);

router.delete(
  '/:id',
  authenticate,
  requireFeature('visit.delete', 'Anda tidak dapat menghapus data kunjungan'),
  async (req, res) => {
    try {
      const visit = await prisma.visit.findUnique({
        where: { id: req.params.id },
        select: { id: true, visitNumber: true, visitorId: true }
      });
      if (!visit) return res.status(404).json({ error: 'Kunjungan tidak ditemukan' });

      // Token QR ikut terhapus (onDelete: Cascade), log notifikasi diset null.
      await prisma.visit.delete({ where: { id: visit.id } });

      // Sinkronkan atau bersihkan record visitor terkait
      if (visit.visitorId) {
        const remainingVisits = await prisma.visit.findMany({
          where: { visitorId: visit.visitorId },
          select: { id: true, identityPhoto: true }
        });

        if (remainingVisits.length === 0) {
          // Jika tidak ada riwayat kunjungan tersisa, hapus data visitor
          await prisma.visitor.delete({ where: { id: visit.visitorId } }).catch(() => { });
        } else {
          // Jika masih ada kunjungan tersisa, sinkronkan foto identitas dari kunjungan tersisa
          const latestVisitWithPhoto = remainingVisits.find((v) => !!v.identityPhoto);
          await prisma.visitor.update({
            where: { id: visit.visitorId },
            data: {
              identityPhoto: latestVisitWithPhoto ? latestVisitWithPhoto.identityPhoto : null
            }
          }).catch(() => { });
        }
      }

      res.json({ ok: true, id: visit.id, visitNumber: visit.visitNumber });
    } catch (err) {
      console.error('[Visits] delete error:', err.message);
      res.status(500).json({ error: 'Gagal menghapus kunjungan' });
    }
  }
);

// ============================================================
// DASHBOARD
// ============================================================

router.get('/stats/summary', authenticate, requireFeature('page.dashboard', 'Fitur Dashboard tidak aktif untuk akun Anda'), async (req, res) => {
  try {
    const { start: startOfDay, end: endOfDay } = wibTodayRange();
    const todayDate = wibTodayStr();

    const [waitingAggr, onsiteAggr, checkedOutAggr, todayAggr, overallAggr, byDepartment, recent, trend] = await Promise.all([
      prisma.visit.aggregate({
        where: { status: { in: ['WAITING_VALIDATION', 'APPROVED'] } },
        _sum: { numberOfVisitors: true }
      }),
      prisma.visit.aggregate({
        where: { status: 'CHECKED_IN' },
        _sum: { numberOfVisitors: true }
      }),
      prisma.visit.aggregate({
        where: { status: 'CHECKED_OUT', checkOutAt: { gte: startOfDay, lte: endOfDay } },
        _sum: { numberOfVisitors: true }
      }),
      prisma.visit.aggregate({
        where: { createdAt: { gte: startOfDay, lte: endOfDay } },
        _sum: { numberOfVisitors: true }
      }),
      prisma.visit.aggregate({
        _sum: { numberOfVisitors: true }
      }),
      prisma.visit.groupBy({
        by: ['departmentId'],
        _sum: { numberOfVisitors: true },
        where: { createdAt: { gte: startOfDay, lte: endOfDay } }
      }),
      prisma.visit.findMany({
        select: VISIT_LITE_SELECT,
        orderBy: { createdAt: 'desc' },
        take: 8
      }),
      prisma.$queryRaw`
        SELECT to_char((created_at AT TIME ZONE 'Asia/Jakarta')::date, 'YYYY-MM-DD') AS day,
               COALESCE(SUM(number_of_visitors), 0)::int AS count
        FROM visits
        WHERE (created_at AT TIME ZONE 'Asia/Jakarta')::date >= ((NOW() AT TIME ZONE 'Asia/Jakarta')::date - INTERVAL '6 days')
        GROUP BY 1 ORDER BY 1 ASC
      `
    ]);

    const departments = await prisma.department.findMany({ select: { id: true, name: true } });
    const deptMap = Object.fromEntries(departments.map((d) => [d.id, d.name]));

    const waiting = waitingAggr._sum?.numberOfVisitors || 0;
    const onsite = onsiteAggr._sum?.numberOfVisitors || 0;
    const checkedOutToday = checkedOutAggr._sum?.numberOfVisitors || 0;
    const todayTotal = todayAggr._sum?.numberOfVisitors || 0;
    const overallTotal = overallAggr._sum?.numberOfVisitors || 0;

    res.json({
      waiting,
      onsite,
      checkedOutToday,
      todayTotal,
      overallTotal,
      todayDate,
      byDepartment: byDepartment
        .map((d) => ({ name: deptMap[d.departmentId] || '-', count: d._sum?.numberOfVisitors || 0 }))
        .sort((a, b) => b.count - a.count),
      trend,
      recent: recent.map((v) => formatVisit(v, req.user))
    });
  } catch (err) {
    console.error('[Stats] error:', err.message);
    res.status(500).json({ error: 'Gagal memuat statistik' });
  }
});

// ============================================================
// EXPORT EXCEL (.XLSX)
// ============================================================

async function handleExcelExport(req, res) {
  try {
    const { startDate, endDate, status } = req.query;
    const where = {};

    if (status && status !== 'ALL') {
      if (status === 'WAITING_INDUCTION') {
        where.status = 'CHECKED_IN';
        where.requiresInduction = true;
        where.inductionStatus = { not: 'COMPLETED' };
      } else {
        where.status = status;
      }
    }
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        where.createdAt.gte = wibDayRange(startDate).start;
      }
      if (endDate) {
        where.createdAt.lte = wibDayRange(endDate).end;
      }
    }

    const rows = await prisma.visit.findMany({
      where,
      select: VISIT_LITE_SELECT,
      orderBy: { createdAt: 'desc' },
      take: 10000
    });

    const STATUS_MAP = {
      WAITING_VALIDATION: 'Menunggu Validasi',
      APPROVED: 'Disetujui',
      WAITING_INDUCTION: 'Menunggu Induction',
      CHECKED_IN: 'Di Dalam Pabrik (Checked In)',
      CHECKED_OUT: 'Selesai (Checked Out)',
      REJECTED: 'Ditolak',
      CANCELLED: 'Dibatalkan'
    };

    const TYPE_MAP = {
      WALK_IN: 'Walk-In',
      PRE_REGISTERED: 'Janji Temu (Pre-Reg)'
    };

    const AREA_MAP = {
      OFFICE: 'Area Kantor (Office)',
      PLANT_WORK: 'Area Pabrik / Lapangan'
    };

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Semen Merah Putih - VMS Batam';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Laporan Kunjungan Tamu', {
      views: [{ showGridLines: true }]
    });

    const totalPeople = rows.reduce((acc, curr) => acc + (curr.numberOfVisitors || 1), 0);

    // 1. Header Judul Laporan (Row 1-3)
    sheet.mergeCells('A1:S1');
    const titleRow = sheet.getCell('A1');
    titleRow.value = 'SEMEN MERAH PUTIH — PLANT BATAM';
    titleRow.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    titleRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } }; // Cemindo Deep Red
    titleRow.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(1).height = 30;

    sheet.mergeCells('A2:S2');
    const subtitleRow = sheet.getCell('A2');
    subtitleRow.value = 'LAPORAN REKAPITULASI KUNJUNGAN TAMU (VISITOR MANAGEMENT SYSTEM)';
    subtitleRow.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E293B' } };
    subtitleRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    subtitleRow.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(2).height = 22;

    sheet.mergeCells('A3:S3');
    const infoRow = sheet.getCell('A3');
    const rangeText = startDate && endDate ? `${startDate} s/d ${endDate}` : 'Semua Periode';
    const statusText = status && status !== 'ALL' ? (STATUS_MAP[status] || status) : 'Semua Status';
    infoRow.value = `Periode: ${rangeText}  |  Filter Status: ${statusText}  |  Total Tamu Masuk: ${totalPeople} orang (${rows.length} sesi kunjungan)  |  Diekspor: ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`;
    infoRow.font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF64748B' } };
    infoRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    infoRow.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(3).height = 20;

    // Row 4 Kosong
    sheet.getRow(4).height = 10;

    // 2. Kolom Header Tabel (Row 5) - Seluruh tamu di-list ke bawah per baris (tidak digabung dalam 1 sel)
    const columns = [
      { header: 'No.', key: 'no', width: 6, align: 'center' },
      { header: 'No. Kunjungan', key: 'visitNumber', width: 20, align: 'center' },
      { header: 'Nama Lengkap Tamu', key: 'guestName', width: 28, align: 'left' },
      { header: 'Peran Tamu', key: 'guestRole', width: 18, align: 'center' },
      { header: 'No. Badge Tamu', key: 'badgeNumber', width: 16, align: 'center' },
      { header: 'No. Identitas (NIK/SIM)', key: 'identityNumber', width: 22, align: 'center' },
      { header: 'Perusahaan / Instansi', key: 'company', width: 24, align: 'left' },
      { header: 'No. WhatsApp (PJ)', key: 'phone', width: 16, align: 'center' },
      { header: 'Departemen Tujuan', key: 'department', width: 22, align: 'left' },
      { header: 'PIC Dituju', key: 'pic', width: 22, align: 'left' },
      { header: 'Keperluan Kunjungan', key: 'purpose', width: 28, align: 'left' },
      { header: 'Area Kunjungan', key: 'destinationArea', width: 18, align: 'center' },
      { header: 'Status Induction K3 / SHE', key: 'inductionStatus', width: 24, align: 'center' },
      { header: 'No. Polisi Kendaraan', key: 'plate', width: 16, align: 'center' },
      { header: 'Tipe Kunjungan', key: 'type', width: 16, align: 'center' },
      { header: 'Status Kunjungan', key: 'status', width: 22, align: 'center' },
      { header: 'Waktu Masuk', key: 'checkIn', width: 20, align: 'center' },
      { header: 'Waktu Keluar', key: 'checkOut', width: 20, align: 'center' },
      { header: 'Durasi (Mnt)', key: 'duration', width: 14, align: 'center' }
    ];

    const headerRow = sheet.getRow(5);
    headerRow.height = 26;
    columns.forEach((col, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = col.header;
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }; // Slate-800
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF0F172A' } },
        bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
        left: { style: 'thin', color: { argb: 'FF334155' } },
        right: { style: 'thin', color: { argb: 'FF334155' } }
      };
    });

    // 3. Masukkan Data Baris demi Baris (1 Baris per Setiap Nama Tamu)
    let guestCounter = 0;
    rows.forEach((v) => {
      const durationMins =
        v.checkInAt && v.checkOutAt
          ? Math.floor((new Date(v.checkOutAt) - new Date(v.checkInAt)) / 60000)
          : null;

      const guests = normalizeGuestNames(
        v.guestNames,
        v.visitor?.fullName,
        v.badgeNumber,
        v.numberOfVisitors,
        v.visitor?.identityNumber || ''
      );

      guests.forEach((g, gIdx) => {
        guestCounter++;
        const isLeader = g.isLeader || gIdx === 0;
        const guestName = g.name || (isLeader ? (v.visitor?.fullName || '-') : `Tamu ${gIdx + 1}`);
        const guestBadge = g.badge || (isLeader ? (v.badgeNumber || '-') : '-');
        const canSeePii = ['DEV', 'ADMIN', 'SECURITY'].includes(req.user?.role);
        const rawIdNum = g.identityNumber || (isLeader ? (v.visitor?.identityNumber || '') : '');
        const maskedOrRawId = canSeePii ? rawIdNum : maskIdentity(rawIdNum);
        const guestIdLabel = maskedOrRawId
          ? (g.identityType ? `${g.identityType}: ${maskedOrRawId}` : maskedOrRawId)
          : '-';
        const rawPhone = isLeader ? (v.visitor?.phone || '-') : '-';
        const safePhone = rawPhone === '-' ? '-' : (canSeePii ? rawPhone : maskPhone(rawPhone));
        const roleText = isLeader
          ? 'Penanggung Jawab'
          : `Rekan Rombongan (${gIdx + 1}/${guests.length})`;

        const isInducted = Boolean(
          v.requiresInduction && ['COMPLETED', 'INDUCTED'].includes(v.inductionStatus)
        );
        const inductionText = !v.requiresInduction
          ? 'Tidak Perlu (Kantor)'
          : isInducted
          ? 'Sudah di Induction'
          : 'Belum di Induction';

        const rowValues = [
          guestCounter,
          sanitizeSpreadsheetCell(v.visitNumber || '-'),
          sanitizeSpreadsheetCell(guestName),
          sanitizeSpreadsheetCell(roleText),
          sanitizeSpreadsheetCell(guestBadge),
          sanitizeSpreadsheetCell(guestIdLabel),
          sanitizeSpreadsheetCell(v.visitor?.company || '-'),
          sanitizeSpreadsheetCell(safePhone),
          sanitizeSpreadsheetCell(v.department?.name || '-'),
          sanitizeSpreadsheetCell(v.picUser?.name || v.picNameManual || '-'),
          sanitizeSpreadsheetCell(v.purpose || '-'),
          sanitizeSpreadsheetCell(AREA_MAP[v.destinationArea] || v.destinationArea || 'Kantor'),
          sanitizeSpreadsheetCell(inductionText),
          sanitizeSpreadsheetCell(v.vehiclePlate || '-'),
          sanitizeSpreadsheetCell(TYPE_MAP[v.visitType] || v.visitType || '-'),
          sanitizeSpreadsheetCell(STATUS_MAP[v.status] || v.status || '-'),
          v.checkInAt ? new Date(v.checkInAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-',
          v.checkOutAt ? new Date(v.checkOutAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-',
          durationMins != null ? durationMins : '-'
        ];

        const r = sheet.addRow(rowValues);
        r.height = 22;
        const isEven = guestCounter % 2 === 0;

        r.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          const colDef = columns[colNumber - 1];
          cell.font = { name: 'Arial', size: 9, color: { argb: 'FF1E293B' } };
          cell.alignment = {
            horizontal: colDef?.align || 'left',
            vertical: 'middle'
          };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: isEven ? 'FFF8FAFC' : 'FFFFFFFF' }
          };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
          };

          // Format kolom Nama Lengkap Tamu jika Penanggung Jawab
          if (colNumber === 3 && isLeader) {
            cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF0F172A' } };
          }

          // Format warna khusus untuk Status Induction K3 / SHE sesuai kondisi aktual di sistem
          if (colNumber === 13) {
            if (isInducted) {
              cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF065F46' } };
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
            } else if (v.requiresInduction) {
              cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF92400E' } };
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
            } else {
              cell.font = { name: 'Arial', size: 9, color: { argb: 'FF64748B' } };
            }
          }

          // Format warna khusus untuk status kunjungan
          if (colNumber === 16) {
            if (v.status === 'CHECKED_IN') {
              cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF065F46' } };
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
            } else if (v.status === 'CHECKED_OUT') {
              cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF1E3A8A' } };
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
            } else if (v.status === 'WAITING_VALIDATION') {
              cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF92400E' } };
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
            } else if (v.status === 'REJECTED') {
              cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF991B1B' } };
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
            }
          }
        });
      });
    });

    // 4. Set Column Widths
    columns.forEach((col, idx) => {
      sheet.getColumn(idx + 1).width = col.width;
    });

    const fileDate = startDate && endDate ? `${startDate}_${endDate}` : new Date().toISOString().slice(0, 10);
    const fileName = `laporan-kunjungan-batam-${fileDate}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('[Export Excel] error:', err.message);
    res.status(500).json({ error: 'Gagal membuat file excel laporan' });
  }
}

router.get('/export/excel', authenticate, requireFeature('report.export', 'Anda tidak dapat mengunduh laporan'), handleExcelExport);
router.get('/export/csv', authenticate, requireFeature('report.export', 'Anda tidak dapat mengunduh laporan'), handleExcelExport);

export default router;
