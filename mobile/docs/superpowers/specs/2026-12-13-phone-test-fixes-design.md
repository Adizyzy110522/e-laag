# Phone-test fixes: banner blink, calmer slideshow, events in search, Dev editor overscroll

Owner approved on 2026-12-13 after testing both APKs on an Infinix X6525 (Android 13).

## Why

Testing on a real phone showed two blinks and a slideshow that was too quick to feel calm, and that
events can't be found from the search bar.

## What changes

### 1. Home events banner: no blink after it switches events
- **Cause (found in the code):** when the next event lands, the card that slid up is removed and the
  main card is re-filled with the new event. Its slideshow briefly shows the old slot's photo index
  (often blank, or the calendar tile) and the photo reloads, so the card flashes.
- **Fix:** the card that slides in *is* the card that stays. The banner keeps its slides in one
  layer, keyed by event, so React keeps the same view (and its loaded photo) across the handover;
  only its position changes. The slide layers stay tied to their animated values (the Android
  rule from the blank-card fix).
- During a drag, the slide below keeps the event's key, so a swipe up keeps it too. (With exactly
  two events, the slide above is the same event and gets its own key; a swipe down in that case may
  reload once. Accepted.)

### 2. Slideshow: one photo per visit (option A, owner's pick)
- Each time an event comes onto the banner it shows **one** photo for its full 7 s, with the slow
  zoom running across the whole 7 s.
- The next time that event comes round, it shows its next photo. It cycles through **all** of the
  event's photos, back to the cover after the last.
- **A lone event** (nothing to slide to): its photos crossfade every 7 s instead, looping.
- The banner preloads the photo each event will show on its next visit. It no longer preloads the
  first 3 of every event.
- The visit count lives in memory only, so it starts from the cover each time the app opens.
- `EVENTS.maxPhotos` and `bannerPhotoMs` go away.

### 3. Events in the search bar
- Events show in Home's live search list **between towns and places**.
- **Which events:** the ones on the All Events page, so any event that hasn't ended.
- **Matches:** the event's title, its town's name, and its activity titles.
- **Rows:**
  - The row shows the title, with "Happening today · Bato" or "Coming up · Jan 25 · Bato" under
    it, and an **EVENT** tag on the right (like the AREA tag).
  - *My call:* text only, like the existing place rows, rather than a photo. A photo row would be
    the only one in the list with an image.
- Tapping a row plays Home's exit and opens the event page.
- Events share the existing results limit with places (20 at most each).

### 4. Dev: Edit Place / Edit Event don't blink on overscroll
- **Likely cause:** Android 12+'s stretch overscroll scales the page, and the live map preview in
  the Location picker can't be scaled, so it blanks while the stretch plays.
- **Fix:** turn the stretch off (`overScrollMode="never"`) on the Dev editor screens that hold a map.
- Confirm on the emulator before and after.

## Non-goals
Downloads, the update icon and Dev-owned municipalities each get their own design next.

## Constraints
Native-driver `Animated` only, theme tokens, uppercase tracked labels. Home's choreography is
unchanged. Tests go under `src/__tests__` or a component's `__tests__`, never under `app/`.
