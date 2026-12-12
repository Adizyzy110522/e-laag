import { useRef, useState } from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as ImagePicker from "expo-image-picker";
import { EVENT_ACTIVITIES_MAX, OUTSIDE_EVENT } from "../../../shared/events";
import { clockText } from "../../../shared/time";
import { newActivity, type ActivityRow } from "../eventForm";
import { dayText } from "../eventDates";
import { keepPhoto } from "../photos";
import { radius, spacing, type, useTheme } from "../theme";
import { ErrorText } from "./ui";

type Which = "time" | "endTime";
const two = (n: number) => String(n).padStart(2, "0");
const toClock = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return { h, m };
};

// The event's activities, one card each: name, day, start and (optional) end time, where it
// happens, an optional photo, and whether it's the main activity of its day. Rows whose day
// fell outside the event (after the dates changed) say so, and are never dropped.
export function ActivityEditor({
  rows,
  days,
  outside,
  errors,
  onChange,
}: {
  rows: ActivityRow[];
  days: string[];
  outside: string[]; // keys of rows outside the event's days
  errors: Record<string, string>;
  onChange: (rows: ActivityRow[]) => void;
}) {
  const t = useTheme();
  const [picking, setPicking] = useState<{ key: string; which: Which } | null>(null);
  const latest = useRef(rows); // the rows as they are now, not when a picker opened
  latest.current = rows;

  // Only one main activity per day: when a row is (or moves to a day as) the main one, any other
  // main activity on that day is unmarked.
  const update = (key: string, patch: Partial<ActivityRow>) => {
    const next = latest.current.map((r) => (r.key === key ? { ...r, ...patch } : r));
    const me = next.find((r) => r.key === key);
    onChange(me?.featured ? next.map((r) => (r.key !== key && r.featured && r.date === me.date ? { ...r, featured: false } : r)) : next);
  };

  // The clock dialog closes itself; "set" means a time was chosen.
  const onPicked = (event: { type: string }, date?: Date) => {
    const p = picking;
    setPicking(null);
    if (!p || event.type !== "set" || !date) return;
    update(p.key, { [p.which]: `${two(date.getHours())}:${two(date.getMinutes())}` });
  };

  const pickerValue = () => {
    const row = picking && rows.find((r) => r.key === picking.key);
    const hhmm = row ? row[picking!.which] || row.time || "08:00" : "08:00";
    const { h, m } = toClock(hhmm);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d;
  };

  const addPhoto = async (key: string) => {
    try {
      if (!(await ImagePicker.requestMediaLibraryPermissionsAsync()).granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (result.canceled || !result.assets?.length) return;
      update(key, { image: await keepPhoto(result.assets[0].uri) });
    } catch {
      // Nothing changes; the owner can just try again.
    }
  };

  const input = (testID: string, value: string, onText: (s: string) => void, placeholder: string, err?: string) => (
    <View>
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onText}
        placeholder={placeholder}
        placeholderTextColor={t.textDecor}
        style={[type.body, { color: t.text, borderWidth: 1, borderColor: err ? t.accent : t.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, backgroundColor: t.surface }]}
      />
      {err ? <ErrorText>{err}</ErrorText> : null}
    </View>
  );

  const chip = (testID: string, label: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={testID}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.dot, borderWidth: 1, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : "transparent" }}
    >
      <Text style={[type.caption, { color: on ? t.onAccent : t.text }]}>{label}</Text>
    </Pressable>
  );

  const full = rows.length >= EVENT_ACTIVITIES_MAX;

  return (
    <View style={{ gap: spacing.lg }}>
      {rows.map((r, i) => {
        const err = (f: string) => errors[`activities.${i}.${f}`];
        const isOutside = outside.includes(r.key);
        // A row's day stays visible even when it's no longer one of the event's days.
        const choices = days.includes(r.date) || !r.date ? days : [r.date, ...days];
        return (
          <View key={r.key} testID={`activity-${i}`} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderColor: isOutside ? t.accent : t.border, borderRadius: radius.md }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={[type.label, { color: t.textSecondary }]}>Activity {i + 1}</Text>
              <Pressable testID={`activity-${i}-remove`} accessibilityRole="button" accessibilityLabel={`Remove ${r.title || `activity ${i + 1}`}`} onPress={() => onChange(rows.filter((x) => x.key !== r.key))} hitSlop={8}>
                <Text style={[type.caption, { color: t.accent }]}>Remove</Text>
              </Pressable>
            </View>
            {input(`activity-${i}-title`, r.title, (s) => update(r.key, { title: s }), "Fluvial parade", err("title"))}

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {choices.map((d) => chip(`activity-${i}-day-${d}`, dayText(d), r.date === d, () => update(r.key, { date: d })))}
            </View>
            {isOutside ? <ErrorText>{OUTSIDE_EVENT}</ErrorText> : err("date") ? <ErrorText>{err("date")!}</ErrorText> : null}

            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              {(["time", "endTime"] as const).map((which) => (
                <Pressable
                  key={which}
                  testID={`activity-${i}-${which}`}
                  accessibilityRole="button"
                  accessibilityLabel={which === "time" ? "Start time" : "End time"}
                  onPress={() => setPicking({ key: r.key, which })}
                  style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderWidth: 1, borderColor: err(which) ? t.accent : t.border, borderRadius: radius.md }}
                >
                  <Text style={[type.caption, { color: t.textSecondary }]}>{which === "time" ? "STARTS" : "ENDS (OPTIONAL)"}</Text>
                  <Text style={[type.body, { color: t.text }]}>{r[which] ? clockText(toClock(r[which])) : "—"}</Text>
                </Pressable>
              ))}
            </View>
            {r.endTime ? (
              <Pressable testID={`activity-${i}-endTime-clear`} accessibilityRole="button" onPress={() => update(r.key, { endTime: "" })} hitSlop={8} style={{ alignSelf: "flex-end" }}>
                <Text style={[type.caption, { color: t.accent }]}>Clear end time</Text>
              </Pressable>
            ) : null}
            {err("time") ? <ErrorText>{err("time")!}</ErrorText> : null}
            {err("endTime") ? <ErrorText>{err("endTime")!}</ErrorText> : null}
            {r.endTime && r.time && r.endTime < r.time ? (
              <Text style={[type.bodySmall, { color: t.textSecondary }]}>Ends the next morning.</Text>
            ) : null}

            {input(`activity-${i}-venue`, r.venue, (s) => update(r.key, { venue: s }), "Plaza stage", err("venue"))}

            {r.image ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <Image source={{ uri: r.image }} style={{ width: 72, height: 72, borderRadius: radius.md, backgroundColor: t.border }} />
                <Pressable testID={`activity-${i}-photo-remove`} accessibilityRole="button" onPress={() => update(r.key, { image: "" })} hitSlop={8}>
                  <Text style={[type.caption, { color: t.accent }]}>Remove photo</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable testID={`activity-${i}-photo`} accessibilityRole="button" onPress={() => void addPhoto(r.key)} hitSlop={8}>
                <Text style={[type.caption, { color: t.accentOnSurface }]}>+ Add photo</Text>
              </Pressable>
            )}

            <View style={{ flexDirection: "row" }}>
              {chip(`activity-${i}-featured`, "Main activity of the day", r.featured, () => update(r.key, { featured: !r.featured }))}
            </View>
            {err("featured") ? <ErrorText>{err("featured")!}</ErrorText> : null}
          </View>
        );
      })}
      <Pressable
        testID="activities-add"
        accessibilityRole="button"
        accessibilityState={{ disabled: full }}
        disabled={full}
        onPress={() => onChange([...rows, newActivity(days[0] ?? "")])}
        style={{ opacity: full ? 0.45 : 1 }}
      >
        <Text style={[type.label, { color: t.accent }]}>{full ? `Up to ${EVENT_ACTIVITIES_MAX} activities` : "+ Add activity"}</Text>
      </Pressable>
      {picking ? <DateTimePicker mode="time" value={pickerValue()} onChange={onPicked} /> : null}
    </View>
  );
}
