import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

// Photos are shrunk before upload: 1600 px on the long side is plenty for a phone screen,
// and keeps each photo around 300 KB, far inside the free storage.
const LONG_SIDE = 1600;
const QUALITY = 0.8;

// Makes a smaller JPEG copy of a photo on this phone and returns the copy's address.
// Photos already small enough keep their size but are still saved as JPEG.
export async function shrinkPhoto(uri: string): Promise<string> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  let image = original;
  if (Math.max(original.width, original.height) > LONG_SIDE) {
    const size = original.width >= original.height ? { width: LONG_SIDE } : { height: LONG_SIDE };
    image = await ImageManipulator.manipulate(uri).resize(size).renderAsync();
  }
  const saved = await image.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG });
  return saved.uri;
}

const isOnline = (uri: string) => uri.startsWith("https://");

// Swaps every photo still on the phone for its uploaded address, keeping the order.
// `done` remembers what already uploaded (phone address → online address), so after a failure
// a second try only sends the photos that didn't make it.
export async function uploadAll(
  images: string[],
  upload: (uri: string) => Promise<string>,
  done: Map<string, string>,
  onProgress: (n: number, total: number) => void,
): Promise<string[]> {
  const todo = images.filter((u) => !isOnline(u) && !done.has(u));
  let n = 0;
  for (const uri of todo) {
    onProgress(++n, todo.length);
    done.set(uri, await upload(uri));
  }
  return images.map((u) => (isOnline(u) ? u : (done.get(u) as string)));
}
