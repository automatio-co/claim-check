import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { isOnPage, readAnswer, settle } from "../lib/check.mjs";

const PAGE = "Lightning facts\n\nThe **Empire State Building** is hit by [lightning](https://a.example/x) about 25\ntimes per year.";

test("a quote is found through Markdown and line breaks", () => {
  assert.equal(isOnPage("The Empire State Building is hit by lightning about 25 times per year.", PAGE), true);
});

test("a changed number, a made-up quote and a scrap are not found", () => {
  assert.equal(isOnPage("The Empire State Building is hit by lightning about 35 times per year.", PAGE), false);
  assert.equal(isOnPage("The Empire State Building is hit by lightning about 2", PAGE), false);
  assert.equal(isOnPage("Lightning facts", PAGE), false);
});

test("an answer is read out of a code fence, and bad links are left out", () => {
  const answer = readAnswer('Here:\n```json\n{"verdict":"refuted","summary":"s","sources":[{"url":"javascript:alert(1)","quote":"q"},{"url":"https://a.example/1","quote":" q ","stance":"odd"}]}\n```');
  assert.deepEqual(answer.sources, [{ title: "a.example", url: "https://a.example/1", stance: "context", quote: "q" }]);
  assert.throws(() => readAnswer("I could not find anything."), /agreed form/);
});

test("a verdict needs confirmed quotes from two sites", () => {
  const source = (url, found, stance = "refutes") => ({ url, found, stance });
  const verdict = (...sources) => settle({ verdict: "refuted", sources }).verdict;
  assert.equal(verdict(source("https://a.example/1", true), source("https://b.example/1", true)), "refuted");
  assert.equal(verdict(source("https://a.example/1", true), source("https://www.a.example/2", true)), "not settled");
  assert.equal(verdict(source("https://a.example/1", true), source("https://b.example/1", false)), "not settled");
  assert.equal(verdict(source("https://a.example/1", true), source("https://b.example/1", true, "supports")), "not settled");
});

test("the server checks a claim from start to end, against a stand-in for the API", async (t) => {
  const quote = "The Empire State Building is hit by lightning about 25 times per year.";
  const seen = [];
  let looks = 0;
  const api = createServer(async (request, response) => {
    let text = "";
    for await (const part of request) text += part;
    seen.push({ path: request.url, key: request.headers.authorization, body: text && JSON.parse(text) });
    const sources = ["https://a.example/1", "https://b.example/1", "https://c.example/1"].map((url) => ({ title: "T", url, stance: "refutes", quote }));
    const answer = request.url === "/agent" ? { jobId: "j1", status: "running" }
      : request.url === "/agent/j1" ? (++looks < 2 ? { status: "running" } : { status: "completed", creditsSpent: 9, result: JSON.stringify({ verdict: "refuted", summary: "It does.", sources }) })
      : { data: { content: JSON.parse(text).url.startsWith("https://c.") ? "Another text." : PAGE } };
    response.end(JSON.stringify(answer));
  }).listen(0, "127.0.0.1");
  await once(api, "listening");
  const server = spawn(process.execPath, ["server.mjs"], { env: { PATH: process.env.PATH, AUTOMATIO_API_KEY: "test-key", AUTOMATIO_BASE_URL: `http://127.0.0.1:${api.address().port}`, PORT: "4399", PAUSE_MS: "20" }, stdio: ["ignore", "pipe", "inherit"] });
  t.after(() => { server.kill(); api.close(); });
  await once(server.stdout, "data");

  const post = (body, headers = {}) => fetch("http://127.0.0.1:4399/checks", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body });
  assert.equal((await post('{"claim":"short"}')).status, 400);
  assert.equal((await post('{"claim":"Lightning never strikes twice."}', { "Content-Type": "text/plain" })).status, 415);
  let check = await (await post('{"claim":"Lightning never strikes twice."}')).json();
  while (!["done", "failed"].includes(check.step)) {
    await new Promise((done) => setTimeout(done, 20));
    check = await (await fetch(`http://127.0.0.1:4399/checks/${check.id}`)).json();
  }
  assert.equal(check.verdict, "refuted");
  assert.deepEqual(check.sources.map((source) => source.found), [true, true, false]);
  assert.equal(seen[0].key, "Bearer test-key");
  assert.equal(seen[0].body.model, "openai/gpt-6.1-terra");
  assert.match(seen[0].body.goal, /Lightning never strikes twice/);
});
