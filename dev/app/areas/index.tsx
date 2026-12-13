import { useCallback, useMemo, useRef, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect, usePreventRemove } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Town } from "../../../shared/towns";
import { ApiError } from "../../src/api";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { TownPicker } from "../../src/components/TownPicker";
import { Button, ErrorText } from "../../src/components/ui";
import { shrinkLogo, shrinkPhoto, uploadAll } from "../../src/upload";
import { useSession } from "../../src/session";
import { radius, spacing, type, useTheme } from "../../src/theme";

const LOGO = 48;
const COVER_W = 64;
const COVER_H = 36; // 16:9, like the town's card under Show Areas
const same = (a: Town[], b: Town[]) => JSON.stringify(a) === JSON.stringify(b);

// A small square arrow button for moving a town; off at the ends of the list.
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

// Municipalities: the towns E-Laag covers, in the order E-Laag shows them (badges on Home and
// cards under Show Areas). Each town has a logo, a cover photo, SHOWN / HIDDEN and its place in
// the order; its name opens its places. ADD TOWN brings in another Leyte town, hidden until it's
// ready. A town with no places or events can be removed. Nothing reaches E-Laag until Save;
// new photos upload first.
export default function Municipalities() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut, token } = useSession();
  const [original, setOriginal] = useState<Town[] | null>(null);
  const [towns, setTowns] = useState<Town[]>([]);
  const [placeCount, setPlaceCount] = useState<Record<string, number> | null>(null);
  const [inUse, setInUse] = useState<Set<string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const busy = useRef(false); // one picker or save at a time
  const uploaded = useRef(new Map<string, string>()); // phone photo → online address, kept across retries
  const dirtyRef = useRef(false);

  const dirty = useMemo(() => original !== null && !same(original, towns), [original, towns]);
  dirtyRef.current = dirty;

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, places, events] = await Promise.all([api.listTowns(), api.listPlaces(), api.listEvents()]);
      const counts: Record<string, number> = {};
      for (const p of places.places) counts[p.areaId] = (counts[p.areaId] ?? 0) + 1;
      setPlaceCount(counts);
      setInUse(new Set([...places.places.map((p) => p.areaId), ...events.events.map((e) => e.areaId)]));
      // Coming back from a town's places mustn't wipe changes not saved yet.
      if (!dirtyRef.current) {
        setOriginal(list.towns);
        setTowns(list.towns);
      }
    } catch (e) {
      if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
      setError(e instanceof ApiError && e.kind === "offline" ? "No connection, try again." : "Couldn't load the towns.");
    }
  }, [api, signOut]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Hold the screen while there are unsaved changes, like the place and event editors.
  const hold = (dirty || saving) && !leaving && token !== null;
  usePreventRemove(hold, ({ repeat }) => {
    if (busy.current) return;
    Alert.alert("Discard changes?", "Your town changes haven't been saved.", [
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

  const edit = (fn: (list: Town[]) => Town[]) => {
    setMessage(null);
    setTowns(fn);
  };
  const update = (id: string, fn: (x: Town) => Town) => edit((list) => list.map((x) => (x.id === id ? fn(x) : x)));
  const move = (i: number, by: -1 | 1) =>
    edit((list) => {
      const next = [...list];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });

  // Gallery only, cropped in the picker: logos square, covers wide. Cancelling or saying no to
  // permission does nothing.
  const pick = async (id: string, what: "logo" | "cover") => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (!(await ImagePicker.requestMediaLibraryPermissionsAsync()).granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"] as ImagePicker.MediaType[],
        allowsEditing: true,
        aspect: what === "logo" ? [1, 1] : [16, 9],
      });
      if (result.canceled || !result.assets?.length) return;
      const uri = result.assets[0].uri;
      const photo = what === "logo" ? await shrinkLogo(uri) : await shrinkPhoto(uri);
      update(id, (x) => ({ ...x, [what]: photo }));
    } catch {
      setMessage(what === "logo" ? "Couldn't add that logo." : "Couldn't add that cover.");
    } finally {
      busy.current = false;
    }
  };

  const confirmRemove = (town: Town) =>
    Alert.alert(`Remove ${town.name}?`, "It goes from E-Laag when you save. You can add it again later.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => edit((list) => list.filter((x) => x.id !== town.id)) },
    ]);

  const save = async () => {
    if (busy.current || !dirty) return;
    busy.current = true;
    setSaving(true);
    setMessage(null);
    try {
      const photos = towns.flatMap((x) => [x.logo, x.cover].filter((u): u is string => !!u));
      const online = await uploadAll(photos, api.uploadPhoto, uploaded.current, (n, total) => setMessage(`Uploading photo ${n} of ${total}…`));
      const address = new Map(photos.map((p, i) => [p, online[i]]));
      const ready = towns.map((x) => ({
        ...x,
        ...(x.logo ? { logo: address.get(x.logo) as string } : {}),
        ...(x.cover ? { cover: address.get(x.cover) as string } : {}),
      }));
      const result = await api.saveTowns(ready);
      setOriginal(result.towns);
      setTowns(result.towns);
      setMessage("Saved.");
    } catch (e) {
      if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
      if (e instanceof ApiError && e.kind === "invalid" && e.fieldErrors?.towns) setMessage(e.fieldErrors.towns);
      else setMessage(e instanceof ApiError && e.kind === "offline" ? "No connection. Your changes are still here; try again." : "Couldn't save the towns.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScreenHeader label="E-laag: Dev" title="Municipalities" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }}>
        <Text style={[type.bodySmall, { color: t.textSecondary }]}>
          The towns on E-Laag, in the order their badges and cards show. A town without a logo shows its initial. Hidden towns, with their places and events, stay off E-Laag.
        </Text>

        {error ? (
          <View style={{ gap: spacing.md }}>
            <ErrorText>{error}</ErrorText>
            <Button testID="retry" kind="outline" label="Retry" onPress={load} />
          </View>
        ) : null}

        {towns.map((x, i) => {
          const n = placeCount?.[x.id] ?? 0;
          const removable = inUse !== null && !inUse.has(x.id);
          return (
            <View
              key={x.id}
              testID={`town-row-${x.id}`}
              style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <Pressable
                  testID={`logo-${x.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={x.logo ? `Replace ${x.name}'s logo` : `Choose a logo for ${x.name}`}
                  onPress={() => void pick(x.id, "logo")}
                  style={{ width: LOGO, height: LOGO, borderRadius: LOGO / 2, overflow: "hidden", backgroundColor: x.logo ? "transparent" : t.accent, alignItems: "center", justifyContent: "center" }}
                >
                  {x.logo ? (
                    <Image testID={`logo-image-${x.id}`} source={{ uri: x.logo }} style={{ width: LOGO, height: LOGO }} />
                  ) : (
                    <Text style={[type.button, { color: t.onAccent, fontSize: 18 }]}>{x.name.charAt(0)}</Text>
                  )}
                </Pressable>

                <Pressable testID={`open-${x.id}`} accessibilityRole="button" accessibilityLabel={`Open ${x.name}'s places`} onPress={() => router.push(`/areas/${x.id}`)} style={{ flex: 1 }}>
                  <Text style={[type.sectionTitle, { color: t.text, fontSize: 17 }]}>{x.name}</Text>
                  <Text style={[type.bodySmall, { color: t.textSecondary }]}>{placeCount === null ? " " : `${n} ${n === 1 ? "place" : "places"}`}</Text>
                </Pressable>

                <View style={{ gap: spacing.xs }}>
                  <Arrow testID={`up-${x.id}`} icon="chevron-up" label={`Move ${x.name} up`} disabled={i === 0} onPress={() => move(i, -1)} />
                  <Arrow testID={`down-${x.id}`} icon="chevron-down" label={`Move ${x.name} down`} disabled={i === towns.length - 1} onPress={() => move(i, 1)} />
                </View>
              </View>

              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <Pressable
                  testID={`cover-${x.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={x.cover ? `Replace ${x.name}'s cover` : `Choose a cover for ${x.name}`}
                  onPress={() => void pick(x.id, "cover")}
                  style={{ width: COVER_W, height: COVER_H, borderRadius: radius.sm, overflow: "hidden", borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" }}
                >
                  {x.cover ? (
                    <Image testID={`cover-image-${x.id}`} source={{ uri: x.cover }} style={{ width: COVER_W, height: COVER_H }} />
                  ) : (
                    <MaterialCommunityIcons name="image-plus" size={18} color={t.textSecondary} />
                  )}
                </Pressable>
                <Text style={[type.caption, { color: t.textSecondary, flex: 1 }]}>COVER</Text>

                <Pressable
                  testID={`shown-${x.id}`}
                  accessibilityRole="switch"
                  accessibilityLabel={`Show ${x.name} on E-Laag`}
                  accessibilityState={{ checked: x.shown }}
                  onPress={() => update(x.id, (y) => ({ ...y, shown: !y.shown }))}
                  style={{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: x.shown ? t.accent : t.border, backgroundColor: x.shown ? t.accent : "transparent" }}
                >
                  <Text style={[type.caption, { color: x.shown ? t.onAccent : t.textSecondary }]}>{x.shown ? "SHOWN" : "HIDDEN"}</Text>
                </Pressable>

                {removable ? (
                  <Pressable testID={`remove-${x.id}`} accessibilityRole="button" accessibilityLabel={`Remove ${x.name}`} onPress={() => confirmRemove(x)} hitSlop={6}>
                    <Text style={[type.caption, { color: t.accent }]}>REMOVE</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}

        {original ? <Button testID="add-town" kind="outline" label="Add town" onPress={() => setAdding(true)} /> : null}
        {message ? <Text style={[type.bodySmall, { color: message === "Saved." ? t.textSecondary : t.accent }]}>{message}</Text> : null}
        {original ? <Button testID="save" label={saving ? "Saving…" : "Save"} onPress={() => void save()} disabled={!dirty || saving} /> : null}
      </ScrollView>

      <TownPicker
        visible={adding}
        taken={towns.map((x) => x.id)}
        onClose={() => setAdding(false)}
        onPick={(c) => {
          setAdding(false);
          edit((list) => [...list, { id: c.id, name: c.name, shown: false }]);
        }}
      />
    </View>
  );
}
