import { useCallback, useMemo, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Place } from "../../shared/places";
import { ApiError, type Inquiry } from "../src/api";
import { InquirySheet, INQUIRY_KIND_LABEL } from "../src/components/InquirySheet";
import { ScreenHeader } from "../src/components/ScreenHeader";
import { Button, ErrorText } from "../src/components/ui";
import { useSession } from "../src/session";
import { fonts, radius, spacing, type, useTheme } from "../src/theme";

type Tab = "inbox" | "archived";

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// Messages for the owner, from E-Laag's Report screen and from establishments via Overseer, kept
// like mail: the Inbox holds what's waiting, Archived holds what's been handled. Tapping a row
// opens the whole message in a sheet, where it can be archived (or moved back) or deleted for good.
// "Archived" is the inquiry's `done` flag.
export default function Inquiries() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut } = useSession();
  const [items, setItems] = useState<Inquiry[] | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [tab, setTab] = useState<Tab>("inbox");
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Archives and deletes still being saved. A reload that lands meanwhile still shows them as
  // done, so the server's older copy can't undo them on screen.
  const pending = useRef(new Map<string, { done: boolean } | "deleted">());
  const withPending = (list: Inquiry[]) =>
    list.flatMap((i) => {
      const p = pending.current.get(i.id);
      if (p === "deleted") return [];
      return p ? [{ ...i, done: p.done }] : [i];
    });

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, placeList] = await Promise.all([api.listInquiries(), api.listPlaces()]);
      setItems(withPending(list));
      setPlaces(placeList.places);
    } catch (e) {
      if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
      setError("Couldn't load inquiries.");
    }
  }, [api, signOut]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Archive (or move back to the inbox) at once; if the save fails, put it back and say so.
  const toggleArchived = async (item: Inquiry) => {
    const done = !item.done;
    setOpenId(null);
    setError(null);
    setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, done } : i)) ?? null);
    pending.current.set(item.id, { done });
    try {
      await api.setInquiryDone(item.id, done);
    } catch {
      setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, done: item.done } : i)) ?? null);
      setError("Couldn't save that. Try again.");
    } finally {
      pending.current.delete(item.id);
    }
  };

  const remove = async (item: Inquiry) => {
    setOpenId(null);
    setError(null);
    setItems((list) => list?.filter((i) => i.id !== item.id) ?? null);
    pending.current.set(item.id, "deleted");
    try {
      await api.deleteInquiry(item.id);
    } catch {
      // Back where it was, in its place by date (and only once, even if a reload brought it back).
      setItems((list) =>
        list ? [...list.filter((i) => i.id !== item.id), item].sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt)) : list,
      );
      setError("Couldn't delete that. Try again.");
    } finally {
      pending.current.delete(item.id);
    }
  };

  // Deleting can't be undone, so it always asks first. Cancel leaves the message open.
  const confirmDelete = (item: Inquiry) => {
    Alert.alert("Delete this inquiry?", "This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void remove(item) },
    ]);
  };

  const inboxCount = useMemo(() => (items ?? []).filter((i) => !i.done).length, [items]);
  const shown = useMemo(() => (items ?? []).filter((i) => (tab === "archived" ? i.done : !i.done)), [items, tab]);
  const opened = (items ?? []).find((i) => i.id === openId) ?? null;
  const placeOf = (i: Inquiry | null) => (i?.placeId ? places.find((p) => p.id === i.placeId) : undefined);

  const tabs: { value: Tab; label: string }[] = [
    { value: "inbox", label: inboxCount > 0 ? `INBOX ${inboxCount}` : "INBOX" },
    { value: "archived", label: "ARCHIVED" },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScreenHeader label="E-laag: Dev" title="Inquiries" />
      <View style={{ flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
        {tabs.map((tb) => {
          const on = tb.value === tab;
          return (
            <Pressable
              key={tb.value}
              testID={`tab-${tb.value}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setTab(tb.value)}
              style={{ paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.dot, borderWidth: 1, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : "transparent" }}
            >
              <Text style={[type.label, { color: on ? t.onAccent : t.text }]}>{tb.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.sm }}>
        {error ? (
          <View style={{ gap: spacing.md }}>
            <ErrorText>{error}</ErrorText>
            {!items ? <Button testID="retry" kind="outline" label="RETRY" onPress={load} /> : null}
          </View>
        ) : null}
        {items && shown.length === 0 ? <Text style={[type.body, { color: t.textSecondary }]}>Nothing here.</Text> : null}
        {shown.map((i) => (
          <Pressable
            key={i.id}
            testID={`inquiry-row-${i.id}`}
            accessibilityRole="button"
            onPress={() => setOpenId(i.id)}
            style={({ pressed }) => ({
              padding: spacing.md,
              borderRadius: radius.sm,
              backgroundColor: t.surface,
              borderWidth: 1,
              borderColor: t.border,
              gap: 2,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }}>
              <Text style={[type.label, { color: i.source === "overseer" ? t.accent : t.textSecondary, flexShrink: 1 }]} numberOfLines={1}>
                {INQUIRY_KIND_LABEL[i.kind].toUpperCase()}
              </Text>
              <Text style={[type.caption, { color: t.textSecondary }]}>{shortDate(i.sentAt)}</Text>
            </View>
            <Text testID={`inquiry-preview-${i.id}`} numberOfLines={1} style={[type.body, { color: t.text }]}>
              <Text style={{ fontFamily: fonts.semibold }}>{i.name.trim() || "Someone"}</Text>
              {` · ${i.message}`}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <InquirySheet
        inquiry={opened}
        place={placeOf(opened)}
        onClose={() => setOpenId(null)}
        onArchive={(i) => void toggleArchived(i)}
        onDelete={confirmDelete}
        onOpenPlace={(p) => {
          setOpenId(null);
          router.push(`/place/${p.id}`);
        }}
      />
    </View>
  );
}
