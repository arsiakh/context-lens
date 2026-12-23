import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { colors, typography } from "../../ui/theme";
import { activity, getNotePreview, label, type Entry } from "../../services/supabase/libraryLogic";

type Props = {
  rows: Entry[];
  insideBook: boolean;
  disabled: boolean;
  legacy: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onPin: (item: Entry) => void;
  onOpen: (item: Entry) => void;
  onEdit: (item: Entry) => void;
  onMove: (from: number, to: number) => void;
};
type Drag = { from: number; to: number; start: number; end: number; origin: number; dy: number };
function date(item: Entry) {
  return new Date(activity(item)).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
function tick() {
  void Haptics.selectionAsync().catch(() => {});
}

export default function OrderedRows({
  rows,
  insideBook,
  disabled,
  legacy,
  refreshing,
  onRefresh,
  onPin,
  onOpen,
  onEdit,
  onMove,
}: Props) {
  const list = useRef<ScrollView>(null);
  const viewport = useRef({ y: 0, height: 0, offset: 0, content: 0 });
  const gesture = useRef<Drag | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const finger = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const { fontScale } = useWindowDimensions();
  const height = 100 + Math.max(0, fontScale - 1) * 60;
  const pinned = rows.filter((row) => row.isPinned).length;

  function stop() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    gesture.current = null;
  }
  useEffect(() => stop, []);
  function update() {
    const d = gesture.current;
    if (!d) return;
    const delta = finger.current + viewport.current.offset - d.origin;
    const dy = Math.min((d.end - d.from) * height, Math.max((d.start - d.from) * height, delta));
    const to = d.from + Math.round(dy / height);
    if (to !== d.to) tick();
    if (to !== d.to || dy !== d.dy) {
      gesture.current = { ...d, to, dy };
      setDrag(gesture.current);
    }
  }
  function begin(from: number, pageY: number) {
    const start = from < pinned ? 0 : pinned;
    const end = (from < pinned ? pinned : rows.length) - 1;
    if (disabled || start === end) return;
    stop();
    finger.current = pageY;
    gesture.current = { from, to: from, start, end, origin: pageY + viewport.current.offset, dy: 0 };
    setDrag(gesture.current);
    tick();
    list.current?.getNativeScrollRef()?.measureInWindow((_, y, _width, h) => {
      viewport.current.y = y;
      viewport.current.height = h;
    });
    timer.current = setInterval(() => {
      const v = viewport.current,
        d = gesture.current;
      if (!d || !v.height) return;
      const y = finger.current - v.y;
      const velocity = y < 48 && d.to > d.start ? -8 : y > v.height - 48 && d.to < d.end ? 8 : 0;
      if (!velocity) return;
      const next = Math.max(0, Math.min(v.content - v.height, v.offset + velocity));
      if (next === v.offset) return;
      v.offset = next;
      list.current?.scrollTo({ y: next, animated: false });
      update();
    }, 24);
  }
  function finish(commit: boolean) {
    const d = gesture.current;
    stop();
    setDrag(null);
    if (commit && d && d.to !== d.from) onMove(d.from, d.to);
  }
  function shift(i: number) {
    if (!drag) return 0;
    if (i === drag.from) return drag.dy;
    if (i > drag.from && i <= drag.to) return -height;
    if (i < drag.from && i >= drag.to) return height;
    return 0;
  }

  return (
    <ScrollView
      ref={list}
      contentContainerStyle={s.content}
      scrollEnabled={!drag}
      scrollEventThrottle={16}
      onScroll={(e) => {
        viewport.current.offset = e.nativeEvent.contentOffset.y;
      }}
      onContentSizeChange={(_, h) => {
        viewport.current.content = h;
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} enabled={!drag && !disabled} />
      }
    >
      {rows.map((item, i) => {
        const book = !("bookId" in item);
        const heading =
          i === 0 && pinned ? "Pinned" : i === pinned ? (insideBook ? "All passages" : "All books") : null;
        const active = drag?.from === i;
        const canMove = !legacy && !disabled && (item.isPinned ? pinned : rows.length - pinned) > 1;
        const name = label(item);
        const meta =
          book && !legacy
            ? item.passageCount +
              " " +
              (item.passageCount === 1 ? "passage" : "passages") +
              " · " +
              date(item)
            : date(item);
        return (
          <View key={item.id} style={active ? { zIndex: 2 } : undefined}>
            {heading && (
              <Text accessibilityRole="header" style={s.section}>
                {heading}
              </Text>
            )}
            <View style={{ height, transform: [{ translateY: shift(i) }], paddingBottom: 10 }}>
              <View style={[s.card, active && s.lift]}>
                {!legacy && (
                  <View
                    accessible
                    accessibilityRole="adjustable"
                    accessibilityLabel={"Reorder " + name}
                    accessibilityState={{ disabled: !canMove }}
                    accessibilityActions={[
                      { name: "increment", label: "Move down" },
                      { name: "decrement", label: "Move up" },
                    ]}
                    onAccessibilityAction={(e) => {
                      const to = i + (e.nativeEvent.actionName === "increment" ? 1 : -1);
                      if (canMove && rows[to]?.isPinned === item.isPinned) {
                        onMove(i, to);
                        tick();
                      } else AccessibilityInfo.announceForAccessibility("End of this group");
                    }}
                    style={s.handle}
                    onStartShouldSetResponder={() => canMove}
                    onResponderTerminationRequest={() => false}
                    onResponderGrant={(e) => begin(i, e.nativeEvent.pageY)}
                    onResponderMove={(e) => {
                      finger.current = e.nativeEvent.pageY;
                      update();
                    }}
                    onResponderRelease={() => finish(true)}
                    onResponderTerminate={() => finish(false)}
                  >
                    <Ionicons
                      name="reorder-three-outline"
                      size={23}
                      color={canMove ? colors.brown : colors.inkFaint}
                    />
                  </View>
                )}
                <Pressable
                  accessibilityRole="button"
                  disabled={disabled}
                  style={s.body}
                  onPress={() => onOpen(item)}
                  onLongPress={legacy ? undefined : () => onEdit(item)}
                >
                  <Text style={s.title} numberOfLines={1}>
                    {!book && <Text style={s.number}>#{item.passageNumber} </Text>}
                    {name}
                  </Text>
                  {book
                    ? item.author && (
                        <Text numberOfLines={1} style={s.detail}>
                          {item.author}
                        </Text>
                      )
                    : item.title && (
                        <Text numberOfLines={1} style={s.detail}>
                          {getNotePreview(item.passageText)}
                        </Text>
                      )}
                  <Text numberOfLines={1} style={s.date}>
                    {meta}
                  </Text>
                </Pressable>
                {!legacy && (
                  <View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={(item.isPinned ? "Unpin " : "Pin ") + name}
                      disabled={disabled}
                      style={s.action}
                      onPress={() => onPin(item)}
                    >
                      <Ionicons
                        name={item.isPinned ? "star" : "star-outline"}
                        size={20}
                        color={item.isPinned ? "#A46218" : colors.brown}
                      />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={"Edit " + name}
                      disabled={disabled}
                      style={s.action}
                      onPress={() => onEdit(item)}
                    >
                      <Ionicons name="ellipsis-horizontal" size={20} color={colors.brown} />
                    </Pressable>
                  </View>
                )}
              </View>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 24 },
  section: {
    color: colors.brown,
    textTransform: "uppercase",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
    marginTop: 14,
    marginBottom: 10,
  },
  card: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.glassStrong,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    borderRadius: 17,
  },
  lift: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 9,
    borderColor: colors.brown,
  },
  handle: { width: 44, alignSelf: "stretch", justifyContent: "center", alignItems: "center" },
  action: { alignItems: "center", justifyContent: "center", width: 46, height: 44 },
  body: { flex: 1, alignSelf: "stretch", justifyContent: "center", gap: 4, paddingHorizontal: 4 },
  title: { fontFamily: typography.reading, fontSize: 17, fontWeight: "600", color: colors.ink },
  number: { fontSize: 13, fontFamily: typography.interface, color: colors.brown },
  detail: { fontSize: 14, color: colors.inkSoft },
  date: { fontSize: 12, color: colors.brown },
});
