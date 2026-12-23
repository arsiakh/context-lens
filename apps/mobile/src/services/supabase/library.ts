import { supabase } from "./client";
import type { Book, SortMode } from "../../types";
import { toBook, toNote, type Entry } from "./libraryLogic";
import { normalizeBookTitle } from "./saveNoteLogic";

export interface Collection {
  rows: Entry[];
  mode: SortMode;
  book?: Book;
  legacy?: boolean;
}
export async function loadCollection(userId: string, bookId?: string): Promise<Collection> {
  let books = supabase.from("library_books").select("*").eq("user_id", userId);
  if (bookId) books = books.eq("id", bookId);
  const { data, error } = await books;
  if (error) {
    if (error.code !== "PGRST205" && error.code !== "42P01") throw error;
    // Permit reading the previous schema while the migration rolls out.
    const legacy = await supabase
      .from("books")
      .select("id,user_id,title,created_at")
      .eq("user_id", userId)
      .throwOnError();
    const items = legacy.data.map(toBook);
    if (!bookId) return { rows: items, mode: "latest", legacy: true };
    const notes = await supabase
      .from("notes")
      .select("*")
      .eq("user_id", userId)
      .eq("book_id", bookId)
      .order("created_at")
      .order("id")
      .throwOnError();
    return {
      rows: notes.data.map(toNote),
      book: items.find((b) => b.id === bookId),
      mode: "latest",
      legacy: true,
    };
  }
  if (!bookId) {
    const pref = await supabase
      .from("library_preferences")
      .select("books_sort_mode")
      .eq("user_id", userId)
      .maybeSingle()
      .throwOnError();
    return { rows: data.map(toBook), mode: pref.data?.books_sort_mode ?? "latest" };
  }
  if (!data[0]) throw new Error("Book unavailable");
  const book = toBook(data[0]);
  const notes = await supabase
    .from("notes")
    .select("*")
    .eq("user_id", userId)
    .eq("book_id", bookId)
    .throwOnError();
  return { rows: notes.data.map(toNote), book, mode: book.notesSortMode };
}

export async function persistOrder(bookId: string | undefined, mode: SortMode, ids?: string[]) {
  await supabase
    .rpc("set_library_order", { p_book_id: bookId ?? null, p_mode: mode, p_ids: ids ?? null })
    .throwOnError();
}
export async function persistPin(entry: Entry) {
  await supabase
    .from("bookId" in entry ? "notes" : "books")
    .update({ is_pinned: !entry.isPinned })
    .eq("user_id", entry.userId)
    .eq("id", entry.id)
    .select("id")
    .single()
    .throwOnError();
}
export async function renameItem(userId: string, id: string, title: string, author?: string) {
  const clean = normalizeBookTitle(title);
  if (!clean) throw new Error("Enter a title first.");
  const isBook = author !== undefined;
  const { error } = await supabase
    .from(isBook ? "books" : "notes")
    .update(isBook ? { title: clean, author: author.trim() || null } : { title: clean })
    .eq("user_id", userId)
    .eq("id", id)
    .select("id")
    .single();
  if (error)
    throw new Error(
      error.code === "23505"
        ? "A book with this title already exists. Choose another title."
        : "Couldn’t save changes. Please try again.",
    );
}
