import { Pressable, Text, View } from "react-native";
import { fonts, radius, type, useTheme } from "../../theme/brand";
import { monthsOf } from "../../data/events";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const GAP = 4;

// The event's dates as a small calendar, one grid per month it touches. Event days are tinted
// and can be tapped, the chosen day is filled, and today has a ring around it.
export function EventSchedule({
  start,
  end,
  today,
  selected,
  width,
  onSelect,
}: {
  start: string;
  end: string;
  today: string;
  selected: string;
  width: number;
  onSelect: (day: string) => void;
}) {
  const t = useTheme();
  const cell = Math.floor((width - GAP * 6) / 7);

  return (
    <View style={{ gap: 20 }}>
      {monthsOf(start, end).map((m) => (
        <View key={`${m.year}-${m.month}`} style={{ gap: GAP }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: t.text, marginBottom: 6 }}>
            {MONTH_NAMES[m.month - 1]} {m.year}
          </Text>
          <View style={{ flexDirection: "row", gap: GAP }}>
            {WEEKDAYS.map((d, i) => (
              <Text key={i} style={[type.label, { width: cell, textAlign: "center", fontSize: 10, color: t.textTertiary }]}>
                {d}
              </Text>
            ))}
          </View>
          {m.weeks.map((week, w) => (
            <View key={w} style={{ flexDirection: "row", gap: GAP }}>
              {week.map((day, i) => {
                if (!day) return <View key={i} style={{ width: cell, height: cell }} />;
                const inEvent = day >= start && day <= end;
                const isSelected = day === selected;
                const isToday = day === today;
                const label = (
                  <Text
                    style={{
                      fontFamily: inEvent ? fonts.semibold : fonts.body,
                      fontSize: 13,
                      color: isSelected ? t.onAccent : inEvent ? t.text : t.textDecor,
                    }}
                  >
                    {Number(day.slice(8))}
                  </Text>
                );
                const box = {
                  width: cell,
                  height: cell,
                  borderRadius: radius.sm,
                  alignItems: "center" as const,
                  justifyContent: "center" as const,
                  backgroundColor: isSelected ? t.accent : inEvent ? `${t.accent}22` : "transparent",
                  borderWidth: isToday ? 1.5 : 0,
                  borderColor: isSelected ? t.text : t.accent,
                };
                return inEvent ? (
                  <Pressable
                    key={day}
                    testID={`day-${day}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${MONTH_NAMES[m.month - 1]} ${Number(day.slice(8))}${isToday ? ", today" : ""}`}
                    onPress={() => onSelect(day)}
                    style={box}
                  >
                    {label}
                  </Pressable>
                ) : (
                  <View key={day} style={box}>
                    {label}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
