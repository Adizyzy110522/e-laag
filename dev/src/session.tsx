import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { fetch as expoFetch } from "expo/fetch";
import { createApi, type Api } from "./api";
import { API_URL, DATA_MODE, type DataMode } from "./config";
import { createLocalApi } from "./localApi";

// The owner's sign-in, kept in the phone's secure storage for its 30 days.
const KEY = "elaag-dev-session";
const EXPIRED = "Your sign-in expired. Please sign in again.";

type Saved = { token: string; expiresAt: number };

type Session = {
  token: string | null;
  ready: boolean; // false until the saved sign-in has been read
  api: Api;
  signIn(password: string): Promise<void>;
  signOut(reason?: "expired"): Promise<void>;
  notice: string | null; // a message for the sign-in screen, e.g. after an expired token
};

const SessionContext = createContext<Session | null>(null);

// Reads the saved sign-in. Anything expired or unreadable is removed and counts as signed out.
async function loadSaved(): Promise<string | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<Saved>;
    if (typeof saved.token === "string" && typeof saved.expiresAt === "number" && saved.expiresAt > Date.now()) {
      return saved.token;
    }
  } catch {
    // fall through: treat as signed out
  }
  await SecureStore.deleteItemAsync(KEY).catch(() => {});
  return null;
}

// In local mode there's no server to check a password, so the owner is simply "signed in".
const LOCAL_TOKEN = "local";

export function SessionProvider({ children, mode = DATA_MODE }: { children: ReactNode; mode?: DataMode }) {
  const local = mode === "local";
  const [token, setToken] = useState<string | null>(local ? LOCAL_TOKEN : null);
  const [ready, setReady] = useState(local);
  const [notice, setNotice] = useState<string | null>(null);

  // The API reads the token through a ref, so it always sends the latest one.
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;
  const api = useMemo(
    () => (local ? createLocalApi() : createApi({ baseUrl: API_URL, fetch: expoFetch as unknown as typeof fetch, getToken: () => tokenRef.current })),
    [local],
  );

  useEffect(() => {
    if (local) return;
    let live = true;
    loadSaved().then((t) => {
      if (!live) return;
      setToken(t);
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [local]);

  const signIn = useCallback(
    async (password: string) => {
      const { token: t, expiresAt } = await api.signIn(password);
      await SecureStore.setItemAsync(KEY, JSON.stringify({ token: t, expiresAt } satisfies Saved));
      setNotice(null);
      setToken(t);
    },
    [api],
  );

  const signOut = useCallback(async (reason?: "expired") => {
    await SecureStore.deleteItemAsync(KEY).catch(() => {});
    setNotice(reason === "expired" ? EXPIRED : null);
    setToken(null);
  }, []);

  const value = useMemo(
    () => ({ token, ready, api, signIn, signOut, notice }),
    [token, ready, api, signIn, signOut, notice],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession must be used inside SessionProvider");
  return s;
}
