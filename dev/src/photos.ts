import { Directory, File, Paths } from "expo-file-system";

// Copies a picked photo into the app's own "photos" folder and returns its new address, so the
// photo stays even if it's later deleted from the gallery. (Uploading photos for everyone comes
// with the backend; until then they live on this phone.)
export async function keepPhoto(uri: string): Promise<string> {
  const dir = new Directory(Paths.document, "photos");
  dir.create({ intermediates: true, idempotent: true });
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const target = new File(dir, name);
  await new File(uri).copy(target);
  return target.uri;
}
