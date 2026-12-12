import { ScrollView, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import type { Activity, Event } from "../../../../shared/events";
import { dayActivities, isActivityNow, timeText } from "../../data/events";
import { fonts, palette, radius, type, useTheme } from "../../theme/brand";
import { PlacePhoto } from "../PlacePhoto";

const SMALL_W = 168;

// The little carmine tag on an activity that's happening right now.
function NowTag() {
  const t = useTheme();
  return (
    <View testID="activity-now" style={{ backgroundColor: t.accent, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={[type.label, { fontSize: 10, color: t.onAccent }]}>Now</Text>
    </View>
  );
}

// One activity on its photo (or a calm calendar tile). Text sits on a photo, so it's parchment.
function ActivityCard({ a, now, big, width }: { a: Activity; now: Date; big?: boolean; width: number }) {
  const height = big ? width * 0.56 : 132;
  return (
    <View
      testID={big ? "activity-main" : "activity-card"}
      style={{ width, height, borderRadius: radius.md, overflow: "hidden", backgroundColor: palette.inkSurface }}
    >
      <PlacePhoto uri={a.image ?? ""} icon="calendar-star" fallbackTestID="activity-photo-fallback" style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["rgba(11,11,12,0.05)", "rgba(11,11,12,0.8)"]} style={StyleSheet.absoluteFill} />
      {isActivityNow(a, now) ? (
        <View style={{ position: "absolute", top: 10, right: 10 }}>
          <NowTag />
        </View>
      ) : null}
      <View style={{ position: "absolute", left: 14, right: 14, bottom: 12, gap: 4 }}>
        <Text
          testID="activity-title"
          numberOfLines={2}
          style={{ fontFamily: fonts.bold, fontSize: big ? 22 : 15, letterSpacing: big ? -0.6 : -0.2, color: palette.parchment }}
        >
          {a.title}
        </Text>
        <Text numberOfLines={big ? 2 : 3} style={[type.caption, { color: palette.parchment }]}>
          {`${timeText(a)} · ${a.venue}`}
        </Text>
      </View>
    </View>
  );
}

// The chosen day's activities: one big card on top (the day's main activity, or its earliest),
// then the rest by time in small cards that scroll sideways.
export function EventActivities({ event, day, now, width }: { event: Event; day: string; now: Date; width: number }) {
  const t = useTheme();
  const { main, rest } = dayActivities(event, day);
  if (!main) return <Text style={[type.body, { color: t.textSecondary }]}>Nothing scheduled this day.</Text>;
  return (
    <View style={{ gap: 12 }}>
      <ActivityCard a={main} now={now} big width={width} />
      {rest.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {rest.map((a, i) => (
            <ActivityCard key={`${a.time}-${a.title}-${i}`} a={a} now={now} width={SMALL_W} />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}
