import { Text, View } from "react-native";
import { type, useTheme } from "../theme/brand";
import { useDevOnline } from "../data/presence";

const DOT = 8;

/**
 * The line under "Contact Dev": whether the owner is online right now. Offline, it still
 * welcomes the message. While E-Laag doesn't know yet, it says nothing rather than guess.
 */
export function DevStatusLine() {
  const t = useTheme();
  const online = useDevOnline();
  if (online === null) return null;
  return (
    <View testID="dev-status" style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 10 }}>
      <View
        testID="dev-status-dot"
        style={{ width: DOT, height: DOT, borderRadius: DOT / 2, marginTop: 8, backgroundColor: online ? t.online : t.accent }}
      />
      <Text style={[type.body, { flex: 1, fontSize: 14, color: t.textSecondary }]}>
        {online ? "Dev is online!" : "Dev is offline, but you can still send your report and concerns!"}
      </Text>
    </View>
  );
}
