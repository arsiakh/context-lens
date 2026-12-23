import type { AnalyzeResponse } from "../../types";
import { getNotePreview, sortEntries, moveEntry, toBook, toNote } from "./libraryLogic";

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean) {
  console.log(`${condition ? "PASS ✓" : "FAIL ✗"} ${name}`);
  if (condition) passed++;
  else failed++;
}

const annotations: AnalyzeResponse = {
  normalizedText: "Call me Ishmael. Some years ago.",
  bookInference: { title: "Moby-Dick", confidence: 0.9 },
  vocab: [],
  inBookRefs: [],
  realWorldRefs: [],
  meta: { model: "gpt-4o-mini", latencyMs: 100, fallbackUsed: false },
};

const book = toBook({
  id: "book-1",
  user_id: "user-1",
  title: "Moby-Dick",
  created_at: "2026-07-03T10:00:00Z",
});
check(
  "maps book row to app type",
  book.id === "book-1" && book.userId === "user-1" && book.createdAt.includes("2026"),
);

const note = toNote({
  id: "note-1",
  user_id: "user-1",
  book_id: "book-1",
  passage_text: annotations.normalizedText,
  annotations,
  schema_version: 1,
  created_at: "2026-07-03T10:01:00Z",
});
check(
  "maps note row to app type",
  note.bookId === "book-1" && note.schemaVersion === 1 && note.annotations === annotations,
);

const recent = { ...book, id: "2", title: "Alpha", latestPassageAt: "2026-12-01" };
const pinned = { ...book, id: "3", title: "Zebra", isPinned: true };
const list = [book, recent, pinned];
check(
  "latest activity and pin groups",
  sortEntries(list, "latest")
    .map((r) => r.id)
    .join() === "3,2,book-1",
);
check("oldest first", sortEntries(list, "oldest")[1] === book);
check("alphabetical", sortEntries(list, "alphabetical")[1] === recent);
const ordered = sortEntries(list, "latest");
check("cannot drag between pin groups", moveEntry(ordered, 0, 1) === ordered);
const moved = moveEntry(ordered, 1, 2);
check("drag assigns persistent ranks", moved[1].id === book.id && moved[1].sortPosition === 2);
check(
  "new books precede custom ranks",
  sortEntries([...moved, { ...book, id: "new" }], "custom")[1].id === "new",
);
check(
  "sorting preserves the custom arrangement",
  sortEntries(sortEntries(moved, "latest"), "custom")[1].id === book.id,
);
const passages = moveEntry([note, { ...note, id: "note-2", passageNumber: 2, title: "Second" }], 1, 0);
check(
  "passage numbers survive reordering",
  passages[0].passageNumber === 2 && passages[1].passageNumber === 1,
);
check("legacy notes have no generated title", note.title === null);

check("keeps short previews intact", getNotePreview("  short   passage  ") === "short passage");
check(
  "truncates long previews with ellipsis",
  getNotePreview("a ".repeat(40), 20) === "a a a a a a a a a a…",
);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
