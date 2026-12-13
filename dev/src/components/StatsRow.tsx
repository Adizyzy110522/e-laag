import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { storageUsed, type Stats } from "../../../shared/stats";
import { storageIsNearlyFull, storageLimitNote, storageUsedGb } from "../statsText";
import { radius, spacing, type, useTheme } from "../theme";

const DASH = "—";

// One of the three stats cards: a label, a big number and a short line underneath.
function StatCard({ id, label, value, valueColour, note, onPress, children }: {
  id: string;
  label: ReactNode;
  value: string;
  valueColour?: string;
  note: string;
  onPress(): void;
  children?: ReactNode;
}) {
  const t = useTheme();
  return (
    <Pressable
      testID={`stat-card-${id}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        padding: spacing.sm + 4,
        borderRadius: radius.sm,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: t.border,
        backgroundColor: t.surface,
        gap: 2,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={[type.label, { color: t.textSecondary }]}>{label}</Text>
      <Text testID={`stats-${id}`} numberOfLines={1} adjustsFontSizeToFit style={[type.headline, { color: valueColour ?? t.text }]}>
        {value}
      </Text>
      {children}
      <Text testID={`stats-${id}-note`} numberOfLines={1} style={[type.bodySmall, { color: t.textSecondary }]}>
        {note}
      </Text>
    </Pressable>
  );
}

// The row of three stats cards under the owner's name: who's on E-Laag now, installs (with
// downloads underneath), and how full photo storage is. Any card opens the Stats screen.
export function StatsRow({ stats, onPress }: { stats: Stats | null; onPress(): void }) {
  const t = useTheme();
  const storage = stats?.storage ?? null;
  const full = storageIsNearlyFull(storage);
  const share = storage ? Math.min(1, storageUsed(storage) / storage.limitBytes) : 0;
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      <StatCard
        id="live"
        label={
          <>
            <Text style={{ color: t.accent }}>●</Text> LIVE
          </>
        }
        value={stats ? String(stats.live) : DASH}
        note="right now"
        onPress={onPress}
      />
      <StatCard
        id="installs"
        label="INSTALLS"
        value={stats ? String(stats.installs) : DASH}
        note={`${stats ? stats.downloads : DASH} downloads`}
        onPress={onPress}
      />
      <StatCard
        id="storage"
        label="STORAGE"
        value={storageUsedGb(storage)}
        valueColour={full ? t.accent : undefined}
        note={storageLimitNote(storage)}
        onPress={onPress}
      >
        <View style={{ height: 4, borderRadius: 2, backgroundColor: t.border, overflow: "hidden", marginVertical: 2 }}>
          <View testID="stats-storage-bar" style={{ width: `${share * 100}%`, height: "100%", backgroundColor: full ? t.accent : t.text }} />
        </View>
      </StatCard>
    </View>
  );
}
