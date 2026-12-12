# Other facilities (small change)

## Why

The amenity icon grid now covers all 24 Dev amenities, including cottages, function hall, rooms,
pool and restaurant. The free-text Facilities list predates that and repeats the same things, so
a place page can say "Cottages" twice.

## Approaches

1. **Keep both; Facilities becomes "Other facilities"** for what the icons can't say. (Chosen by the owner.)
2. Remove Facilities completely: tidiest, but anything outside the 24 icons has nowhere to go.
3. Remove the icons: slower to scan, and no longer matches what Dev picks.

## Design

- **Data:** the `facilities` field stays as it is (no backend, shared or migration change).
- **E-Laag place page:**
  - the section is called "Other facilities";
  - it's hidden when the list is empty.
- **Dev editor:**
  - the section is called "Other facilities";
  - a hint under the label reads "Only what the amenity icons don't cover.";
  - the placeholder becomes "Basketball court".
- **Sample data** (E-Laag mock and the Dev seed): facilities change to things with no icon:
  - Basketball court
  - Boat rental
  - Fishing area
  - Viewing deck
  - Picnic tables
  - Souvenir shop
- **Live places:** not touched. The owner can clear repeated entries in Dev.

## Goals and anti-goals

- **Goal:** no duplication on the place page.
- **Anti-goal:** losing anything the owner already typed.
