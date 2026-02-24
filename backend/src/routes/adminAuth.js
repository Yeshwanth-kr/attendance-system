import { Router } from 'express';
import { requireAdminAuth } from '../middleware/adminAuth.js';
import {
  isAdminPasswordConfigured,
  issueAdminToken,
  verifyAdminPassword
} from '../utils/adminAuth.js';

const router = Router();

router.post('/login', (req, res) => {
  if (!isAdminPasswordConfigured()) {
    return res.status(500).json({ error: 'ADMIN_PASSWORD is not configured' });
  }

  const password = String(req.body?.password || '');
  if (!password) {
    return res.status(400).json({ error: 'password is required' });
  }

  if (!verifyAdminPassword(password)) {
    return res.status(401).json({ error: 'Invalid admin password' });
  }

  const session = issueAdminToken();
  if (!session) {
    return res.status(500).json({ error: 'Unable to create admin session' });
  }

  return res.json({
    data: session
  });
});

router.get('/verify', requireAdminAuth, (req, res) => {
  res.json({
    data: {
      valid: true,
      expiresAt: new Date(req.adminSession.exp).toISOString()
    }
  });
});

export default router;
