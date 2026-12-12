// Inquiries: messages to the owner from E-Laag's Report screen ("main") or, later, from an
// establishment through the Overseer app. E-Laag, Dev and the backend all check them with the
// same rules, so a report the phone accepts is one the backend accepts too.

export const INQUIRY_SOURCES = ["main", "overseer"] as const;
export const INQUIRY_KINDS = ["new_place", "place_update", "app_bug", "establishment_update"] as const;
export type InquirySource = (typeof INQUIRY_SOURCES)[number];
export type InquiryKind = (typeof INQUIRY_KINDS)[number];

export const INQUIRY_NAME_MAX = 80;
export const INQUIRY_MESSAGE_MAX = 2000;
const PLACE_ID_MAX = 100;

export type InquiryInput = {
  source: InquirySource;
  kind: InquiryKind;
  name: string; // who sent it; may be empty
  message: string;
  placeId?: string; // set when the report is about one place
};

export type InquiryCheck = { ok: true; inquiry: InquiryInput } | { ok: false; errors: Record<string, string> };

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);

// Checks an inquiry from anywhere (it may be anything at all) and returns a tidy copy:
// name and message trimmed, an empty placeId dropped.
export function validateInquiry(input: unknown): InquiryCheck {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: { body: "Expected an inquiry." } };
  }
  const raw = input as Record<string, unknown>;
  const errors: Record<string, string> = {};

  if (!isOneOf(INQUIRY_SOURCES, raw.source)) errors.source = "Unknown source.";
  if (!isOneOf(INQUIRY_KINDS, raw.kind)) errors.kind = "Unknown kind.";

  const name = typeof raw.name === "string" ? raw.name.trim() : null;
  if (name === null) errors.name = "Name must be text.";
  else if (name.length > INQUIRY_NAME_MAX) errors.name = `Keep the name under ${INQUIRY_NAME_MAX} characters.`;

  const message = typeof raw.message === "string" ? raw.message.trim() : "";
  if (message === "") errors.message = "Please write a message.";
  else if (message.length > INQUIRY_MESSAGE_MAX) errors.message = `Keep the message under ${INQUIRY_MESSAGE_MAX} characters.`;

  let placeId: string | undefined;
  if (raw.placeId !== undefined && raw.placeId !== null && raw.placeId !== "") {
    if (typeof raw.placeId !== "string" || raw.placeId.length > PLACE_ID_MAX) errors.placeId = "That place id isn't valid.";
    else placeId = raw.placeId;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const inquiry: InquiryInput = {
    source: raw.source as InquirySource,
    kind: raw.kind as InquiryKind,
    name: name as string,
    message,
  };
  if (placeId !== undefined) inquiry.placeId = placeId;
  return { ok: true, inquiry };
}
