// The only place E-laag: Dev talks to the backend. Every reply becomes either data or an
// ApiError with a `kind` the screens can turn into a friendly message.
import type { Place, PlaceInput } from "../../shared/places";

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

export function createApi({ baseUrl, fetch: doFetch = fetch, getToken, timeoutMs = 15000 }: Options) {
  // Sends one request and returns the parsed JSON body, or throws an ApiError.
  async function call<T>(method: string, path: string, body?: unknown, auth = false): Promise<T> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (auth) {
      const token = getToken();
      if (!token) throw new ApiError("unauthorized");
      headers.Authorization = `Bearer ${token}`;
    }

    // Give up after timeoutMs, so a weak signal can't leave a spinner running forever.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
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
        throw new ApiError("server");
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

  // Photos picked in local mode are files on this phone. Sending those paths would give every
  // E-Laag user a broken picture, so they stop here until uploading exists.
  const checkPhotos = (input: PlaceInput) => {
    const images = (input as { images?: unknown }).images;
    if (Array.isArray(images) && images.some((u) => typeof u !== "string" || !u.startsWith("https://"))) {
      throw new ApiError("invalid", { images: "Photos on this phone need uploading first. That comes with the backend." });
    }
  };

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
    // The backend doesn't collect inquiries yet; that comes with the Cloudflare round.
    listInquiries: async (): Promise<Inquiry[]> => {
      throw new ApiError("server");
    },
    setInquiryDone: async (_id: string, _done: boolean): Promise<void> => {
      throw new ApiError("server");
    },
  };
}

export type Api = ReturnType<typeof createApi>;
