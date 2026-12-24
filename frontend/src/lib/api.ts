import axios from 'axios';

export const api = axios.create({ baseURL: '/api', withCredentials: true, headers: { 'Content-Type': 'application/json' } });

api.interceptors.response.use(
  response => response,
  error => {
    const message = error?.response?.data?.message;
    if (message) error.message = message;
    return Promise.reject(error);
  }
);

export function messageFrom(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message);
  return 'Something went wrong. Please try again.';
}
