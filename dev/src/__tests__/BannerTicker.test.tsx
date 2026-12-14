import * as RN from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import type { Event } from "../../../shared/events";
import * as phoneStore from "../phoneStore";
import { ThemeProvider } from "../theme";
import { BANNER_TICKER, BannerTicker } from "../components/BannerTicker";

const ev = (id: string, areaId: string, title: string, start: string, end: string, extra: Partial<Event> = {}): Event => ({
  id,
  areaId,
  title,
  images: [],
  start,
  end,
  details: "",
  activities: [],
  partnerPlaceIds: [],
  sponsors: [],
  ...extra,
});

// Noon on 12 Dec 2026, phone time.
const NOW = new Date(2026, 11, 12, 12, 0).getTime();
const TOWNS: Record<string, string> = { bato: "Bato", matalom: "Matalom", hilongos: "Hilongos" };
const nameOf = (id: string) => TOWNS[id] ?? id;

const EVENTS = [
  ev("later", "matalom", "Christmas Bazaar", "2026-12-26", "2026-12-28"),
  ev("past", "hilongos", "Harvest Festival", "2026-11-20", "2026-11-22"),
  ev("now", "bato", "Bato Fiesta", "2026-12-08", "2026-12-21"),
  ev("hidden", "bato", "Secret Gig", "2026-12-10", "2026-12-20", { bannerHidden: true }),
];

const title = () => screen.getByTestId("banner-ticker-title").props.children;
const town = () => screen.getByTestId("banner-ticker-town").props.children;
const tick = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const show = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>);

describe("BannerTicker (On E-Laag now)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Date, "now").mockReturnValue(NOW);
    jest.spyOn(RN, "useColorScheme").mockReturnValue("light");
    jest.spyOn(phoneStore, "readSetting").mockReturnValue(null);
    jest.mocked(router.push).mockClear();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("shows the banner's first event, its town, and how many are on the banner", async () => {
    await show(<BannerTicker events={EVENTS} nameOf={nameOf} />);
    expect(screen.getByText("ON E-LAAG NOW")).toBeTruthy();
    // On the banner: Bato Fiesta (on now), then Christmas Bazaar. Hidden and ended ones aren't.
    expect(screen.getByTestId("banner-ticker-count").props.children).toBe(2);
    expect(title()).toBe("Bato Fiesta");
    expect(town()).toBe("Bato");
  });

  it("moves to the next event every 7 seconds, in the banner's order, and wraps round", async () => {
    await show(<BannerTicker events={EVENTS} nameOf={nameOf} />);
    expect(BANNER_TICKER.intervalMs).toBe(7000);
    await tick(6999);
    expect(title()).toBe("Bato Fiesta");
    await tick(1);
    expect(title()).toBe("Christmas Bazaar");
    expect(town()).toBe("Matalom");
    await tick(7000);
    expect(title()).toBe("Bato Fiesta");
  });

  it("stays put while paused, and carries on after", async () => {
    const view = await show(<BannerTicker events={EVENTS} nameOf={nameOf} paused />);
    await tick(20000);
    expect(title()).toBe("Bato Fiesta");
    await view.rerender(<ThemeProvider><BannerTicker events={EVENTS} nameOf={nameOf} /></ThemeProvider>);
    await tick(7000);
    expect(title()).toBe("Christmas Bazaar");
  });

  it("a lone event never rotates", async () => {
    await show(<BannerTicker events={[EVENTS[2]]} nameOf={nameOf} />);
    await tick(30000);
    expect(title()).toBe("Bato Fiesta");
    expect(screen.queryByTestId("banner-ticker-leaving")).toBeNull();
  });

  it("says so when nothing is on the banner", async () => {
    await show(<BannerTicker events={[EVENTS[1], EVENTS[3]]} nameOf={nameOf} />);
    expect(screen.getByText("Nothing on the banner")).toBeTruthy();
    expect(screen.getByTestId("banner-ticker-count").props.children).toBe(0);
    expect(screen.queryByTestId("banner-ticker-title")).toBeNull();
  });

  it("tapping it opens the event it's showing", async () => {
    await show(<BannerTicker events={EVENTS} nameOf={nameOf} />);
    await tick(7000);
    await fireEvent.press(screen.getByTestId("banner-ticker"));
    expect(router.push).toHaveBeenLastCalledWith("/event/later");
  });
});
