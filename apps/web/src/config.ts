/**
 * Where the API lives. Never hardcode 127.0.0.1: the phone must reach the PC.
 * Order: VITE_API_BASE_URL from apps/web/.env, otherwise the host that served this
 * page on port 3000 (works for http://localhost:5173 and http://<LAN-IP>:5173).
 */
export function apiBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (fromEnv && fromEnv.trim().length > 0) {
    return fromEnv.replace(/\/+$/, "");
  }
  return `${window.location.protocol}//${window.location.hostname}:3000`;
}
