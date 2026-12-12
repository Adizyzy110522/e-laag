import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { shrinkLogo, shrinkPhoto, uploadAll } from "../upload";

describe("uploadAll", () => {
  it("uploads only the photos still on the phone, in order, with progress", async () => {
    const upload = jest.fn(async (uri: string) => `https://api.test/v1/photos/${uri.slice(-6)}`);
    const progress: [number, number][] = [];
    const out = await uploadAll(["https://a", "file:///p1.jpg", "file:///p2.jpg"], upload, new Map(), (n, t) =>
      progress.push([n, t]),
    );
    expect(out).toEqual(["https://a", "https://api.test/v1/photos/p1.jpg", "https://api.test/v1/photos/p2.jpg"]);
    expect(upload).toHaveBeenCalledTimes(2);
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it("after a failure, trying again uploads only what didn't make it", async () => {
    const done = new Map<string, string>();
    const flaky = jest.fn(async (uri: string) => {
      if (uri.endsWith("p2.jpg")) throw new Error("offline");
      return "https://api.test/v1/photos/one";
    });
    await expect(uploadAll(["file:///p1.jpg", "file:///p2.jpg"], flaky, done, () => {})).rejects.toThrow("offline");

    const ok = jest.fn(async () => "https://api.test/v1/photos/two");
    const out = await uploadAll(["file:///p1.jpg", "file:///p2.jpg"], ok, done, () => {});
    expect(ok).toHaveBeenCalledTimes(1);
    expect(ok).toHaveBeenCalledWith("file:///p2.jpg");
    expect(out).toEqual(["https://api.test/v1/photos/one", "https://api.test/v1/photos/two"]);
  });

  it("does nothing when every photo is already online", async () => {
    const upload = jest.fn();
    expect(await uploadAll(["https://a"], upload, new Map(), () => {})).toEqual(["https://a"]);
    expect(upload).not.toHaveBeenCalled();
  });
});

describe("shrinkPhoto", () => {
  const manip = () => require("expo-image-manipulator").__last as { resize: jest.Mock; save: jest.Mock };

  it("shrinks a big landscape photo to 1600 wide and saves a JPEG at 0.8", async () => {
    require("expo-image-manipulator").__setSize(4000, 3000);
    const uri = await shrinkPhoto("file:///docs/photos/a.jpg");
    expect(ImageManipulator.manipulate).toHaveBeenCalledWith("file:///docs/photos/a.jpg");
    expect(manip().resize).toHaveBeenCalledWith({ width: 1600 });
    expect(manip().save).toHaveBeenCalledWith({ compress: 0.8, format: SaveFormat.JPEG });
    expect(uri).toMatch(/^file:\/\/\/cache\/.+\.jpg$/);
  });

  it("shrinks a tall photo by its height", async () => {
    require("expo-image-manipulator").__setSize(3000, 4000);
    await shrinkPhoto("file:///b.jpg");
    expect(manip().resize).toHaveBeenCalledWith({ height: 1600 });
  });

  it("leaves a small photo's size alone but still saves it as a JPEG", async () => {
    require("expo-image-manipulator").__setSize(1200, 900);
    await shrinkPhoto("file:///c.jpg");
    expect(manip().resize).not.toHaveBeenCalled();
    expect(manip().save).toHaveBeenCalledWith({ compress: 0.8, format: SaveFormat.JPEG });
  });
});

describe("shrinkLogo", () => {
  const manip = () => require("expo-image-manipulator").__last as { resize: jest.Mock; save: jest.Mock };

  it("makes a 512 px square PNG, kept in the app's photos folder", async () => {
    const uri = await shrinkLogo("file:///picked/logo.jpg");
    expect(ImageManipulator.manipulate).toHaveBeenCalledWith("file:///picked/logo.jpg");
    expect(manip().resize).toHaveBeenCalledWith({ width: 512, height: 512 });
    expect(manip().save).toHaveBeenCalledWith({ format: SaveFormat.PNG });
    expect(uri).toMatch(/^file:\/\/\/docs\/photos\/.+\.png$/);
  });
});
