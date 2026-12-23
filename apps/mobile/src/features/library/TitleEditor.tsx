import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors, typography } from "../../ui/theme";
import { renameItem } from "../../services/supabase/library";
import { normalizeBookTitle } from "../../services/supabase/saveNoteLogic";

interface Props {
  userId: string;
  id: string;
  title: string | null;
  author?: string | null;
  onCancel: () => void;
  onSaved: (title: string, author: string | null) => void;
}
export default function TitleEditor({ userId, id, title, author, onCancel, onSaved }: Props) {
  const book = author !== undefined;
  const [name, setName] = useState(title ?? "");
  const [by, setBy] = useState(author ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (saving || !name.trim()) return;
    setSaving(true);
    try {
      await renameItem(userId, id, name, book ? by : undefined);
      onSaved(normalizeBookTitle(name), by.trim() || null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save changes. Try again.");
      setSaving(false);
    }
  }
  return (
    <Modal animationType="fade" transparent onRequestClose={() => !saving && onCancel()}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={s.overlay}>
        <View style={s.card} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={s.heading}>
            {book ? "Edit book" : "Edit passage title"}
          </Text>
          <Text style={s.label}>{book ? "Book title" : "Passage title"}</Text>
          <TextInput
            accessibilityLabel={book ? "Book title" : "Passage title"}
            autoFocus
            selectTextOnFocus
            editable={!saving}
            style={s.input}
            value={name}
            onChangeText={setName}
            placeholder="Enter a title"
            placeholderTextColor={colors.inkFaint}
            onSubmitEditing={book ? undefined : submit}
          />
          {book && (
            <>
              <Text style={s.label}>Author</Text>
              <TextInput
                accessibilityLabel="Author"
                editable={!saving}
                style={s.input}
                value={by}
                onChangeText={setBy}
                placeholder="Optional"
                placeholderTextColor={colors.inkFaint}
                onSubmitEditing={submit}
              />
            </>
          )}
          {!!error && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
          <View style={s.actions}>
            <Pressable accessibilityRole="button" disabled={saving} onPress={onCancel} style={s.button}>
              <Text style={s.cancel}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={saving || !name.trim()}
              onPress={submit}
              style={[s.button, s.primary, !name.trim() && { opacity: 0.45 }]}
            >
              {saving ? <ActivityIndicator color={colors.paper} /> : <Text style={s.save}>Save</Text>}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(40,30,20,.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 22,
  },
  card: { width: "100%", maxWidth: 420, backgroundColor: colors.paper, borderRadius: 22, padding: 22 },
  heading: { fontFamily: typography.reading, fontSize: 23, color: colors.ink },
  label: { fontSize: 13, fontWeight: "600", color: colors.brown, marginTop: 18, marginBottom: 6 },
  input: {
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.glassStrong,
    fontSize: 16,
    color: colors.ink,
  },
  actions: { flexDirection: "row", gap: 10, marginTop: 22 },
  button: { flex: 1, minHeight: 46, justifyContent: "center", alignItems: "center", borderRadius: 14 },
  primary: { backgroundColor: colors.brownDeep },
  cancel: { fontWeight: "600", color: colors.brown },
  save: { color: colors.paper, fontWeight: "700" },
  error: { color: "#932D20", marginTop: 12 },
});
