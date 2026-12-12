import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, View } from "react-native";
import { usePreventRemove } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AREAS } from "../../shared/places";
import type { Badge } from "../../shared/badges";
import { ApiError } from "../src/api";
import { ScreenHeader } from "../src/components/ScreenHeader";
import { Button, ErrorText } from "../src/components/ui";
import { shrinkLogo, uploadAll } from "../src/upload";
import { useSession } from "../src/session";
import { radius, spacing, type, useTheme } from "../src/theme";

const LOGO = 48;
const nameOf = (id: string) => AREAS.find((a) => a.id === id)?.name ?? id;
const same = (a: Badge[], b: Badge[]) => JSON.stringify(a) === JSON.stringify(b);

// A small square arrow button for moving a badge; off at the ends of the list.
function Arrow({ testID, icon, label, disabled, onPress }: { testID: string; icon: string; label: string; disabled: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, borderWidth: 1, borderColor: t.border, opacity: disabled ? 0.35 : 1 }}
    >
      <MaterialCommunityIcons name={icon as never} size={20} color={t.text} />
    </Pressable>
  );
}

// Badges: the municipal logos on E-Laag's Home. One row per town, in the order they show:
// tap the circle to choose or replace a logo, SHOWN / HIDDEN to show or hide it, and the
// arrows to move it. Nothing reaches E-Laag until Save; new logos upload first.
export default function BadgesScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut, token } = useSession();
  const [original, setOriginal] = useState<Badge[] | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const busy = useRef(false); // one picker or save at a time
  const uploaded = useRef(new Map<string, string>()); // phone logo → online address, kept across retries

  const load = useCallback(async () => {
    setError(null);
    try {
      const list = await api.listBadges();
      setOriginal(list.badges);
      setBadges(list.badges);
    } catch (e) {
      if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
      setError(e instanceof ApiError && e.kind === "offline" ? "No connection, try again." : "Couldn't load the badges.");
    }
  }, [api, signOut]);

  useEffect(() => {
    load();
  }, [load]);

  const dirty = useMemo(() => original !== null && !same(original, badges), [original, badges]);

  // Hold the screen while there are unsaved changes, like the place and event editors.
  const hold = (dirty || saving) && !leaving && token !== null;
  usePreventRemove(hold, ({ repeat }) => {
    if (busy.current) return;
    Alert.alert("Discard changes?", "Your badge changes haven't been saved.", [
      { text: "Keep editing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });

  const edit = (fn: (list: Badge[]) => Badge[]) => {
    setMessage(null);
    setBadges(fn);
  };
  const update = (areaId: string, fn: (b: Badge) => Badge) => edit((list) => list.map((b) => (b.areaId === areaId ? fn(b) : b)));
  const move = (i: number, by: -1 | 1) =>
    edit((list) => {
      const next = [...list];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });

  // Gallery only, cropped square in the picker; cancelling or saying no to permission does nothing.
  const pick = async (areaId: string) => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (!(await ImagePicker.requestMediaLibraryPermissionsAsync()).granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"] as ImagePicker.MediaType[],
        allowsEditing: true,
        aspect: [1, 1],
      });
      if (result.canceled || !result.assets?.length) return;
      const logo = await shrinkLogo(result.assets[0].uri);
      update(areaId, (b) => ({ ...b, logo }));
    } catch {
      setMessage("Couldn't add that logo.");
    } finally {
      busy.current = false;
    }
  };

  const removeLogo = (areaId: string) => update(areaId, ({ logo: _gone, ...b }) => b);

  const save = async () => {
    if (busy.current || !dirty) return;
    busy.current = true;
    setSaving(true);
    setMessage(null);
    try {
      const logos = badges.flatMap((b) => (b.logo ? [b.logo] : []));
      const online = await uploadAll(logos, api.uploadPhoto, uploaded.current, (n, total) => setMessage(`Uploading logo ${n} of ${total}…`));
      const address = new Map(logos.map((l, i) => [l, online[i]]));
      const ready = badges.map((b) => (b.logo ? { ...b, logo: address.get(b.logo) as string } : b));
      const result = await api.saveBadges(ready);
      setOriginal(result.badges);
      setBadges(result.badges);
      setMessage("Saved.");
    } catch (e) {
      if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
      setMessage(e instanceof ApiError && e.kind === "offline" ? "No connection. Your changes are still here; try again." : "Couldn't save the badges.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScreenHeader label="E-Laag Home" title="Badges" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }}>
        <Text style={[type.bodySmall, { color: t.textSecondary }]}>
          The town logos at the top of E-Laag's Home, in this order. A town without a logo shows its initial.
        </Text>

        {error ? (
          <View style={{ gap: spacing.md }}>
            <ErrorText>{error}</ErrorText>
            <Button testID="retry" kind="outline" label="Retry" onPress={load} />
          </View>
        ) : null}

        {badges.map((b, i) => {
          const name = nameOf(b.areaId);
          return (
            <View
              key={b.areaId}
              testID={`badge-row-${b.areaId}`}
              style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface }}
            >
              <View style={{ alignItems: "center", gap: spacing.xs }}>
                <Pressable
                  testID={`badge-pick-${b.areaId}`}
                  accessibilityRole="button"
                  accessibilityLabel={b.logo ? `Replace ${name}'s logo` : `Choose a logo for ${name}`}
                  onPress={() => void pick(b.areaId)}
                  style={{ width: LOGO, height: LOGO, borderRadius: LOGO / 2, overflow: "hidden", backgroundColor: b.logo ? "transparent" : t.accent, alignItems: "center", justifyContent: "center" }}
                >
                  {b.logo ? (
                    <Image testID={`badge-logo-${b.areaId}`} source={{ uri: b.logo }} style={{ width: LOGO, height: LOGO }} />
                  ) : (
                    <Text testID={`badge-initial-${b.areaId}`} style={[type.button, { color: t.onAccent, fontSize: 18 }]}>
                      {name.charAt(0)}
                    </Text>
                  )}
                </Pressable>
                {b.logo ? (
                  <Pressable testID={`badge-remove-${b.areaId}`} accessibilityRole="button" accessibilityLabel={`Remove ${name}'s logo`} onPress={() => removeLogo(b.areaId)} hitSlop={6}>
                    <Text style={[type.caption, { color: t.accent }]}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={{ flex: 1, gap: spacing.xs }}>
                <Text style={[type.sectionTitle, { color: t.text, fontSize: 17 }]}>{name}</Text>
                <Pressable
                  testID={`badge-shown-${b.areaId}`}
                  accessibilityRole="switch"
                  accessibilityLabel={`Show ${name}'s badge`}
                  accessibilityState={{ checked: b.shown }}
                  onPress={() => update(b.areaId, (x) => ({ ...x, shown: !x.shown }))}
                  style={{ alignSelf: "flex-start", paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: b.shown ? t.accent : t.border, backgroundColor: b.shown ? t.accent : "transparent" }}
                >
                  <Text style={[type.caption, { color: b.shown ? t.onAccent : t.textSecondary }]}>{b.shown ? "SHOWN" : "HIDDEN"}</Text>
                </Pressable>
              </View>

              <View style={{ gap: spacing.xs }}>
                <Arrow testID={`badge-up-${b.areaId}`} icon="chevron-up" label={`Move ${name} up`} disabled={i === 0} onPress={() => move(i, -1)} />
                <Arrow testID={`badge-down-${b.areaId}`} icon="chevron-down" label={`Move ${name} down`} disabled={i === badges.length - 1} onPress={() => move(i, 1)} />
              </View>
            </View>
          );
        })}

        {message ? <Text style={[type.bodySmall, { color: message === "Saved." ? t.textSecondary : t.accent }]}>{message}</Text> : null}
        {original ? <Button testID="save" label={saving ? "Saving…" : "Save"} onPress={() => void save()} disabled={!dirty || saving} /> : null}
      </ScrollView>
    </View>
  );
}
