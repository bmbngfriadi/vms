import prisma from '../db.js';

export const DEFAULT_VALIDITY_VALUE = 2;
export const DEFAULT_VALIDITY_UNIT = 'YEARS';
const VALID_UNITS = new Set(['DAYS', 'MONTHS', 'YEARS']);

export function normalizePhoneNumber(phone) {
  if (!phone) return '';
  let p = String(phone).replace(/\D/g, '');
  if (!p) return '';
  if (p.startsWith('62')) p = '0' + p.slice(2);
  if (p.startsWith('8')) p = '0' + p;
  if (p.length < 8 || p.length > 16) return '';
  return p;
}

export function buildPhoneVariants(phone) {
  const norm = normalizePhoneNumber(phone);
  const raw = String(phone || '').trim();
  const variants = new Set();
  if (raw) variants.add(raw);
  if (norm) {
    variants.add(norm);
    if (norm.startsWith('0')) {
      variants.add('62' + norm.slice(1));
      variants.add('+62' + norm.slice(1));
    }
  }
  return Array.from(variants);
}

export function normalizeWorkDescription(str) {
  return String(str || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizePurpose(str) {
  return String(str || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeIdentityNumber(str) {
  return String(str || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
}

export function normalizeFullName(str) {
  return String(str || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Ambil pengaturan default masa berlaku Safety Induction SHE.
 * Default: 2 Tahun (2 YEARS).
 */
export async function getInductionValiditySetting() {
  try {
    const [valRow, unitRow] = await Promise.all([
      prisma.setting.findUnique({ where: { key: 'she_induction_validity_value' } }),
      prisma.setting.findUnique({ where: { key: 'she_induction_validity_unit' } })
    ]);
    const parsedVal = parseInt(valRow?.value, 10);
    const value = Number.isFinite(parsedVal) && parsedVal > 0 ? parsedVal : DEFAULT_VALIDITY_VALUE;
    const rawUnit = String(unitRow?.value || '').toUpperCase();
    const unit = VALID_UNITS.has(rawUnit) ? rawUnit : DEFAULT_VALIDITY_UNIT;
    return { value, unit };
  } catch {
    return { value: DEFAULT_VALIDITY_VALUE, unit: DEFAULT_VALIDITY_UNIT };
  }
}

export function calculateValidUntil(fromDate, value = DEFAULT_VALIDITY_VALUE, unit = DEFAULT_VALIDITY_UNIT) {
  const base = fromDate ? new Date(fromDate) : new Date();
  const d = new Date(base.getTime());
  const num = Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : DEFAULT_VALIDITY_VALUE;
  const u = VALID_UNITS.has(String(unit || '').toUpperCase()) ? String(unit).toUpperCase() : DEFAULT_VALIDITY_UNIT;

  if (u === 'DAYS') {
    d.setDate(d.getDate() + num);
  } else if (u === 'MONTHS') {
    d.setMonth(d.getMonth() + num);
  } else {
    d.setFullYear(d.getFullYear() + num);
  }
  return d;
}

export function resolveEffectiveValidUntil(visit, defaultSetting = { value: DEFAULT_VALIDITY_VALUE, unit: DEFAULT_VALIDITY_UNIT }) {
  if (!visit || visit.inductionStatus !== 'COMPLETED') return null;
  if (visit.inductionValidUntil) return new Date(visit.inductionValidUntil);
  if (visit.inductionAt) return calculateValidUntil(visit.inductionAt, defaultSetting.value, defaultSetting.unit);
  return null;
}

/**
 * Cek apakah tamu sudah memiliki Safety Induction yang masih berlaku
 * berdasarkan kecocokan: Nama, Nomor WhatsApp, NIK, Keperluan Kunjungan, dan Rincian Pekerjaan.
 */
export async function findValidInduction({ fullName, phone, identityNumber, purpose, workDescription, now = new Date() }) {
  const cleanName = normalizeFullName(fullName);
  const cleanPhone = normalizePhoneNumber(phone);
  const cleanNik = normalizeIdentityNumber(identityNumber);
  const cleanPurpose = normalizePurpose(purpose);
  const cleanWork = normalizeWorkDescription(workDescription);

  if (!cleanName || !cleanPhone || !cleanNik || !cleanPurpose || !cleanWork) {
    return null;
  }

  const setting = await getInductionValiditySetting();
  const phoneVariants = buildPhoneVariants(phone);

  const candidates = await prisma.visit.findMany({
    where: {
      requiresInduction: true,
      inductionStatus: 'COMPLETED',
      visitor: {
        OR: [
          { phone: { in: phoneVariants } },
          { identityNumber: cleanNik }
        ]
      }
    },
    include: {
      visitor: { select: { fullName: true, phone: true, identityNumber: true } },
      inductionBy: { select: { id: true, name: true } }
    },
    orderBy: [{ inductionAt: 'desc' }, { createdAt: 'desc' }],
    take: 50
  });

  for (const v of candidates) {
    if (normalizeFullName(v.visitor?.fullName) !== cleanName) continue;
    if (normalizePhoneNumber(v.visitor?.phone) !== cleanPhone) continue;
    if (normalizeIdentityNumber(v.visitor?.identityNumber) !== cleanNik) continue;
    if (normalizePurpose(v.purpose) !== cleanPurpose) continue;
    if (normalizeWorkDescription(v.workDescription) !== cleanWork) continue;

    const validUntil = resolveEffectiveValidUntil(v, setting);
    if (validUntil && validUntil > now) {
      return {
        visit: v,
        validUntil
      };
    }
  }

  return null;
}

/**
 * Ambil semua kombinasi keperluan & rincian pekerjaan yang masih memiliki induction aktif/valid
 * untuk tamu tertentu (kecocokan Nama, Nomor WhatsApp, dan NIK).
 */
export async function findAllValidInductionsForVisitor({ fullName, phone, identityNumber, now = new Date() }) {
  const cleanName = normalizeFullName(fullName);
  const cleanPhone = normalizePhoneNumber(phone);
  const cleanNik = normalizeIdentityNumber(identityNumber);

  if (!cleanName || !cleanPhone || !cleanNik) {
    return [];
  }

  const setting = await getInductionValiditySetting();
  const phoneVariants = buildPhoneVariants(phone);

  const candidates = await prisma.visit.findMany({
    where: {
      requiresInduction: true,
      inductionStatus: 'COMPLETED',
      visitor: {
        OR: [
          { phone: { in: phoneVariants } },
          { identityNumber: cleanNik }
        ]
      }
    },
    include: {
      visitor: { select: { fullName: true, phone: true, identityNumber: true } },
      inductionBy: { select: { id: true, name: true } }
    },
    orderBy: [{ inductionAt: 'desc' }, { createdAt: 'desc' }],
    take: 50
  });

  const seenKey = new Set();
  const validList = [];

  for (const v of candidates) {
    if (normalizeFullName(v.visitor?.fullName) !== cleanName) continue;
    if (normalizePhoneNumber(v.visitor?.phone) !== cleanPhone) continue;
    if (normalizeIdentityNumber(v.visitor?.identityNumber) !== cleanNik) continue;

    const normPurpose = normalizePurpose(v.purpose);
    const normWork = normalizeWorkDescription(v.workDescription);
    if (!normPurpose || !normWork) continue;

    const comboKey = `${normPurpose}|${normWork}`;
    if (seenKey.has(comboKey)) continue;

    const validUntil = resolveEffectiveValidUntil(v, setting);
    if (validUntil && validUntil > now) {
      seenKey.add(comboKey);
      validList.push({
        visitNumber: v.visitNumber,
        purpose: v.purpose,
        normalizedPurpose: normPurpose,
        workDescription: v.workDescription,
        normalizedWorkDescription: normWork,
        inductionAt: v.inductionAt,
        inductionValidUntil: validUntil,
        inductionByName: v.inductionBy?.name || null
      });
    }
  }

  return validList;
}

/**
 * Sinkronkan status induction pada kunjungan lain yang masih menunggu/belum induction
 * jika memiliki 5 kriteria yang sama dengan kunjungan yang baru ditandai COMPLETED.
 */
export async function syncMatchingPendingVisits(sourceVisit) {
  if (!sourceVisit || sourceVisit.inductionStatus !== 'COMPLETED') return 0;

  const cleanName = normalizeFullName(sourceVisit.visitor?.fullName);
  const cleanPhone = normalizePhoneNumber(sourceVisit.visitor?.phone);
  const cleanNik = normalizeIdentityNumber(sourceVisit.visitor?.identityNumber);
  const cleanPurpose = normalizePurpose(sourceVisit.purpose);
  const cleanWork = normalizeWorkDescription(sourceVisit.workDescription);

  if (!cleanName || !cleanPhone || !cleanNik || !cleanPurpose || !cleanWork) return 0;

  const phoneVariants = buildPhoneVariants(cleanPhone);
  const pendingCandidates = await prisma.visit.findMany({
    where: {
      id: { not: sourceVisit.id },
      requiresInduction: true,
      inductionStatus: { not: 'COMPLETED' },
      status: { notIn: ['REJECTED', 'CANCELLED'] },
      visitor: {
        OR: [
          { phone: { in: phoneVariants } },
          { identityNumber: cleanNik }
        ]
      }
    },
    include: {
      visitor: { select: { fullName: true, phone: true, identityNumber: true } }
    },
    take: 100
  });

  const matchingIds = pendingCandidates
    .filter(
      (v) =>
        normalizeFullName(v.visitor?.fullName) === cleanName &&
        normalizePhoneNumber(v.visitor?.phone) === cleanPhone &&
        normalizeIdentityNumber(v.visitor?.identityNumber) === cleanNik &&
        normalizePurpose(v.purpose) === cleanPurpose &&
        normalizeWorkDescription(v.workDescription) === cleanWork
    )
    .map((v) => v.id);

  if (matchingIds.length === 0) return 0;

  await prisma.visit.updateMany({
    where: { id: { in: matchingIds } },
    data: {
      inductionStatus: 'COMPLETED',
      inductionAt: sourceVisit.inductionAt || new Date(),
      inductionValidUntil: sourceVisit.inductionValidUntil || null,
      inductionById: sourceVisit.inductionById || null,
      inductionNotes: `Otomatis valid dari kunjungan ${sourceVisit.visitNumber}`
    }
  });

  return matchingIds.length;
}

/**
 * Pastikan status induction kunjungan diperbarui jika tamu sudah memiliki induction aktif
 * sebelum check-in divalidasi (mencegah notifikasi SHE berulang).
 */
export async function ensureVisitInductionStatus(visit) {
  if (!visit || !visit.requiresInduction || visit.inductionStatus === 'COMPLETED') {
    return visit;
  }

  const matched = await findValidInduction({
    fullName: visit.visitor?.fullName,
    phone: visit.visitor?.phone,
    identityNumber: visit.visitor?.identityNumber,
    purpose: visit.purpose,
    workDescription: visit.workDescription
  });

  if (!matched) return visit;

  try {
    const updated = await prisma.visit.update({
      where: { id: visit.id },
      data: {
        inductionStatus: 'COMPLETED',
        inductionAt: matched.visit.inductionAt,
        inductionValidUntil: matched.validUntil,
        inductionById: matched.visit.inductionById,
        inductionNotes: `Otomatis valid dari kunjungan ${matched.visit.visitNumber}`
      }
    });
    return {
      ...visit,
      inductionStatus: updated.inductionStatus,
      inductionAt: updated.inductionAt,
      inductionValidUntil: updated.inductionValidUntil,
      inductionById: updated.inductionById,
      inductionNotes: updated.inductionNotes
    };
  } catch {
    return visit;
  }
}
