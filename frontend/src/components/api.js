import axios from 'axios';

const HOSTED_DEFAULT_API_URL = 'https://enterprise-operational-system-vkvd.vercel.app/api';

export function resolveApiBaseUrl() {
  const configured = import.meta.env.VITE_API_URL;
  if (configured) {
    if (typeof window !== 'undefined' && /localhost|127\.0\.0\.1/.test(configured)) {
      const host = window.location.hostname;
      const isPrivateLanIp = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)$/.test(host);
      if (isPrivateLanIp) {
        return configured.replace(/localhost|127\.0\.0\.1/, host);
      }
    }
    return configured;
  }

  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLocalHost = host === 'localhost' || host === '127.0.0.1';
    const isPrivateLanIp = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)$/.test(host);
    if (isLocalHost || isPrivateLanIp) {
      return `http://${host}:5050/api`;
    }
    return HOSTED_DEFAULT_API_URL;
  }

  return 'http://localhost:5050/api';
}

const API_BASE_URL = resolveApiBaseUrl();

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('agentops_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && window.location.pathname !== '/login') {
      localStorage.removeItem('agentops_token');
      localStorage.removeItem('agentops_user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
