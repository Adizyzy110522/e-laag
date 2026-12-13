import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { readSetting, writeSetting } from "../phoneStore";
import { spacing, type, useTheme } from "../theme";

const KEY = "elaag-dev-name";
const MAX = 24;
const PLACEHOLDER = "Your name";

// A name is trimmed and kept to 24 characters, so it always fits the top of Home.
export const cleanName = (raw: string): string => raw.trim().slice(0, MAX);

// The owner's name at the top of Home, in place of a "Home" title. Tap it to edit it right there;
// Done or tapping away saves it on this phone. Empty brings back "Your name".
export function EditableName() {
  const t = useTheme();
  const [name, setName] = useState(() => cleanName(readSetting(KEY) ?? ""));
  const [draft, setDraft] = useState<string | null>(null); // the text while editing

  const save = () => {
    if (draft === null) return;
    const next = cleanName(draft);
    setName(next);
    setDraft(null);
    try {
      writeSetting(KEY, next);
    } catch {
      // Not saving is fine: the name lasts until the app closes.
    }
  };

  if (draft !== null) {
    return (
      <TextInput
        testID="owner-name-input"
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={save}
        onBlur={save}
        autoFocus
        maxLength={MAX}
        returnKeyType="done"
        placeholder={PLACEHOLDER}
        placeholderTextColor={t.textDecor}
        selectionColor={t.accent}
        style={[type.pageTitle, { color: t.text, padding: 0, marginTop: spacing.sm }]}
      />
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Your name: ${name || "not set"}. Tap to edit.`}
      onPress={() => setDraft(name)}
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm, alignSelf: "flex-start" }}
    >
      <Text testID="owner-name" numberOfLines={1} style={[type.pageTitle, { color: name ? t.text : t.textDecor, flexShrink: 1 }]}>
        {name || PLACEHOLDER}
      </Text>
      <View testID="owner-name-edit">
        <MaterialCommunityIcons name="pencil-outline" size={18} color={t.textSecondary} />
      </View>
    </Pressable>
  );
}
