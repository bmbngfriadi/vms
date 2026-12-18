import express from 'express';
import prisma from '../db.js';
import { authenticate, requireFeature } from '../middleware/auth.js';
import { normalizeGuestNames, VISIT_LITE_SELECT } from './visits.js';
import { wibDayRange, wibTodayRange, buildVisitSearchOR } from '../lib/visitSearch.js';
import {
  getInductionValiditySetting,
  calculateValidUntil,
  resolveEffectiveValidUntil,
  syncMatchingPendingVisits
} from '../lib/induction.js';
import * as msg from '../wa/messages.js';
import { notify } from '../wa/notify.js';
import { notifyEmail } from '../mail/notify.js';
import { sheInductionAlertEmail } from '../mail/templates.js';

const router = express.Router();

function requestBaseUrl(req) {
  const appUrl = (process.env.PUBLIC_APP_URL || 'http://localhost').replace(/\/+$/, '');
  if (appUrl && !/localhost|127\.0\.0\.1/i.test(appUrl)) return appUrl;
  if (process.env.NODE_ENV !== 'production' && req?.get('host')) return `${req.protocol}://${req.get('host')}`;
  return appUrl;
}

const sheInductionUrl = (visitNumber, req = null) =>
  `${requestBaseUrl(req)}/she?search=${encodeURIComponent(visitNumber)}`;

const VISIT_INCLUDE = {
  visitor: true,
  department: { select: { id: true, name: true, code: true } },
  picUser: { select: { id: true, name: true, phone: true, email: true } },
  checkInBy: { select: { id: true, name: true } },
  checkOutBy: { select: { id: true, name: true } },
  inductionBy: { select: { id: true, name: true } },
  tokens: { orderBy: { createdAt: 'desc' } }
};

function formatSheVisit(v, viewer = null, defaultSetting = null) {
  const canSeePii = ['DEV', 'ADMIN', 'SECURITY'].includes(viewer?.role) || viewer?.department?.code === 'SHE';
  const normalizedGuests = normalizeGuestNames(
    v.guestNames,
    v.visitor?.fullName,
    v.badgeNumber,
    v.numberOfVisitors,
    canSeePii ? (v.visitor?.identityNumber || '') : ''
  ).map((g) => (canSeePii ? g : { ...g, identityNumber: '' }));

  const effectiveValidUntil = resolveEffectiveValidUntil(v, defaultSetting || undefined);
  const isInductionValid = Boolean(
    v.inductionStatus === 'COMPLETED' && effectiveValidUntil && effectiveValidUntil > new Date()
  );

  return {
    id: v.id,
    visitNumber: v.visitNumber,
    visitorName: v.visitor?.fullName || '-',
    phone: canSeePii ? (v.visitor?.phone || '-') : (v.visitor?.phone ? `${String(v.visitor.phone).slice(0, 4)}****${String(v.visitor.phone).slice(-3)}` : '-'),
    company: v.visitor?.company || '-',
    identityNumber: canSeePii ? (v.visitor?.identityNumber || '-') : (v.visitor?.identityNumber ? '****' : '-'),
    department: v.department?.name || '-',
    departmentCode: v.department?.code || '',
    picName: v.picUser?.name || v.picNameManual || '-',
    picPhone: v.picUser?.phone || null,
    purpose: v.purpose,
    destinationArea: v.destinationArea || 'OFFICE',
    workDescription: v.workDescription || null,
    requiresInduction: !!v.requiresInduction,
    inductionStatus: v.inductionStatus || (v.requiresInduction ? 'PENDING' : 'NOT_REQUIRED'),
    inductionAt: v.inductionAt,
    inductionValidUntil: effectiveValidUntil,
    isInductionValid,
    inductionByName: v.inductionBy?.name || null,
    inductionNotes: v.inductionNotes || null,
    numberOfVisitors: v.numberOfVisitors || (normalizedGuests.length > 0 ? normalizedGuests.length : 1),
    guestNames: normalizedGuests,
    badgeNumber: v.badgeNumber,
    vehiclePlate: v.vehiclePlate,
    status: v.status,
    visitType: v.visitType,
    checkInAt: v.checkInAt,
    checkOutAt: v.checkOutAt,
    createdAt: v.createdAt
  };
}

// ============================================================
// 1. STATISTIK RINGKASAN TAMU PEKERJAAN (SHE)
// ============================================================
router.get('/stats', authenticate, requireFeature('page.she_induction', 'Akses ditolak'), async (req, res) => {
  try {
    const { start: startOfDay, end: endOfDay } = wibTodayRange();

    const [activeAggr, todayAggr, waitingAggr, checkedOutAggr, officeAggr, totalWorkAggr, inductedAggr, pendingAggr] = await Promise.all([
      // Tamu pekerjaan yang saat ini berada di pabrik (Live Headcount Pabrik)
      prisma.visit.aggregate({
        where: {
          requiresInduction: true,
          status: 'CHECKED_IN'
        },
        _sum: { numberOfVisitors: true }
      }),
      // Total tamu pekerjaan hari ini
      prisma.visit.aggregate({
        where: {
          requiresInduction: true,
          status: { notIn: ['REJECTED', 'CANCELLED'] },
          createdAt: { gte: startOfDay, lte: endOfDay }
        },
        _sum: { numberOfVisitors: true }
      }),
      // Tamu pekerjaan terjadwal yang belum check-in
      prisma.visit.aggregate({
        where: {
          requiresInduction: true,
          status: { in: ['WAITING_VALIDATION', 'APPROVED'] }
        },
        _sum: { numberOfVisitors: true }
      }),
      // Tamu pekerjaan yang sudah selesai check-out hari ini
      prisma.visit.aggregate({
        where: {
          requiresInduction: true,
          status: 'CHECKED_OUT',
          checkOutAt: { gte: startOfDay, lte: endOfDay }
        },
        _sum: { numberOfVisitors: true }
      }),
      // Tamu kantor hari ini (pembanding)
      prisma.visit.aggregate({
        where: {
          requiresInduction: false,
          status: { notIn: ['REJECTED', 'CANCELLED'] },
          createdAt: { gte: startOfDay, lte: endOfDay }
        },
        _sum: { numberOfVisitors: true }
      }),
      // Total keseluruhan tamu pekerjaan valid (inducted + pending)
      prisma.visit.aggregate({
        where: {
          requiresInduction: true,
          status: { notIn: ['REJECTED', 'CANCELLED'] }
        },
        _sum: { numberOfVisitors: true },
        _count: { id: true }
      }),
      // Total tamu pekerjaan yang sudah di-induction K3
      prisma.visit.aggregate({
        where: {
          requiresInduction: true,
          status: { notIn: ['REJECTED', 'CANCELLED'] },
          inductionStatus: 'COMPLETED'
        },
        _sum: { numberOfVisitors: true },
        _count: { id: true }
      }),
      // Total tamu pekerjaan yang butuh / belum di-induction K3
      prisma.visit.aggregate({
        where: {
          requiresInduction: true,
          status: { notIn: ['REJECTED', 'CANCELLED'] },
          inductionStatus: { not: 'COMPLETED' }
        },
        _sum: { numberOfVisitors: true },
        _count: { id: true }
      })
    ]);

    res.json({
      activeInPlant: activeAggr._sum?.numberOfVisitors || 0,
      todayWork: todayAggr._sum?.numberOfVisitors || 0,
      waitingCheckIn: waitingAggr._sum?.numberOfVisitors || 0,
      checkedOutToday: checkedOutAggr._sum?.numberOfVisitors || 0,
      officeVisitorsToday: officeAggr._sum?.numberOfVisitors || 0,
      totalWorkVisitors: totalWorkAggr._sum?.numberOfVisitors || 0,
      totalWorkSessions: totalWorkAggr._count?.id || 0,
      totalInductedVisitors: inductedAggr._sum?.numberOfVisitors || 0,
      totalInductedSessions: inductedAggr._count?.id || 0,
      totalPendingVisitors: pendingAggr._sum?.numberOfVisitors || 0,
      totalPendingSessions: pendingAggr._count?.id || 0
    });
  } catch (err) {
    console.error('[SHE Stats] error:', err.message);
    res.status(500).json({ error: 'Gagal memuat statistik SHE' });
  }
});

// ============================================================
// 2. DAFTAR KUNJUNGAN TAMU PEKERJAAN PABRIK (SHE)
// ============================================================
router.get('/visits', authenticate, requireFeature('page.she_induction', 'Akses ditolak'), async (req, res) => {
  try {
    const { tab = 'active', search, date } = req.query;
    const where = {
      requiresInduction: true
    };

    const { start: startOfDay, end: endOfDay } = wibTodayRange();

    if (tab === 'active') {
      where.status = 'CHECKED_IN';
    } else if (tab === 'pending') {
      where.status = { notIn: ['REJECTED', 'CANCELLED'] };
      where.inductionStatus = { not: 'COMPLETED' };
    } else if (tab === 'inducted') {
      where.status = { notIn: ['REJECTED', 'CANCELLED'] };
      where.inductionStatus = 'COMPLETED';
    } else if (tab === 'today') {
      where.status = { notIn: ['REJECTED', 'CANCELLED'] };
      where.createdAt = { gte: startOfDay, lte: endOfDay };
    } else if (tab === 'waiting') {
      where.status = { in: ['WAITING_VALIDATION', 'APPROVED'] };
    }

    const andClauses = [];

    if (date) {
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
      const q = String(search).trim();
      const searchOr = await buildVisitSearchOR(q, [
        { workDescription: { contains: q, mode: 'insensitive' } }
      ]);
      if (searchOr) {
        andClauses.push({ OR: searchOr });
      }
    }

    if (andClauses.length > 0) {
      where.AND = andClauses;
    }

    const [rows, defaultSetting] = await Promise.all([
      prisma.visit.findMany({
        where,
        select: VISIT_LITE_SELECT,
        orderBy: { createdAt: 'desc' },
        take: 200
      }),
      getInductionValiditySetting()
    ]);

    const totalPeople = rows.reduce((acc, r) => acc + (r.numberOfVisitors || 1), 0);

    res.json({
      data: rows.map((r) => formatSheVisit(r, req.user, defaultSetting)),
      totalPeople,
      totalVisits: rows.length
    });
  } catch (err) {
    console.error('[SHE Visits] error:', err.message);
    res.status(500).json({ error: 'Gagal memuat data tamu SHE' });
  }
});

// ============================================================
// 3. KIRIM ULANG NOTIFIKASI WHATSAPP KE TIM SHE
// ============================================================
router.post(
  '/visits/:id/resend-wa',
  authenticate,
  requireFeature('page.she_induction', 'Akses ditolak'),
  async (req, res) => {
    try {
      const { id } = req.params;
      const visit = await prisma.visit.findUnique({
        where: { id },
        include: {
          visitor: true,
          department: true,
          picUser: true
        }
      });

      if (!visit) {
        return res.status(404).json({ error: 'Data kunjungan tidak ditemukan' });
      }

      if (!visit.requiresInduction) {
        return res.status(400).json({ error: 'Kunjungan ini tidak berstatus tamu pekerjaan lapangan' });
      }

      const sheUsers = await prisma.user.findMany({
        where: {
          isActive: true,
          department: { code: 'SHE' }
        },
        select: { phone: true, email: true, name: true }
      });

      const [shePhoneSetting, sheEmailSetting] = await Promise.all([
        prisma.setting.findUnique({ where: { key: 'she_notification_phone' } }),
        prisma.setting.findUnique({ where: { key: 'she_notification_email' } })
      ]);

      const phoneRecipients = new Set();
      if (shePhoneSetting?.value) {
        shePhoneSetting.value.split(',').map((p) => p.trim()).filter(Boolean).forEach((p) => phoneRecipients.add(p));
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

      if (phoneRecipients.size === 0 && emailRecipients.size === 0) {
        return res.status(400).json({
          error: 'Belum ada nomor WhatsApp atau alamat email Tim SHE yang terdaftar. Silakan atur di Pengaturan Notifikasi SHE.'
        });
      }

      const alertPayload = {
        visitNumber: visit.visitNumber,
        guestName: visit.visitor?.fullName,
        guestNames: visit.guestNames,
        company: visit.visitor?.company,
        department: visit.department?.name,
        picName: visit.picUser?.name || visit.picNameManual,
        purpose: visit.purpose,
        workDescription: visit.workDescription,
        checkInAt: visit.checkInAt || visit.createdAt,
        badge: visit.badgeNumber,
        sheUrl: sheInductionUrl(visit.visitNumber, req),
        entryGate: visit.entryGate || 'POS 1'
      };

      const messageText = msg.sheInductionAlert(alertPayload);
      let waCount = 0;
      phoneRecipients.forEach((phone) => {
        notify({
          visitId: visit.id,
          recipient: phone,
          type: 'SHE_INDUCTION_ALERT',
          message: messageText
        });
        waCount++;
      });

      const mailTpl = sheInductionAlertEmail(alertPayload);
      let emailCount = 0;
      emailRecipients.forEach((email) => {
        if (
          notifyEmail({
            visitId: visit.id,
            recipient: email,
            type: 'SHE_INDUCTION_ALERT',
            subject: mailTpl.subject,
            text: mailTpl.text,
            html: mailTpl.html
          })
        ) {
          emailCount++;
        }
      });

      const parts = [];
      if (waCount > 0) parts.push(`${waCount} nomor WhatsApp`);
      if (emailCount > 0) parts.push(`${emailCount} email`);

      res.json({
        ok: true,
        message: `Notifikasi berhasil dikirim ke ${parts.join(' & ')} Tim SHE.`
      });
    } catch (err) {
      console.error('[SHE Resend WA] error:', err.message);
      res.status(500).json({ error: 'Gagal mengirim ulang notifikasi WhatsApp' });
    }
  }
);

// ============================================================
// 4. UPDATE STATUS INDUCTION K3
// ============================================================
router.post(
  '/visits/:id/induction',
  authenticate,
  requireFeature('she.induction_action', 'Anda tidak memiliki akses untuk memverifikasi Safety Induction'),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { status = 'COMPLETED', notes, validUntil, validityValue, validityUnit } = req.body;

      const visit = await prisma.visit.findUnique({
        where: { id },
        include: { visitor: true }
      });

      if (!visit) {
        return res.status(404).json({ error: 'Data kunjungan tidak ditemukan' });
      }

      const isCompleted = status === 'COMPLETED';
      const defaultSetting = await getInductionValiditySetting();
      const now = new Date();
      let computedValidUntil = null;

      if (isCompleted) {
        if (validUntil) {
          const parsed = /^\d{4}-\d{2}-\d{2}$/.test(String(validUntil).trim())
            ? new Date(`${String(validUntil).trim()}T23:59:59+07:00`)
            : new Date(validUntil);
          if (Number.isNaN(parsed.getTime()) || parsed <= now) {
            return res.status(400).json({ error: 'Tanggal masa berlaku induction harus lebih besar dari hari ini.' });
          }
          computedValidUntil = parsed;
        } else if (validityValue && validityUnit) {
          computedValidUntil = calculateValidUntil(now, Number(validityValue), validityUnit);
        } else {
          computedValidUntil = calculateValidUntil(now, defaultSetting.value, defaultSetting.unit);
        }
      }

      const updated = await prisma.visit.update({
        where: { id },
        data: {
          inductionStatus: isCompleted ? 'COMPLETED' : 'PENDING',
          inductionAt: isCompleted ? now : null,
          inductionValidUntil: isCompleted ? computedValidUntil : null,
          inductionById: isCompleted ? req.user.id : null,
          inductionNotes: notes !== undefined ? notes : visit.inductionNotes
        },
        include: VISIT_INCLUDE
      });

      if (isCompleted) {
        await syncMatchingPendingVisits(updated).catch((e) =>
          console.error('[SHE Sync Pending] error:', e.message)
        );
      }

      res.json({
        ok: true,
        message: isCompleted
          ? `Status Safety Induction untuk ${visit.visitor?.fullName || 'tamu'} berhasil ditandai SUDAH DI-INDUCTION.`
          : `Status Safety Induction untuk ${visit.visitor?.fullName || 'tamu'} dikembalikan ke BELUM INDUCTION.`,
        visit: formatSheVisit(updated, req.user, defaultSetting)
      });
    } catch (err) {
      console.error('[SHE Induction Toggle] error:', err.message);
      res.status(500).json({ error: 'Gagal memperbarui status induction K3' });
    }
  }
);

// ============================================================
// 4B. CUSTOM MASA BERLAKU INDUCTION K3 (UNTUK YANG SUDAH INDUCTION)
// ============================================================
router.patch(
  '/visits/:id/validity',
  authenticate,
  requireFeature('she.induction_action', 'Anda tidak memiliki akses untuk mengubah masa berlaku Safety Induction'),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { validUntil, validityValue, validityUnit } = req.body || {};

      const visit = await prisma.visit.findUnique({
        where: { id },
        include: { visitor: true }
      });

      if (!visit) {
        return res.status(404).json({ error: 'Data kunjungan tidak ditemukan' });
      }
      if (visit.inductionStatus !== 'COMPLETED') {
        return res.status(400).json({ error: 'Masa berlaku hanya dapat diubah untuk tamu yang berstatus Sudah di Induction.' });
      }

      const defaultSetting = await getInductionValiditySetting();
      const baseDate = visit.inductionAt || new Date();
      let computedValidUntil = null;

      if (validUntil) {
        const parsed = /^\d{4}-\d{2}-\d{2}$/.test(String(validUntil).trim())
          ? new Date(`${String(validUntil).trim()}T23:59:59+07:00`)
          : new Date(validUntil);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({ error: 'Format tanggal masa berlaku tidak valid.' });
        }
        computedValidUntil = parsed;
      } else if (validityValue && validityUnit) {
        computedValidUntil = calculateValidUntil(baseDate, Number(validityValue), validityUnit);
      } else {
        return res.status(400).json({ error: 'Harap isi tanggal atau durasi masa berlaku.' });
      }

      const updated = await prisma.visit.update({
        where: { id },
        data: { inductionValidUntil: computedValidUntil },
        include: VISIT_INCLUDE
      });

      res.json({
        ok: true,
        message: 'Masa berlaku Safety Induction berhasil diperbarui.',
        visit: formatSheVisit(updated, req.user, defaultSetting)
      });
    } catch (err) {
      console.error('[SHE Update Validity] error:', err.message);
      res.status(500).json({ error: 'Gagal memperbarui masa berlaku induction K3' });
    }
  }
);

// ============================================================
// 5. PENGATURAN NOMOR NOTIFIKASI SHE
// ============================================================
router.get('/settings', authenticate, requireFeature('page.she_induction', 'Akses ditolak'), async (req, res) => {
  try {
    const [phoneSetting, emailSetting, validitySetting, sheUsers] = await Promise.all([
      prisma.setting.findUnique({ where: { key: 'she_notification_phone' } }),
      prisma.setting.findUnique({ where: { key: 'she_notification_email' } }),
      getInductionValiditySetting(),
      prisma.user.findMany({
        where: {
          department: { code: 'SHE' },
          isActive: true
        },
        select: { id: true, name: true, phone: true, email: true }
      })
    ]);

    res.json({
      notificationPhone: phoneSetting?.value || '',
      notificationEmail: emailSetting?.value || '',
      inductionValidityValue: validitySetting.value,
      inductionValidityUnit: validitySetting.unit,
      sheOfficers: sheUsers
    });
  } catch (err) {
    console.error('[SHE Settings] error:', err.message);
    res.status(500).json({ error: 'Gagal memuat pengaturan notifikasi SHE' });
  }
});

router.post('/settings', authenticate, requireFeature('page.she_induction', 'Akses ditolak'), async (req, res) => {
  try {
    if (!['DEV', 'ADMIN'].includes(req.user.role) && req.user.department?.code !== 'SHE') {
      return res.status(403).json({ error: 'Hanya Admin atau Tim SHE yang dapat mengubah pengaturan notifikasi SHE' });
    }
    const { notificationPhone, notificationEmail, inductionValidityValue, inductionValidityUnit } = req.body || {};
    const phoneVal = typeof notificationPhone === 'string' ? notificationPhone.trim() : '';
    const emailVal = typeof notificationEmail === 'string' ? notificationEmail.trim() : '';

    const ops = [
      prisma.setting.upsert({
        where: { key: 'she_notification_phone' },
        update: { value: phoneVal },
        create: { key: 'she_notification_phone', value: phoneVal }
      })
    ];

    if (notificationEmail !== undefined) {
      ops.push(
        prisma.setting.upsert({
          where: { key: 'she_notification_email' },
          update: { value: emailVal },
          create: { key: 'she_notification_email', value: emailVal }
        })
      );
    }

    if (inductionValidityValue !== undefined) {
      const parsedVal = Math.max(1, parseInt(inductionValidityValue, 10) || 2);
      ops.push(
        prisma.setting.upsert({
          where: { key: 'she_induction_validity_value' },
          update: { value: String(parsedVal) },
          create: { key: 'she_induction_validity_value', value: String(parsedVal) }
        })
      );
    }

    if (inductionValidityUnit !== undefined) {
      const unitUpper = ['DAYS', 'MONTHS', 'YEARS'].includes(String(inductionValidityUnit).toUpperCase())
        ? String(inductionValidityUnit).toUpperCase()
        : 'YEARS';
      ops.push(
        prisma.setting.upsert({
          where: { key: 'she_induction_validity_unit' },
          update: { value: unitUpper },
          create: { key: 'she_induction_validity_unit', value: unitUpper }
        })
      );
    }

    await Promise.all(ops);
    const updatedValidity = await getInductionValiditySetting();

    res.json({
      ok: true,
      notificationPhone: phoneVal,
      notificationEmail: emailVal,
      inductionValidityValue: updatedValidity.value,
      inductionValidityUnit: updatedValidity.unit
    });
  } catch (err) {
    console.error('[SHE Save Settings] error:', err.message);
    res.status(500).json({ error: 'Gagal menyimpan pengaturan notifikasi SHE' });
  }
});

export default router;
