// Opening hours as clock times. Places keep hours as text ("8:00 AM – 5:00 PM") so every app
// can show them as-is; the Dev app's clock picker writes that text with these helpers.

export type Clock = { h: number; m: number }; // 24-hour clock

export function clockText({ h, m }: Clock): string {
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// Closing can be earlier than opening: that just means the place stays open past midnight.
export const hoursText = (open: Clock, close: Clock) => `${clockText(open)} – ${clockText(close)}`;

const CLOCK = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i;

function parseClock(s: string): Clock | null {
  const m = CLOCK.exec(s.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  const pm = m[3].toUpperCase() === "PM";
  return { h: (hour % 12) + (pm ? 12 : 0), m: minute };
}

// Reads "8:00 AM – 5:00 PM" (an en dash, or a plain hyphen) back into clock times.
export function parseHoursText(s: string): { open: Clock; close: Clock } | null {
  const parts = s.split(/\s[–-]\s/);
  if (parts.length !== 2) return null;
  const open = parseClock(parts[0]);
  const close = parseClock(parts[1]);
  return open && close ? { open, close } : null;
}
