import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TOWN_CATALOGUE, type CatalogueTown } from "../../../shared/towns";
import { radius, spacing, type, useTheme } from "../theme";

const tidy = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

// ADD TOWN's list: every town in Leyte and Southern Leyte not already on E-Laag, by province,
// with a search box. Names are the map's own, so they're always spelled right.
export function TownPicker({
  visible,
  taken,
  onPick,
  onClose,
}: {
  visible: boolean;
  taken: string[];
  onPick: (town: CatalogueTown) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const q = tidy(query);
  const groups = useMemo(() => {
    const left = TOWN_CATALOGUE.filter((c) => !taken.includes(c.id) && (!q || tidy(c.name).includes(q)));
    return (["Leyte", "Southern Leyte"] as const).map((province) => ({ province, towns: left.filter((c) => c.province === province) }));
  }, [taken, q]);
  const close = () => {
    setQuery("");
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top + spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <Text style={[type.sectionTitle, { color: t.text, flex: 1 }]}>Add a town</Text>
          <Pressable testID="town-picker-close" accessibilityRole="button" onPress={close} hitSlop={8}>
            <Text style={[type.button, { color: t.accent }]}>CLOSE</Text>
          </Pressable>
        </View>
        <TextInput
          testID="town-search"
          value={query}
          onChangeText={setQuery}
          placeholder="SEARCH TOWNS"
          placeholderTextColor={t.textSecondary}
          autoCorrect={false}
          style={[type.body, { color: t.text, margin: spacing.lg, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface }]}
        />
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
          {groups.map((g) =>
            g.towns.length ? (
              <View key={g.province} style={{ gap: spacing.xs }}>
                <Text style={[type.label, { color: t.textSecondary, marginTop: spacing.md }]}>{g.province.toUpperCase()}</Text>
                {g.towns.map((c) => (
                  <Pressable
                    key={c.id}
                    testID={`pick-town-${c.id}`}
                    accessibilityRole="button"
                    onPress={() => {
                      setQuery("");
                      onPick(c);
                    }}
                    style={({ pressed }) => ({ paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: t.border, opacity: pressed ? 0.6 : 1 })}
                  >
                    <Text style={[type.body, { color: t.text }]}>{c.name}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null,
          )}
          {groups.every((g) => !g.towns.length) ? <Text style={[type.bodySmall, { color: t.textSecondary }]}>No towns match.</Text> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
