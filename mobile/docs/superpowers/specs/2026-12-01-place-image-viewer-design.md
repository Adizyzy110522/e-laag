# Place image viewer — design

**Size:** small change. **Status:** approved by the owner, 2026-12-01 ("without zoom for now, go ahead").

## Why

On a Place's Images tab the photos are a static bento grid. People want to look at a photo properly:
tap it, see it big, and flip through the rest, like a phone's gallery app.

## What (owner's words, made concrete)

- Tapping any photo in the Images tab opens a **full-screen viewer** at that photo.
- **Swipe left / right** moves between all of that place's photos, one per page.
- A **back button in the top left** closes the viewer. Android's back gesture closes it too.
- A **strip of small thumbnails** of every photo sits at the bottom; the current one is outlined, the
  strip keeps it in view, and tapping a thumbnail jumps to that photo.
- A small **"3 / 7" counter** in the top right (shown in the agreed sketch).

## Approaches considered

- **Without zoom (picked):** built-in horizontal paging lists for the photos and the strip; no new
  packages. Simple and solid.
- **With pinch / double-tap zoom:** needs a gesture library on Android and careful coordination with
  swiping; noticeably bigger. Deferred by the owner.

## How

- New `src/components/ImageViewer.tsx`: `ImageViewer({ images, index, onClose })`; open when `index`
  is a number, closed when `null`.
  - React Native `Modal` (transparent, `statusBarTranslucent`, `animationType="none"`), like
    `PlaceMapModal`. Fades in with built-in `Animated` (`useNativeDriver: true`, `motion.ease`,
    `motion.fast`).
  - Photos: horizontal `FlatList`, `pagingEnabled`, page = window width, `initialScrollIndex` +
    `getItemLayout`; `expo-image` with `contentFit="contain"`. The current page comes from
    `onMomentumScrollEnd` (offset / width, rounded, clamped).
  - Thumbnails: horizontal `FlatList` below the photo; outline on the current one uses `t.accent`;
    tapping calls `scrollToIndex` on the photo list and updates the current index; the strip scrolls
    to keep the current thumbnail visible.
  - Viewer background is always near-black (`palette.carbon`) with light controls, in both themes —
    the usual gallery look, so photos read the same either way. Controls: the round back button style
    already used on the Place header, `accessibilityLabel="Close gallery"`; safe-area insets respected.
- Place screen (`app/place/[id].tsx`): each bento photo becomes pressable (`testID`
  `place-photo-<index>`, `accessibilityLabel` "Open photo N of M") and opens the viewer at its index.

## Non-goals

- No zoom, no share/save, no captions, no swipe-down-to-close.
- The auto-playing header photo is not tappable.

## Left to the builder

- Exact sizes (thumbnail ~56 px, spacing from `spacing.*`), fade timing within `motion.fast`.
- Tests in `src/` (never `app/`): viewer open/closed, counter, swipe updates counter, thumbnail jump,
  close button and Android back call `onClose`; Place screen tap opens the viewer at the tapped photo.
