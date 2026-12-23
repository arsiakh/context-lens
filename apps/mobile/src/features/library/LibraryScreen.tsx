import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import type { RootStackParamList } from "../../navigation/RootNavigator";
import { useAuthStore } from "../../stores/authStore";
import { loadCollection, persistOrder, persistPin, type Collection } from "../../services/supabase/library";
import { sortEntries, moveEntry, type Entry } from "../../services/supabase/libraryLogic";
import type { SortMode } from "../../types";
import PaperScreen from "../../ui/components/PaperScreen";
import ScreenHeader from "../../ui/components/ScreenHeader";
import { colors } from "../../ui/theme";
import TitleEditor from "./TitleEditor";
import OrderedRows from "./OrderedRows";

const sorts: Record<SortMode, string> = {
  latest: "Latest first",
  oldest: "Oldest first",
  alphabetical: "Alphabetical",
  custom: "Custom",
};
type Parent = RootStackParamList["BookDetail"];
export default function LibraryScreen({ parent }: { parent?: Parent }) {
  const nav = useNavigation<any>();
  const userId = useAuthStore((s) => s.user?.id);
  const bookId = parent?.bookId;
  const [collection, setCollection] = useState<Collection>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Entry>();
  const pending = useRef(false);
  const request = useRef(0);
  const load = useCallback(async () => {
    if (!userId || pending.current) return;
    const current = ++request.current;
    setLoading(true);
    setError("");
    try {
      const data = await loadCollection(userId, bookId);
      if (current === request.current) setCollection(data);
    } catch {
      if (current === request.current) setError("Couldn’t refresh your library. Tap to retry.");
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [userId, bookId]);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        request.current++;
      };
    }, [load]),
  );
  const rows = useMemo(() => (collection ? sortEntries(collection.rows, collection.mode) : []), [collection]);
  const book = collection?.book;
  const disabled = loading || busy;
  const legacy = !!collection?.legacy;
  const count = rows.length;
  const noun = parent ? "passage" : "book";
  const countLabel = count + " " + noun + (count === 1 ? "" : "s");

  async function change(next: Collection, save: () => Promise<void>) {
    if (!collection || disabled || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setCollection(next);
    try {
      await save();
    } catch {
      setCollection(collection);
      setError("Change couldn’t be saved. Tap to refresh.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function chooseSort() {
    if (!collection) return;
    const modes = Object.keys(sorts) as SortMode[];
    const pick = (mode: SortMode) => {
      if (mode && mode !== collection.mode)
        void change({ ...collection, mode }, () => persistOrder(bookId, mode));
    };
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: parent ? "Sort passages" : "Sort books",
          options: [...modes.map((k) => (k === collection.mode ? "✓  " : "") + sorts[k]), "Cancel"],
          cancelButtonIndex: modes.length,
        },
        (i) => pick(modes[i]),
      );
    } else
      Alert.alert(
        "Sort",
        undefined,
        modes.map((k) => ({ text: sorts[k], onPress: () => pick(k) })),
      );
  }
  function move(from: number, to: number) {
    const ordered = moveEntry(rows, from, to);
    if (collection && ordered !== rows)
      void change({ ...collection, rows: ordered, mode: "custom" }, () =>
        persistOrder(
          bookId,
          "custom",
          ordered.map((r) => r.id),
        ),
      );
  }
  function pin(item: Entry) {
    if (collection)
      void change(
        { ...collection, rows: rows.map((r) => (r.id === item.id ? { ...r, isPinned: !r.isPinned } : r)) },
        () => persistPin(item),
      );
  }
  function open(item: Entry) {
    if ("bookId" in item) {
      nav.navigate("SavedReader", {
        savedNote: {
          noteId: item.id,
          bookId: item.bookId,
          bookTitle: book?.title ?? parent?.title,
          author: book?.author ?? null,
          passageNumber: item.passageNumber,
          title: item.title,
          annotations: item.annotations,
          passageText: item.passageText,
          createdAt: item.createdAt,
          legacy,
        },
      });
    } else nav.navigate("BookDetail", { bookId: item.id, title: item.title, author: item.author });
  }
  const sort =
    collection && !legacy && count > 0 ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={"Sort, " + sorts[collection.mode]}
        disabled={disabled}
        onPress={chooseSort}
        style={s.control}
      >
        <Ionicons name="swap-vertical" color={colors.brownDeep} size={22} />
      </Pressable>
    ) : null;
  return (
    <PaperScreen edges={parent ? ["top", "bottom"] : ["top"]}>
      <ScreenHeader
        title={book?.title ?? parent?.title ?? "Library"}
        subtitle={
          parent
            ? book
              ? (book.author ?? undefined)
              : (parent.author ?? undefined)
            : collection
              ? countLabel
              : undefined
        }
        onBack={parent ? () => nav.goBack() : undefined}
        action={
          parent ? (
            book && !legacy ? (
              <Pressable
                accessibilityLabel="Edit book"
                accessibilityRole="button"
                disabled={disabled}
                onPress={() => setEditing(book)}
                style={s.control}
              >
                <Ionicons name="ellipsis-horizontal" color={colors.brownDeep} size={23} />
              </Pressable>
            ) : null
          ) : (
            sort
          )
        }
      />
      {error && (
        <Pressable accessibilityRole="button" onPress={load} style={s.notice}>
          <Text style={s.warning}>{error}</Text>
        </Pressable>
      )}
      {legacy && (
        <Text style={s.notice}>Library upgrade pending. You can still read your saved passages.</Text>
      )}
      {collection && count > 0 && (
        <View style={s.toolbar}>
          <Text style={s.caption}>
            {parent ? countLabel : legacy ? "Saved books" : sorts[collection.mode]}
          </Text>
          {parent ? sort : !legacy && <Text style={s.hint}>Drag the handles to reorder</Text>}
        </View>
      )}
      {!collection ? (
        <View style={s.center}>{loading && <ActivityIndicator color={colors.brown} />}</View>
      ) : count === 0 ? (
        <View style={s.center}>
          <Text style={s.caption}>
            {parent ? "No passages saved in this book yet." : "No saved books yet."}
          </Text>
          <Pressable
            style={s.capture}
            onPress={() =>
              parent ? nav.navigate("AppTabs", { screen: "Capture" }) : nav.navigate("Capture")
            }
          >
            <Text style={s.captureText}>Capture a passage</Text>
          </Pressable>
        </View>
      ) : (
        <OrderedRows
          rows={rows}
          insideBook={!!parent}
          disabled={disabled}
          legacy={legacy}
          refreshing={loading}
          onRefresh={load}
          onPin={pin}
          onMove={move}
          onEdit={setEditing}
          onOpen={open}
        />
      )}
      {editing && userId && (
        <TitleEditor
          userId={userId}
          id={editing.id}
          title={editing.title}
          author={"author" in editing ? editing.author : undefined}
          onCancel={() => setEditing(undefined)}
          onSaved={(title, author) => {
            setEditing(undefined);
            if (!collection) return;
            if (book && editing.id === book.id) {
              setCollection({ ...collection, book: { ...book, title, author } });
              nav.setParams({ title, author });
            } else {
              setCollection({
                ...collection,
                rows: collection.rows.map((r) =>
                  r.id !== editing.id ? r : "author" in r ? { ...r, title, author } : { ...r, title },
                ),
              });
            }
          }}
        />
      )}
    </PaperScreen>
  );
}
const s = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 25, gap: 20 },
  control: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: colors.glass,
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 19,
    paddingTop: 10,
    minHeight: 38,
  },
  caption: { fontSize: 15, color: colors.ink, fontWeight: "600" },
  hint: { color: colors.inkSoft, fontSize: 12, flexShrink: 1, marginLeft: 8 },
  capture: { backgroundColor: colors.brownDeep, padding: 15, borderRadius: 14 },
  captureText: { color: colors.paper, fontWeight: "700" },
  notice: { padding: 14, color: colors.brown, textAlign: "center" },
  warning: { color: "#932D20", textAlign: "center" },
});
