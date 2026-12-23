const assert = require("node:assert/strict");
const { test } = require("node:test");
require("tsx/cjs");
const { createClient } = require("@supabase/supabase-js");

const calls = [];
const replies = [];
const supabase = createClient("https://example.invalid", "test", {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: async (url, options) => {
      calls.push({ path: new URL(url).pathname, body: JSON.parse(options.body) });
      const [body, status = 200] = replies.shift();
      return Response.json(body, { status });
    },
  },
});
supabase.auth.getSession = async () => ({ data: { session: { user: { id: "owner" } } } });
const client = require.resolve("../src/services/supabase/client");
require.cache[client] = { id: client, filename: client, loaded: true, exports: { supabase } };
global.__DEV__ = false;
const { saveNote } = require("../src/services/supabase/saveNote");
const { renameItem, persistOrder } = require("../src/services/supabase/library");
const passage = {
  userId: "owner",
  bookTitle: " A  Book ",
  author: " A. Writer ",
  passageText: "An example passage for testing.",
};

test("Save passes shared metadata and keeps the editable title separate from the analysis", async () => {
  replies.push(["book"], [{ id: "note" }]);
  await saveNote({ ...passage, annotations: { passageTitle: "An Unusual Meeting" } });
  assert.deepEqual(calls[0].body, { p_title: "A Book", p_author: "A. Writer" });
  assert.equal(calls[1].body.title, "An Unusual Meeting");
  replies.push([{ id: "note" }]);
  await renameItem("owner", "note", " Revised ");
  assert.deepEqual(calls.at(-1).body, { title: "Revised" });
});

test("Duplicate titles are actionable and an empty author can be saved", async () => {
  replies.push([{ code: "23505", message: "conflict" }, 409]);
  await assert.rejects(renameItem("owner", "book", "Other Book", ""), /already exists/);
  assert.deepEqual(calls.at(-1).body, { title: "Other Book", author: null });
  await assert.rejects(renameItem("owner", "book", "  ", "Writer"), /Enter a title/);
});

test("A missing title remains null and a failed insert is never blindly replayed", async () => {
  const before = calls.length;
  replies.push(["book"], [{ message: "no response", code: "500" }, 500]);
  await assert.rejects(saveNote({ ...passage, annotations: {} }), /could not be saved/);
  assert.equal(calls.length - before, 2);
  assert.equal(calls.at(-1).body.title, null);
});

test("An older database can still save after a confirmed missing RPC and column", async () => {
  replies.push([{ code: "PGRST202" }, 404], ["book"], [{ code: "PGRST204" }, 400], [{ id: "legacy" }]);
  assert.equal((await saveNote({ ...passage, annotations: {} })).noteId, "legacy");
  assert.equal(calls.at(-3).path, "/rest/v1/rpc/upsert_book");
  assert.ok(!("title" in calls.at(-1).body));
});

test("Custom order writes only the requested scope", async () => {
  replies.push([null]);
  await persistOrder("book", "custom", ["second", "first"]);
  assert.deepEqual(calls.at(-1).body, { p_book_id: "book", p_mode: "custom", p_ids: ["second", "first"] });
});
