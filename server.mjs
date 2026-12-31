import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { automatio } from "./lib/automatio.mjs";
import { goalFor, isOnPage, readAnswer, settle } from "./lib/check.mjs";

const { AUTOMATIO_API_KEY, AUTOMATIO_READ_KEY, OPENAI_MODEL = "openai/gpt-6.1-terra", AUTOMATIO_BASE_URL, PORT = "4321" } = process.env;
if (!AUTOMATIO_API_KEY) {
  console.error("Set AUTOMATIO_API_KEY first. The README says where to get one.");
  process.exit(1);
}
const agent = automatio({ apiKey: AUTOMATIO_API_KEY, readKey: AUTOMATIO_READ_KEY, model: OPENAI_MODEL, baseUrl: AUTOMATIO_BASE_URL, pause: Number(process.env.PAUSE_MS || 4000) });
const checks = new Map();

async function run(check) {
  try {
    const { text, credits } = await agent.ask(goalFor(check.claim));
    const answer = readAnswer(text);
    Object.assign(check, { step: "quotes", credits });
    answer.sources = await Promise.all(
      answer.sources.map(async (source) => {
        try {
          return { ...source, found: isOnPage(source.quote, await agent.read(source.url)), opened: true };
        } catch {
          return { ...source, found: false, opened: false };
        }
      })
    );
    Object.assign(check, settle(answer), { step: "done" });
  } catch (error) {
    Object.assign(check, { step: "failed", error: error.message });
  }
}

const files = { "/": ["index.html", "text/html; charset=utf-8"], "/app.js": ["app.js", "text/javascript"], "/style.css": ["style.css", "text/css"] };
const host = `127.0.0.1:${PORT}`;

createServer(async (request, response) => {
  const send = (status, body, type = "application/json") => {
    response.writeHead(status, { "Content-Type": type, "Content-Security-Policy": "default-src 'self'", "X-Content-Type-Options": "nosniff" });
    response.end(type === "application/json" ? JSON.stringify(body) : body);
  };
  // Each check spends credits, so only the page of this server may start one.
  if (![host, `localhost:${PORT}`].includes(request.headers.host)) return send(403, { error: "Open the page at http://localhost." });
  if (request.method === "GET" && files[request.url]) return send(200, await readFile(new URL(`public/${files[request.url][0]}`, import.meta.url)), files[request.url][1]);
  if (request.method === "GET" && request.url.startsWith("/checks/")) {
    const check = checks.get(request.url.slice("/checks/".length));
    return check ? send(200, check) : send(404, { error: "This check is not known. The server keeps checks until it stops." });
  }
  if (request.method === "POST" && request.url === "/checks") {
    if (request.headers["content-type"] !== "application/json") return send(415, { error: "Send JSON." });
    let text = "";
    for await (const part of request) {
      text += part;
      if (text.length > 5000) return send(413, { error: "That is too long." });
    }
    let claim;
    try {
      claim = String(JSON.parse(text).claim ?? "").trim();
    } catch {
      return send(400, { error: "Send JSON." });
    }
    if (claim.length < 8 || claim.length > 500) return send(400, { error: "Write the claim in 8 to 500 characters." });
    const check = { id: crypto.randomUUID(), claim, model: OPENAI_MODEL, step: "research" };
    checks.set(check.id, check);
    run(check);
    return send(202, check);
  }
  send(404, { error: "Not found." });
}).listen(Number(PORT), "127.0.0.1", () => console.log(`Claim Check runs at http://localhost:${PORT} with ${OPENAI_MODEL}`));
