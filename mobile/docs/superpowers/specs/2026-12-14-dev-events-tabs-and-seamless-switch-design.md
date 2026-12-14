# Dev: Events tabs, and a seamless day/night switch

Owner-approved 2026-12-14. Two small changes to E-laag: Dev.

## 1. Events tabs

**Why:** the owner wants to look at one kind of event at a time, and still see everything at once.

- A pill tab row under "Add event": **ALL · COMING UP · ONGOING · ENDED**. Each tab shows its count
  under the label. The chosen tab sits on a Carmine thumb that slides between tabs (native driver,
  `motion.ease`).
- **All** is chosen when the page opens. It lists every event in three groups, in this order:
  Coming up, Ongoing, Ended. Each group starts with a divider: its label and a hairline rule.
  Empty groups are left out. ("On now" is renamed "Ongoing".)
- Each other tab lists only its group, with no divider. An empty tab says "No upcoming events.",
  "No ongoing events." or "No ended events.". With no events at all, All still says "No events yet."
- The list fades in when the tab changes.
- Grouping and sorting stay as they are (`groupEvents`: by start date; ongoing includes today).

## 2. Day/night switch, without the snap back

**Cause:** the knob starts sliding the moment it's tapped. The reveal then lays a picture of the whole
app over everything, switch included. That picture was taken just after the tap, so the knob seems to
jump back. Then the new picture grows in with the knob part-way, and when the pictures go, the live
knob shows at its end position (a second jump).

**Fix:** while a reveal is on screen, a live copy of the switch is drawn above both pictures, in
exactly the same place, driven by the same animated value as the real knob. So the knob slides once,
smoothly, and the pictures never show their frozen copies of it.

- The switch measures its own box (`measureRect`) and hands the theme a floating copy with the tap.
  The theme draws it above the reveal only while the reveal is up.
- The copy wears the old colours until the circle starts, then the new ones (the circle starts at the
  switch, so it's covered first).
- If no picture can be taken (the dip fallback), nothing changes: there's no overlay to sit above.
- A second reveal queued by a quick double tap uses the last tap's origin and copy too.

## Approaches considered

- **Live copy on top (chosen):** no change to how the pictures or circle look; the knob stays
  continuous.
- Hold the knob still until the reveal ends: simpler, but the switch feels late.
