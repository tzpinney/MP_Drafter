import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onRequestPost } from "../functions/api/draft.js";

async function post(body, { response = "The body.", verified = true, env = {} } = {}) {
  const seen = {};
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ success: verified }));
  try {
    const res = await onRequestPost({
      request: new Request("https://example.test/api/draft", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }),
      env: { TURNSTILE_SECRET: "test", AI: { run: async (_model, input) => { seen.prompt = input.messages[1].content; return { response }; } }, ...env },
    });
    return { status: res.status, ...(await res.json()), prompt: seen.prompt };
  } finally {
    globalThis.fetch = realFetch;
  }
}
const ok = { turnstileToken: "t", concerns: ["adult"] };

test("writes the body with any greeting and sign-off removed", async () => {
  const out = await post(ok, { response: "Dear Member,\n\nThe body.\n\nYours faithfully,\nA" });
  assert.equal(out.ok, true);
  assert.equal(out.body, "The body.");
});

test("fails soft without the AI or a passed Turnstile check", async () => {
  assert.equal((await post(ok, { verified: false })).reason, "turnstile");
  assert.equal((await post(ok, { env: { AI: undefined } })).reason, "ai-unavailable");
});

test("bad input gets a clear status, never a crash", async () => {
  for (const body of ["not json", "null", "5"]) {
    const out = await post(body);
    assert.deepEqual([out.status, out.reason], [400, "bad-request"], body);
  }
  // names every object inherits are not concerns
  assert.equal((await post({ ...ok, concerns: ["constructor", "toString", "__proto__"] })).reason, "no-concerns");
});

test("only the allowed fields reach the prompt, cleaned and capped", async () => {
  const out = await post({ ...ok, concerns: ["longstanding", "nope"], years: 999, electorate: "McEwen<1>", personal: "x".repeat(1500), name: "Sam Taylor" });
  assert.match(out.prompt, /about 100 years old/);
  assert.match(out.prompt, /Member for McEwen\)/);
  assert.equal(out.prompt.match(/x{100,}/)[0].length, 1000);
  assert.doesNotMatch(out.prompt, /Sam Taylor/);
});

test("the server's concern wording matches the page's", () => {
  const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
  const page = read("app.js"), server = read("functions/api/draft.js");
  const fields = src => [...src.matchAll(/\b(title|point|ask): ("(?:[^"\\]|\\.)*")/g)].map(m => `${m[1]}: ${m[2]}`);
  assert.equal(fields(server).length, 27);
  assert.deepEqual(fields(server), fields(page));
});
