import crypto from 'crypto';

const DEFAULT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function getAdminPassword() {
  return String(process.env.ADMIN_PASSWORD || '');
}

function getSigningSecret() {
  const explicitSecret = String(process.env.ADMIN_TOKEN_SECRET || '');
  if (explicitSecret) {
    return explicitSecret;
  }

  return getAdminPassword();
}

function toBase64Url(value) {
  return Buffer.from(value).toString('base64url');
}

function fromBase64Url(value) {
  return Buffer.from(value, 'base64url').toString('utf-8');
}

function signPayload(payloadBase64Url) {
  const secret = getSigningSecret();
  if (!secret) {
    return null;
  }

  return crypto.createHmac('sha256', secret).update(payloadBase64Url).digest('base64url');
}

function safeStringEqual(leftValue, rightValue) {
  const left = Buffer.from(String(leftValue || ''), 'utf8');
  const right = Buffer.from(String(rightValue || ''), 'utf8');

  if (left.length !== right.length) {
    return false;
  }

  return crypto.timingSafeEqual(left, right);
}

export function isAdminPasswordConfigured() {
  return Boolean(getAdminPassword());
}

export function verifyAdminPassword(candidatePassword) {
  if (!isAdminPasswordConfigured()) {
    return false;
  }

  return safeStringEqual(candidatePassword, getAdminPassword());
}

export function issueAdminToken() {
  const ttl = Number.parseInt(process.env.ADMIN_SESSION_TTL_MS, 10);
  const ttlMs = Number.isFinite(ttl) && ttl > 0 ? ttl : DEFAULT_SESSION_TTL_MS;
  const now = Date.now();
  const expiresAt = new Date(now + ttlMs).toISOString();
  const payload = {
    iat: now,
    exp: now + ttlMs
  };

  const payloadBase64Url = toBase64Url(JSON.stringify(payload));
  const signature = signPayload(payloadBase64Url);
  if (!signature) {
    return null;
  }

  return {
    token: `${payloadBase64Url}.${signature}`,
    expiresAt
  };
}

export function verifyAdminToken(token) {
  const [payloadBase64Url, signature] = String(token || '').split('.');
  if (!payloadBase64Url || !signature) {
    return null;
  }

  const expectedSignature = signPayload(payloadBase64Url);
  if (!expectedSignature || !safeStringEqual(signature, expectedSignature)) {
    return null;
  }

  try {
    const payload = JSON.parse(fromBase64Url(payloadBase64Url));
    if (!payload?.exp || Date.now() >= Number(payload.exp)) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function extractBearerToken(authorizationHeader) {
  const rawValue = String(authorizationHeader || '').trim();
  if (!rawValue.toLowerCase().startsWith('bearer ')) {
    return '';
  }

  return rawValue.slice(7).trim();
}

export function isAdminTokenValid(token) {
  return Boolean(verifyAdminToken(token));
}
