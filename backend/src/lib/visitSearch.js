import prisma from '../db.js';

/**
 * Parse a YYYY-MM-DD date string into a start/end Date range in Asia/Jakarta (+07:00).
 * Falls back to local Date parsing if the format differs.
 */
export function wibTodayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

export function wibTodayRange() {
  return wibDayRange(wibTodayStr());
}

export function wibDayRange(dateStr) {
  const m = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    return {
      start: new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00+07:00`),
      end: new Date(`${m[1]}-${m[2]}-${m[3]}T23:59:59.999+07:00`)
    };
  }
  const start = new Date(dateStr);
  start.setHours(0, 0, 0, 0);
  const end = new Date(dateStr);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

/**
 * Build a Prisma OR condition array that searches across all visit fields:
 * leader name, all group guest names, all badge numbers (main & per-guest),
 * visit number, company, phone, identity number, vehicle plate, PIC, department,
 * purpose, and dates (created_at, scheduled_date, check_in_at, check_out_at in WIB).
 */
export async function buildVisitSearchOR(search, extraFields = []) {
  const q = String(search || '').trim();
  if (!q) return null;

  const pattern = `%${q}%`;
  const matchingIds = await prisma.$queryRaw`
    SELECT id FROM visits
    WHERE (guest_names IS NOT NULL AND guest_names::text ILIKE ${pattern})
       OR to_char((created_at AT TIME ZONE 'Asia/Jakarta'), 'YYYY-MM-DD DD/MM/YYYY DD-MM-YYYY DD Mon YYYY') ILIKE ${pattern}
       OR to_char((scheduled_date AT TIME ZONE 'Asia/Jakarta'), 'YYYY-MM-DD DD/MM/YYYY DD-MM-YYYY DD Mon YYYY') ILIKE ${pattern}
       OR (check_in_at IS NOT NULL AND to_char((check_in_at AT TIME ZONE 'Asia/Jakarta'), 'YYYY-MM-DD DD/MM/YYYY DD-MM-YYYY DD Mon YYYY') ILIKE ${pattern})
       OR (check_out_at IS NOT NULL AND to_char((check_out_at AT TIME ZONE 'Asia/Jakarta'), 'YYYY-MM-DD DD/MM/YYYY DD-MM-YYYY DD Mon YYYY') ILIKE ${pattern})
  `;

  const or = [
    { visitNumber: { contains: q, mode: 'insensitive' } },
    { badgeNumber: { contains: q, mode: 'insensitive' } },
    { vehiclePlate: { contains: q, mode: 'insensitive' } },
    { purpose: { contains: q, mode: 'insensitive' } },
    { picNameManual: { contains: q, mode: 'insensitive' } },
    { picUser: { name: { contains: q, mode: 'insensitive' } } },
    { department: { name: { contains: q, mode: 'insensitive' } } },
    { visitor: { fullName: { contains: q, mode: 'insensitive' } } },
    { visitor: { company: { contains: q, mode: 'insensitive' } } },
    { visitor: { phone: { contains: q } } },
    { visitor: { identityNumber: { contains: q, mode: 'insensitive' } } },
    ...extraFields
  ];

  if (matchingIds.length > 0) {
    or.push({ id: { in: matchingIds.map((r) => r.id) } });
  }

  return or;
}
