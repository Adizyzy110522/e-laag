import type { Inquiry } from "../api";

// Sample inquiries so the Inquiries screen can be tried before the backend collects real ones
// (from E-Laag's Report screen and, later, the Overseer app).
export const sampleInquiries: Inquiry[] = [
  {
    id: "inq-1",
    source: "main",
    kind: "place_update",
    placeId: "matalom-1",
    name: "Ana",
    message: "The entrance fee is now ₱60, not ₱50.",
    sentAt: "2026-12-11T09:30:00.000Z",
    done: false,
  },
  {
    id: "inq-2",
    source: "overseer",
    kind: "establishment_update",
    placeId: "bato-1",
    name: "Bato Bay Resort (owner)",
    message: "We're closed Dec 24–25 for the holidays and open again on the 26th.",
    sentAt: "2026-12-12T01:15:00.000Z",
    done: false,
  },
  {
    id: "inq-3",
    source: "main",
    kind: "new_place",
    name: "Jun",
    message: "There's a new coffee shop near the Hilongos plaza called Kape Uno.",
    sentAt: "2026-12-10T14:05:00.000Z",
    done: false,
  },
  {
    id: "inq-4",
    source: "main",
    kind: "app_bug",
    name: "Mia",
    message: "The map took a while to show my location.",
    sentAt: "2026-12-08T07:45:00.000Z",
    done: true,
  },
  {
    id: "inq-5",
    source: "overseer",
    kind: "establishment_update",
    name: "Hilongos Grill (owner)",
    message: "We added videoke and Wi-Fi this month.",
    sentAt: "2026-12-09T11:20:00.000Z",
    done: false,
  },
];
