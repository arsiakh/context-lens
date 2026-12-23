// Exercise the handler, Supabase client and model client without credentials or network I/O.
const assert = require("node:assert/strict");
const { test } = require("node:test");
process.env.SUPABASE_URL = "https://example.invalid";
process.env.SUPABASE_ANON_KEY = "test-anon";
process.env.OPENAI_API_KEY = "test-model";
const handler = require("../api/analyze").default;
const text = "Snow covered the garden and the long path leading down to the river.";
async function send(authorization) {
  const response = {
    status(code) {
      this.code = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  await handler({ method: "POST", headers: { authorization }, body: { text } }, response);
  return response;
}

test("Only verified requests with quota can generate a passage title", async (t) => {
  let wait = 35;
  let modelCalls = 0;
  const token = "Bearer synthetic";
  const headers = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const path = new URL(url).pathname;
    if (path === "/auth/v1/user" || path === "/rest/v1/rpc/reserve_analysis") {
      headers.push(new Headers(opts.headers).get("authorization"));
      return Response.json(path === "/auth/v1/user" ? { id: "reader" } : wait);
    }
    if (path !== "/v1/chat/completions") throw Error("Unexpected call " + path);
    modelCalls++;
    const content = JSON.stringify({
      normalizedText: text,
      passageTitle: "The Snowbound Garden",
      bookInference: { title: null, confidence: 0 },
      vocab: [],
      inBookRefs: [],
      realWorldRefs: [],
      meta: { model: "gpt-4o-mini", fallbackUsed: false, latencyMs: 0 },
    });
    return Response.json({ choices: [{ message: { content } }] });
  });
  assert.equal((await send()).code, 401);
  const denied = await send(token);
  assert.equal(denied.code, 429);
  assert.equal(denied.body.retryAfterSeconds, 35);
  assert.equal(modelCalls, 0);
  wait = 0;
  const result = await send(token);
  assert.equal(result.code, 200);
  assert.equal(result.body.passageTitle, "The Snowbound Garden");
  assert.equal(modelCalls, 1);
  assert.deepEqual(headers, [token, token, token, token]);
});
