// Base URL for portal internal route calls.
// - Browser: same-origin
// - Server: use PORTAL_INTERNAL_BASE_URL if supplied; otherwise loop back to
//   the current Node.js listener (Hostinger assigns this dynamically as PORT).
export function getApiBaseUrl() {
  if (typeof window !== 'undefined') return '';
  const envUrl = process.env.PORTAL_INTERNAL_BASE_URL;
  if (envUrl) return envUrl.replace(/\/$/, '');
  return `http://127.0.0.1:${process.env.PORT || '3002'}`;
}

