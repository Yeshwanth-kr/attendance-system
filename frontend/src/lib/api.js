import { getAdminToken } from './adminAuth.js';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';

async function request(path, options = {}) {
  const token = getAdminToken();
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(options.headers || {})
    },
    ...options
  });

  if (response.status === 204) {
    return null;
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const error = new Error(body?.error || 'Request failed');
    error.status = response.status;
    throw error;
  }

  return body?.data;
}

export const api = {
  adminLogin: (password) =>
    request('/api/admin-auth/login', {
      method: 'POST',
      body: JSON.stringify({ password })
    }),
  verifyAdminSession: () => request('/api/admin-auth/verify'),
  listEmployees: () => request('/api/employees'),
  getEmployeeByBarcode: (barcodeId) => request(`/api/employees/barcode/${encodeURIComponent(barcodeId)}`),
  uploadEmployeePhoto: (payload) =>
    request('/api/employees/upload-photo', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  createEmployee: (payload) => request('/api/employees', { method: 'POST', body: JSON.stringify(payload) }),
  updateEmployee: (id, payload) => request(`/api/employees/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteEmployee: (id) => request(`/api/employees/${id}`, { method: 'DELETE' }),
  getLogs: (params = {}) => {
    const query = typeof params === 'number' ? { limit: params } : params;
    const searchParams = new URLSearchParams();

    const limit = Number(query.limit || 100);
    if (Number.isFinite(limit) && limit > 0) {
      searchParams.set('limit', String(limit));
    }

    if (query.barcode && String(query.barcode).trim()) {
      searchParams.set('barcode', String(query.barcode).trim());
    }

    if (query.fromDate) {
      searchParams.set('fromDate', String(query.fromDate));
    }

    if (query.toDate) {
      searchParams.set('toDate', String(query.toDate));
    }

    const queryString = searchParams.toString();
    return request(`/api/events/logs${queryString ? `?${queryString}` : ''}`);
  },
  getLastEvent: (direction) => request(`/api/events/last/${direction}`),
  getPresentStats: () => request('/api/stats/present'),
  getSummaryStats: () => request('/api/stats/summary')
};
