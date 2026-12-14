import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { useEffect } from "react";
import { act } from "@testing-library/react-native";
import { router, useFocusEffect } from "expo-router";
import EventsList from "../../app/events/index";
import { ApiError } from "../api";
import type { Event } from "../../../shared/events";
import { fakeApi, renderApp, resetKit, signedIn } from "./testkit";

const ev = (id: string, areaId: string, title: string, start: string, end: string): Event => ({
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
});

// Noon on 12 Dec 2026, phone time.
const NOW = new Date(2026, 11, 12, 12, 0).getTime();

describe("Events list", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.mocked(router.push).mockClear();
    jest.spyOn(Date, "now").mockReturnValue(NOW);
    fakeApi.listEvents.mockResolvedValue({
      version: 3,
      events: [
        ev("later", "matalom", "Christmas Bazaar", "2026-12-26", "2026-12-28"),
        ev("past", "hilongos", "Harvest Festival", "2026-11-20", "2026-11-22"),
        ev("now", "bato", "Bato Fiesta", "2026-12-08", "2026-12-21"),
        ev("soon", "bato", "Night Run", "2026-12-14", "2026-12-14"),
        ev("today-end", "matalom", "Last Day Fair", "2026-12-01", "2026-12-12"),
      ],
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it("All opens first and lists Coming up, Ongoing, Ended with a divider each", async () => {
    await renderApp(<EventsList />);
    await waitFor(() => expect(screen.getAllByTestId(/^event-row-/)).toHaveLength(5));
    const order = screen.getAllByTestId(/^event-row-|^group-/).map((n) => n.props.testID);
    expect(order).toEqual([
      "group-upcoming",
      "event-row-soon",
      "event-row-later",
      "group-now",
      "event-row-today-end",
      "event-row-now",
      "group-ended",
      "event-row-past",
    ]);
    expect(screen.getByText("Coming up")).toBeTruthy();
    expect(screen.getByText("Ongoing")).toBeTruthy();
    expect(screen.getByText("Ended")).toBeTruthy();
    for (const k of ["upcoming", "now", "ended"]) expect(screen.getByTestId(`divider-${k}`)).toBeTruthy();
    expect(screen.getByTestId("events-tab-all").props.accessibilityState).toEqual({ selected: true });
  });

  it("each tab lists only its group, without dividers", async () => {
    await renderApp(<EventsList />);
    await waitFor(() => expect(screen.getAllByTestId(/^event-row-/)).toHaveLength(5));
    await fireEvent.press(screen.getByTestId("events-tab-now"));
    expect(screen.getAllByTestId(/^event-row-/).map((n) => n.props.testID)).toEqual(["event-row-today-end", "event-row-now"]);
    expect(screen.queryAllByTestId(/^group-|^divider-/)).toHaveLength(0);
    const tab = screen.getByTestId("events-tab-now");
    expect(tab.props.accessibilityRole).toBe("tab");
    expect(tab.props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId("events-tab-all").props.accessibilityState).toEqual({ selected: false });
    await fireEvent.press(screen.getByTestId("events-tab-upcoming"));
    expect(screen.getAllByTestId(/^event-row-/).map((n) => n.props.testID)).toEqual(["event-row-soon", "event-row-later"]);
  });

  it("tabs show their counts", async () => {
    await renderApp(<EventsList />);
    await waitFor(() => expect(screen.getAllByTestId(/^event-row-/)).toHaveLength(5));
    const count = (k: string) => within(screen.getByTestId(`events-tab-${k}`)).getByTestId("tab-count").props.children;
    expect([count("all"), count("upcoming"), count("now"), count("ended")]).toEqual([5, 2, 2, 1]);
    expect(within(screen.getByTestId("events-tab-upcoming")).getByText("COMING UP")).toBeTruthy();
    expect(within(screen.getByTestId("events-tab-now")).getByText("ONGOING")).toBeTruthy();
  });

  it("a failed reload keeps the tabs, so a filtered list can still be changed", async () => {
    // Keep the screen's focus callback, so the test can bring the screen back into view.
    let refocus: () => void = () => {};
    jest.mocked(useFocusEffect).mockImplementation((cb) => {
      refocus = cb as () => void;
      useEffect(cb, []); // eslint-disable-line react-hooks/exhaustive-deps
    });
    await renderApp(<EventsList />);
    await waitFor(() => expect(screen.getAllByTestId(/^event-row-/)).toHaveLength(5));
    await fireEvent.press(screen.getByTestId("events-tab-ended"));
    fakeApi.listEvents.mockRejectedValueOnce(new ApiError("offline"));
    await act(async () => refocus());
    expect(await screen.findByText("No connection, try again.")).toBeTruthy();
    expect(screen.getByTestId("events-tab-ended").props.accessibilityState).toEqual({ selected: true });
    await fireEvent.press(screen.getByTestId("events-tab-all"));
    expect(screen.getAllByTestId(/^event-row-/)).toHaveLength(5);
  });

  it("shows what E-Laag's banner is showing, beside the title", async () => {
    await renderApp(<EventsList />);
    await waitFor(() => expect(screen.getAllByTestId(/^event-row-/)).toHaveLength(5));
    const card = screen.getByTestId("banner-ticker");
    // On the banner: today's first (Bato Fiesta, Last Day Fair), then Night Run, Christmas Bazaar.
    expect(within(card).getByTestId("banner-ticker-count").props.children).toBe(4);
    expect(within(card).getByTestId("banner-ticker-title").props.children).toBe("Bato Fiesta");
  });

  it("an empty tab says so", async () => {
    fakeApi.listEvents.mockResolvedValue({ version: 1, events: [ev("later", "matalom", "Christmas Bazaar", "2026-12-26", "2026-12-28")] });
    await renderApp(<EventsList />);
    await screen.findByTestId("event-row-later");
    await fireEvent.press(screen.getByTestId("events-tab-ended"));
    expect(screen.getByText("No ended events.")).toBeTruthy();
    expect(screen.queryAllByTestId(/^event-row-/)).toHaveLength(0);
    await fireEvent.press(screen.getByTestId("events-tab-now"));
    expect(screen.getByText("No ongoing events.")).toBeTruthy();
  });

  it("each row shows the title, town and dates, and opens the event", async () => {
    await renderApp(<EventsList />);
    const row = await screen.findByTestId("event-row-now");
    expect(within(row).getByText("Bato Fiesta")).toBeTruthy();
    expect(within(row).getByText("Bato · Dec 8 – Dec 21")).toBeTruthy();
    expect(within(await screen.findByTestId("event-row-soon")).getByText("Bato · Dec 14")).toBeTruthy();
    await fireEvent.press(row);
    expect(router.push).toHaveBeenLastCalledWith("/event/now");
  });

  it("Add event opens a blank event", async () => {
    await renderApp(<EventsList />);
    await fireEvent.press(await screen.findByTestId("add-event"));
    expect(router.push).toHaveBeenLastCalledWith("/event/new");
  });

  it("says so when there are no events, and offers Retry when loading fails", async () => {
    fakeApi.listEvents.mockRejectedValueOnce(new ApiError("offline")).mockResolvedValueOnce({ version: 1, events: [] });
    await renderApp(<EventsList />);
    expect(await screen.findByText("No connection, try again.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("retry"));
    expect(await screen.findByText("No events yet.")).toBeTruthy();
  });
});
