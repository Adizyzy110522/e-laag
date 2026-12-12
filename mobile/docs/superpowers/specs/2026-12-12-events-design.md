# Events as a first-class type — design

## Intent

Today an event (a fiesta, a bazaar, a night market) is a line on Home's events card. Tapping it
jumps to a town or place page, and the event itself has nowhere to live. The owner wants events to
stand beside Areas and Places:

- each event has its own page in E-Laag;
- the owner creates and edits events in E-laag: Dev, as they already do for places;
- the content reaches every user the same offline-first way places do.

A visitor in Leyte should be able to open "Bato Town Fiesta" and see:

- what it is;
- which days it runs;
- what's on today, at what time, and where;
- which places take part, so they can go there;
- who sponsors it.

## Goals

- **An Event page in E-Laag**, opened from the Home events card.
- **Sections, each shown only when it has content.** An empty section is never drawn.
- **Events are data the owner controls.** They live on the backend, the owner edits them in Dev, and
  E-Laag reads them offline-first.
- **Zero cost.** Same Worker, D1 database and R2 bucket, all on the free plan.

## Non-goals (for now)

- A "Coming up" list or an events tab. Home's card shows today's events; *(owner, after the
  walkthrough)* when nothing is on today it shows events starting in the next 30 days instead,
  labelled "Coming up · Jan 5" with their dates.
- *(owner, after the walkthrough)* An area's page lists that town's events above its places, in
  two sections, "Events" and "Places". It shows events on now and coming up (no 30-day limit),
  hides ended ones, and the search filters both. A town with no events looks as before.
- Sponsor logos (names only for now).
- Adding events to the phone's calendar.
- Sharing an event.
- Recurring events. A yearly fiesta is entered again each year.

## Anti-goals

- **Hard-coding event content in E-Laag.** That breaks the project rule that content Dev will own is
  never built in.
- **A broken page when content is missing,** or when a partner place has been deleted.
- **An event that looks current after it ended.**
- **Changing Home's tuned choreography.** The events card only gets a new destination.

## Approaches considered

1. **E-Laag page only, on built-in sample events.** Quickest, but the content stays hard-coded, which
   is against the project rule. Rejected.
2. **The full path: backend, Dev editor and E-Laag (chosen by the owner).** Events follow the exact
   path places already use: a D1 table, owner-only write routes, a Dev editor, and E-Laag's
   offline-first provider. It ships in three stages.
3. **Events stored inside places,** as a list on each place. Rejected: town-wide events (a fiesta) have
   no single place, and one event can involve several places.

## The event

`shared/events.ts` holds the type and rules, used by the backend, Dev and E-Laag (as
`shared/places.ts` is today).

```
Event {
  id: string                // made like place ids: "<areaId>-<slug>-<4 chars>"
  areaId: string            // one of the AREAS in shared/places.ts
  title: string             // required, max 80
  images: string[]          // slideshow photos; the first is also the Home card photo
  start: string             // "YYYY-MM-DD", required
  end: string               // "YYYY-MM-DD", required, >= start (both days count)
  details: string           // "Event Details" text; "" = section hidden; max 2000
  activities: Activity[]    // "Activities & Time"
  partnerPlaceIds: string[] // "Partnerships": ids of Places
  sponsors: string[]        // "Sponsors": names, max 80 each
}

Activity {
  title: string             // required, max 80
  date: string              // "YYYY-MM-DD", within start..end
  time: string              // "HH:MM" 24-hour start, required
  endTime?: string          // "HH:MM", optional; earlier than `time` means the next morning
  venue: string             // where within the event, e.g. "Plaza stage"; may be ""
  image?: string            // optional photo for its card
  featured?: boolean        // the big card for its day
}
```

### Validation (`validateEvent`)

`validateEvent` works like `validatePlace`. It trims text and turns missing lists into `[]`. It
returns errors keyed by field path, e.g. `activities.2.time`.

It rejects:
- an `end` before `start`;
- an activity dated outside the event;
- an `endTime` equal to `time`;
- more than one featured activity on the same day;
- a duplicate partner id;
- more than 12 images, 50 activities, 30 partner places or 30 sponsors.

An `endTime` earlier than `time` means the activity runs past midnight (a night market from 18:00 to
02:00). It's shown as "6:00 PM – 2:00 AM". *(Claude's call.)*

The caps keep the one-download-for-everything payload small on weak signal. Places have no caps
today; these are new and apply to events only. *(Claude's call.)*

It does not check that partner places exist. Places can be deleted at any time, so E-Laag skips
missing ones when it draws the page.

## Backend (`backend/`)

- **Migration `0004_events.sql`:** a table `events(id TEXT PRIMARY KEY, area_id TEXT NOT NULL,
  data TEXT NOT NULL, updated_at INTEGER NOT NULL)`.
- **Routes:**
  - `GET /v1/events` (public): `{version, events}`, for Dev's lists.
  - `GET /v1/content` (public): `{version, places, events}`, read in one D1 batch so both lists
    always belong to the same version. E-Laag uses only this. *(Claude's call.)*
  - `POST /v1/events`, `PUT /v1/events/:id`, `DELETE /v1/events/:id` (owner only, same session
    check as places).
- **Writes bump the version.** They use the same `meta.version` counter as places, so E-Laag's
  existing version check notices event changes too.
- **Photo clean-up:** after an edit or delete, R2 photos the event no longer uses are deleted (its
  images and activity images), using the existing `ownPhotoKeys` / `forgetPhotos`.
- Photo upload is the existing `POST /v1/photos`.

## E-laag: Dev (`dev/`)

- **Home** gets an "Events" card next to Municipalities, Add Place and Inquiries.
- **The Events list:**
  - Grouped into "On now", "Coming up" and "Ended", sorted by start date.
  - Each row shows the title, town and dates.
  - An "Add event" button.
- **The event editor,** in the same style and parts as the place editor:
  - **Photos:** the existing photo picker; upload on save, as places do.
  - **Title** and **town** (area chips).
  - **Start and end date:** date fields with a picker.
  - **Details:** a multi-line text field.
  - **Activities:** a list of rows, each with:
    - a title;
    - a day picked from chips for each event day;
    - a start and optional end time (the clock pieces the hours editor uses);
    - a venue;
    - an optional photo;
    - a "Main activity" toggle.
  - **Partner places:** a searchable picker over the places list, defaulting to the event's town,
    with others reachable by search. Picked places show as removable chips.
  - **Sponsors:** a list editor, like Other facilities.
  - **Shortened dates:** if the owner moves the start or end so some activities fall outside the
    event, those activity rows show an error ("This day is no longer part of the event."), and
    Save is blocked until each is moved or removed. Nothing is dropped silently. *(Claude's call.)*
  - **Caps:** "Add" buttons are disabled at the caps.
  - **Save** and **Delete event**, the delete asking first and naming the event.
- **Local mode** (no backend) works off sample events in the Dev seed, like places.

## E-Laag (`mobile/`)

### Data

- **Events join the provider.** The provider that holds places (`src/data/places.tsx`) also holds
  events. *(Claude's calls below.)*
  - **One saved copy:** places and events are saved together as one copy, under the new key
    `elaag-content`, as `{version, places, events}`.
  - **All or nothing:** when the version goes up, the provider fetches `GET /v1/content`. Only a
    complete, valid reply is saved; any failure keeps the old copy whole.
  - **Upgrading phones:** a phone still holding only the old `elaag-places` copy treats it as
    version 0 for the check. Its first check on the new app then downloads events too, instead of
    waiting for the owner's next edit.
- **Built-in snapshot:** `npm run snapshot` also writes `src/data/bundled-events.json`.
- **Every event is checked with `validateEvent`.** Invalid events are dropped one by one, like
  places.
- **The sample events in `src/data/mock.ts`** become test fixtures only, like the sample places.
- **Home's card** reads today's events from the provider (or, with none on, the next 30 days'), and tapping one opens `/event/<id>`.
  - It shows the event's first image.
  - An event with no images shows a theme tile with a calendar icon. *(Claude's call.)* Only the
    image source and the tap target change; the card's motion doesn't.

### The Event page (`app/event/[id].tsx`)

```
┌───────────────────────────┐
│ ←                         │  photo slideshow, fading into the page
│                           │  (same treatment as the Place page)
│     Bato Town Fiesta      │  title in the middle
│   BATO · DEC 8 – DEC 21   │  label: town · dates  (or "ENDED")
├───────────────────────────┤
│ EVENT DETAILS             │  text
│ SCHEDULE                  │  calendar: event days highlighted,
│   S  M  T  W  T  F  S     │  today ringed, selected day filled
│         8  9 10 11 12     │
│  13 14 15 16 17 18 19 ... │
│ ACTIVITIES · DEC 12       │  for the selected day:
│ ┌───────────────────────┐ │  big card = featured activity
│ │ Street dancing        │ │  (or the earliest one)
│ │ 3:00 PM · Plaza  NOW  │ │
│ └───────────────────────┘ │
│ [card][card][card] →      │  the rest, scrolling sideways
│ PARTNERSHIPS              │  grid of place cards → place page
│ SPONSORS                  │  names
└───────────────────────────┘
```

- **Slideshow:** the event's images. With no images, a plain theme-coloured header; the page must
  not look broken.
- **Details:** hidden when empty.
- **Schedule:**
  - One month grid per month the event spans. The event days are highlighted and today is ringed.
  - Tapping an event day selects it.
  - The starting selection is today if the event is on; otherwise the first day, or the last day
    once it has ended.
- **Activities:**
  - Shows the selected day's activities, sorted by time.
  - The big card is the day's featured activity, or the earliest if none is featured. The rest
    scroll sideways in small cards.
  - Each card shows the title, the time (with the end time if set), the venue and its photo (or a
    theme tile).
  - A "NOW" tag appears when the current time is between `time` and `endTime`, or within an hour
    after `time` when there is no `endTime`.
    - It only appears on today's activities, plus last night's past-midnight ones while they
      run.
    - It re-checks every minute while the page is open. *(Claude's call.)*
  - A day with no activities shows "Nothing scheduled this day." The section only disappears when
    the event has no activities at all.
- **Partnerships:**
  - A grid of the existing place `Card`s, each opening that place.
  - Partner ids no longer among the places are skipped. When none are left, the section is hidden.
- **Sponsors:** hidden when empty.
- **An ended event** shows "This event has ended" under the title. The page stays readable.
- **A deleted or unknown event id** shows "This event is no longer on E-Laag." with BACK, like
  places.
- **Conventions:**
  - colours come from `useTheme()`, type from `type.*`, labels are uppercase and tracked;
  - motion uses built-in `Animated` with the native driver;
  - the page plays an exit animation before it navigates.
- **Photos** use `PlacePhoto` (disk-cached, with a fallback tile). Settings "DOWNLOAD FOR OFFLINE"
  also saves event and activity photos.

## Stages

1. **Shared + backend:** `shared/events.ts` with its tests, the migration and the routes with their
   tests. A deploy and a remote migration need the owner's OK.
2. **Dev:** the Events list and editor, live against the backend.
3. **E-Laag:** the provider and snapshot, the Event page, Home's card opening it, and offline
   photos.

Each stage is tested and reviewed, then committed when the owner asks.

## Constraints

- Free plan only. No new paid service, and no new native module unless it's free and has an Expo
  config plugin. None is expected.
- `mobile/` and `dev/` never import each other; both may import `shared/`.
- No secrets in either app. Owner writes use the existing session.
- Dates are the phone's own calendar date (as `eventsToday` does today). Times are local Leyte
  times with no time zone handling.

## Left to the builder

- Exact sizes, spacing and animation timing, matched to the Place page.
- Calendar cell styling.
- Copy for empty and error states not given above.
- Component boundaries and file split.
