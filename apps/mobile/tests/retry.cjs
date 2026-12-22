// Run the real scan store and HTTP client without loading the native bridge.
const assert = require("node:assert/strict");
const { test } = require("node:test");
require("tsx/cjs");

function stub(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

process.env.EXPO_PUBLIC_API_URL = "https://example.invalid";
stub("../src/services/supabase/client", {
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "test" } } }) } },
});
stub("../src/services/api/network", { isDeviceOffline: async () => false });

const { useScanStore } = require("../src/stores/scanStore");
const { readerPreviewFixture } = require("../src/features/reader/readerPreviewFixture");

test("Retry preserves the reviewed passage and hints after Capture resets", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_, options) => {
    requests.push(JSON.parse(options.body));
    if (requests.length === 1) throw new Error("private network diagnostic");
    return Response.json(readerPreviewFixture);
  });

  const scan = useScanStore.getState();
  const text = readerPreviewFixture.normalizedText;
  scan.setExtracted(text + " extra", text, true);
  scan.setBookTitleHint(" Pride and Prejudice ");
  scan.setAuthorHint(" Jane Austen ");
  const pending = scan.analyze();
  scan.resetCaptureView();
  await Promise.all([pending, scan.analyze()]);

  const failed = useScanStore.getState();
  assert.equal(requests.length, 1);
  assert.equal(failed.analyzeError.kind, "network");
  assert.doesNotMatch(failed.analyzeError.message, /private network diagnostic/);
  assert.equal(failed.wasTruncated, false);
  assert.equal(failed.rawText, null);
  await scan.analyze();
  const payload = { text, hint: { bookTitle: "Pride and Prejudice", author: "Jane Austen" } };
  assert.deepEqual(requests, [payload, payload]);
  assert.equal(useScanStore.getState().analyzeStatus, "done");
  scan.reset();
  assert.equal(useScanStore.getState().normalizedText, null);
});
