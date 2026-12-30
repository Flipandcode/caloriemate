import type { ReactNode } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text,
  TextInput, useColorScheme, View, type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// Converted from the CSS variables in app/globals.css.
const light = {
  bg: "#ffffff", card: "#ffffff", text: "#16181d", muted: "#6a7181", border: "#e5e7eb", soft: "#f3f4f6",
  primary: "#15803d", onPrimary: "#ffffff", danger: "#dc2626", warnBg: "#fffbeb", warn: "#92400e",
  protein: "#2563eb", carbs: "#f99520", fat: "#7c3aed",
};
const dark: typeof light = {
  bg: "#0f1115", card: "#16181d", text: "#f4f4f6", muted: "#8a91a0", border: "#272b35", soft: "#21242c",
  primary: "#2bab58", onPrimary: "#ffffff", danger: "#f87171", warnBg: "#33260a", warn: "#fcd34d",
  protein: "#5b8ff0", carbs: "#faa943", fat: "#9f6cf3",
};
export const useColors = () => (useColorScheme() === "dark" ? dark : light);

export function Screen({ children, onRefresh, refreshing = false, edges = true }: {
  children: ReactNode; onRefresh?: () => void; refreshing?: boolean; edges?: boolean;
}) {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={edges ? ["top"] : []}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          contentContainerStyle={styles.screen}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function T({ children, size = 15, bold, muted, color, center }: {
  children: ReactNode; size?: number; bold?: boolean; muted?: boolean; color?: string; center?: boolean;
}) {
  const c = useColors();
  return (
    <Text style={{ fontSize: size, fontWeight: bold ? "700" : "400", color: color ?? (muted ? c.muted : c.text), textAlign: center ? "center" : "left" }}>
      {children}
    </Text>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>{children}</View>;
}

export const Row = ({ children, wrap }: { children: ReactNode; wrap?: boolean }) => (
  <View style={[styles.row, wrap && { flexWrap: "wrap" }]}>{children}</View>
);
export const Grow = ({ children }: { children: ReactNode }) => <View style={{ flex: 1, gap: 2 }}>{children}</View>;

export function Button({ title, onPress, variant = "primary", loading, disabled, icon }: {
  title: string; onPress: () => void; variant?: "primary" | "outline" | "danger" | "ghost";
  loading?: boolean; disabled?: boolean; icon?: ReactNode;
}) {
  const c = useColors();
  const color = variant === "primary" ? c.onPrimary : variant === "danger" ? c.danger : c.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: variant === "primary" ? c.primary : "transparent",
          borderColor: variant === "outline" ? c.border : variant === "danger" ? c.danger : "transparent",
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        },
      ]}
    >
      {loading ? <ActivityIndicator color={color} /> : icon}
      {title ? <Text style={{ color, fontWeight: "600", fontSize: 15 }}>{title}</Text> : null}
    </Pressable>
  );
}

export function IconButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={styles.icon}>
      {children}
    </Pressable>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label?: string; error?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 4 }}>
      {label ? <T size={13} bold>{label}</T> : null}
      <TextInput
        accessibilityLabel={label ?? props.placeholder}
        placeholderTextColor={c.muted}
        {...props}
        style={[styles.input, { color: c.text, borderColor: error ? c.danger : c.border, backgroundColor: c.card }, props.multiline && { minHeight: 90, textAlignVertical: "top" }]}
      />
      {error ? <T size={12} color={c.danger}>{error}</T> : null}
    </View>
  );
}

export function Chips<V extends string>({ options, selected, onPress }: {
  options: { value: V; label: string }[]; selected: readonly V[]; onPress: (value: V) => void;
}) {
  const c = useColors();
  return (
    <Row wrap>
      {options.map((o) => {
        const on = selected.includes(o.value);
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onPress(o.value)}
            style={[styles.chip, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primary : "transparent" }]}
          >
            <Text style={{ color: on ? c.onPrimary : c.text }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </Row>
  );
}

export function Bar({ label, value, target, color, unit = "g" }: {
  label: string; value: number; target: number; color: string; unit?: string;
}) {
  const c = useColors();
  const pct = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  return (
    <View style={{ gap: 4 }}>
      <Row>
        <Grow><T size={13} bold>{label}</T></Grow>
        <T size={13} muted>{Math.round(value)} / {Math.round(target)} {unit}</T>
      </Row>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: "hidden" }}>
        <View style={{ width: `${pct}%`, height: 8, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.warnBg, borderRadius: 10, padding: 12, gap: 4 }}>
      <T size={13} color={c.warn}>{children}</T>
    </View>
  );
}

export function Loading() {
  const c = useColors();
  return <ActivityIndicator style={{ padding: 32 }} size="large" color={c.primary} />;
}

export function Failed({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <Card>
      <T center>{error.message}</T>
      <Button title="Try again" variant="outline" onPress={retry} />
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  button: { minHeight: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  icon: { minWidth: 40, minHeight: 40, alignItems: "center", justifyContent: "center" },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 46, fontSize: 16 },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, minHeight: 38, justifyContent: "center" },
});
