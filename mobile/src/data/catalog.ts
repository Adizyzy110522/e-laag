import type { ComponentProps } from "react";
import type { MaterialCommunityIcons } from "@expo/vector-icons";
import { AMENITY_ICONS, AMENITY_KEYS, AMENITY_LABELS, type AmenityKey } from "../../../shared/places";

export type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];
export type { AmenityKey };

// Every amenity the owner can tick in E-laag: Dev, with the same label and icon Dev shows.
// The list itself lives in shared/places.ts so the two apps can never disagree.
export const amenityCatalog = Object.fromEntries(
  AMENITY_KEYS.map((k) => [k, { label: AMENITY_LABELS[k], icon: AMENITY_ICONS[k] as IconName }]),
) as Record<AmenityKey, { label: string; icon: IconName }>;

// Keeps only the amenities this version of the app knows how to show. A newer backend could
// send one we've never heard of; skipping it beats showing a broken tile.
export const knownAmenities = (keys: string[]): AmenityKey[] =>
  keys.filter((k): k is AmenityKey => k in amenityCatalog);

// Nature icon for nature spots, building icon for everything else
export const typeIcon = (category: string): IconName =>
  category === "Nature Spot" ? "leaf" : "office-building-outline";
