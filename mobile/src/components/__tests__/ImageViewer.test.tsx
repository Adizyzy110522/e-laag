import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { ImageViewer } from "../ImageViewer";

jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);

// Records which status-bar style the viewer asks for.
const mockStatusBar = jest.fn();
jest.mock("expo-status-bar", () => ({
  StatusBar: (props: { style?: string }) => {
    mockStatusBar(props);
    return null;
  },
}));

beforeEach(() => mockStatusBar.mockClear());

const imgs = Array.from({ length: 7 }, (_, i) => `https://example.com/p${i}.jpg`);
const W = Dimensions.get("window").width;

// Pretend the user flicked the photo list and it settled at this horizontal offset.
const settleAt = (x: number) =>
  act(async () =>
    fireEvent(screen.getByTestId("image-viewer-list"), "momentumScrollEnd", {
      nativeEvent: { contentOffset: { x, y: 0 } },
    }),
  );

it("renders nothing visible when index is null", async () => {
  await render(<ImageViewer images={imgs} index={null} onClose={jest.fn()} />);
  expect(screen.queryByText(/ \/ 7/)).toBeNull();
});

it("uses light status-bar icons over the dark gallery", async () => {
  await render(<ImageViewer images={imgs} index={0} onClose={jest.fn()} />);
  expect(mockStatusBar).toHaveBeenLastCalledWith(expect.objectContaining({ style: "light" }));
});

it("leaves the status bar alone while closed", async () => {
  await render(<ImageViewer images={imgs} index={null} onClose={jest.fn()} />);
  expect(mockStatusBar).not.toHaveBeenCalled();
});

it("opens at the given photo", async () => {
  await render(<ImageViewer images={imgs} index={2} onClose={jest.fn()} />);
  expect(screen.getByText("3 / 7")).toBeTruthy();
});

it("opens on the last photo", async () => {
  await render(<ImageViewer images={imgs} index={6} onClose={jest.fn()} />);
  expect(screen.getByText("7 / 7")).toBeTruthy();
  expect(screen.getByTestId("image-viewer-list").props.initialScrollIndex).toBe(6);
});

it("opening on the last photo starts the thumbnail strip there", async () => {
  await render(<ImageViewer images={imgs} index={6} onClose={jest.fn()} />);
  expect(screen.getByTestId("image-viewer-thumbs").props.initialScrollIndex).toBe(6);
});

it("shows a thumbnail for every photo", async () => {
  await render(<ImageViewer images={imgs} index={0} onClose={jest.fn()} />);
  imgs.forEach((_, i) => expect(screen.getByTestId(`image-viewer-thumb-${i}`)).toBeTruthy());
});

it("swiping updates the counter", async () => {
  await render(<ImageViewer images={imgs} index={0} onClose={jest.fn()} />);
  await settleAt(W * 4);
  expect(screen.getByText("5 / 7")).toBeTruthy();
});

it("rounds and clamps an uneven swipe offset", async () => {
  await render(<ImageViewer images={imgs} index={0} onClose={jest.fn()} />);
  await settleAt(W * 1.6);
  expect(screen.getByText("3 / 7")).toBeTruthy();
  await settleAt(W * 40);
  expect(screen.getByText("7 / 7")).toBeTruthy();
  await settleAt(-50);
  expect(screen.getByText("1 / 7")).toBeTruthy();
});

it("tapping a thumbnail jumps to that photo", async () => {
  await render(<ImageViewer images={imgs} index={0} onClose={jest.fn()} />);
  await act(async () => fireEvent.press(screen.getByTestId("image-viewer-thumb-5")));
  expect(screen.getByText("6 / 7")).toBeTruthy();
});

it("the back button closes", async () => {
  const onClose = jest.fn();
  await render(<ImageViewer images={imgs} index={1} onClose={onClose} />);
  await act(async () => fireEvent.press(screen.getByLabelText("Close gallery")));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("Android back closes", async () => {
  const onClose = jest.fn();
  await render(<ImageViewer images={imgs} index={1} onClose={onClose} />);
  await act(async () => fireEvent(screen.getByTestId("image-viewer"), "requestClose"));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("a single photo shows 1 / 1", async () => {
  await render(<ImageViewer images={[imgs[0]]} index={0} onClose={jest.fn()} />);
  expect(screen.getByText("1 / 1")).toBeTruthy();
  expect(screen.getByTestId("image-viewer-thumb-0")).toBeTruthy();
  expect(screen.queryByTestId("image-viewer-thumb-1")).toBeNull();
});

it("re-opening shows the new photo", async () => {
  const onClose = jest.fn();
  const view = await render(<ImageViewer images={imgs} index={2} onClose={onClose} />);
  await view.rerender(<ImageViewer images={imgs} index={null} onClose={onClose} />);
  await view.rerender(<ImageViewer images={imgs} index={5} onClose={onClose} />);
  expect(screen.getByText("6 / 7")).toBeTruthy();
});
