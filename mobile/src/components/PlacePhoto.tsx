import { useState } from "react";
import { View, type StyleProp, type ImageStyle, type ViewStyle } from "react-native";
import { Image, type ImageContentFit } from "expo-image";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../theme/brand";
import { typeIcon } from "../data/catalog";

// A place photo that stays on the phone once seen, so it still shows with no signal.
// If it can't load at all (offline and never seen, or removed), a calm tile with the place
// type's icon takes its place instead of an empty box.
export function PlacePhoto({
  uri,
  category,
  style,
  contentFit = "cover",
  transition,
  testID,
}: {
  uri: string;
  category?: string;
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
  transition?: number;
  testID?: string;
}) {
  const t = useTheme();
  // Remembers which photo failed, so a new photo (e.g. the next slide) gets a fresh try.
  const [failedUri, setFailedUri] = useState<string | null>(null);

  if (failedUri === uri) {
    return (
      <View
        testID="photo-fallback"
        style={[
          style as StyleProp<ViewStyle>,
          { backgroundColor: t.surface, alignItems: "center", justifyContent: "center" },
        ]}
      >
        <MaterialCommunityIcons name={typeIcon(category ?? "")} size={28} color={t.textSecondary} />
      </View>
    );
  }

  return (
    <Image
      testID={testID}
      source={{ uri }}
      cachePolicy="disk"
      contentFit={contentFit}
      transition={transition}
      style={style}
      onError={() => setFailedUri(uri)}
    />
  );
}
