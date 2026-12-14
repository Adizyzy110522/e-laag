# Instant content updates over the live line — design

Owner-approved 2026-12-14. Small change.

## Why

When the owner hides or unhides an event's banner (or changes any content) in Dev, E-Laag only
notices at its next check: on open, on return after 5 minutes away, or at the 5-minute check-in.
The owner wants changes like the banner to reach E-Laag straight away.

## Goals

- A content save in Dev reaches E-Laag within a second or two while E-Laag's Home or Report is on
  screen.
- No new service, no extra cost.

## Non-goals and anti-goals

- No push notifications while E-Laag is closed or in the background. It catches up when it comes
  back to the front, as it does today.
- Never ignore the user's Downloads settings. On a network the settings don't allow, the change
  shows as the red update icon, as today.
- No change to Dev.

## Approaches

- **The live line carries the content version (chosen).** The line already exists, costs nothing
  while quiet, and is open exactly when Home's banner is on show.
- **Check more often.** Not chosen: it spends requests and battery and still isn't instant.
- **Push notifications through Google (FCM).** Not chosen: it's a new service and setup, too much
  for this.

## Design

- **Backend:**
  - After every content write that bumps the version (places POST/PUT/DELETE, events
    POST/PUT/DELETE, towns PUT), it broadcasts `{"version": n}` on the live line.
  - A broadcast that fails is logged and never fails the save; phones catch up at their next
    check.
  - A line now opens with `{"online": b, "version": n}`, so a line that reconnects after a drop
    also learns of anything it missed.
  - Older E-Laag builds read only `online` and ignore the rest.
- **E-Laag:**
  - The line passes on a version when it hears one.
  - Presence hands it to the updates layer.
  - When the version is newer than the content E-Laag has, the updates layer runs a check right
    away (`check(true)`). That check follows the user's Downloads settings exactly as any other
    check does.
  - Versions that aren't newer are ignored, so the open message doesn't cause a check on every
    reconnect.

## Left to the builder

- How the version reaches the updates layer, given that PresenceProvider sits outside
  UpdatesProvider. Builder's call: a small listener registry in presence.
- Test shapes.
