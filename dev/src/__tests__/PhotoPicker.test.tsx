import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { PhotoPicker } from "../components/PhotoPicker";
import * as photos from "../photos";
import { keepPhoto } from "../photos";
import { ThemeProvider } from "../theme";

let latest: string[] = [];
function Harness({ start }: { start: string[] }) {
  const [images, setImages] = useState(start);
  latest = images;
  return <PhotoPicker images={images} onChange={setImages} />;
}
const show = (start: string[] = []) => render(<ThemeProvider><Harness start={start} /></ThemeProvider>);
const picker = jest.mocked(ImagePicker);

describe("photos", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    picker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true } as never);
    picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true } as never);
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null } as never);
    picker.launchCameraAsync.mockResolvedValue({ canceled: true, assets: null } as never);
  });

  it("keepPhoto copies a picked photo into the app's own photos folder", async () => {
    const uri = await keepPhoto("content://gallery/1");
    expect(uri).toMatch(/^file:\/\/\/docs\/photos\/.+\.jpg$/);
  });

  it("a gallery pick adds the kept photo", async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: "content://gallery/1" }] } as never);
    await show();
    await fireEvent.press(screen.getByTestId("photo-add-gallery"));
    await waitFor(() => expect(latest).toHaveLength(1));
    expect(latest[0]).toMatch(/^file:\/\/\/docs\/photos\//);
  });

  it("a camera shot adds the kept photo", async () => {
    picker.launchCameraAsync.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///cache/cam.jpg" }] } as never);
    await show();
    await fireEvent.press(screen.getByTestId("photo-add-camera"));
    await waitFor(() => expect(latest).toHaveLength(1));
  });

  it("cancelling or saying no to permission adds nothing and shows no error", async () => {
    await show(["file:///a.jpg"]);
    await fireEvent.press(screen.getByTestId("photo-add-gallery"));
    picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false } as never);
    await fireEvent.press(screen.getByTestId("photo-add-camera"));
    expect(latest).toEqual(["file:///a.jpg"]);
    expect(picker.launchCameraAsync).not.toHaveBeenCalled();
    expect(screen.queryByText(/couldn't/i)).toBeNull();
  });

  it("a photo can be made the cover or removed", async () => {
    await show(["file:///a.jpg", "file:///b.jpg", "file:///c.jpg"]);
    expect(screen.getByText("COVER")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("photo-cover-2"));
    expect(latest).toEqual(["file:///c.jpg", "file:///a.jpg", "file:///b.jpg"]);
    await fireEvent.press(screen.getByTestId("photo-remove-1"));
    expect(latest).toEqual(["file:///c.jpg", "file:///b.jpg"]);
  });

  it("a photo that can't be copied says so", async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: "content://gallery/1" }] } as never);
    const spy = jest.spyOn(photos, "keepPhoto").mockRejectedValue(new Error("disk full"));
    await show();
    await fireEvent.press(screen.getByTestId("photo-add-gallery"));
    expect(await screen.findByText("Couldn't add that photo.")).toBeTruthy();
    expect(latest).toEqual([]);
    spy.mockRestore();
  });

  it("a second tap while a photo is being added opens nothing more", async () => {
    let finish!: (v: unknown) => void;
    picker.launchImageLibraryAsync.mockReturnValue(new Promise((r) => (finish = r)) as never);
    await show();
    await fireEvent.press(screen.getByTestId("photo-add-gallery"));
    await fireEvent.press(screen.getByTestId("photo-add-gallery"));
    await fireEvent.press(screen.getByTestId("photo-add-camera"));
    expect(picker.launchImageLibraryAsync).toHaveBeenCalledTimes(1);
    expect(picker.launchCameraAsync).not.toHaveBeenCalled();
    await act(async () => finish({ canceled: true, assets: null }));
  });

  it("removing a photo while another is being added isn't undone", async () => {
    let finish!: (v: string) => void;
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: "content://gallery/9" }] } as never);
    const spy = jest.spyOn(photos, "keepPhoto").mockReturnValue(new Promise((r) => (finish = r)));
    await show(["file:///a.jpg", "file:///b.jpg"]);
    await fireEvent.press(screen.getByTestId("photo-add-gallery"));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    await fireEvent.press(screen.getByTestId("photo-remove-0"));
    await act(async () => finish("file:///docs/photos/new.jpg"));
    await waitFor(() => expect(latest).toEqual(["file:///b.jpg", "file:///docs/photos/new.jpg"]));
    spy.mockRestore();
  });
});
