import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, AppState } from "react-native";
import { usePlaces } from "./places";
import { saveAllPhotos } from "./offline";
import { townPhotos } from "./towns";
import { loadDownloadSettings, saveDownloadSettings } from "./downloadSettings";
import {
  allowed,
  iconFor,
  needsMobilePrompt,
  networkKind,
  planCheck,
  type DownloadSettings,
  type IconState,
  type NetworkKind,
  type NetworkRule,
} from "./updatesLogic";
import type { Content } from "../services/places";
import { useContentVersion, usePresenceNote } from "./presence";

// Coming back to the app re-checks the backend only if the last check is at least this old.
const RECHECK_MS = 5 * 60_000;
// How long the check mark shows after an update finishes.
const DONE_MS = 1500;

type UpdatesValue = {
  settings: DownloadSettings;
  setAuto(v: boolean): void;
  setNetwork(r: NetworkRule): void;
  /** What Home's update icon shows. */
  icon: IconState;
  /** How far the running update is, 0 to 1. It only ever goes up. */
  progress: number;
  /** The line under Settings' Download for Offline button. */
  status: string;
  /** True while anything is downloading. */
  busy: boolean;
  /** The red icon was tapped: download, asking about mobile data first when needed. */
  tapIcon(): Promise<void>;
  /** Download for Offline: the newest content and every photo not yet saved. */
  downloadAll(): Promise<void>;
};

// What screens see without the provider (mostly in tests): nothing to show, nothing to do.
const still: UpdatesValue = {
  settings: { auto: true, network: "wifi" },
  setAuto: () => {},
  setNetwork: () => {},
  icon: "hidden",
  progress: 0,
  status: "",
  busy: false,
  tapIcon: async () => {},
  downloadAll: async () => {},
};
const UpdatesContext = createContext<UpdatesValue>(still);

// The real phone bits, loaded lazily inside a try so tests and odd platforms never touch native code.
const realGetNetwork = async (): Promise<NetworkKind> => {
  try {
    return networkKind(await require("expo-network").getNetworkStateAsync());
  } catch {
    return "none";
  }
};
const realWatchNetwork = (cb: (k: NetworkKind) => void): (() => void) => {
  try {
    const sub = require("expo-network").addNetworkStateListener((s: { type?: string; isConnected?: boolean }) =>
      cb(networkKind(s)),
    );
    return () => sub.remove();
  } catch {
    return () => {};
  }
};
const realConfirmMobile = () =>
  new Promise<boolean>((resolve) =>
    Alert.alert(
      "Use mobile data?",
      "This update downloads over mobile data.",
      [
        { text: "Not now", style: "cancel", onPress: () => resolve(false) },
        { text: "Download", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
const realPrefetch = (url: string): Promise<boolean> => require("expo-image").Image.prefetch(url, "disk");
// A photo counts as saved when expo-image has it in its disk cache (the cache key is the URL).
const realIsSaved = async (url: string): Promise<boolean> =>
  (await require("expo-image").Image.getCachePathAsync(url)) !== null;


type JobKind = "update" | "photos";
type JobOptions = {
  /** Started by the user (the icon or the button), not by a check. */
  byUser: boolean;
  /** The user said yes to using mobile data. */
  mobileOk: boolean;
  /** Download for Offline: report in Settings and retry photos that failed earlier. */
  manual: boolean;
};

// Downloads a check starts by itself.
const AUTO = { byUser: false, mobileOk: false, manual: false } as const;

// Owns Automatic Downloads: the saved choices, the network, when to check, the download itself
// and its progress. Home's icon and Settings both read from here, so they always agree.
// Must sit inside PlacesProvider.
export function UpdatesProvider({
  children,
  getNetwork = realGetNetwork,
  watchNetwork = realWatchNetwork,
  confirmMobile = realConfirmMobile,
  prefetch = realPrefetch,
  isSaved = realIsSaved,
  settingsStore = { load: loadDownloadSettings, save: saveDownloadSettings },
  now = Date.now,
}: {
  children: ReactNode;
  getNetwork?: () => Promise<NetworkKind>;
  watchNetwork?: (cb: (k: NetworkKind) => void) => () => void;
  confirmMobile?: () => Promise<boolean>;
  prefetch?: (url: string) => Promise<boolean>;
  isSaved?: (url: string) => Promise<boolean>;
  settingsStore?: { load(): DownloadSettings; save(s: DownloadSettings): void };
  now?: () => number;
}) {
  const places = usePlaces();
  const noteDevOnline = usePresenceNote();
  const placesRef = useRef(places);
  placesRef.current = places;

  const [settings, setSettings] = useState<DownloadSettings>(() => settingsStore.load());
  const settingsRef = useRef(settings);
  const [kind, setKind] = useState<NetworkKind>("none");
  const kindRef = useRef(kind);
  const [serverVersion, setServerVersion] = useState<number | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<number | null>(null);
  // An update whose photos were cut short (the network changed): still counts as waiting.
  const [unfinished, setUnfinished] = useState(false);
  const [job, setJob] = useState<JobKind | null>(null);
  const jobRef = useRef<Promise<void> | null>(null);
  const jobKind = useRef<JobKind | null>(null);
  const [progress, setProgress] = useState(0);
  const progressRef = useRef(0);
  const [justFinished, setJustFinished] = useState(false);
  const [status, setStatus] = useState("");
  const failedThisSession = useRef(new Set<string>());
  const lastCheck = useRef<number | null>(null);
  const checking = useRef(false); // a check is under way; another one would just repeat it
  const manualPending = useRef(false); // Download for Offline is waiting or running
  // Read inside callbacks and effects without making them re-run.
  const unfinishedRef = useRef(unfinished);
  unfinishedRef.current = unfinished;
  const serverVersionRef = useRef(serverVersion);
  serverVersionRef.current = serverVersion;
  const doneTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const updateSettings = useCallback(
    (s: DownloadSettings) => {
      settingsRef.current = s;
      setSettings(s);
      settingsStore.save(s);
    },
    [settingsStore],
  );

  const noteKind = useCallback((k: NetworkKind) => {
    kindRef.current = k;
    setKind(k);
  }, []);

  const bump = (p: number) => {
    if (p <= progressRef.current) return;
    progressRef.current = p;
    setProgress(p);
  };

  // Runs one download. Only one runs at a time; asking again while one runs just waits for it.
  // An update asked for while a quiet photo top-up runs follows straight after it, so it's
  // never lost in the top-up.
  const runJob = useCallback(
    (what: JobKind, o: JobOptions): Promise<void> => {
      if (jobRef.current) {
        if (what === "update" && jobKind.current === "photos") return jobRef.current.then(() => runJob(what, o));
        return jobRef.current;
      }
      jobKind.current = what;
      progressRef.current = 0;
      setProgress(0);
      setJob(what);
      clearTimeout(doneTimer.current);
      setJustFinished(false);
      // May we keep downloading on the network the phone is on right now?
      const keepGoing = () => {
        const k = kindRef.current;
        if (k === "none") return false;
        if (o.mobileOk) return true;
        if (o.byUser) return !needsMobilePrompt(settingsRef.current.network, k);
        return allowed(settingsRef.current.network, k);
      };
      const run = (async () => {
        let finished = false;
        try {
          let content: Content = placesRef.current;
          if (what === "update") {
            if (o.manual) setStatus("Checking for updates…");
            const r = await placesRef.current.applyUpdate();
            if (!r.ok) {
              if (o.manual) setStatus("Couldn't check for updates. Try again with a connection.");
              return;
            }
            content = r.content;
          }
          if (o.manual) failedThisSession.current.clear();
          const result = await saveAllPhotos(
            content.places,
            prefetch,
            (done, t) => {
              bump(what === "update" ? (1 + done) / (1 + t) : done / t);
              setStatus(`Saving photos ${done}/${t}…`);
            },
            content.events,
            townPhotos(content.towns),
            {
              isSaved,
              skip: failedThisSession.current,
              keepGoing,
              onStart: (t) => {
                if (what === "update") bump(1 / (1 + t));
                setStatus(`Saving photos 0/${t}…`);
              },
            },
          );
          result.failedUrls.forEach((url) => failedThisSession.current.add(url));
          if (result.stopped) {
            if (what === "update") setUnfinished(true);
            if (o.manual) setStatus("Download paused: this network isn't allowed in your Downloads settings.");
            return;
          }
          if (what === "update") setUnfinished(false);
          setStatus(
            result.failed === 0
              ? "Ready for offline"
              : `${result.failed} photo${result.failed === 1 ? "" : "s"} couldn't be saved. Try again with a better connection.`,
          );
          finished = what === "update";
        } finally {
          jobRef.current = null;
          jobKind.current = null;
          // Set together with the job ending, so the icon goes straight to the check mark.
          if (finished) {
            setJustFinished(true);
            doneTimer.current = setTimeout(() => setJustFinished(false), DONE_MS);
          }
          setJob(null);
        }
      })();
      jobRef.current = run;
      return run;
    },
    [prefetch, isSaved],
  );

  // Asks the backend for its version (a few bytes, on any network), then downloads only if the
  // user's settings allow it right now.
  // Only a check that reached the backend counts towards the 5-minute wait, so opening the app
  // offline doesn't hold back the first real check.
  const check = useCallback(
    async (force: boolean, checkInOnly = false) => {
      if (checking.current) return;
      if (!force && lastCheck.current !== null && now() - lastCheck.current < RECHECK_MS) return;
      checking.current = true;
      try {
        const k = await getNetwork();
        noteKind(k);
        if (k === "none") return;
        const checked = await placesRef.current.checkVersion();
        if (checked === null) return;
        // Dev's online switch comes back with every check that reaches the backend.
        noteDevOnline(checked.devOnline);
        const v = checked.version;
        lastCheck.current = now();
        serverVersionRef.current = v;
        setServerVersion(v);
        const plan = planCheck({
          auto: settingsRef.current.auto,
          allowed: allowed(settingsRef.current.network, k),
          updateWaiting: v > placesRef.current.version || unfinishedRef.current,
        });
        // A timed check-in only downloads a new version; the photo top-up waits for the next
        // open or return to the front, so it doesn't re-scan every photo every 5 minutes.
        if (plan === "photos" && checkInOnly) return;
        if (plan !== "wait") void runJob(plan === "download" ? "update" : "photos", AUTO);
      } finally {
        checking.current = false;
      }
    },
    [getNetwork, noteKind, now, runJob, noteDevOnline],
  );
  // Check once on open, then whenever the app comes back to the front, and every 5 minutes
  // while it stays on screen (that's what keeps someone counted as LIVE in Dev); follow the
  // network. The timed check skips the 5-minute wait: the timer already is the wait.
  useEffect(() => {
    void check(true);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void check(false);
    });
    const checkIn = setInterval(() => {
      if (AppState.currentState === "active") void check(true, true);
    }, RECHECK_MS);
    const stopWatching = watchNetwork(noteKind);
    return () => {
      clearInterval(checkIn);
      sub.remove();
      stopWatching();
      clearTimeout(doneTimer.current);
    };
  }, [check, watchNetwork, noteKind]);

  // The live line says the owner just saved something in Dev: check now rather than at the next
  // 5-minute check-in. A version that isn't newer (the line repeats it when it opens) is ignored.
  // The check follows the Downloads settings like any other.
  useContentVersion((v) => {
    if (v > placesRef.current.version) void check(true);
  });

  // When downloading becomes allowed (back on Wi-Fi, back online, or the user changed the
  // settings), start straight away instead of waiting for the next check. Never checked yet:
  // check now.
  useEffect(() => {
    if (kind === "none") return;
    if (serverVersionRef.current === null) {
      void check(true);
      return;
    }
    const plan = planCheck({
      auto: settings.auto,
      allowed: allowed(settings.network, kind),
      updateWaiting: serverVersionRef.current > placesRef.current.version || unfinishedRef.current,
    });
    if (plan !== "wait") void runJob(plan === "download" ? "update" : "photos", AUTO);
  }, [settings.auto, settings.network, kind, check, runJob]);

  const updateWaiting = (serverVersion !== null && serverVersion > places.version) || unfinished;
  const icon = iconFor({
    online: kind !== "none",
    auto: settings.auto,
    allowed: allowed(settings.network, kind),
    updateWaiting,
    serverVersion,
    dismissedVersion,
    job,
    justFinished,
  });

  // Asks about mobile data when the user's rule doesn't cover it; null means "Not now".
  const askFirst = useCallback(async (): Promise<{ mobileOk: boolean } | null> => {
    if (!needsMobilePrompt(settingsRef.current.network, kindRef.current)) return { mobileOk: false };
    return (await confirmMobile()) ? { mobileOk: true } : null;
  }, [confirmMobile]);

  const tapIcon = useCallback(async () => {
    if (icon !== "available" && icon !== "availableCalm") return;
    const ok = await askFirst();
    if (!ok) {
      setDismissedVersion(serverVersion);
      return;
    }
    await runJob("update", { byUser: true, mobileOk: ok.mobileOk, manual: false });
  }, [icon, askFirst, serverVersion, runJob]);

  const downloadAll = useCallback(async () => {
    // A second tap while this is waiting or running is ignored.
    if (manualPending.current) return;
    manualPending.current = true;
    try {
      // A download already running finishes first; then this one fills in whatever is left.
      if (jobRef.current) {
        setStatus("Finishing the current download…");
        await jobRef.current;
      }
      const ok = await askFirst();
      if (!ok) return;
      await runJob("update", { byUser: true, mobileOk: ok.mobileOk, manual: true });
    } finally {
      manualPending.current = false;
    }
  }, [askFirst, runJob]);

  const value = useMemo<UpdatesValue>(
    () => ({
      settings,
      setAuto: (auto) => updateSettings({ ...settingsRef.current, auto }),
      setNetwork: (network) => updateSettings({ ...settingsRef.current, network }),
      icon,
      progress,
      status,
      busy: job !== null,
      tapIcon,
      downloadAll,
    }),
    [settings, updateSettings, icon, progress, status, job, tapIcon, downloadAll],
  );
  return <UpdatesContext.Provider value={value}>{children}</UpdatesContext.Provider>;
}

export const useUpdates = () => useContext(UpdatesContext);
