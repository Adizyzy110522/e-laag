import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { isDate } from "../../../shared/events";
import { dayText, todayISO } from "../eventDates";
import { radius, spacing, type, useTheme } from "../theme";
import { ErrorText } from "./ui";

// A day picked on the phone's calendar (never typed), kept as "YYYY-MM-DD".
export function DateField({
  testID,
  label,
  value,
  onChange,
  error,
}: {
  testID: string;
  label: string;
  value: string;
  onChange: (iso: string) => void;
  error?: string;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);

  // The calendar opens on the chosen day, or on today when nothing is chosen yet.
  const shown = () => {
    const [y, m, d] = (isDate(value) ? value : todayISO()).split("-").map(Number);
    return new Date(y, m - 1, d);
  };

  // The dialog closes itself; "set" means a day was chosen, anything else means cancel.
  const onPicked = (event: { type: string }, date?: Date) => {
    setOpen(false);
    if (event.type !== "set" || !date) return;
    onChange(todayISO(date.getTime()));
  };

  return (
    <View style={{ flex: 1, marginBottom: spacing.md }}>
      <Text style={[type.label, { color: t.textSecondary, marginBottom: spacing.xs }]}>{label}</Text>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => setOpen(true)}
        style={{ paddingVertical: 12, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: error ? t.accent : t.border, borderRadius: radius.md, backgroundColor: t.surface }}
      >
        <Text style={[type.body, { color: isDate(value) ? t.text : t.textDecor }]}>{isDate(value) ? dayText(value) : "Pick a day"}</Text>
      </Pressable>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {open ? <DateTimePicker mode="date" value={shown()} onChange={onPicked} /> : null}
    </View>
  );
}
