import { View } from "react-native";
import type { Place } from "../../data/mock";
import { Card } from "../ui";

const GAP = 12;

// The places taking part, as the same photo cards the town pages use. Tapping one opens it.
export function EventPartners({ places, width, onOpen }: { places: Place[]; width: number; onOpen: (id: string) => void }) {
  const cardW = (width - GAP) / 2;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP }}>
      {places.map((p) => (
        <View key={p.id} testID="partner-card" style={{ width: cardW }}>
          <Card style={{ width: "100%", aspectRatio: 1.29 }} title={p.name} images={p.images.slice(0, 4)} onPress={() => onOpen(p.id)} />
        </View>
      ))}
    </View>
  );
}
