import jwt from 'jsonwebtoken';
import prisma from '../db.js';
import { FEATURE_KEYS, resolveFeatures, overridesFromRows } from '../lib/features.js';

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '12h';

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

/** Peta hak fitur efektif untuk satu user (override per user > bawaan role). */
export function featuresFor(user) {
  if (user.role === 'DEV') {
    return Object.fromEntries(FEATURE_KEYS.map((k) => [k, true]));
  }
  const overrides = overridesFromRows(user.featureOverrides || []);
  const map = resolveFeatures(user.role, overrides);
  // User di Departemen SHE otomatis memiliki akses menu Induction SHE dan verifikasinya
  if (user.department?.code === 'SHE') {
    if (overrides['page.she_induction'] === undefined) {
      map['page.she_induction'] = true;
    }
    if (overrides['she.induction_action'] === undefined) {
      map['she.induction_action'] = true;
    }
  }
  return map;
}

/** Attach req.user from the Bearer token. */
export async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Token tidak ditemukan' });

    const payload = jwt.verify(token, JWT_SECRET);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        department: { select: { id: true, name: true, code: true } },
        featureOverrides: true
      }
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan' });
    }

    user.features = featuresFor(user);
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Sesi berakhir, silakan login kembali' });
  }
}

/** Optional auth: attaches req.user if valid Bearer token is present, otherwise continues as guest. */
export async function optionalAuthenticate(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return next();

    const payload = jwt.verify(token, JWT_SECRET);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        department: { select: { id: true, name: true, code: true } },
        featureOverrides: true
      }
    });

    if (user && user.isActive) {
      user.features = featuresFor(user);
      req.user = user;
    }
  } catch {
    // Ignore invalid/expired token on optional auth routes
  }
  next();
}

/** Role gate: allow(['ADMIN', 'SECURITY']) — DEV selalu diizinkan */
export function allow(roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Tidak terautentikasi' });
    if (req.user.role === 'DEV') return next();
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses untuk aksi ini' });
    }
    next();
  };
}

/**
 * Gate berbasis fitur: requireFeature('visit.edit').
 * Bawaan mengikuti role, tapi bisa diubah per user dari halaman Manajemen Fitur.
 * Role DEV selalu diizinkan. Pasang setelah authenticate().
 */
export function requireFeature(key, message = 'Fitur ini tidak aktif untuk akun Anda') {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Tidak terautentikasi' });
    if (req.user.role === 'DEV') return next();
    const enabled = req.user.features ? req.user.features[key] : false;
    if (!enabled) return res.status(403).json({ error: message });
    next();
  };
}
