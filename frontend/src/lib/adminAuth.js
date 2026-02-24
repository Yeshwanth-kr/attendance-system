const ADMIN_TOKEN_KEY = 'attendance:admin:token';
const ADMIN_EXPIRES_AT_KEY = 'attendance:admin:expiresAt';

function canUseStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function getAdminToken() {
  if (!canUseStorage()) {
    return '';
  }

  return String(localStorage.getItem(ADMIN_TOKEN_KEY) || '');
}

export function getAdminExpiry() {
  if (!canUseStorage()) {
    return '';
  }

  return String(localStorage.getItem(ADMIN_EXPIRES_AT_KEY) || '');
}

export function clearAdminSession() {
  if (!canUseStorage()) {
    return;
  }

  localStorage.removeItem(ADMIN_TOKEN_KEY);
  localStorage.removeItem(ADMIN_EXPIRES_AT_KEY);
}

export function setAdminSession({ token, expiresAt }) {
  if (!canUseStorage()) {
    return;
  }

  localStorage.setItem(ADMIN_TOKEN_KEY, String(token || ''));
  localStorage.setItem(ADMIN_EXPIRES_AT_KEY, String(expiresAt || ''));
}

export function hasValidAdminSession() {
  const token = getAdminToken();
  const expiresAt = getAdminExpiry();
  if (!token || !expiresAt) {
    return false;
  }

  const expiryDate = new Date(expiresAt);
  if (Number.isNaN(expiryDate.getTime()) || expiryDate.getTime() <= Date.now()) {
    clearAdminSession();
    return false;
  }

  return true;
}
