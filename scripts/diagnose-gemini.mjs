// Diagnose slow or failing Gemini calls from this PC. Never prints the API key.
//   node scripts/diagnose-gemini.mjs [model]
//   node scripts/diagnose-gemini.mjs [model] --ipv6   (test without JARVIS's IPv4 preference)
// Compares a plain Node fetch with the Google SDK that JARVIS uses, and times each step.
import { readFileSync } from "node:fs";
import { setDefaultResultOrder } from "node:dns";
import { lookup } from "node:dns/promises";
import { fileURLToPath } from "node:url";

const envPath = fileURLToPath(new URL("../server/.env", import.meta.url));
const env = Object.fromEntries(
  readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).trim()]),
);
const args = process.argv.slice(2);
const useIpv6 = args.includes("--ipv6");
// Same as the server (server/src/net.ts): prefer IPv4 unless asked not to.
if (!useIpv6 && env.PREFER_IPV6 !== "true") setDefaultResultOrder("ipv4first");
const key = env.GEMINI_API_KEY;
const model = args.find((a) => !a.startsWith("--")) || env.GEMINI_MODEL || "gemini-3.8-flash";
if (!key) {
  console.log("GEMINI_API_KEY is missing from server/.env");
  process.exit(1);
}
const host = "generativelanguage.googleapis.com";
const body = JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Say hi in three words" }] }] });
const since = (t) => `${((performance.now() - t) / 1000).toFixed(1)} s`;

console.log(`Node ${process.version}, model ${model}`);
try {
  const addresses = await lookup(host, { all: true });
  console.log(`DNS ${host}: ${addresses.map((a) => `${a.address} (IPv${a.family})`).join(", ")}`);
} catch (error) {
  console.log(`DNS lookup failed: ${error.message}`);
}

async function rawFetch(version, stream) {
  const path = stream ? `${model}:streamGenerateContent?alt=sse` : `${model}:generateContent`;
  const label = `[fetch ${version} ${stream ? "stream" : "plain"}]`;
  const t = performance.now();
  try {
    const response = await fetch(`https://${host}/${version}/models/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body,
      signal: AbortSignal.timeout(90_000),
    });
    console.log(`${label} HTTP ${response.status} after ${since(t)}`);
    const reader = response.body.getReader();
    let first = true;
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (first) console.log(`${label} first data after ${since(t)}`);
      first = false;
      bytes += value.length;
    }
    console.log(`${label} finished after ${since(t)}, ${bytes} bytes`);
  } catch (error) {
    console.log(`${label} FAILED after ${since(t)}: ${error.name}: ${error.message}${error.cause ? ` (${error.cause.code ?? error.cause.message})` : ""}`);
  }
}

async function sdk() {
  const { GoogleGenAI } = await import("@google/genai");
  const t = performance.now();
  const ai = new GoogleGenAI({ apiKey: key, httpOptions: { timeout: 90_000, apiVersion: env.GEMINI_API_VERSION || "v1beta" } });
  try {
    const stream = await ai.models.generateContentStream({ model, contents: [{ role: "user", parts: [{ text: "Say hi in three words" }] }] });
    console.log(`[sdk] stream opened after ${since(t)}`);
    let text = "";
    for await (const chunk of stream) {
      if (!text && chunk.text) console.log(`[sdk] first text after ${since(t)}`);
      text += chunk.text ?? "";
    }
    console.log(`[sdk] finished after ${since(t)}: "${text.trim()}"`);
  } catch (error) {
    console.log(`[sdk] FAILED after ${since(t)}: ${error.status ?? ""} ${String(error.message).split("\n")[0].slice(0, 200)}`);
  }
}

await rawFetch("v1beta", false);
await rawFetch("v1beta", true);
await sdk();
