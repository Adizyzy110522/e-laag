import { act, render, screen } from "@testing-library/react-native";
import { PlacePhoto } from "../PlacePhoto";

it("keeps photos in the phone's disk cache", async () => {
  await render(<PlacePhoto uri="https://x/a.jpg" testID="pic" />);
  expect(screen.getByTestId("pic").props.cachePolicy).toBe("disk");
});

it("shows a tile instead when the photo can't load", async () => {
  await render(<PlacePhoto uri="https://x/a.jpg" category="Nature Spot" testID="pic" />);
  expect(screen.queryByTestId("photo-fallback")).toBeNull();
  await act(async () => screen.getByTestId("pic").props.onError({ nativeEvent: { error: "offline" } }));
  expect(screen.getByTestId("photo-fallback")).toBeTruthy();
  expect(screen.queryByTestId("pic")).toBeNull();
});

it("tries again when the photo changes", async () => {
  const r = await render(<PlacePhoto uri="https://x/a.jpg" testID="pic" />);
  await act(async () => screen.getByTestId("pic").props.onError({ nativeEvent: { error: "offline" } }));
  await r.rerender(<PlacePhoto uri="https://x/b.jpg" testID="pic" />);
  expect(screen.getByTestId("pic")).toBeTruthy();
});
