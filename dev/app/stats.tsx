import { useState, type ReactNode } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { bucketLabel, formatBytes, storageUsed } from "../../shared/stats";
import { ScreenHeader } from "../src/components/ScreenHeader";
import { storageFraction, storageIsNearlyFull } from "../src/statsText";
import { radius, spacing, type, useTheme } from "../src/theme";
import { useStats } from "../src/useStats";

const DASH = "—";

// A titled block on the Stats screen.
function Section({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: spacing.xl }}>
      <Text style={[type.label, { color: t.textSecondary, marginBottom: spacing.sm }]}>{title}</Text>
      <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}>
        {children}
      </View>
    </View>
  );
}

// One line with a name on the left and its value on the right. `valueID` marks the value alone.
function Row({ testID, valueID, name, value, note, strong }: { testID?: string; valueID?: string; name: string; value: string; note?: string; strong?: boolean }) {
  const t = useTheme();
  return (
    <View testID={testID}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.md }}>
        <Text style={[type.body, { color: t.text, flexShrink: 1 }]}>{name}</Text>
        <Text testID={valueID} style={[strong ? type.headline : type.body, { color: t.text }]}>
          {value}
        </Text>
      </View>
      {note ? <Text style={[type.bodySmall, { color: t.textSecondary }]}>{note}</Text> : null}
    </View>
  );
}

// Stats: who's using E-Laag, how many installs and downloads there are, how full photo storage
// is (each project's bucket on its own), and how big the database is. Pull down to refresh.
export default function StatsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { stats, refresh } = useStats();
  const [refreshing, setRefreshing] = useState(false);

  const pull = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const storage = stats?.storage ?? null;
  const used = storage ? storageUsed(storage) : 0;
  const share = storage ? Math.min(1, used / storage.limitBytes) : 0;
  const full = storageIsNearlyFull(storage);
  const asOf = storage?.measuredAt ? new Date(storage.measuredAt).toLocaleString() : null;

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScreenHeader label="E-laag: Dev" title="Stats" />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pull} tintColor={t.accent} />}
      >
        <Section title="Users">
          <Row valueID="stat-live" name="Live now" value={stats ? String(stats.live) : DASH} note="E-Laag open in the last 10 minutes." strong />
          <Row valueID="stat-installs" name="Installs" value={stats ? String(stats.installs) : DASH} strong />
          <Row valueID="stat-downloads" name="Downloads" value={stats ? String(stats.downloads) : DASH} note="Counted once the website is up." strong />
        </Section>

        <Section title="Storage">
          {stats && !storage ? (
            <Text testID="storage-missing" style={[type.body, { color: t.textSecondary }]}>
              Storage needs the Cloudflare access key. See the README.
            </Text>
          ) : (
            <>
              <Text testID="storage-total" style={[type.headline, { color: full ? t.accent : t.text }]}>
                {storageFraction(storage)}
              </Text>
              {/* Used against free, as a bar. */}
              <View style={{ height: 8, borderRadius: 4, backgroundColor: t.border, overflow: "hidden" }}>
                <View style={{ width: `${share * 100}%`, height: "100%", backgroundColor: full ? t.accent : t.text }} />
              </View>
              {storage?.buckets.map((b) => (
                <Row key={b.name} testID={`bucket-${b.name}`} name={bucketLabel(b.name)} value={formatBytes(b.bytes)} />
              ))}
              {storage ? <Row valueID="storage-free" name="Free" value={formatBytes(Math.max(0, storage.limitBytes - used))} /> : null}
              {asOf ? <Text style={[type.bodySmall, { color: t.textSecondary }]}>As of {asOf}</Text> : null}
            </>
          )}
        </Section>

        <Section title="Database">
          <Row
            valueID="database-size"
            name="E-Laag's places, events and towns"
            value={stats ? `${formatBytes(stats.database.bytes)} / ${formatBytes(stats.database.limitBytes)}` : DASH}
          />
        </Section>
      </ScrollView>
    </View>
  );
}
