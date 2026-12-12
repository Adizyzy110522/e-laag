import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { clockText, hoursText, parseHoursText, type Clock } from "../../../shared/time";
import { radius, spacing, type, useTheme } from "../theme";

type Row = { label: string; time: string };
const DEFAULT_OPEN: Clock = { h: 8, m: 0 };
const DEFAULT_CLOSE: Clock = { h: 17, m: 0 };

// Opening hours, one row per period (Daytime, Nighttime…). Times are chosen on the phone's
// clock, never typed; they're saved as "8:00 AM – 5:00 PM" like the existing places.
export function HoursEditor({ rows, onChange }: { rows: Row[]; onChange: (rows: Row[]) => void }) {
  const t = useTheme();
  const [picking, setPicking] = useState<{ row: number; which: "open" | "close" } | null>(null);

  const timesOf = (row: Row) => parseHoursText(row.time) ?? { open: DEFAULT_OPEN, close: DEFAULT_CLOSE };
  const update = (i: number, patch: Partial<Row>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  // The clock dialog closes itself; "set" means a time was chosen, anything else means cancel.
  const onPicked = (event: { type: string }, date?: Date) => {
    const p = picking;
    setPicking(null);
    if (!p || event.type !== "set" || !date) return;
    const times = timesOf(rows[p.row]);
    times[p.which] = { h: date.getHours(), m: date.getMinutes() };
    update(p.row, { time: hoursText(times.open, times.close) });
  };

  const pickerValue = () => {
    if (!picking) return new Date();
    const c = timesOf(rows[picking.row])[picking.which];
    const d = new Date();
    d.setHours(c.h, c.m, 0, 0);
    return d;
  };

  const timeButton = (i: number, which: "open" | "close", c: Clock | null) => (
    <Pressable
      testID={`hours-${i}-${which}`}
      accessibilityRole="button"
      accessibilityLabel={which === "open" ? "Opening time" : "Closing time"}
      onPress={() => setPicking({ row: i, which })}
      style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderWidth: 1, borderColor: t.border, borderRadius: radius.md }}
    >
      <Text style={[type.caption, { color: t.textSecondary }]}>{which === "open" ? "OPENS" : "CLOSES"}</Text>
      <Text style={[type.body, { color: t.text }]}>{c ? clockText(c) : "—"}</Text>
    </Pressable>
  );

  return (
    <View style={{ gap: spacing.md }}>
      {rows.map((row, i) => {
        const parsed = parseHoursText(row.time);
        return (
          <View key={i} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <TextInput
                testID={`hours-${i}-label`}
                value={row.label}
                onChangeText={(s) => update(i, { label: s })}
                placeholder="Daytime"
                placeholderTextColor={t.textDecor}
                style={[type.body, { flex: 1, color: t.text, borderWidth: 1, borderColor: t.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10 }]}
              />
              <Pressable testID={`hours-remove-${i}`} accessibilityRole="button" accessibilityLabel={`Remove ${row.label || "this period"}`} onPress={() => onChange(rows.filter((_, j) => j !== i))} hitSlop={8}>
                <Text style={[type.caption, { color: t.accent }]}>Remove</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              {timeButton(i, "open", parsed?.open ?? null)}
              {timeButton(i, "close", parsed?.close ?? null)}
            </View>
            {!parsed && row.time ? (
              <View>
                <Text style={[type.bodySmall, { color: t.text }]}>{row.time}</Text>
                <Text style={[type.bodySmall, { color: t.textSecondary }]}>Tap the times to set them.</Text>
              </View>
            ) : null}
          </View>
        );
      })}
      <Pressable testID="hours-add" accessibilityRole="button" onPress={() => onChange([...rows, { label: rows.length ? "" : "Daytime", time: hoursText(DEFAULT_OPEN, DEFAULT_CLOSE) }])}>
        <Text style={[type.label, { color: t.accent }]}>+ Add hours</Text>
      </Pressable>
      {picking ? <DateTimePicker mode="time" value={pickerValue()} onChange={onPicked} /> : null}
    </View>
  );
}
