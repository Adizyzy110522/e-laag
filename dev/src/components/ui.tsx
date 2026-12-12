import { Pressable, Text, TextInput, View, type TextInputProps } from "react-native";
import { radius, spacing, type, useTheme } from "../theme";

// A full-width button: carmine for the main action, outlined for the rest.
export function Button({
  label,
  onPress,
  disabled,
  kind = "primary",
  testID,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  kind?: "primary" | "outline" | "danger";
  testID?: string;
}) {
  const t = useTheme();
  const filled = kind !== "outline";
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 48,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.md,
        backgroundColor: filled ? (pressed ? t.accentPressed : t.accent) : "transparent",
        borderWidth: filled ? 0 : 1,
        borderColor: kind === "outline" ? t.border : "transparent",
        opacity: disabled ? 0.45 : 1,
      })}
    >
      <Text style={[type.button, { color: filled ? t.onAccent : t.text }]}>{label}</Text>
    </Pressable>
  );
}

// A labelled text field with an optional error under it.
export function Field({
  label,
  error,
  ...input
}: TextInputProps & { label: string; error?: string }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={[type.label, { color: t.textSecondary, marginBottom: spacing.xs }]}>{label}</Text>
      <TextInput
        placeholderTextColor={t.textDecor}
        {...input}
        style={[
          type.body,
          {
            color: t.text,
            borderWidth: 1,
            borderColor: error ? t.accent : t.border,
            borderRadius: radius.md,
            paddingHorizontal: spacing.md,
            paddingVertical: 10,
            backgroundColor: t.surface,
          },
          input.style,
        ]}
      />
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

export function ErrorText({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[type.bodySmall, { color: t.accentOnSurface, marginTop: spacing.xs }]}>{children}</Text>;
}
