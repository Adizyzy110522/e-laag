import { saveAllPhotos } from "../offline";
import { places as samples, type Place } from "../mock";

const place = (id: string, images: string[]): Place => ({ ...samples[0], id, images });

it("saves every photo once, in order, reporting progress", async () => {
  const seen: string[] = [];
  const progress: [number, number][] = [];
  const result = await saveAllPhotos(
    [place("a", ["1", "2"]), place("b", ["2", "3"])],
    async (url) => {
      seen.push(url);
      return true;
    },
    (done, total) => progress.push([done, total]),
  );
  expect(seen).toEqual(["1", "2", "3"]);
  expect(progress).toEqual([[1, 3], [2, 3], [3, 3]]);
  expect(result).toEqual({ saved: 3, failed: 0 });
});

it("counts a photo that fails and keeps going", async () => {
  const result = await saveAllPhotos(
    [place("a", ["ok", "bad", "boom", "ok2"])],
    async (url) => {
      if (url === "boom") throw new Error("offline");
      return url !== "bad";
    },
    () => {},
  );
  expect(result).toEqual({ saved: 2, failed: 2 });
});
