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

  it("double-tap makes a photo the cover", async () => {
    await show(["file:///a.jpg", "file:///b.jpg", "file:///c.jpg"]);
    expect(screen.getByText("COVER")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("photo-2"));
    await fireEvent.press(screen.getByTestId("photo-2"));
    expect(latest).toEqual(["file:///c.jpg", "file:///a.jpg", "file:///b.jpg"]);
  });

  it("one tap does nothing outside selection", async () => {
    await show(["file:///a.jpg", "file:///b.jpg"]);
    await fireEvent.press(screen.getByTestId("photo-1"));
    expect(latest).toEqual(["file:///a.jpg", "file:///b.jpg"]);
    expect(screen.queryByTestId("photos-bar")).toBeNull();
  });

  it("hold selects; the bar counts; a tap toggles more", async () => {
    await show(["file:///a.jpg", "file:///b.jpg", "file:///c.jpg"]);
    await fireEvent(screen.getByTestId("photo-1"), "longPress");
    expect(screen.getByTestId("photo-check-1")).toBeTruthy();
    expect(screen.getByTestId("photos-count")).toHaveTextContent("1 SELECTED");
    await fireEvent.press(screen.getByTestId("photo-2"));
    expect(screen.getByTestId("photos-count")).toHaveTextContent("2 SELECTED");
    await fireEvent.press(screen.getByTestId("photo-1"));
    expect(screen.getByTestId("photos-count")).toHaveTextContent("1 SELECTED");
    expect(screen.queryByTestId("photo-check-1")).toBeNull();
  });

  it("remove deletes the selected photos and clears the selection", async () => {
    await show(["file:///a.jpg", "file:///b.jpg", "file:///c.jpg"]);
    await fireEvent(screen.getByTestId("photo-0"), "longPress");
    await fireEvent.press(screen.getByTestId("photo-2"));
    await fireEvent.press(screen.getByTestId("photos-remove"));
    expect(latest).toEqual(["file:///b.jpg"]);
    expect(screen.queryByTestId("photos-bar")).toBeNull();
  });

  it("cancel clears the selection and removes nothing", async () => {
    await show(["file:///a.jpg", "file:///b.jpg"]);
    await fireEvent(screen.getByTestId("photo-0"), "longPress");
    await fireEvent.press(screen.getByTestId("photos-cancel"));
    expect(latest).toEqual(["file:///a.jpg", "file:///b.jpg"]);
    expect(screen.queryByTestId("photos-bar")).toBeNull();
  });

  it("a double-tap while selecting toggles, never sets a cover", async () => {
    await show(["file:///a.jpg", "file:///b.jpg", "file:///c.jpg"]);
    await fireEvent(screen.getByTestId("photo-1"), "longPress");
    await fireEvent.press(screen.getByTestId("photo-2"));
    await fireEvent.press(screen.getByTestId("photo-2"));
    expect(latest).toEqual(["file:///a.jpg", "file:///b.jpg", "file:///c.jpg"]);
    expect(screen.getByTestId("photos-count")).toHaveTextContent("1 SELECTED");
  });

  it("the selection clears when the photos change from outside", async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: "content://gallery/1" }] } as never);
    await show(["file:///a.jpg", "file:///b.jpg"]);
    await fireEvent(screen.getByTestId("photo-0"), "longPress");
    await fireEvent.press(screen.getByTestId("photo-add-gallery"));
    await waitFor(() => expect(latest).toHaveLength(3));
    expect(screen.queryByTestId("photos-bar")).toBeNull();
  });

  it("a hint explains the gestures, and hides while selecting", async () => {
    await show(["file:///a.jpg", "file:///b.jpg"]);
    expect(screen.getByTestId("photos-hint")).toHaveTextContent("Double-tap for cover · hold to select");
    await fireEvent(screen.getByTestId("photo-0"), "longPress");
    expect(screen.queryByTestId("photos-hint")).toBeNull();
  });

  it("with one photo the hint only mentions holding", async () => {
    await show(["file:///a.jpg"]);
    expect(screen.getByTestId("photos-hint")).toHaveTextContent("Hold to select");
  });

  it("no hint without photos", async () => {
    await show([]);
    expect(screen.queryByTestId("photos-hint")).toBeNull();
  });

  it("screen readers can make a cover or select", async () => {
    await show(["file:///a.jpg", "file:///b.jpg"]);
    const photo = screen.getByTestId("photo-1");
    expect(photo.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(["cover", "select"]);
    await fireEvent(photo, "accessibilityAction", { nativeEvent: { actionName: "cover" } });
    expect(latest).toEqual(["file:///b.jpg", "file:///a.jpg"]);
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
    await fireEvent(screen.getByTestId("photo-0"), "longPress");
    await fireEvent.press(screen.getByTestId("photos-remove"));
    await act(async () => finish("file:///docs/photos/new.jpg"));
    await waitFor(() => expect(latest).toEqual(["file:///b.jpg", "file:///docs/photos/new.jpg"]));
    spy.mockRestore();
  });
});
