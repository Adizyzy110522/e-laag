import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Place } from "../../../shared/places";
import { EVENT_DETAILS_MAX, EVENT_IMAGES_MAX, EVENT_SPONSORS_MAX, eventDays, validateEvent } from "../../../shared/events";
import { ApiError } from "../../src/api";
import { ActivityEditor } from "../../src/components/ActivityEditor";
import { DateField } from "../../src/components/DateField";
import { ChipPicker, ListEditor, Section } from "../../src/components/form";
import { PartnerPicker } from "../../src/components/PartnerPicker";
import { useTowns } from "../../src/useTowns";
import { PhotoPicker } from "../../src/components/PhotoPicker";
import { Button, ErrorText, Field } from "../../src/components/ui";
import { emptyEventForm, eventToForm, formToInput, outOfRangeActivities, type EventForm } from "../../src/eventForm";
import { useSession } from "../../src/session";
import { shrinkPhoto, uploadAll } from "../../src/upload";
import { radius, spacing, type, useTheme } from "../../src/theme";


// An on/off chip, the same look as the Badges screen's SHOWN / HIDDEN: filled red while on.
function ToggleChip({ testID, on, label, a11y, onPress }: { testID: string; on: boolean; label: string; a11y: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={a11y}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : "transparent" }}
    >
      <Text style={[type.caption, { color: on ? t.onAccent : t.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}
// Row keys differ every time a form is made, so compare what would be saved instead.
const same = (a: EventForm, b: EventForm) => JSON.stringify(formToInput(a)) === JSON.stringify(formToInput(b));
const isOnline = (uri: string) => uri.startsWith("https://");

// Add an event (id "new") or edit one. Works like the place editor: the shared rules check the
// form before anything is sent, photos are uploaded first, and unsaved changes are never lost
// without asking.
export default function EventEditor() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut, token } = useSession();
  // Every listed town, hidden ones marked, so the owner can fill a town before showing it.
  const { towns, nameOf } = useTowns();
  const areaOptions = towns.map((x) => ({ value: x.id, label: x.shown ? x.name : `${x.name} (hidden)` }));
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";

  const [form, setForm] = useState<EventForm>(emptyEventForm);
  const [original, setOriginal] = useState<EventForm>(emptyEventForm);
  const [places, setPlaces] = useState<Place[] | "loading" | "failed">("loading");
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<{ n: number; total: number } | null>(null);
  // Photos already uploaded while editing (phone address → online address), so a retried save
  // doesn't send them twice.
  const uploaded = useRef(new Map<string, string>());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  // Why the event couldn't be shown, if it couldn't. Then there's no form at all, so a blank
  // form can never be saved over (or deleted as) the real event.
  const [loadProblem, setLoadProblem] = useState<{ text: string; canRetry: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const busy = useRef(false); // blocks a second tap before React re-renders

  // The places list is only for picking partners. If it can't load, the picker says so, and
  // existing partners are never shown as deleted.
  useEffect(() => {
    api.listPlaces().then(
      (list) => setPlaces(list.places),
      () => setPlaces("failed"),
    );
  }, [api]);

  // Load the event being edited (again when Try again is pressed).
  useEffect(() => {
    if (isNew) return;
    let live = true;
    setLoading(true);
    setLoadProblem(null);
    api
      .listEvents()
      .then(({ events }) => {
        if (!live) return;
        const e = events.find((x) => x.id === id);
        if (!e) setLoadProblem({ text: "This event was deleted elsewhere.", canRetry: false });
        else {
          const f = eventToForm(e);
          setForm(f);
          setOriginal(f);
        }
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.kind === "unauthorized") signOut("expired");
        else
          setLoadProblem({
            text: e instanceof ApiError && e.kind === "offline" ? "No connection, try again." : "Couldn't load this event.",
            canRetry: true,
          });
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [api, id, isNew, signOut, attempt]);

  const dirty = !same(form, original);
  const set = <K extends keyof EventForm>(k: K, v: EventForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const outside = outOfRangeActivities(form);
  const days = eventDays(form.start, form.end);

  // Hold the screen while there are unsaved changes or a save is on its way. Once signed out
  // the hold lets go, so the trip to the sign-in screen is never blocked.
  const hold = (dirty || saving) && !leaving && token !== null;
  const askDiscard = (onDiscard: () => void) =>
    Alert.alert("Discard changes?", "Your edits to this event haven't been saved.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: onDiscard },
    ]);

  const allowLeave = usePreventRemove(hold, ({ repeat }) => {
    if (busy.current) return;
    askDiscard(() => {
      setLeaving(true);
      repeat();
    });
  });

  const leave = useCallback(() => {
    setLeaving(true);
    allowLeave();
    router.back();
  }, [allowLeave]);

  const requestLeave = () => {
    if (busy.current) return;
    if (!dirty) return leave();
    askDiscard(leave);
  };

  const save = async () => {
    if (busy.current) return;
    // Activities left outside the event's days are kept, but the owner must move or remove
    // them first; their rows already say so.
    if (outside.length) {
      setMessage("Some activities are outside the event's days. Move or remove them first.");
      return;
    }
    const check = validateEvent(formToInput(form));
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
      // Put every photo still on this phone online first (cover photos, then activity photos),
      // then save the event with their online addresses.
      const event = check.event;
      const all = [...event.images, ...event.activities.flatMap((a) => (a.image ? [a.image] : []))];
      try {
        await uploadAll(all, async (uri) => api.uploadPhoto(await shrinkPhoto(uri)), uploaded.current, (n, total) => setUploading({ n, total }));
      } catch (e) {
        if (e instanceof ApiError && (e.kind === "unauthorized" || e.kind === "invalid")) throw e;
        setMessage("Couldn't upload a photo. Check your connection and try again.");
        return;
      } finally {
        setUploading(null);
      }
      const online = (u: string) => (isOnline(u) ? u : (uploaded.current.get(u) as string));
      const ready = {
        ...event,
        images: event.images.map(online),
        activities: event.activities.map((a) => (a.image ? { ...a, image: online(a.image) } : a)),
      };
      if (isNew) await api.createEvent(ready);
      else await api.updateEvent(id, ready);
      leave();
    } catch (e) {
      const kind = e instanceof ApiError ? e.kind : "server";
      if (kind === "unauthorized") return void signOut("expired");
      if (kind === "invalid" && e instanceof ApiError) {
        setErrors(e.fieldErrors ?? {});
        setMessage("Please fix the fields marked below.");
      } else if (kind === "offline") setMessage("No connection, try again.");
      else if (kind === "not_found") setMessage("This event was deleted elsewhere.");
      else setMessage("Something went wrong. Try again.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(`Delete ${original.title}?`, "This removes it from E-Laag for everyone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await api.deleteEvent(id);
            leave();
          } catch (e) {
            if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
            if (e instanceof ApiError && e.kind === "not_found") return void leave(); // already gone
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
        <Text style={[type.label, { color: t.textSecondary }]}>{isNew ? "New event" : "Edit event"}</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={t.accent} style={{ marginTop: spacing.xl }} />
      ) : loadProblem ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <ErrorText>{loadProblem.text}</ErrorText>
          {loadProblem.canRetry ? <Button testID="retry" kind="outline" label="Try again" onPress={() => setAttempt((n) => n + 1)} /> : null}
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xxl }} keyboardShouldPersistTaps="handled">
          <Text style={[type.pageTitle, { color: t.text, marginBottom: spacing.lg }]} numberOfLines={2}>
            {form.title.trim() || (isNew ? "New event" : "Untitled")}
          </Text>

          <Section label="Photos" hint="The first photo is the cover on E-Laag's Home." error={err("images")}>
            <PhotoPicker images={form.images} onChange={(v) => set("images", v)} max={EVENT_IMAGES_MAX} />
          </Section>

          <Field testID="field-title" label="Title *" value={form.title} onChangeText={(s) => set("title", s)} placeholder="Bato Town Fiesta" error={err("title")} />
          <Section label="Town *" error={err("areaId")}>
            <ChipPicker idPrefix="area" options={areaOptions} value={form.areaId} onChange={(v) => set("areaId", v)} />
          </Section>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <DateField testID="date-start" label="Starts *" value={form.start} onChange={(v) => set("start", v)} error={err("start")} />
            <DateField testID="date-end" label="Ends *" value={form.end} onChange={(v) => set("end", v)} error={err("end")} />
          </View>
          {/* Whether it's on E-Laag's Home banner; it stays on All events and its town's page either way */}
          <Section label="Home banner" hint="Leaves the banner the day after it ends, unless kept.">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <ToggleChip
                testID="banner-shown"
                on={!form.bannerHidden}
                label={form.bannerHidden ? "HIDDEN" : "SHOWN"}
                a11y="Show on E-Laag's Home banner"
                onPress={() => set("bannerHidden", !form.bannerHidden)}
              />
              <ToggleChip
                testID="banner-keep"
                on={form.bannerKeep}
                label="KEEP AFTER IT ENDS"
                a11y="Keep on the banner after it ends"
                onPress={() => set("bannerKeep", !form.bannerKeep)}
              />
            </View>
          </Section>
          <Field
            testID="field-details"
            label="Details"
            value={form.details}
            onChangeText={(s) => set("details", s)}
            placeholder="What the event is about"
            multiline
            maxLength={EVENT_DETAILS_MAX}
            style={{ minHeight: 120, textAlignVertical: "top" }}
            error={err("details")}
          />

          <Section label="Activities" hint={days.length ? undefined : "Pick the event's dates first, then each activity's day."} error={err("activities")}>
            <ActivityEditor rows={form.activities} days={days} outside={outside} errors={errors} onChange={(v) => set("activities", v)} />
          </Section>
          <Section label="Partner places" hint="Restobars, food stalls and other places taking part." error={err("partnerPlaceIds")}>
            <PartnerPicker places={places} areaId={form.areaId} townName={nameOf} value={form.partnerPlaceIds} onChange={(v) => set("partnerPlaceIds", v)} />
          </Section>
          <Section label="Sponsors" error={err("sponsors") ?? Object.entries(errors).find(([k]) => k.startsWith("sponsors."))?.[1]}>
            <ListEditor id="sponsors" items={form.sponsors} onChange={(v) => set("sponsors", v)} placeholder="Sponsor name" max={EVENT_SPONSORS_MAX} />
          </Section>

          {message ? (
            <View style={{ marginBottom: spacing.md }}>
              <ErrorText>{message}</ErrorText>
            </View>
          ) : null}
          <Button testID="save" label={uploading ? `Uploading ${uploading.n}/${uploading.total}…` : saving ? "Saving…" : "Save"} onPress={() => void save()} disabled={saving} />
          {!isNew ? (
            <View style={{ marginTop: spacing.md }}>
              <Button testID="delete" kind="outline" label="Delete event" onPress={confirmDelete} disabled={saving} />
            </View>
          ) : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
