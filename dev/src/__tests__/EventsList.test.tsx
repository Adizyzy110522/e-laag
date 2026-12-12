import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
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

  it("groups events into on now, coming up and ended, each sorted by start", async () => {
    await renderApp(<EventsList />);
    await waitFor(() => expect(screen.getAllByTestId(/^event-row-/)).toHaveLength(5));
    const order = screen.getAllByTestId(/^event-row-|^group-/).map((n) => n.props.testID);
    expect(order).toEqual([
      "group-now",
      "event-row-today-end",
      "event-row-now",
      "group-upcoming",
      "event-row-soon",
      "event-row-later",
      "group-ended",
      "event-row-past",
    ]);
    expect(screen.getByText("On now")).toBeTruthy();
    expect(screen.getByText("Coming up")).toBeTruthy();
    expect(screen.getByText("Ended")).toBeTruthy();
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
