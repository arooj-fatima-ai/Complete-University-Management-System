/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: { extend: { colors: { nfc: { teal: '#287F83', light: '#E8F3F2', slate: '#334155', ink: '#1E293B', muted: '#64748B', border: '#E2E8F0', background: '#F5F7F8' } }, boxShadow: { soft: '0 8px 28px rgba(15, 23, 42, .05)' } } },
  plugins: []
};
