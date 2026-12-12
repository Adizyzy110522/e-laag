# Home top row pop-in: design

Approved by the owner on 2026-12-13 ("option 1, go ahead and build it").

**Why:** the owner wants the town badges and icons at the top of Home to make an entrance at
launch, each one jumping up into place on its own.

**What:**
- On app launch, the step where the badges and icons fade in together (`ctl`, 450 ms) becomes a pop.
- Items go left to right: each badge, then support, then settings.
- Each item starts transparent, a little below its spot, then rises, overshoots slightly and settles.
- The items start one after another (staggered).

**Approach (chosen):** keep the single `ctl` value as the driver and lengthen it to cover the stagger.
- Each item reads its own window of `ctl` through an interpolation, using a few points to make the
  overshoot.
- This stays native-driver friendly and needs no new animation loop.
- **Rejected:** a separate animation per item, which is more to coordinate with the tuned sequence.
- **Rejected:** a spring, which is harder to time and test.

**Choices made by Claude** (the owner can tune them):
- Rise 14 px, overshoot 3 px.
- 420 ms per item, 90 ms between starts.
- The stagger shrinks when there are many towns, so the whole pop stays under about 1 s.
- It plays only at launch. Coming back to Home keeps the plain fade.

**Cost:**
- The carousel and banner wait for the intro to finish, so they arrive about 0.3 s later.

**Unchanged:**
- The order of the rest of the choreography.
- The badges stepping aside while searching.
