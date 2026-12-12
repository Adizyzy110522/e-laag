import { ReactNode, useEffect } from "react";
import { router, useSegments } from "expo-router";
import { useSession } from "./session";

// Keeps every screen behind sign-in: whenever there's no session (at launch, or after an
// expired token), it sends the owner to the sign-in screen.
export function AuthGate({ children }: { children: ReactNode }) {
  const { ready, token } = useSession();
  const segments = useSegments();
  const onSignIn = segments[0] === "sign-in";

  useEffect(() => {
    if (ready && !token && !onSignIn) router.replace("/sign-in");
  }, [ready, token, onSignIn]);

  // Nothing to show until we know whether there's a saved sign-in.
  if (!ready) return null;
  return <>{children}</>;
}
