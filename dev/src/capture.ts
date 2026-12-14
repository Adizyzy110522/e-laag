import type { ComponentRef, RefObject } from "react";
import { View } from "react-native";
import { captureRef } from "react-native-view-shot";

// The thing a View ref points at.
export type ViewHandle = ComponentRef<typeof View>;

export type Point = { x: number; y: number };

// A picture of a view, saved as a temporary PNG. Gives up after a second, so a phone that can't
// take one never leaves the day/night switch waiting.
export function capture(ref: RefObject<ViewHandle | null>, timeoutMs = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("capture timed out")), timeoutMs);
    captureRef(ref as RefObject<ViewHandle>, { format: "png", result: "tmpfile" }).then(
      (uri) => {
        clearTimeout(timer);
        resolve(uri);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export type Rect = { x: number; y: number; width: number; height: number };

// Where a view sits on screen, or nothing if it can't be measured. Waits at most 100 ms, because a
// phone that never answers must not leave the switch dead.
export function measureRect(ref: RefObject<ViewHandle | null>, timeoutMs = 100): Promise<Rect | undefined> {
  return new Promise((resolve) => {
    const v = ref.current;
    if (!v) return resolve(undefined);
    const timer = setTimeout(() => resolve(undefined), timeoutMs);
    v.measureInWindow((x: number, y: number, width: number, height: number) => {
      clearTimeout(timer);
      resolve(width > 0 && height > 0 ? { x, y, width, height } : undefined);
    });
  });
}

// The middle of a box.
export const centreOf = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

// Where a view's middle is on screen, or nothing if it can't be measured.
export async function measureCentre(ref: RefObject<ViewHandle | null>, timeoutMs = 100): Promise<Point | undefined> {
  const r = await measureRect(ref, timeoutMs);
  return r ? centreOf(r) : undefined;
}
