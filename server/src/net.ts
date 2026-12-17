import { setDefaultResultOrder } from "node:dns";

/**
 * Prefer IPv4 for outgoing connections. On the development PC's phone hotspot, IPv6
 * connections to Google opened but then hung until timeout, while IPv4 answered in
 * about 3 s (scripts/diagnose-gemini.mjs, 2026-12-17). Set PREFER_IPV6=true to undo.
 */
export function configureNetwork(env: NodeJS.ProcessEnv = process.env): void {
  if (env["PREFER_IPV6"] !== "true") {
    setDefaultResultOrder("ipv4first");
  }
}
