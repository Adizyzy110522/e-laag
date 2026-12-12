# Home redesign and municipal badges — short design

Approved by the owner on 2026-12-12. This replaces the old Home layout, so the "Home choreography"
notes in CLAUDE.md are updated with it.

## Why

The owner wants the search up top, the events banner as the centrepiece, and the carousel
nearer the bottom. They also want the towns E-Laag covers shown as badges (municipal logos),
which Dev will later be able to tweak.

## Layout (top to bottom)

- **Top row:** badges on the left; support and settings on the right (unchanged).
- **Greeting and search bar:** under the top row, with 44 of space between the top row and the
  greeting (the owner asked for the bar a bit lower than the first try, which had 20). They move
  as one block.
- **Events banner:** centred between the bar and the carousel. It was 200 tall (up from 160 after
  the owner saw it; the tidy-up below lets it grow to 240), 20 from each side, with corners of 6. On a short screen it's left out first.
- **Carousel:** just above the Show Areas handle (24 of space above the handle).
- **Tidy-up (the owner asked to close the gaps):**
  - One side margin of 20 for the badges, icons, search bar, banner, area cards and live list.
  - Small section labels: "What's on" above the banner (it moves and fades with the card) and
    "Places to see" above the carousel (it fades in and out with the carousel).
  - The banner grows into the room it has, up to 240 tall, with the same space above and below
    it (at least 32).
- **Show Areas handle:** unchanged.

## Motion

- **Intro:** as before. The greeting appears in the middle and glides up to its (now higher)
  spot. The bar's border grows, then its icon and text appear. Then the carousel and the banner
  enter together.
- **Banner:** it fades **down** into place as it enters, starting 12 above its spot. It fades
  **up** out of view as it leaves. It shares the carousel's cue: after the intro, after the area
  cards go, after search closes.
- **Typing:** as before. The greeting shrinks into the top row and the bar slides up beneath it
  (now a short hop). Then the carousel and banner leave, then the live list fades in.
- **Show Areas:** the greeting and bar stay put; they're already at the top, so they no longer
  lift. The carousel and banner leave together, then the area cards rise below the bar.
  Closing: the cards go, then the carousel and banner return.

## Badges

- One round badge per town, in the top-left corner, display only (no tap).
- With up to 4 badges, they sit in a row with gaps. From 5 on, they overlap like a stack, each
  ringed in the page background.
- A badge shows the town's logo when there is one, otherwise a placeholder: the town's initial
  in a Carmine circle. There are no logo files yet.
- The badges come from the area data (`Area.logo`, optional), not from a hard-coded list, so
  Dev's future **Badges** feature can supply the logos.
- They're hidden while searching, when the back arrow takes the top-left corner (like the
  support icon).
- For screen readers, the row reads as "Towns on E-Laag: Matalom, Bato, Hilongos".

## Not now

- Dev's Badges editor.
- Logo storage in the backend. The badge shape is ready for it.
