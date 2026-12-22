import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  ImageBackground,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { signOut } from "../services/supabase/authService";
import { useScanStore } from "../stores/scanStore";
import { shouldDismissReferenceSheet } from "../features/reader/referenceSheetGesture";
import { colors, radii, spacing, typography } from "../ui/theme";

const paperTexture = require("../../assets/textures/paper-grain.png");

interface MoreSheetProps {
  visible: boolean;
  onDismiss: () => void;
}

export default function MoreSheet({ visible, onDismiss }: MoreSheetProps) {
  const translateY = useRef(new Animated.Value(620)).current;
  const [message, setMessage] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const close = useCallback(() => {
    Animated.timing(translateY, {
      toValue: 620,
      duration: 220,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onDismiss();
    });
  }, [onDismiss, translateY]);

  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => (
      gesture.dy > 4 && Math.abs(gesture.dy) > Math.abs(gesture.dx)
    ),
    onPanResponderMove: (_, gesture) => translateY.setValue(Math.max(0, gesture.dy)),
    onPanResponderRelease: (_, gesture) => {
      if (shouldDismissReferenceSheet(gesture.dy, gesture.vy)) {
        close();
        return;
      }
      Animated.spring(translateY, {
        toValue: 0,
        damping: 28,
        stiffness: 300,
        mass: 1,
        useNativeDriver: true,
      }).start();
    },
  }), [close, translateY]);

  useEffect(() => {
    if (!visible) return;
    setMessage(null);
    translateY.setValue(620);
    Animated.spring(translateY, {
      toValue: 0,
      damping: 30,
      stiffness: 290,
      mass: 1,
      useNativeDriver: true,
    }).start();
  }, [translateY, visible]);

  async function handleSignOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    setMessage(null);
    try {
      useScanStore.getState().reset();
      await signOut();
      onDismiss();
    } catch {
      setMessage("Sign out failed. Please try again.");
      setIsSigningOut(false);
    }
  }

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Animated.View
          style={[styles.animatedSheet, { transform: [{ translateY }] }]}
          {...responder.panHandlers}
        >
          <Pressable style={styles.sheet}>
            <ImageBackground
              source={paperTexture}
              resizeMode="cover"
              style={styles.surface}
              imageStyle={styles.texture}
            >
              <View style={styles.handleTarget}>
                <View style={styles.handle} />
              </View>
              <Text style={styles.eyebrow}>CONTEXT LENS</Text>
              <Text style={styles.title}>Account</Text>

              <TouchableOpacity
                accessibilityRole="button"
                disabled={isSigningOut}
                style={styles.item}
                onPress={() => void handleSignOut()}
              >
                <View style={[styles.iconCircle, styles.signOutCircle]}>
                  {isSigningOut ? (
                    <ActivityIndicator color={colors.brownDeep} />
                  ) : (
                    <Ionicons name="log-out-outline" size={27} color={colors.brownDeep} />
                  )}
                </View>
                <Text style={styles.itemLabel}>Sign out</Text>
              </TouchableOpacity>

              {message ? <Text style={styles.message}>{message}</Text> : null}
            </ImageBackground>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(36, 28, 22, 0.42)" },
  animatedSheet: { width: "100%" },
  sheet: {
    overflow: "hidden",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: colors.paper,
  },
  surface: { paddingHorizontal: spacing.xl, paddingBottom: 36 },
  texture: { opacity: 0.52 },
  handleTarget: { height: 42, alignItems: "center", justifyContent: "center" },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.inkFaint },
  eyebrow: { color: colors.brown, fontSize: 10, fontWeight: "800", letterSpacing: 1.4 },
  title: {
    marginTop: 3,
    color: colors.ink,
    fontFamily: typography.reading,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "700",
  },
  item: { flexDirection: "row", gap: spacing.md, alignItems: "center", marginTop: spacing.lg },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.glassStrong,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  signOutCircle: { backgroundColor: "rgba(118, 82, 56, 0.13)" },
  itemLabel: { color: colors.ink, fontSize: 16, fontWeight: "700", textAlign: "center" },
  message: {
    alignSelf: "center",
    marginTop: spacing.xl,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: radii.pill,
    color: colors.brownDeep,
    backgroundColor: colors.brownWash,
    fontSize: 12,
    fontWeight: "700",
  },
});
