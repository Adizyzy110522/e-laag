import { useState } from "react";
import { View, type StyleProp, type ImageStyle, type ViewStyle } from "react-native";
import { Image, type ImageContentFit } from "expo-image";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../theme/brand";
import { typeIcon } from "../data/catalog";

// A place photo that stays on the phone once seen, so it still shows with no signal.
// If it can't load at all (offline and never seen, or removed), a calm tile with the place
// type's icon takes its place instead of an empty box. An event uses its own `icon` and
// `fallbackTestID`, and with no photo at all (uri "") it goes straight to the tile.
export function PlacePhoto({
  uri,
  category,
  icon,
  style,
  contentFit = "cover",
  transition,
  testID,
  fallbackTestID = "photo-fallback",
}: {
  uri: string;
  category?: string;
  icon?: string;
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
  transition?: number;
  testID?: string;
  fallbackTestID?: string;
}) {
  const t = useTheme();
  // Remembers which photo failed, so a new photo (e.g. the next slide) gets a fresh try.
  const [failedUri, setFailedUri] = useState<string | null>(null);

  if (!uri || failedUri === uri) {
    return (
      <View
        testID={fallbackTestID}
        style={[
          style as StyleProp<ViewStyle>,
          { backgroundColor: t.surface, alignItems: "center", justifyContent: "center" },
        ]}
      >
        <MaterialCommunityIcons name={(icon ?? typeIcon(category ?? "")) as never} size={28} color={t.textSecondary} />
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
