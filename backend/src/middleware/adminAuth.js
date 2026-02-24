import {
  extractBearerToken,
  isAdminPasswordConfigured,
  verifyAdminToken
} from '../utils/adminAuth.js';

export function requireAdminAuth(req, res, next) {
  if (!isAdminPasswordConfigured()) {
    return res.status(500).json({ error: 'ADMIN_PASSWORD is not configured' });
  }

  const token = extractBearerToken(req.headers.authorization);
  const payload = verifyAdminToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Unauthorized admin access' });
  }

  req.adminSession = payload;
  return next();
}
