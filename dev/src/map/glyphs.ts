import { Asset } from "expo-asset";
import { Directory, File, Paths } from "expo-file-system";

// The font for map labels (Noto Sans Medium, SIL OFL). MapLibre reads fonts from a URL
// pattern, so the bundled file is copied once to <documents>/glyphs/<font>/0-255.pbf.
export const LABEL_FONT = "NotoSansMedium";

let urlPromise: Promise<string> | null = null;

export function getGlyphsUrl(): Promise<string> {
  urlPromise ??= (async () => {
    const root = new Directory(Paths.document, "glyphs");
    const dir = new Directory(root, LABEL_FONT);
    const target = new File(dir, "0-255.pbf");
    if (!target.exists) {
      const asset = Asset.fromModule(require("../../assets/map/glyphs/NotoSansMedium-0-255.pbf"));
      await asset.downloadAsync();
      if (!asset.localUri) throw new Error("Label font could not be loaded");
      dir.create({ intermediates: true, idempotent: true });
      await new File(asset.localUri).copy(target);
    }
    return `${root.uri.replace(/\/?$/, "/")}{fontstack}/{range}.pbf`;
  })();
  urlPromise.catch(() => {
    urlPromise = null;
  });
  return urlPromise;
}
