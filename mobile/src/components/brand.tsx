import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import {
  fonts,
  motion,
  radius,
  spacing,
  type,
  useTheme,
  useThemeMode,
  ThemeMode,
} from "../theme/brand";

// Small tracked label, e.g. "LAST VERIFIED"
export function Label({ children }: { children: string }) {
  const t = useTheme();
  return (
    <Text style={[type.label, { color: t.textTertiary }]}>{children}</Text>
  );
}

// Screen header: small label, carmine title, hairline divider
export function PageHeader({ index, title }: { index: string; title: string }) {
  const t = useTheme();
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
      <Label>{index}</Label>
      <Text
        style={[
          type.pageTitle,
          { color: t.accentOnSurface, marginTop: spacing.sm },
        ]}
      >
        {title}
      </Text>
      <View
        style={{
          height: StyleSheet.hairlineWidth,
          backgroundColor: t.hairline,
          marginTop: spacing.lg,
        }}
      />
    </View>
  );
}

// Carmine dash + text (amenities, house rules)
export function DashItem({ children }: { children: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 20, height: 1, backgroundColor: t.accent }} />
      <Text style={[type.caption, { color: t.textSecondary }]}>{children}</Text>
    </View>
  );
}

// Solid carmine button
export function PrimaryButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: pressed ? t.accentPressed : t.accent,
        borderRadius: radius.md,
        paddingVertical: 16,
        paddingHorizontal: 20,
        alignItems: "center",
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      <Text style={[type.button, { color: t.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

// Giant faint Japanese character behind a screen
export function GhostKanji({ char }: { char: string }) {
  const t = useTheme();
  return (
    <Text
      pointerEvents="none"
      style={{
        position: "absolute",
        right: -40,
        top: 90,
        fontFamily: fonts.jpLight,
        fontSize: 180,
        lineHeight: 180,
        color: t.text,
        opacity: 0.03,
      }}
    >
      {char}
    </Text>
  );
}

// A row of choices where one is picked, like System / Light / Dark. The picked one is carmine.
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        borderWidth: 1,
        borderColor: t.border,
        borderRadius: radius.md,
        overflow: "hidden",
      }}
    >
      {options.map((o) => {
        const active = value === o.value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={{
              flex: 1,
              paddingVertical: 12,
              alignItems: "center",
              backgroundColor: active ? t.accent : "transparent",
            }}
          >
            <Text style={[type.button, { color: active ? t.onAccent : t.textSecondary }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// System / Light / Dark switch for Settings
export function ThemeSwitch() {
  const { mode, setMode } = useThemeMode();
  return (
    <Segmented<ThemeMode>
      options={[
        { value: "system", label: "System" },
        { value: "light", label: "Light" },
        { value: "dark", label: "Dark" },
      ]}
      value={mode}
      onChange={setMode}
    />
  );
}

// An on/off switch: the knob slides across and the track turns carmine when on.
const TRACK_W = 52;
const KNOB = 24;
const INSET = 3;
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const t = useTheme();
  const slide = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(slide, {
      toValue: value ? 1 : 0,
      duration: 220,
      easing: motion.ease,
      useNativeDriver: true,
    }).start();
  }, [value, slide]);
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={8}
      style={{
        width: TRACK_W,
        height: KNOB + INSET * 2,
        borderRadius: (KNOB + INSET * 2) / 2,
        backgroundColor: value ? t.accent : t.border,
        justifyContent: "center",
        paddingHorizontal: INSET,
      }}
    >
      <Animated.View
        style={{
          width: KNOB,
          height: KNOB,
          borderRadius: KNOB / 2,
          backgroundColor: t.onAccent,
          transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, TRACK_W - KNOB - INSET * 2] }) }],
        }}
      />
    </Pressable>
  );
}
