import { ReactNode, useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, motion, radius, type, useTheme } from "../src/theme/brand";
import { PrimaryButton } from "../src/components/brand";
import { devContact } from "../src/config/contact";
import { ReportError, ReportType, sendReport } from "../src/services/reports";
import { usePlaces } from "../src/data/places";
import { useLiveDevStatus } from "../src/data/presence";
import { DevStatusLine } from "../src/components/DevStatusLine";

const inOut = Easing.bezier(0.65, 0, 0.35, 1);

const TYPES: { value: ReportType; label: string; hint: string }[] = [
  {
    value: "new_place",
    label: "New place",
    hint: "Place name, area, address, what it offers, opening hours, fees, social links…",
  },
  {
    value: "place_update",
    label: "Place update",
    hint: "Which place, and what changed? (hours, prices, closed days, photos…)",
  },
  {
    value: "app_bug",
    label: "App bug",
    hint: "What happened, which screen, and what did you expect?",
  },
];

// Fades up when it appears and fades out when the page is left
function Reveal({
  delay = 0,
  exit,
  children,
  style,
}: {
  delay?: number;
  exit: Animated.Value;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: motion.base,
      delay,
      easing: motion.ease,
      useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: Animated.multiply(
            v,
            exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          ),
          transform: [
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [24, 0],
              }),
            },
            {
              translateY: exit.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -16],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function Label({ children }: { children: string }) {
  const t = useTheme();
  return (
    <Text style={[type.label, { color: t.textTertiary, marginBottom: 8 }]}>
      {children}
    </Text>
  );
}

function Field(props: React.ComponentProps<typeof TextInput>) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      {...props}
      onFocus={(e) => {
        setFocused(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        props.onBlur?.(e);
      }}
      placeholderTextColor={t.textDecor}
      style={[
        {
          borderWidth: 1,
          borderColor: focused ? t.text : t.border,
          borderRadius: radius.md,
          paddingHorizontal: 14,
          paddingVertical: 14,
          color: t.text,
          fontFamily: fonts.body,
          fontSize: 14,
          lineHeight: 20,
        },
        props.style,
      ]}
    />
  );
}

function OutlineButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        borderWidth: 1,
        borderColor: pressed ? t.accent : t.text,
        borderRadius: radius.md,
        paddingVertical: 16,
        paddingHorizontal: 20,
        alignItems: "center",
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      <Text style={[type.button, { color: t.text }]}>{label}</Text>
    </Pressable>
  );
}

// Popup with Facebook, Email and Instagram
function ContactModal({
  visible,
  onClose,
  subject,
  body,
}: {
  visible: boolean;
  onClose: () => void;
  subject: string;
  body: string;
}) {
  const t = useTheme();
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      v.setValue(0);
      Animated.timing(v, {
        toValue: 1,
        duration: 450,
        easing: motion.ease,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, v]);

  const close = () => {
    Animated.timing(v, {
      toValue: 0,
      duration: 250,
      easing: inOut,
      useNativeDriver: true,
    }).start(() => onClose());
  };

  const open = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        "Couldn’t open that",
        "Please try again, or use one of the other options.",
      );
    }
  };

  const options = [
    {
      key: "facebook",
      label: "Facebook",
      icon: "facebook" as const,
      url: devContact.facebook,
    },
    {
      key: "email",
      label: "Email",
      icon: "mail" as const,
      url: `mailto:${devContact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    },
    {
      key: "instagram",
      label: "Instagram",
      icon: "instagram" as const,
      url: devContact.instagram,
    },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={{ flex: 1, justifyContent: "center", padding: 24 }}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "rgba(11,11,12,0.55)", opacity: v },
          ]}
        >
          <Pressable style={{ flex: 1 }} onPress={close} />
        </Animated.View>

        <Animated.View
          style={{
            opacity: v,
            transform: [
              {
                translateY: v.interpolate({
                  inputRange: [0, 1],
                  outputRange: [24, 0],
                }),
              },
            ],
            backgroundColor: t.background,
            borderWidth: 1,
            borderColor: t.border,
            padding: 24,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-start",
            }}
          >
            <View>
              <Text style={[type.label, { color: t.textTertiary }]}>
                Get in touch
              </Text>
              <Text
                style={{
                  fontFamily: fonts.bold,
                  fontSize: 24,
                  letterSpacing: -0.7,
                  color: t.text,
                  marginTop: 6,
                }}
              >
                Contact Dev
              </Text>
            </View>
            <Pressable onPress={close} hitSlop={12}>
              <Feather name="x" size={24} color={t.textSecondary} />
            </Pressable>
          </View>

          <View style={{ gap: 10, marginTop: 24 }}>
            {options.map((o) => (
              <Pressable
                key={o.key}
                onPress={() => open(o.url)}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 14,
                  padding: 16,
                  borderWidth: 1,
                  borderColor: pressed ? t.accent : t.border,
                  borderRadius: radius.md,
                })}
              >
                <Feather name={o.icon} size={20} color={t.accentOnSurface} />
                <Text style={[type.button, { flex: 1, color: t.text }]}>
                  {o.label}
                </Text>
                <Feather
                  name="arrow-up-right"
                  size={18}
                  color={t.textTertiary}
                />
              </Pressable>
            ))}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

export default function ReportScreen() {
  const t = useTheme();
  // Report shows whether Dev is online, so it keeps the live line open while it's in view.
  useLiveDevStatus();
  const router = useRouter();
  const navigation = useNavigation<any>(); // typed loosely: beforeRemove isn't in expo-router's default types
  const insets = useSafeAreaInsets();
  const exit = useRef(new Animated.Value(0)).current;
  const leaving = useRef(false);

  // Opened from a place's page: start on that report type and say which place it's about.
  const params = useLocalSearchParams<{ type?: string; placeId?: string }>();
  const [kind, setKind] = useState<ReportType>(
    TYPES.find((x) => x.value === params.type)?.value ?? "new_place",
  );
  // The place only belongs to a "Place update"; switching to another type drops it.
  const { getPlace } = usePlaces();
  const about = kind === "place_update" ? getPlace(params.placeId) : undefined;
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error" | "too_many">(
    "idle",
  );
  const [missing, setMissing] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [round, setRound] = useState(0); // bumped on "send another" so the form fades up again

  const current = TYPES.find((x) => x.value === kind)!;

  // Any way of leaving (arrow, Android back, swipe) fades out first
  useEffect(
    () =>
      navigation.addListener("beforeRemove", (e: any) => {
        if (leaving.current) return;
        e.preventDefault();
        leaving.current = true;
        Animated.timing(exit, {
          toValue: 1,
          duration: 500,
          easing: inOut,
          useNativeDriver: true,
        }).start(() => navigation.dispatch(e.data.action));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigation],
  );

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/");

  const submit = async () => {
    if (status === "sending") return;
    if (!message.trim()) {
      setMissing(true);
      return;
    }
    setMissing(false);
    setStatus("sending");
    try {
      await sendReport({
        type: kind,
        name: name.trim() || "Anonymous",
        message: message.trim(),
        ...(about ? { placeId: about.id } : {}),
      });
      setStatus("sent");
    } catch (e) {
      setStatus(e instanceof ReportError && e.kind === "too_many" ? "too_many" : "error");
    }
  };

  const sendAnother = () => {
    setMessage("");
    setMissing(false);
    setStatus("idle");
    setRound((r) => r + 1);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: t.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 24,
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 40,
          gap: 24,
        }}
      >
        <Reveal exit={exit} delay={60}>
          <Pressable
            onPress={goBack}
            style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
          >
            <Feather name="arrow-left" size={28} color={t.text} />
            <Text
              style={{
                fontFamily: fonts.bold,
                fontSize: 34,
                letterSpacing: -1.4,
                color: t.text,
              }}
            >
              Report to Dev
            </Text>
          </Pressable>
          {/* Whether Dev is online right now; offline, it still welcomes the report */}
          <DevStatusLine />
        </Reveal>

        {status === "sent" ? (
          <View key={`sent-${round}`} style={{ gap: 24 }}>
            <Reveal exit={exit} delay={80}>
              <Text
                style={{
                  fontFamily: fonts.bold,
                  fontSize: 30,
                  letterSpacing: -1,
                  color: t.accentOnSurface,
                }}
              >
                Thank you.
              </Text>
              <Text
                style={[type.body, { color: t.textSecondary, marginTop: 10 }]}
              >
                Your report was sent. We’ll look into it and update the app. Tap
                Contact Dev if you want to follow up with us directly.
              </Text>
            </Reveal>
            <Reveal exit={exit} delay={200} style={{ gap: 12 }}>
              <PrimaryButton label="SEND ANOTHER" onPress={sendAnother} />
              <OutlineButton
                label="CONTACT DEV"
                onPress={() => setContactOpen(true)}
              />
            </Reveal>
          </View>
        ) : (
          <View key={`form-${round}`} style={{ gap: 24 }}>
            <Reveal exit={exit} delay={140}>
              <Text style={[type.body, { color: t.textSecondary }]}>
                Spotted a place that’s missing or out of date, or something
                broken in the app? Let us know.
              </Text>
            </Reveal>

            <Reveal exit={exit} delay={220}>
              <Label>What are you reporting?</Label>
              <View
                style={{
                  flexDirection: "row",
                  borderWidth: 1,
                  borderColor: t.border,
                  borderRadius: radius.md,
                  overflow: "hidden",
                }}
              >
                {TYPES.map((x) => {
                  const active = kind === x.value;
                  return (
                    <Pressable
                      key={x.value}
                      onPress={() => setKind(x.value)}
                      style={{
                        flex: 1,
                        paddingVertical: 14,
                        paddingHorizontal: 4,
                        alignItems: "center",
                        backgroundColor: active ? t.accent : "transparent",
                      }}
                    >
                      <Text
                        style={[
                          type.button,
                          {
                            fontSize: 10,
                            textAlign: "center",
                            color: active ? t.onAccent : t.textSecondary,
                          },
                        ]}
                      >
                        {x.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {about ? (
                <Text style={[type.body, { color: t.textSecondary, marginTop: 10 }]}>
                  {`About: ${about.name}`}
                </Text>
              ) : null}
            </Reveal>

            <Reveal exit={exit} delay={300}>
              <Label>Your name</Label>
              <Field
                value={name}
                onChangeText={setName}
                placeholder="Optional"
                maxLength={80} // the backend's limit (shared/inquiries.ts)
                autoCapitalize="words"
                returnKeyType="next"
              />
            </Reveal>

            <Reveal exit={exit} delay={380}>
              <Label>Details</Label>
              <Field
                value={message}
                onChangeText={(v) => {
                  setMessage(v);
                  if (missing) setMissing(false);
                }}
                // the place is already named above, so just ask what changed
                placeholder={about ? "What changed? (hours, prices, closed days, photos…)" : current.hint}
                maxLength={2000} // the backend's limit (shared/inquiries.ts)
                multiline
                textAlignVertical="top"
                style={{
                  minHeight: 170,
                  ...(missing ? { borderColor: t.accent } : null),
                }}
              />
              {missing && (
                <Text
                  style={[
                    type.bodySmall,
                    { color: t.accentOnSurface, marginTop: 8 },
                  ]}
                >
                  Please add a few details before sending.
                </Text>
              )}
              {status === "error" && (
                <Text
                  style={[
                    type.bodySmall,
                    { color: t.accentOnSurface, marginTop: 8 },
                  ]}
                >
                  Couldn’t send your report. Check your connection and try
                  again.
                </Text>
              )}
              {status === "too_many" && (
                <Text
                  style={[
                    type.bodySmall,
                    { color: t.accentOnSurface, marginTop: 8 },
                  ]}
                >
                  You've sent a few reports already. Please try again in a little while.
                </Text>
              )}
            </Reveal>

            <Reveal exit={exit} delay={460} style={{ gap: 12 }}>
              <PrimaryButton
                label={status === "sending" ? "SENDING…" : "SEND REPORT"}
                onPress={submit}
              />
              <OutlineButton
                label="CONTACT DEV"
                onPress={() => setContactOpen(true)}
              />
            </Reveal>
          </View>
        )}
      </ScrollView>

      <ContactModal
        visible={contactOpen}
        onClose={() => setContactOpen(false)}
        subject={`E-Laag: ${current.label}`}
        body={message.trim()}
      />
    </KeyboardAvoidingView>
  );
}
