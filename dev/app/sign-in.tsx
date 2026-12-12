import { useState } from "react";
import { KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { router } from "expo-router";
import { ApiError } from "../src/api";
import { Button, ErrorText, Field } from "../src/components/ui";
import { useSession } from "../src/session";
import { spacing, type, useTheme } from "../src/theme";

// Turns a failed sign-in into words the owner can act on.
function message(e: unknown): string {
  if (!(e instanceof ApiError)) return "Something went wrong. Try again.";
  switch (e.kind) {
    case "wrong_password":
      return "That password isn't right.";
    case "rate_limited":
      return `Too many tries. Try again in ${Math.max(1, Math.ceil((e.retryAfter ?? 900) / 60))} minutes.`;
    case "offline":
      return "No connection, try again.";
    default:
      return "Something went wrong. Try again.";
  }
}

export default function SignIn() {
  const t = useTheme();
  const { signIn, notice } = useSession();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy || !password) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(password);
      router.replace("/");
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, justifyContent: "center", padding: spacing.lg, backgroundColor: t.background }}
    >
      <Text style={[type.label, { color: t.textSecondary, marginBottom: spacing.sm }]}>E-laag: Dev</Text>
      <Text style={[type.pageTitle, { color: t.text, marginBottom: spacing.xl }]}>Sign in</Text>
      {notice ? (
        <View style={{ marginBottom: spacing.md }}>
          <ErrorText>{notice}</ErrorText>
        </View>
      ) : null}
      <Field
        testID="password"
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        onSubmitEditing={submit}
        returnKeyType="go"
      />
      {error ? (
        <View style={{ marginBottom: spacing.md }}>
          <ErrorText>{error}</ErrorText>
        </View>
      ) : null}
      <Button testID="sign-in" label={busy ? "Signing in…" : "Sign in"} onPress={() => void submit()} disabled={busy || !password} />
    </KeyboardAvoidingView>
  );
}
