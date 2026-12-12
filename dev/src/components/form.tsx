import { Pressable, Text, TextInput, View } from "react-native";
import { radius, spacing, type, useTheme } from "../theme";
import { ErrorText } from "./ui";

// A section heading with an optional error under it (used for lists and pickers).
// A labelled block of the form. `hint` is a short line under the label saying what belongs here.
export function Section({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text style={[type.label, { color: t.textSecondary, marginBottom: spacing.sm }]}>{label}</Text>
      {hint ? (
        <Text style={[type.body, { color: t.textSecondary, marginBottom: spacing.sm }]}>{hint}</Text>
      ) : null}
      {children}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

// One rounded chip; filled when selected.
function Chip({ label, on, onPress, testID }: { label: string; on: boolean; onPress: () => void; testID: string }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.dot,
        borderWidth: 1,
        borderColor: on ? t.accent : t.border,
        backgroundColor: on ? t.accent : "transparent",
        marginRight: spacing.sm,
        marginBottom: spacing.sm,
      }}
    >
      <Text style={[type.caption, { color: on ? t.onAccent : t.text }]}>{label}</Text>
    </Pressable>
  );
}

export type Option<V extends string | number> = { value: V; label: string };

// Pick exactly one (type, area). testIDs are `${idPrefix}-${value}`.
export function ChipPicker<V extends string>({
  options,
  value,
  onChange,
  idPrefix,
}: {
  options: Option<V>[];
  value: string;
  onChange: (v: V) => void;
  idPrefix: string;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
      {options.map((o) => (
        <Chip key={o.value} testID={`${idPrefix}-${o.value}`} label={o.label} on={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </View>
  );
}

// Pick any number (amenities, open days). Keeps the options' order in the result.
export function ToggleChips<V extends string | number>({
  options,
  values,
  onChange,
  idPrefix,
}: {
  options: Option<V>[];
  values: V[];
  onChange: (v: V[]) => void;
  idPrefix: string;
}) {
  const toggle = (v: V) => {
    const next = values.includes(v) ? values.filter((x) => x !== v) : [...values, v];
    onChange(options.map((o) => o.value).filter((x) => next.includes(x)));
  };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
      {options.map((o) => (
        <Chip key={String(o.value)} testID={`${idPrefix}-${o.value}`} label={o.label} on={values.includes(o.value)} onPress={() => toggle(o.value)} />
      ))}
    </View>
  );
}

function RowInput({ value, onChangeText, placeholder, testID }: { value: string; onChangeText: (s: string) => void; placeholder: string; testID: string }) {
  const t = useTheme();
  return (
    <TextInput
      testID={testID}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={t.textDecor}
      style={[
        type.body,
        {
          flex: 1,
          color: t.text,
          borderWidth: 1,
          borderColor: t.border,
          borderRadius: radius.md,
          paddingHorizontal: spacing.md,
          paddingVertical: 8,
          backgroundColor: t.surface,
        },
      ]}
    />
  );
}

function SmallButton({ label, onPress, testID, disabled }: { label: string; onPress: () => void; testID: string; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={{ paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, opacity: disabled ? 0.45 : 1 }}
    >
      <Text style={[type.caption, { color: t.accentOnSurface }]}>{label}</Text>
    </Pressable>
  );
}

// An editable list of single lines (facilities, policies, phones).
// testIDs: `${id}-add`, `${id}-${i}`, `${id}-remove-${i}`. With `max`, "+ Add" switches off at that many.
export function ListEditor({
  id,
  items,
  onChange,
  placeholder,
  max,
}: {
  id: string;
  items: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  max?: number;
}) {
  return (
    <View>
      {items.map((item, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", marginBottom: spacing.sm }}>
          <RowInput testID={`${id}-${i}`} value={item} placeholder={placeholder} onChangeText={(s) => onChange(items.map((x, j) => (j === i ? s : x)))} />
          <SmallButton testID={`${id}-remove-${i}`} label="Remove" onPress={() => onChange(items.filter((_, j) => j !== i))} />
        </View>
      ))}
      <SmallButton testID={`${id}-add`} label="+ Add" disabled={max !== undefined && items.length >= max} onPress={() => onChange([...items, ""])} />
    </View>
  );
}

// An editable list of two-part rows (hours: label + time; fees: label + amount).
// testIDs: `${id}-add`, `${id}-${i}-a`, `${id}-${i}-b`, `${id}-remove-${i}`.
export function PairListEditor<A extends string, B extends string>({
  id,
  rows,
  keys,
  placeholders,
  onChange,
}: {
  id: string;
  rows: Record<A | B, string>[];
  keys: [A, B];
  placeholders: [string, string];
  onChange: (v: Record<A | B, string>[]) => void;
}) {
  const [a, b] = keys;
  const set = (i: number, k: A | B, s: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: s } : r)));
  return (
    <View>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", marginBottom: spacing.sm, gap: spacing.sm }}>
          <RowInput testID={`${id}-${i}-a`} value={r[a]} placeholder={placeholders[0]} onChangeText={(s) => set(i, a, s)} />
          <RowInput testID={`${id}-${i}-b`} value={r[b]} placeholder={placeholders[1]} onChangeText={(s) => set(i, b, s)} />
          <SmallButton testID={`${id}-remove-${i}`} label="Remove" onPress={() => onChange(rows.filter((_, j) => j !== i))} />
        </View>
      ))}
      <SmallButton testID={`${id}-add`} label="+ Add" onPress={() => onChange([...rows, { [a]: "", [b]: "" } as Record<A | B, string>])} />
    </View>
  );
}
