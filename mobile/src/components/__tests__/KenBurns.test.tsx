import { act, render, screen } from "@testing-library/react-native";
import { useFakeTiming } from "../../../test/fakeTiming";
import { KEN_BURNS, KenBurns } from "../KenBurns";

beforeEach(() => {
  jest.useFakeTimers();
  useFakeTiming();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const advance = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const photo = (id: string) => JSON.stringify(screen.getByTestId(id).props.source);
const PHOTO_MS = 3000;

it("starts on the cover", async () => {
  await render(<KenBurns images={["https://p/1", "https://p/2"]} photoMs={PHOTO_MS} active />);
  expect(photo("kb-photo-base")).toContain("https://p/1");
  expect(screen.queryByTestId("kb-next")).toBeNull();
});

it("crossfades to the next photo, which then takes over", async () => {
  await render(<KenBurns images={["https://p/1", "https://p/2"]} photoMs={PHOTO_MS} active />);
  await advance(PHOTO_MS);
  expect(photo("kb-photo-next")).toContain("https://p/2");
  await advance(KEN_BURNS.fadeMs);
  expect(photo("kb-photo-base")).toContain("https://p/2");
  expect(screen.queryByTestId("kb-next")).toBeNull();
});

it("goes back to the cover after the last photo", async () => {
  await render(<KenBurns images={["https://p/1", "https://p/2"]} photoMs={PHOTO_MS} active />);
  await advance(PHOTO_MS + KEN_BURNS.fadeMs);
  await advance(PHOTO_MS + KEN_BURNS.fadeMs);
  expect(photo("kb-photo-base")).toContain("https://p/1");
});

it("each photo zooms in slowly from its normal size", async () => {
  await render(<KenBurns images={["https://p/1"]} photoMs={PHOTO_MS} active />);
  const scale = () => screen.getByTestId("kb-base").props.style.transform[0].scale;
  expect(scale()).toBe(1);
  await advance(PHOTO_MS * 4);
  expect(scale()).toBeCloseTo(KEN_BURNS.zoom, 5);
});

it("one photo never changes", async () => {
  await render(<KenBurns images={["https://p/1"]} photoMs={PHOTO_MS} active />);
  await advance(PHOTO_MS * 3);
  expect(screen.queryByTestId("kb-next")).toBeNull();
  expect(photo("kb-photo-base")).toContain("https://p/1");
});

it("no photos shows the calm tile", async () => {
  await render(<KenBurns images={[]} photoMs={PHOTO_MS} active icon="calendar-star" />);
  expect(screen.getByTestId("photo-fallback")).toBeTruthy();
});

it("while not shown, it waits", async () => {
  await render(<KenBurns images={["https://p/1", "https://p/2"]} photoMs={PHOTO_MS} active={false} />);
  await advance(PHOTO_MS * 3);
  expect(screen.queryByTestId("kb-next")).toBeNull();
  expect(photo("kb-photo-base")).toContain("https://p/1");
});

it("new photos start again from their cover", async () => {
  const r = await render(<KenBurns images={["https://p/1", "https://p/2", "https://p/3"]} photoMs={PHOTO_MS} active />);
  await advance(PHOTO_MS + KEN_BURNS.fadeMs);
  await advance(PHOTO_MS + KEN_BURNS.fadeMs); // now on photo 3
  await r.rerender(<KenBurns images={["https://q/1", "https://q/2"]} photoMs={PHOTO_MS} active />);
  expect(photo("kb-photo-base")).toContain("https://q/1");
  await advance(PHOTO_MS + KEN_BURNS.fadeMs);
  expect(photo("kb-photo-base")).toContain("https://q/2");
});

it("the zoom is gentle: each photo pushes in only 4% over its whole time on screen", () => {
  expect(KEN_BURNS.zoom).toBe(1.04);
});

it("with looping off, it stops on the last photo instead of going back to the cover", async () => {
  await render(<KenBurns images={["https://p/1", "https://p/2", "https://p/3"]} photoMs={PHOTO_MS} active loop={false} />);
  await advance(PHOTO_MS + KEN_BURNS.fadeMs);
  await advance(PHOTO_MS + KEN_BURNS.fadeMs);
  expect(photo("kb-photo-base")).toContain("https://p/3");
  await advance((PHOTO_MS + KEN_BURNS.fadeMs) * 3);
  expect(photo("kb-photo-base")).toContain("https://p/3");
  expect(screen.queryByTestId("kb-next")).toBeNull();
});
