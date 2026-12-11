'use client';
const API_BASE = '/api';

async function handleResponse(response) {
  if (response.status === 401) {
    if (typeof window !== 'undefined') (typeof window !== 'undefined' && localStorage.removeItem('auth_token'));
    window.dispatchEvent(new Event('auth_unauthorized'));
    
    // Only redirect if we're not already on the login page
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Network error' }));
    throw new Error(error.detail || error.error || error.message || `HTTP ${response.status}`);
  }
  if (response.status === 204) return null;
  const data = await response.json();
  if (data && data.error) {
    throw new Error(data.detail || data.error || 'An error occurred');
  }
  return data;
}

function getHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const token = typeof window !== 'undefined' ? (typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null) : null;
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export const api = {
  get: (url) =>
    fetch(`${API_BASE}${url}`, { headers: getHeaders() }).then(handleResponse),

  post: (url, data) =>
    fetch(`${API_BASE}${url}`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),

  put: (url, data) =>
    fetch(`${API_BASE}${url}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),

  patch: (url, data) =>
    fetch(`${API_BASE}${url}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),

  delete: (url) =>
    fetch(`${API_BASE}${url}`, { method: 'DELETE', headers: getHeaders() }).then(handleResponse),

  mcp: {
    getSsoUrl: () => api.get('/mcp/sso-url'),
    triggerSync: () => api.post('/mcp/sync/trigger', {}),
  },

  escalations: {
    list: (params = '') => api.get(`/escalations${params}`),
    getByClient: (clientId) => api.get(`/escalations/client/${clientId}`),
    create: (data) => api.post('/escalations', data),
    update: (id, data) => api.put(`/escalations/${id}`, data),
    escalateToManagement: (id, data) => api.post(`/escalations/${id}/escalate-to-management`, data),
    updateStatus: (id, data) => api.patch(`/escalations/${id}/status`, data),
    delete: (id) => api.delete(`/escalations/${id}`),
    getComments: (id) => api.get(`/escalations/${id}/comments`),
    addComment: (id, data) => api.post(`/escalations/${id}/comments`, data),
    getHistory: (id) => api.get(`/escalations/${id}/history`),
    getMentionableUsers: () => api.get('/escalations/mentionable-users'),
  },
};
