import { Asset } from "expo-asset";

// The offline Region 8 map (OpenStreetMap data via Protomaps), copied from E-Laag's assets at
// install time. MapLibre reads it from local storage.
let urlPromise: Promise<string> | null = null;

export function getOfflineTilesUrl(): Promise<string> {
  urlPromise ??= (async () => {
    const asset = Asset.fromModule(require("../../assets/map/region8.pmtiles"));
    await asset.downloadAsync();
    if (!asset.localUri) throw new Error("Offline map file could not be loaded");
    return `pmtiles://${asset.localUri}`;
  })();
  urlPromise.catch(() => {
    urlPromise = null; // let the next try start fresh
  });
  return urlPromise;
}
