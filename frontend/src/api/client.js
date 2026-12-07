import axios from 'axios';

export function resolveApiBaseUrl() {
  const configured = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  if (typeof window !== 'undefined' && /localhost|127\.0\.0\.1/.test(configured)) {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return configured.replace(/localhost|127\.0\.0\.1/, host);
    }
  }
  return configured;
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
