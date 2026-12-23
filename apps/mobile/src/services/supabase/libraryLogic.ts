import type { AnalyzeResponse, Book, Note, SortMode } from "../../types";

interface BaseRow {
  id: string;
  user_id: string;
  created_at: string;
  is_pinned?: boolean;
  sort_position?: number | null;
}
export interface BookRow extends BaseRow {
  title: string;
  author?: string | null;
  notes_sort_mode?: SortMode;
  passage_count?: number;
  latest_passage_at?: string | null;
}
export interface NoteRow extends BaseRow {
  book_id: string;
  title?: string | null;
  passage_number?: number;
  passage_text: string;
  annotations: AnalyzeResponse;
  schema_version: number;
}
function common(row: BaseRow) {
  return {
    id: row.id,
    userId: row.user_id,
    createdAt: row.created_at,
    isPinned: row.is_pinned ?? false,
    sortPosition: row.sort_position ?? null,
  };
}
export function toBook(row: BookRow): Book {
  return {
    ...common(row),
    title: row.title,
    author: row.author ?? null,
    notesSortMode: row.notes_sort_mode ?? "latest",
    passageCount: Number(row.passage_count ?? 0),
    latestPassageAt: row.latest_passage_at ?? null,
  };
}
export function toNote(row: NoteRow, index = 0): Note {
  return {
    ...common(row),
    bookId: row.book_id,
    title: row.title ?? null,
    passageNumber: row.passage_number ?? index + 1,
    passageText: row.passage_text,
    annotations: row.annotations,
    schemaVersion: row.schema_version,
  };
}
export function getNotePreview(text: string, maxChars = 60) {
  const clean = text.trim().replace(/\s+/g, " ");
  return clean.length <= maxChars ? clean : clean.slice(0, maxChars).trimEnd() + "…";
}
export type Entry = Book | Note;
export function label(item: Entry) {
  return "passageText" in item ? item.title || getNotePreview(item.passageText) : item.title;
}
export function activity(item: Entry) {
  return ("latestPassageAt" in item && item.latestPassageAt) || item.createdAt;
}
export function sortEntries<T extends Entry>(rows: T[], mode: SortMode): T[] {
  return [...rows].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    if (mode === "custom") {
      // Unranked, newly saved items appear above the last manual arrangement.
      const rank = (a.sortPosition ?? 0) - (b.sortPosition ?? 0);
      if (rank) return rank;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id);
    }
    if (mode === "alphabetical") {
      const byTitle = label(a).localeCompare(label(b), undefined, { sensitivity: "base" });
      if (byTitle) return byTitle;
    }
    const time = Date.parse(activity(a)) - Date.parse(activity(b));
    return (mode === "oldest" ? time : -time) || a.id.localeCompare(b.id);
  });
}
export function moveEntry<T extends Entry>(rows: T[], from: number, to: number): T[] {
  if (!rows[from] || !rows[to] || from === to || rows[from].isPinned !== rows[to].isPinned) return rows;
  const ordered = rows.slice();
  ordered.splice(to, 0, ...ordered.splice(from, 1));
  return ordered.map((row, i) => ({ ...row, sortPosition: i + 1 }));
}
