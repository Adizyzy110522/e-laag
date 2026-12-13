# Dev is online — design

Approved by the owner on 2026-12-13.

## Why

People who use E-Laag should know whether a real person is around to read their report or question. When the owner is
online, a little "Dev is online!" nudge makes people more willing to get in touch. When the owner is offline, people
should still feel welcome to send something.

## What the owner sees (Dev)

- **Placement:** an Online/Offline switch on Home's top bar, next to the day/night switch. It matches the day/night
  switch, so the two read as a pair.
- **Look:** OFFLINE and ONLINE are written inside the pill, uppercase and tracked. A knob slides to the chosen side.
  - The track tints Carmine (the accent) for Offline and a muted sage green for Online.
  - The green is a new theme token, `online`: about #4F8A68 by day and #6FA585 at night.
  - While Online, a tiny dot on the knob breathes slowly (native-driver `Animated`).
- **Saving:** a flip saves to the backend straight away.
  - If saving fails, the switch slides back and "Couldn't save that." appears.
  - The switch shows the stored value when Home opens.
- **Fully manual:** Online stays on until the owner flips it off, even if the app or phone is left alone. Nothing
  turns it off automatically.

## What visitors see (E-Laag)

- **The dot on Home:**
  - While Dev is online, a 10 px `online`-green dot sits on the lower right of the Report-to-Dev (headset) icon.
  - A ring in the page background colour makes it look cut out, Messenger-style.
  - It pops in.
- **The balloon on Home:**
  - A small rounded speech balloon with a tail pointing at the icon says "Dev is online!", in sentence case because it
    is speech.
  - When it pops up:
    - once after Home's intro finishes;
    - again whenever the status changes to online while Home is on screen;
    - again when the dot is tapped.
  - It fades after about 3 seconds.
  - Home's tuned choreography is not changed; the balloon plays after it.
- **Dev offline:** Home shows no dot and no balloon.
- **The Report screen ("Contact Dev"):** a status line under the title.
  - **Online:** a green dot and "Dev is online!".
  - **Offline:** a Carmine dot and "Dev is offline, but you can still send your report and concerns!" This wraps to
    two lines on most phones, which is fine.
- **Unknown status:** if E-Laag has never learned the status (no internet yet), it shows no dot, no balloon and no
  status line. It never guesses.
- **Speed:** while Home or the Report screen is in view, E-Laag holds a live line open to the backend, so a flip
  in Dev shows within about a second. Elsewhere in the app no line is open, and the 5-minute check-in E-Laag
  already makes keeps the status roughly right as a safety net.

## How it's built

**Approaches considered**
- **Ride the existing check-in only:** no new requests, but up to 5 minutes behind. Too slow for the owner, who asked
  for about 1 second.
- **Poll every second:** about 3,600 requests per hour per phone. That would exhaust the free plan's 100,000 a day
  and take the whole backend down. Rejected.
- **Chosen: a live line (a WebSocket held by a Durable Object), opened only on Home and Report**, with the check-in
  as a safety net.
  - **Cost:** about 1 request per open, nothing while idle, and almost nothing per flip.
  - **Free plan:** Durable Objects are on the Workers Free plan (SQLite-backed). The limits are 100,000 requests and
    13,000 GB-s a day. Over a limit, Cloudflare refuses rather than bills.

**The live line, in detail**
- **Where it's open:** only while Home or the Report screen is in view and the app is in front. A short grace period
  (2 s) bridges Home → Report, so moving between them doesn't reopen it.
- **First message:** on opening, the line immediately sends the current status.
- **Keep-alive:** a "ping" every 30 s keeps phone networks from dropping the line. The Durable Object answers "pong"
  automatically, without waking up.
- **Reconnects:** after a drop, E-Laag waits 1, 2, 4, 8 … s, capped at 60 s. With no internet it waits for the network
  to return instead of retrying.
- **Saving a flip:** the owner's save writes the stored status first, then tells the line to send it to every open
  connection. If that send fails, the save still counts; the check-in catches up.

**Backend**
- **Storage:** the status lives in the existing `meta` key/value table under the key `dev_online` (`"1"` or `"0"`). A
  missing key means offline. No migration is needed.
- **`GET /v1/version`:** now also returns `devOnline: boolean`.
- **`PUT /v1/presence`:** takes `{ online: boolean }` and is owner-only (`denyUnlessOwner`). It returns
  `{ online }`, and a bad body gets a 400.
- **Content version:** setting presence does not bump the content version. Presence isn't content.

**Dev**
- **API:** `api.getPresence()` reads the status and `api.setPresence(online)` saves it, with the same pair in
  `localApi`.
- **Component:** a new `PresenceSwitch` beside `DayNightSwitch` on Home.

**Backend, live line**
- `GET /v1/presence/live` opens the line; it needs a WebSocket upgrade.
- The work is done by a SQLite-backed Durable Object, `PresenceLine`, using WebSocket hibernation.

**E-Laag**
- **Presence provider:** holds `devOnline` in memory, starting as unknown.
- **Inputs:** the version check-in and the live line both feed it.
- **Exposed through:** a hook, used by Home's icon and by the Report screen. The screens that show the status also ask
  for the line.

**Shared**
- **Theme:** the `online` colour token is added for both themes.

## Not in scope

- Auto-offline after inactivity (the owner said no).
- Showing when Dev was last seen.
- Push notifications.

## Shipping

Shipping needs a Worker deploy, which needs the owner's OK, plus new APKs for both apps.
