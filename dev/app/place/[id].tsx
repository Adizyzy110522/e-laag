import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PLACE_TYPES, validatePlace } from "../../../shared/places";
import { ApiError } from "../../src/api";
import { AmenityGrid } from "../../src/components/AmenityGrid";
import { ChipPicker, ListEditor, PairListEditor, Section, ToggleChips } from "../../src/components/form";
import { HoursEditor } from "../../src/components/HoursEditor";
import { LocationPicker, type Pick } from "../../src/components/LocationPicker";
import { addressFor } from "../../src/map/street";
import { areaForTown } from "../../src/map/towns";
import { useTowns } from "../../src/useTowns";
import { PhotoPicker } from "../../src/components/PhotoPicker";
import { Button, ErrorText, Field } from "../../src/components/ui";
import { emptyForm, fromForm, todayLabel, toForm, type PlaceForm } from "../../src/placeForm";
import { useSession } from "../../src/session";
import { shrinkPhoto, uploadAll } from "../../src/upload";
import { spacing, type, useTheme } from "../../src/theme";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, value) => ({ value, label }));
const TYPE_OPTIONS = PLACE_TYPES.map((v) => ({ value: v, label: v }));

const same = (a: PlaceForm, b: PlaceForm) => JSON.stringify(a) === JSON.stringify(b);

// Add a place (id "new") or edit one, photos included. Saving checks the form with
// the shared rules first, so most mistakes are shown before anything is sent.
export default function Editor() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut, token } = useSession();
  // Every listed town, hidden ones marked, so the owner can fill a town before showing it.
  const { towns } = useTowns();
  const areaOptions = towns.map((x) => ({ value: x.id, label: x.shown ? x.name : `${x.name} (hidden)` }));
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";

  const [form, setForm] = useState<PlaceForm>(emptyForm);
  const [original, setOriginal] = useState<PlaceForm>(emptyForm);
  const [mapTouched, setMapTouched] = useState(false); // a finger on the map: the page holds still
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<{ n: number; total: number } | null>(null);
  // Photos already uploaded while editing (phone address → online address), so a retried
  // save doesn't upload them twice.
  const uploaded = useRef(new Map<string, string>());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  // Why the place couldn't be shown, if it couldn't. Then there's no form at all, so a blank
  // form can never be saved over (or deleted as) the real place.
  const [loadProblem, setLoadProblem] = useState<{ text: string; canRetry: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [leaving, setLeaving] = useState(false); // set once we mean to leave
  const busy = useRef(false); // blocks a second tap before React re-renders
  const [pinNote, setPinNote] = useState<string | null>(null);
  const autoAddress = useRef(""); // the last address the pin filled in, so we know it wasn't typed

  // Load the place being edited (again when Retry is pressed).
  useEffect(() => {
    if (isNew) return;
    let live = true;
    setLoading(true);
    setLoadProblem(null);
    api
      .listPlaces()
      .then(({ places }) => {
        if (!live) return;
        const p = places.find((x) => x.id === id);
        if (!p) setLoadProblem({ text: "This place was deleted elsewhere.", canRetry: false });
        else {
          setForm(toForm(p));
          setOriginal(toForm(p));
        }
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.kind === "unauthorized") signOut("expired");
        else
          setLoadProblem({
            text: e instanceof ApiError && e.kind === "offline" ? "No connection, try again." : "Couldn't load this place.",
            canRetry: true,
          });
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [api, id, isNew, signOut, attempt]);

  const dirty = !same(form, original);
  const set = <K extends keyof PlaceForm>(k: K, v: PlaceForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  // A tap on the map: the pin sets the coordinates, picks the area when the town is one
  // E-Laag covers, and fills the address unless the owner has typed their own.
  const onPin = ({ lat, lng, town, street }: Pick) => {
    const area = areaForTown(town, towns);
    const suggested = addressFor(street, town);
    const lastAuto = autoAddress.current; // read now: the form update below runs later
    setForm((f) => {
      const typedOwn = f.address.trim() !== "" && f.address !== lastAuto;
      return {
        ...f,
        lat: String(lat),
        lng: String(lng),
        areaId: area ?? f.areaId,
        address: typedOwn || !suggested ? f.address : suggested,
      };
    });
    if (suggested) autoAddress.current = suggested;
    setPinNote(area ? null : town ? `${town} isn't one of E-Laag's towns yet.` : "This pin is outside the towns on the map.");
  };

  // Hold the screen while there are unsaved changes or a save is on its way. Once signed out
  // (an expired sign-in) the hold lets go, so the trip to the sign-in screen is never blocked.
  const hold = (dirty || saving) && !leaving && token !== null;

  // The phone's back button or gesture: ask before throwing away changes. While saving, just
  // stay put; the save finishes and leaves by itself.
  const allowLeave = usePreventRemove(hold, ({ repeat }) => {
    if (busy.current) return;
    Alert.alert("Discard changes?", "Your edits to this place haven't been saved.", [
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

  const leave = useCallback(() => {
    setLeaving(true);
    allowLeave();
    router.back();
  }, [allowLeave]);

  // The on-screen Back button asks the same question.
  const requestLeave = () => {
    if (busy.current) return;
    if (!dirty) return leave();
    Alert.alert("Discard changes?", "Your edits to this place haven't been saved.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: leave },
    ]);
  };

  const save = async () => {
    if (busy.current) return;
    // Check with the shared rules; what gets sent is the tidied result (trimmed, blank rows
    // dropped), never the raw form.
    const check = validatePlace(fromForm(form));
    if (!check.ok) {
      setErrors(check.errors);
      setMessage("Please fix the fields marked below.");
      return;
    }
    setErrors({});
    busy.current = true;
    setSaving(true);
    setMessage(null);
    try {
      // First put any photos still on this phone online, then save the place with their
      // online addresses.
      let images: string[];
      try {
        images = await uploadAll(
          check.place.images,
          async (uri) => api.uploadPhoto(await shrinkPhoto(uri)),
          uploaded.current,
          (n, total) => setUploading({ n, total }),
        );
      } catch (e) {
        if (e instanceof ApiError && (e.kind === "unauthorized" || e.kind === "invalid")) throw e;
        setMessage("Couldn't upload a photo. Check your connection and try again.");
        return;
      } finally {
        setUploading(null);
      }
      const place = { ...check.place, images };
      if (isNew) await api.createPlace(place);
      else await api.updatePlace(id, place);
      leave();
    } catch (e) {
      const kind = e instanceof ApiError ? e.kind : "server";
      if (kind === "unauthorized") return void signOut("expired");
      if (kind === "invalid" && e instanceof ApiError) {
        setErrors(e.fieldErrors ?? {});
        setMessage("Please fix the fields marked below.");
      } else if (kind === "offline") setMessage("No connection, try again.");
      else if (kind === "not_found") setMessage("This place was deleted elsewhere.");
      else setMessage("Something went wrong. Try again.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(`Delete ${original.name}?`, "This removes it from E-Laag for everyone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await api.deletePlace(id);
            leave();
          } catch (e) {
            if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
            setMessage(e instanceof ApiError && e.kind === "offline" ? "No connection, try again." : "Couldn't delete. Try again.");
          }
        },
      },
    ]);
  };

  const err = (k: string) => errors[k];

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.background }}>
      <View style={{ paddingTop: insets.top + spacing.sm, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable testID="back" accessibilityRole="button" accessibilityState={{ disabled: saving }} onPress={requestLeave} hitSlop={12} style={{ paddingVertical: spacing.sm }}>
          <Text style={[type.caption, { color: t.text }]}>← Back</Text>
        </Pressable>
        <Text style={[type.label, { color: t.textSecondary }]}>{isNew ? "New place" : "Edit place"}</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={t.accent} style={{ marginTop: spacing.xl }} />
      ) : loadProblem ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <ErrorText>{loadProblem.text}</ErrorText>
          {loadProblem.canRetry ? <Button testID="retry" kind="outline" label="Try again" onPress={() => setAttempt((n) => n + 1)} /> : null}
        </View>
      ) : (
        <ScrollView
          testID="editor-scroll"
          scrollEnabled={!mapTouched}
          // Stop at the edges instead of Android 12+'s stretch: stretching the page with the live
          // map preview in it made the page blink on a real phone
          overScrollMode="never"
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xxl }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[type.pageTitle, { color: t.text, marginBottom: spacing.lg }]} numberOfLines={2}>
            {form.name.trim() || (isNew ? "New place" : "Untitled")}
          </Text>

          <Section label="Photos" error={err("images")}>
            <PhotoPicker images={form.images} onChange={(v) => set("images", v)} />
          </Section>

          <Field testID="field-name" label="Name *" value={form.name} onChangeText={(s) => set("name", s)} error={err("name")} />
          <Section label="Type *" error={err("category")}>
            <ChipPicker idPrefix="chip-type" options={TYPE_OPTIONS} value={form.category} onChange={(v) => set("category", v)} />
          </Section>
          <Section label="Area *" error={err("areaId")}>
            <ChipPicker idPrefix="chip-area" options={areaOptions} value={form.areaId} onChange={(v) => set("areaId", v)} />
          </Section>

          <Section label="Location *" error={err("location.lat") ?? err("location.lng")}>
            <LocationPicker lat={form.lat === "" ? null : Number(form.lat)} lng={form.lng === "" ? null : Number(form.lng)} onPick={onPin} onTouchingChange={setMapTouched} />
            {pinNote ? <Text style={[type.bodySmall, { color: t.accent, marginTop: spacing.xs }]}>{pinNote}</Text> : null}
          </Section>
          <Field testID="field-address" label="Address *" value={form.address} onChangeText={(s) => set("address", s)} error={err("location.address")} />
          <Field testID="field-landmark" label="Landmark" value={form.landmark} onChangeText={(s) => set("landmark", s)} error={err("location.landmark")} />

          <Section label="Hours" error={err("hours")}>
            <HoursEditor rows={form.hours} onChange={(v) => set("hours", v)} />
          </Section>
          <Section label="Open days" error={err("openDays")}>
            <ToggleChips idPrefix="day" options={DAYS} values={form.openDays} onChange={(v) => set("openDays", v)} />
          </Section>
          <Field testID="field-availability" label="Availability note" value={form.availabilityNote} onChangeText={(s) => set("availabilityNote", s)} placeholder="Closed every Monday" error={err("availabilityNote")} />

          <Section label="Amenities" error={err("amenities")}>
            <AmenityGrid values={form.amenities} onChange={(v) => set("amenities", v)} />
          </Section>
          <Section label="Other facilities" hint="Only what the amenity icons don't cover." error={err("facilities")}>
            <ListEditor id="facilities" items={form.facilities} onChange={(v) => set("facilities", v)} placeholder="Basketball court" />
          </Section>
          <Section label="Fees" error={err("fees")}>
            <PairListEditor id="fees" keys={["label", "amount"]} placeholders={["Entrance", "₱50"]} rows={form.fees} onChange={(v) => set("fees", v)} />
          </Section>
          <Section label="Policies" error={err("policies")}>
            <ListEditor id="policies" items={form.policies} onChange={(v) => set("policies", v)} placeholder="No pets" />
          </Section>
          <Section label="Phones" error={err("contact.phones")}>
            <ListEditor id="phones" items={form.phones} onChange={(v) => set("phones", v)} placeholder="0917 000 0000" />
          </Section>
          <Field testID="field-facebook" label="Facebook" value={form.facebook} onChangeText={(s) => set("facebook", s)} autoCapitalize="none" placeholder="https://facebook.com/…" error={err("contact.facebook")} />

          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Field testID="field-verified" label="Verified" value={form.verified} onChangeText={(s) => set("verified", s)} placeholder="December 11, 2026" error={err("verified")} />
            </View>
            <View style={{ marginBottom: spacing.md }}>
              <Button testID="today" kind="outline" label="Today" onPress={() => set("verified", todayLabel(new Date()))} />
            </View>
          </View>

          {message ? (
            <View style={{ marginBottom: spacing.md }}>
              <ErrorText>{message}</ErrorText>
            </View>
          ) : null}
          <Button testID="save" label={uploading ? `Uploading ${uploading.n}/${uploading.total}…` : saving ? "Saving…" : "Save"} onPress={() => void save()} disabled={saving} />
          {!isNew ? (
            <View style={{ marginTop: spacing.md }}>
              <Button testID="delete" kind="outline" label="Delete place" onPress={confirmDelete} disabled={saving} />
            </View>
          ) : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
