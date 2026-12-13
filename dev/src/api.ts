// The only place E-laag: Dev talks to the backend. Every reply becomes either data or an
// ApiError with a `kind` the screens can turn into a friendly message.
import { File } from "expo-file-system";
import type { Place, PlaceInput } from "../../shared/places";
import type { Event, EventInput } from "../../shared/events";
import type { Town } from "../../shared/towns";
import type { Stats } from "../../shared/stats";

export type ApiErrorKind =
  | "offline" // no connection, or no answer in time
  | "unauthorized" // the sign-in token is missing, wrong or expired
  | "wrong_password"
  | "rate_limited" // too many wrong passwords; see retryAfter
  | "invalid" // the place didn't pass the checks; see fieldErrors
  | "not_found"
  | "server"; // anything else

// A message sent to the owner: from E-Laag's Report screen ("main") or from an establishment
// through the Overseer app.
export type Inquiry = {
  id: string;
  source: "main" | "overseer";
  kind: "new_place" | "place_update" | "app_bug" | "establishment_update";
  placeId?: string;
  name: string;
  message: string;
  sentAt: string; // ISO time
  done: boolean;
};

// What every screen gets from listPlaces. `changedAt` (place id → when it last changed, in ms)
// is only known in local mode for now.
export type PlaceList = { version: number; places: Place[]; changedAt?: Record<string, number> };

// What the Events screens get from listEvents.
export type EventList = { version: number; events: Event[] };

// Every town E-Laag covers, in order, hidden ones included, as the Municipalities screen gets it.
export type TownList = { version: number; towns: Town[] };

export class ApiError extends Error {
  constructor(
    public kind: ApiErrorKind,
    public fieldErrors?: Record<string, string>,
    public retryAfter?: number,
  ) {
    super(kind);
    this.name = "ApiError";
  }
}

type Options = {
  baseUrl: string;
  fetch?: typeof fetch;
  getToken: () => string | null;
  timeoutMs?: number;
};

const UPLOAD_TIMEOUT_MS = 60_000;

export function createApi({ baseUrl, fetch: doFetch = fetch, getToken, timeoutMs = 15000 }: Options) {
  // Sends one request and returns the parsed JSON body, or throws an ApiError.
  // `image` sends raw photo bytes instead of a JSON body. `limitMs` overrides the usual timeout.
  async function call<T>(
    method: string,
    path: string,
    body?: unknown,
    auth = false,
    image?: { bytes: Uint8Array; type: string },
    limitMs = timeoutMs,
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (image) headers["Content-Type"] = image.type;
    else if (body !== undefined) headers["Content-Type"] = "application/json";
    if (auth) {
      const token = getToken();
      if (!token) throw new ApiError("unauthorized");
      headers.Authorization = `Bearer ${token}`;
    }

    // Give up after timeoutMs, so a weak signal can't leave a spinner running forever.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limitMs);
    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, {
        method,
        headers,
        // expo/fetch accepts raw bytes; React Native's fetch types just don't list them.
        body: (image?.bytes as unknown as BodyInit) ?? (body === undefined ? undefined : JSON.stringify(body)),
        signal: controller.signal,
      });
    } catch {
      throw new ApiError("offline");
    } finally {
      clearTimeout(timer);
    }

    let data: Record<string, unknown>;
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      throw new ApiError("server");
    }
    if (res.ok) return data as T;

    switch (res.status) {
      case 400:
        if (data.error === "invalid") throw new ApiError("invalid", data.errors as Record<string, string>);
        if (data.error === "not_jpeg" || data.error === "not_image") {
          throw new ApiError("invalid", { images: "That picture isn't a JPEG or PNG." });
        }
        throw new ApiError("server");
      case 409:
        // A save the backend refused because of other data, e.g. removing a town that has places.
        throw new ApiError("invalid", data.errors as Record<string, string>);
      case 413:
        throw new ApiError("invalid", { images: "That photo is too big to upload." });
      case 401:
        throw new ApiError(data.error === "wrong_password" ? "wrong_password" : "unauthorized");
      case 404:
        throw new ApiError("not_found");
      case 429:
        throw new ApiError("rate_limited", undefined, Number(data.retryAfter) || undefined);
      default:
        throw new ApiError("server");
    }
  }

  const placePath = (id: string) => `/v1/places/${encodeURIComponent(id)}`;

  // A photo still on this phone (not yet uploaded) would be a broken picture for every E-Laag
  // user. The editor uploads photos before saving, so this is only a safety net.
  // Events have photos in two places: the cover photos and each activity's own photo.
  const checkPhotos = (input: PlaceInput | EventInput) => {
    const images = (input as { images?: unknown }).images;
    const activities = (input as { activities?: unknown }).activities;
    const all: unknown[] = Array.isArray(images) ? [...images] : [];
    if (Array.isArray(activities)) {
      for (const a of activities) {
        const image = (a as { image?: unknown } | null)?.image;
        if (image !== undefined && image !== "") all.push(image);
      }
    }
    if (all.some((u) => typeof u !== "string" || !u.startsWith("https://"))) {
      throw new ApiError("invalid", { images: "Some photos haven't uploaded yet. Please try saving again." });
    }
  };
  const eventPath = (id: string) => `/v1/events/${encodeURIComponent(id)}`;

  return {
    signIn: (password: string) => call<{ token: string; expiresAt: number }>("POST", "/v1/session", { password }),
    listPlaces: () => call<PlaceList>("GET", "/v1/places"),
    createPlace: async (input: PlaceInput) => {
      checkPhotos(input);
      return (await call<{ place: Place }>("POST", "/v1/places", input, true)).place;
    },
    updatePlace: async (id: string, input: PlaceInput) => {
      checkPhotos(input);
      return (await call<{ place: Place }>("PUT", placePath(id), input, true)).place;
    },
    deletePlace: async (id: string) => {
      await call("DELETE", placePath(id), undefined, true);
    },
    listEvents: () => call<EventList>("GET", "/v1/events"),
    createEvent: async (input: EventInput) => {
      checkPhotos(input);
      return (await call<{ event: Event }>("POST", "/v1/events", input, true)).event;
    },
    updateEvent: async (id: string, input: EventInput) => {
      checkPhotos(input);
      return (await call<{ event: Event }>("PUT", eventPath(id), input, true)).event;
    },
    deleteEvent: async (id: string) => {
      await call("DELETE", eventPath(id), undefined, true);
    },
    listInquiries: async () => (await call<{ inquiries: Inquiry[] }>("GET", "/v1/inquiries", undefined, true)).inquiries,
    setInquiryDone: async (id: string, done: boolean) => {
      await call("PUT", `/v1/inquiries/${encodeURIComponent(id)}`, { done }, true);
    },
    // Deletes one inquiry for good. One that's already gone counts as deleted.
    deleteInquiry: async (id: string) => {
      try {
        await call("DELETE", `/v1/inquiries/${encodeURIComponent(id)}`, undefined, true);
      } catch (e) {
        if (!(e instanceof ApiError && e.kind === "not_found")) throw e;
      }
    },
    listTowns: () => call<TownList>("GET", "/v1/towns"),
    saveTowns: async (towns: Town[]) => {
      // Like place photos: a logo or cover still on this phone would be a broken picture for everyone.
      const onPhone = (u?: string) => u !== undefined && !u.startsWith("https://");
      if (towns.some((t) => onPhone(t.logo) || onPhone(t.cover))) {
        throw new ApiError("invalid", { towns: "A photo hasn't uploaded yet. Please try saving again." });
      }
      return call<TownList>("PUT", "/v1/towns", { towns }, true);
    },
    // Dev's Online/Offline switch. Read from the same tiny check E-Laag makes; an older backend
    // that doesn't know about it counts as offline.
    getPresence: async () => (await call<{ devOnline?: unknown }>("GET", "/v1/version")).devOnline === true,
    // Flips the switch for everyone. Owner only.
    setPresence: async (online: boolean) =>
      (await call<{ online: boolean }>("PUT", "/v1/presence", { online }, true)).online,
    // Live users, installs, downloads and how full storage and the database are. Owner only.
    getStats: () => call<Stats>("GET", "/v1/stats", undefined, true),
    // Uploads one photo file (already shrunk) and returns the address everyone can load it from.
    // Photos are JPEG; logos are PNG.
    uploadPhoto: async (uri: string) => {
      const bytes = await new File(uri).bytes();
      const type = uri.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
      // A whole photo on weak mobile data can take a while, so uploads get a minute.
      return (await call<{ url: string }>("POST", "/v1/photos", undefined, true, { bytes, type }, UPLOAD_TIMEOUT_MS)).url;
    },
  };
}

export type Api = ReturnType<typeof createApi>;
