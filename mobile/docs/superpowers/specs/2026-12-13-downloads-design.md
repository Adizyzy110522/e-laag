# Downloads and the update icon — design

Date: 2026-12-13. Status: ready for the owner's review. The builder check is done and the owner
answered its one open question ("Not now").

## Why

- Users shouldn't have to remember to tap **Download for Offline**.
- When the owner changes something in E-Laag Dev (places, events, badges, photos), it should reach phones
  without the user hunting for a button.
- Users decide how much data E-Laag uses, and on which network.

## What the owner decided

- **Settings → Downloads** section with:
  - an **Automatic Downloads** switch;
  - a network choice: **Wi-Fi only / Mobile data only / Both**;
  - the existing **Download for Offline** button.
- **An update icon beside Report to Dev** on Home:
  - **Automatic Downloads on:** while something is downloading, an animated "downloading" icon shows.
    Tapping it opens a small speech-bubble tooltip with the progress in %.
  - **Automatic Downloads off:** when an update exists, a red download icon pops in and shakes, then
    keeps glowing between red and white (Cazmire colours).
- **With Automatic Downloads off, everything is held back until the user taps the icon.** That covers
  the text (places, events, badges) as well as photos. Today the text updates silently, so this
  changes that behaviour.
- **Automatic Downloads on, but the phone is on a network the user ruled out** (option a): the red
  "update available" icon shows. Tapping it asks **"Use mobile data?"** before downloading.

## Goals

- One source of truth for "is there an update / is it downloading / how far along", read by both
  Home's icon and Settings.
- The only thing E-Laag fetches without asking is the backend's version number (a few bytes).
  Everything else follows the user's switch and network rule.
- Automatic downloads save new and changed photos as well as the text, so the app keeps working
  offline without anyone tapping anything.

## Non-goals

- Downloading while the app is closed (background tasks). It needs extra Android permissions, uses
  battery, and Android limits it. Downloads run only while E-Laag is open.
- Deleting old photos of removed places from the cache.
- Any backend or Dev app change. The existing `/v1/version` and `/v1/content` endpoints are enough.
- Notifications outside the app.

## Anti-goals (would count as failure even if it works)

- Downloads (automatic or from the icon) using mobile data the user didn't allow, apart from the
  version check.
  - **Scope** (my call): the network rule governs the Updates layer only. Photos the user opens while
    browsing, and the online satellite map, still load as they do today. This is a downloads setting,
    not a data saver.
- Breaking or crowding Home's tuned launch choreography or the top row.
- An icon that nags when there's nothing to do. It shows only when there's an update or a download.

## Approaches considered

1. **One Updates layer over the existing places data** *(chosen)*. A new provider owns the settings,
   the network rule, the version check, downloading and progress. `PlacesProvider` stops refreshing
   on its own and offers "check version" and "download and apply" for the Updates layer to call.
2. **Download the text quietly and apply it on tap.** It's only a few KB, but it would still spend
   mobile data without asking, against "hold everything back". Rejected.
3. **Keep the silent text refresh and gate only photos.** New places would still appear by
   themselves with Automatic Downloads off. Rejected.
4. **Background downloads while the app is closed.** Rejected; see Non-goals.

## Design

### Settings, saved on the phone

- Saved in `expo-sqlite/kv-store`, like the theme choice (`themeStorage.ts`), under one key such as
  `elaag-downloads`: `{ auto: boolean, network: "wifi" | "mobile" | "both" }`.
- **Defaults** (my call): Automatic Downloads **on**, network **Wi-Fi only**. Most people get updates
  without spending mobile data.
- A broken or missing saved value falls back to the defaults.

### Network

- Read with `expo-network` (already a dependency; no new package). Its network type tells Wi-Fi from
  cellular.
- Other network types (ethernet, VPN, unknown but connected) count as Wi-Fi (my call). They're rare on
  phones and almost never metered.
- With no connection, nothing is checked and the icon is hidden (my call). It comes back when the
  phone is online again.

### When E-Laag checks

- Same moments as today: when the app opens, and when it returns to the front if the last check was
  at least 5 minutes ago (`RECHECK_MS`).
- A check asks `/v1/version` only, on any network.
- **An update exists** when the backend's version is newer than the phone's content version. The
  bundled snapshot counts as version 0 when its files disagree, so a fresh install with Automatic
  Downloads off shows the red icon straight away. That's expected.
- **Missing photos:** with Automatic Downloads on and an allowed network, a check also saves any
  photos not yet on the phone, even when the version hasn't changed. This is how a fresh install fills
  its offline photos without a tap. Missing photos alone never trigger the red icon; that's what
  Download for Offline is for.
- **Photo-only runs stay quiet on Home** (my call). When there's no new version and E-Laag is only
  filling in missing photos, the Home icon doesn't appear; only Settings' status line shows it. The
  icon is for owner updates.
- **Photos that fail** are remembered for the rest of the session (in memory) and not retried
  automatically until the next app start. That stops a broken URL from causing a download run on every
  return to the app (my call). Download for Offline always retries them.
- A finished download with some failed photos still ends with the check mark. Settings' status line
  reports the failures, as today.

### What a download does

1. Fetches `/v1/content`, cleans it as today, saves it and shows it. This is today's refresh body.
2. Saves photos: every place and event photo (activity photos included) and the shown badges' logos,
   as `saveAllPhotos` collects them today, but **skipping ones already saved** on the phone.
   - How to tell what's saved is left to the builder. Check `expo-image`'s cache for the URL
     (`Image.getCachePathAsync`, per the SDK 58 docs) or keep a saved-URL list in the kv-store. A
     cache check is safer because the OS can clear the cache.
3. **Progress** = items finished ÷ items to do, with the content as the first item. The percentage
   only goes up.
4. Only one download runs at a time; a second request joins the running one.
5. **Failures:** a photo that fails is skipped and counted, as today.
   - If the content fetch fails, or the connection drops, the download stops quietly. The icon goes
     back to what the state says: red if an update is still waiting and automatic downloads aren't
     allowed right now, hidden otherwise. With auto on, the next check tries again.
6. **The network changes mid-download** to one that's not allowed (for example, Wi-Fi drops with
   "Wi-Fi only"): stop before the next photo. Treat it like case (a): red icon, and a tap asks about
   mobile data.

### What happens in each case

| Automatic Downloads | Network allowed? | Update waiting | Result |
|---|---|---|---|
| on | yes | yes, or photos missing | downloads by itself; animated icon while it runs |
| on | no | yes | red icon; tap → "Use mobile data?" → download |
| on | no | photos missing only | nothing (no icon) |
| off | — | yes | red icon; tap downloads. The mobile-data prompt shows only if the user's network rule doesn't allow the current network |
| any | — | no | no icon |

- With Automatic Downloads off, the network choice still decides when the "Use mobile data?" prompt
  shows (my call). Settings keeps the choice visible either way, and it remains editable.
- **Prompt text:** "Use mobile data?" / "This update downloads over mobile data." Buttons: **Not
  now** and **Download**.
  - It uses React Native's `Alert`, the system dialog (my call, simplest). A branded sheet can come
    later.
  - **"Not now"** (owner's choice): the icon stays red, but calm: no shake, no glow. It shakes and
    glows again when a newer version appears, or the next time the app starts. This "dismissed" flag
    lives in memory only and is part of the state the icon reads.
  - It only ever mentions mobile data. On Wi-Fi with "Mobile data only" chosen, a tap just downloads
    (Wi-Fi costs nothing).

### Settings screen layout

```
← Settings

APPEARANCE
[ System | Light | Dark ]

DOWNLOADS
Automatic downloads                 (●  )   ← switch
Download using
[ Wi-Fi only | Mobile data | Both ]          ← same segmented look as the theme switch
Download the latest places and photos to use the app without internet.
[ DOWNLOAD FOR OFFLINE ]
Saving photos 42/120…                         ← status line, as today
```

- **The switch** is a new small brand component, built with native-driver `Animated` and theme
  tokens: Carmine when on.
  - Labels are uppercase and tracked where they are labels. The row text uses the `type.body`
    preset.
- **Download for Offline** is a manual download: the content plus every photo not yet saved.
  - Pressing the button counts as consent. If the current network isn't allowed by the rule, it shows
    the same "Use mobile data?" prompt (my call).
  - It goes through the same Updates layer, so Home's icon shows its progress too.
- The status line reads from the same progress source.

### The Home icon

- Sits **immediately left of Report to Dev** in the top-right row (`icons-wrap`).
  - **Room** (my call): today's three badges leave plenty of space. How the badge row copes with many
    municipalities belongs to the upcoming municipalities design, which must leave room for three
    right-hand icons.
  - The tooltip floats above everything else (it isn't part of the layout), so it never moves the
    greeting or the search bar.
- Like Report to Dev, it's hidden in results mode (the search state).
- It isn't part of the launch "jump into place" count. It has its own entrance when it appears, so the
  tuned launch sequence is untouched.
  - If it's visible at launch, it pops in just after the settings icon lands.
- **Downloading (auto on, or after a tap):**
  - The icon is a download arrow with a gentle repeating drop: the arrow moves down a few pixels and
    fades back.
  - All motion uses native-driver `Animated` with `motion.ease`.
  - **Tapping it** opens a speech-bubble tooltip under the icon, pointing up at it: **"DOWNLOADING
    UPDATES · 42%"**. The % updates live.
  - The bubble closes on a second tap, a tap anywhere else, or 4 seconds after the last change (my
    call).
- **Update available (red):**
  - Pops in (scale from 0 with a slight overshoot), then shakes: a few quick left-right nudges.
  - Then it glows on a slow loop, alternating between a red arrow on the background and a white arrow
    on a filled red circle.
    - My call. A plain white arrow would vanish on Parchment in light mode, so "white" sits on a red
      disc.
    - Colours can't animate on the native driver, so the two looks are stacked and cross-faded with
      opacity.
  - Tapping it starts the download, or shows the mobile-data prompt first. The icon then switches to
    the downloading animation.
- **Finished:** the icon briefly shows a check mark (about 1.5 s), then fades out (my call).
- **Accessibility:** labels "Downloading updates, 42 percent" and "Update available, tap to
  download".

### Code shape (left mostly to the builder)

- `PlacesProvider` (`src/data/places.tsx`):
  - remove its own open/foreground refresh;
  - expose `checkVersion(): Promise<number | null>` and the existing "fetch, save, apply" step as
    `applyUpdate(): Promise<Content>`;
  - keep injected fetchers for tests.
- New `UpdatesProvider` + `useUpdates()` (for example `src/data/updates.tsx`):
  - owns the settings, network reads (injected for tests), the check timing, the download job and the
    state;
  - state: `{ phase: "idle" | "available" | "downloading" | "done", progress: number,
    networkAllowed: boolean, dismissedVersion: number | null }`, plus `download(): void` (handles the prompt) and the settings setters;
  - keep the decision logic as small pure functions (should this check download? what does the icon
    show?) so the table above is unit-tested directly.
- `saveAllPhotos` gains an "already saved?" check (injected).
- `app/index.tsx` adds the icon; `app/settings.tsx` gains the section.
- `dev/` is untouched; `mobile/` doesn't import from it.

## Constraints

- Zero cost: no new paid services; `expo-network` is already installed.
- Colours from `useTheme()`; `type.*` presets and `fonts.*`; labels uppercase and tracked.
- Motion: built-in `Animated` with `useNativeDriver: true`, `motion.ease`; no Reanimated.
- Home's choreography stays as tuned; the new icon must not shift or delay the existing launch steps.
- Tests stay out of `mobile/app/`. Animation timing in Jest uses `test/fakeTiming.ts`.
- Read the Expo SDK 58 docs for `expo-network` and `expo-image` before writing code.

## Left to the builder

- How "already saved" is detected (cache check vs. saved list).
- Exact icon glyph choice (Feather/MaterialIcons), sizes and animation timings within the brand's
  motion rules.
- The bubble's exact styling, within theme tokens.
