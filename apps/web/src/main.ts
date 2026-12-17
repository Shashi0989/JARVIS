import { HealthResponse } from "@jarvis/shared";
import { apiBaseUrl } from "./config.js";
import "./style.css";

const base = apiBaseUrl();
const healthEl = document.querySelector<HTMLParagraphElement>("#health")!;
const baseEl = document.querySelector<HTMLParagraphElement>("#api-base")!;
const button = document.querySelector<HTMLButtonElement>("#recheck")!;

baseEl.textContent = `API: ${base}`;

async function checkHealth(): Promise<void> {
  healthEl.textContent = "Checking…";
  healthEl.className = "";
  try {
    const response = await fetch(`${base}/health`);
    const body = HealthResponse.parse(await response.json());
    if (body.database.connected) {
      healthEl.textContent = `Server ${body.version} is up. Database connected (${body.database.latencyMs} ms).`;
      healthEl.className = "ok";
    } else {
      healthEl.textContent = `Server is up but the database is not connected: ${body.database.error}`;
      healthEl.className = "warn";
    }
  } catch (error) {
    healthEl.textContent = `Cannot reach the server at ${base}. Is it running, and is this origin in CORS_ORIGINS? (${String(error)})`;
    healthEl.className = "error";
  }
}

button.addEventListener("click", () => void checkHealth());
void checkHealth();
