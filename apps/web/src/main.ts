import type { MessageDto } from "@jarvis/shared";
import { api, ApiError } from "./api.js";
import "./style.css";

const STORAGE_KEY = "jarvis.conversationId";

const thread = document.querySelector<HTMLElement>("#thread")!;
const empty = document.querySelector<HTMLElement>("#empty")!;
const form = document.querySelector<HTMLFormElement>("#composer")!;
const input = document.querySelector<HTMLTextAreaElement>("#input")!;
const sendButton = document.querySelector<HTMLButtonElement>("#send")!;
const newChat = document.querySelector<HTMLButtonElement>("#new-chat")!;
const statusDot = document.querySelector<HTMLElement>("#status-dot")!;

let conversationId: string | null = localStorage.getItem(STORAGE_KEY);
let inFlight: AbortController | null = null;

// --- rendering (textContent only: replies are never inserted as HTML) ---

function bubble(role: "USER" | "ASSISTANT", text: string): { body: HTMLElement; meta: HTMLElement } {
  empty.hidden = true;
  const wrap = document.createElement("article");
  wrap.className = `msg ${role === "USER" ? "user" : "assistant"}`;
  const body = document.createElement("div");
  body.className = "body";
  body.textContent = text;
  const meta = document.createElement("div");
  meta.className = "meta";
  wrap.append(body, meta);
  thread.append(wrap);
  scrollToEnd();
  return { body, meta };
}

function renderMessage(message: MessageDto): void {
  if (message.role === "SYSTEM") return;
  const { meta } = bubble(message.role, message.content);
  const parts: string[] = [];
  if (message.inputMode === "VOICE") parts.push("voice");
  if (message.modelName) parts.push(message.modelName);
  meta.textContent = parts.join(" · ");
  if (message.error) addError(meta, message.error);
}

function addError(meta: HTMLElement, text: string): void {
  const error = document.createElement("div");
  error.className = "error";
  error.textContent = text;
  meta.after(error);
}

function scrollToEnd(): void {
  thread.scrollTop = thread.scrollHeight;
}

function clearThread(): void {
  thread.querySelectorAll("article, .notice").forEach((node) => node.remove());
  empty.hidden = false;
}

function notice(text: string, before?: Element | null): void {
  const p = document.createElement("p");
  p.className = "notice muted center";
  p.textContent = text;
  if (before) before.before(p);
  else thread.append(p);
}

// --- behaviour ---

async function loadConversation(): Promise<void> {
  if (!conversationId) return;
  try {
    const detail = await api.conversation(conversationId);
    clearThread();
    detail.messages.forEach(renderMessage);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      conversationId = null;
      localStorage.removeItem(STORAGE_KEY);
      return;
    }
    notice(`Could not load the conversation: ${describe(error)}`);
  }
}

async function send(content: string): Promise<void> {
  bubble("USER", content);
  const reply = bubble("ASSISTANT", "");
  reply.body.classList.add("typing");
  setBusy(true);

  inFlight = new AbortController();
  let text = "";
  try {
    for await (const event of api.chat(
      { content, inputMode: "TEXT", ...(conversationId ? { conversationId } : {}) },
      inFlight.signal,
    )) {
      switch (event.type) {
        case "start":
          conversationId = event.conversationId;
          localStorage.setItem(STORAGE_KEY, event.conversationId);
          break;
        case "model":
          reply.meta.textContent = event.modelName;
          break;
        case "fallback":
          notice(`${event.fromModelName} failed (${event.reason}), trying the next model.`, reply.body.parentElement);
          break;
        case "delta":
          text += event.text;
          reply.body.textContent = text;
          scrollToEnd();
          break;
        case "done":
          break;
        case "error":
          addError(reply.meta, `${errorTitle(event.code)} ${event.message}`);
          break;
      }
    }
  } catch (error) {
    if (inFlight.signal.aborted) {
      addError(reply.meta, "Stopped.");
    } else {
      addError(reply.meta, `Could not reach the JARVIS server. ${describe(error)}`);
    }
  } finally {
    reply.body.classList.remove("typing");
    if (!text) reply.body.textContent = "…";
    inFlight = null;
    setBusy(false);
    input.focus();
  }
}

function errorTitle(code: string): string {
  switch (code) {
    case "AUTH":
      return "The AI key was rejected.";
    case "RATE_LIMIT":
      return "The AI's limit was reached. Try again later.";
    case "UNAVAILABLE":
    case "TIMEOUT":
      return "The AI is not responding right now.";
    case "NO_PROVIDER":
      return "No AI model is set up.";
    case "BLOCKED":
      return "The AI refused this request.";
    default:
      return "Something went wrong.";
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function setBusy(busy: boolean): void {
  sendButton.textContent = busy ? "Stop" : "Send";
  sendButton.classList.toggle("stop", busy);
  input.disabled = busy;
}

async function checkHealth(): Promise<void> {
  try {
    const health = await api.health();
    statusDot.className = `dot ${health.database.connected ? "ok" : "warn"}`;
    statusDot.title = health.database.connected ? "Server and database OK" : `Database: ${health.database.error}`;
  } catch {
    statusDot.className = "dot error";
    statusDot.title = "Cannot reach the JARVIS server";
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (inFlight) {
    inFlight.abort();
    return;
  }
  const content = input.value.trim();
  if (!content) return;
  input.value = "";
  autosize();
  void send(content);
});

input.addEventListener("keydown", (event) => {
  // Enter sends; Shift+Enter adds a line.
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});

function autosize(): void {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
}
input.addEventListener("input", autosize);

newChat.addEventListener("click", () => {
  if (inFlight) inFlight.abort();
  conversationId = null;
  localStorage.removeItem(STORAGE_KEY);
  clearThread();
  input.focus();
});

void checkHealth();
setInterval(() => void checkHealth(), 30_000);
void loadConversation();
