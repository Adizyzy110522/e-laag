import { useMemo } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, type, useTheme } from "../../theme/brand";
import { townName } from "../../data/towns";
import { usePlaces } from "../../data/places";
import { searchIndex } from "../../data/search";
import { cardLabel } from "../../data/events";

const PAD = 32;
const ROW_H = 56;

type Row =
  | { kind: "area"; id: string; name: string }
  | { kind: "event"; id: string; name: string; sub: string }
  | { kind: "place"; id: string; name: string; sub: string };

/** Live search index under the raised search bar: matching areas, then events, then places. */
export function SearchIndex({
  q,
  onPickArea,
  onPickPlace,
  onPickEvent,
}: {
  q: string;
  onPickArea: (areaId: string) => void;
  onPickPlace: (placeId: string) => void;
  onPickEvent: (eventId: string) => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { places, events, towns, areas } = usePlaces();
  const rows = useMemo<Row[]>(() => {
    const now = new Date();
    const r = searchIndex(q, areas, places, events, now);
    const areaName = (id: string) => townName(towns, id);
    return [
      ...r.areas.map((a): Row => ({ kind: "area", id: a.id, name: a.name })),
      // "Coming up · Jan 25 · Bato", like the banner's label
      ...r.events.map((e): Row => ({ kind: "event", id: e.id, name: e.title, sub: `${cardLabel(e, now)} · ${areaName(e.areaId)}` })),
      ...r.places.map((p): Row => ({ kind: "place", id: p.id, name: p.name, sub: `${p.category} · ${areaName(p.areaId)}` })),
    ];
  }, [q, places, events, towns, areas]);

  return (
    <FlatList
      testID="search-index"
      data={rows}
      keyExtractor={(r) => `${r.kind}-${r.id}`}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: PAD, paddingBottom: insets.bottom + 24 }}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: t.border }} />}
      ListEmptyComponent={
        q.trim() ? <Text style={[type.body, { color: t.textSecondary, paddingVertical: 16 }]}>No matches</Text> : undefined
      }
      renderItem={({ item }) => (
        <Pressable
          testID="search-row"
          accessibilityRole="button"
          accessibilityLabel={item.name}
          onPress={() =>
            item.kind === "area" ? onPickArea(item.id) : item.kind === "event" ? onPickEvent(item.id) : onPickPlace(item.id)
          }
          style={({ pressed }) => ({
            height: ROW_H,
            flexDirection: "row",
            alignItems: "center",
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.semibold, fontSize: 15, color: t.text }}>
              {item.name}
            </Text>
            {item.kind !== "area" && (
              <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 12, color: t.textSecondary }}>
                {item.sub}
              </Text>
            )}
          </View>
          {item.kind !== "place" && (
            <Text style={[type.label, { color: t.textTertiary }]}>{item.kind === "area" ? "AREA" : "EVENT"}</Text>
          )}
        </Pressable>
      )}
    />
  );
}
