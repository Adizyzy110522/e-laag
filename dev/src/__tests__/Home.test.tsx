import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import Home from "../../app/index";
import { ApiError } from "../api";
import { sampleInquiries } from "../seed/inquiries";
import { places as samples } from "../../../mobile/src/data/mock";
import { act } from "@testing-library/react-native";
import { fakeApi, renderApp, resetKit, sampleStats, signedIn } from "./testkit";

describe("Home", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.mocked(router.push).mockClear();
    fakeApi.listPlaces.mockResolvedValue({ version: 1, places: samples, changedAt: { "bato-3": 50 } });
    fakeApi.listInquiries.mockResolvedValue(sampleInquiries);
  });

  it("shows the cards, with the number of open inquiries", async () => {
    await renderApp(<Home />);
    expect(await screen.findByTestId("card-areas")).toBeTruthy();
    expect(screen.getByTestId("card-add")).toBeTruthy();
    expect(screen.getByText("Events")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("inquiry-count")).toHaveTextContent("4"));
  });

  it("each card opens its screen", async () => {
    await renderApp(<Home />);
    await fireEvent.press(await screen.findByTestId("card-areas"));
    expect(router.push).toHaveBeenLastCalledWith("/areas");
    await fireEvent.press(screen.getByTestId("card-add"));
    expect(router.push).toHaveBeenLastCalledWith("/place/new");
    await fireEvent.press(screen.getByTestId("card-inquiries"));
    expect(router.push).toHaveBeenLastCalledWith("/inquiries");
    await fireEvent.press(screen.getByTestId("card-events"));
    expect(router.push).toHaveBeenLastCalledWith("/events");
    // Badges live in Municipalities now: one list for each town's badge and area.
    expect(screen.queryByTestId("card-badges")).toBeNull();
  });

  it("lists places with the most recently changed first; tapping one opens it", async () => {
    await renderApp(<Home />);
    await waitFor(() => expect(screen.getAllByTestId("place-row")).toHaveLength(24));
    await fireEvent.press(screen.getAllByTestId("place-row")[0]);
    expect(router.push).toHaveBeenLastCalledWith("/place/bato-3");
  });

  it("search narrows the list", async () => {
    await renderApp(<Home />);
    await waitFor(() => expect(screen.getAllByTestId("place-row")).toHaveLength(24));
    await fireEvent.changeText(screen.getByTestId("search"), samples[9].name);
    await waitFor(() => expect(screen.getAllByTestId("place-row").length).toBeLessThan(24));
  });

  it("a failed load offers Retry", async () => {
    fakeApi.listPlaces.mockRejectedValueOnce(new ApiError("offline"));
    await renderApp(<Home />);
    expect(await screen.findByText("No connection, try again.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("retry"));
    await waitFor(() => expect(screen.getAllByTestId("place-row")).toHaveLength(24));
  });

  describe("the stats row", () => {
    it("shows who's on, the installs and the storage used", async () => {
      await renderApp(<Home />);
      await waitFor(() => expect(screen.getByTestId("stats-live")).toHaveTextContent("3"));
      expect(screen.getByTestId("stats-installs")).toHaveTextContent("128");
      expect(screen.getByTestId("stats-storage")).toHaveTextContent("1.2 GB");
    });

    it("shows dashes when the stats can't load, and the tiles still work", async () => {
      fakeApi.getStats.mockRejectedValue(new ApiError("offline"));
      await renderApp(<Home />);
      await waitFor(() => expect(screen.getAllByTestId("place-row")).toHaveLength(24));
      for (const id of ["stats-live", "stats-installs", "stats-storage"]) expect(screen.getByTestId(id)).toHaveTextContent("—");
      await fireEvent.press(screen.getByTestId("card-areas"));
      expect(router.push).toHaveBeenLastCalledWith("/areas");
    });

    it("opens the Stats screen when a card is pressed", async () => {
      await renderApp(<Home />);
      await fireEvent.press(await screen.findByTestId("stat-card-live"));
      expect(router.push).toHaveBeenLastCalledWith("/stats");
    });

    it("drops to dashes when a later load fails", async () => {
      jest.useFakeTimers();
      try {
        await renderApp(<Home />);
        await act(async () => {});
        expect(screen.getByTestId("stats-live")).toHaveTextContent("3");
        fakeApi.getStats.mockRejectedValue(new ApiError("offline"));
        await act(async () => jest.advanceTimersByTime(60_000));
        expect(screen.getByTestId("stats-live")).toHaveTextContent("—");
      } finally {
        jest.useRealTimers();
      }
    });

    it("asks again every minute", async () => {
      jest.useFakeTimers();
      try {
        await renderApp(<Home />);
        await act(async () => {});
        const before = fakeApi.getStats.mock.calls.length;
        expect(before).toBeGreaterThan(0);
        await act(async () => jest.advanceTimersByTime(60_000));
        expect(fakeApi.getStats.mock.calls.length).toBe(before + 1);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe("the new layout", () => {
    it("has the name and the day/night switch instead of a Home title", async () => {
      await renderApp(<Home />);
      expect(await screen.findByTestId("owner-name")).toBeTruthy();
      expect(screen.getByTestId("day-night")).toBeTruthy();
      expect(screen.queryByText("Home")).toBeNull();
    });

    it("shows the tiles without their description lines", async () => {
      await renderApp(<Home />);
      await screen.findByTestId("card-areas");
      for (const title of ["Municipalities", "Add Place", "Inquiries", "Events"]) expect(screen.getByText(title)).toBeTruthy();
      expect(screen.queryByText("Towns, logos and covers")).toBeNull();
    });

    it("scrolls only the place list, with search above it", async () => {
      await renderApp(<Home />);
      await waitFor(() => expect(screen.getAllByTestId("place-row")).toHaveLength(24));
      const list = screen.getByTestId("place-list");
      expect(within(list).getAllByTestId("place-row")).toHaveLength(24);
      expect(within(list).queryByTestId("search")).toBeNull();
      expect(within(list).queryByTestId("card-areas")).toBeNull();
      expect(list.props.keyboardShouldPersistTaps).toBe("handled");
      // Nothing above the list sits inside a scroll view, so it stays put.
      for (const id of ["card-areas", "search", "owner-name", "stat-card-live"]) {
        for (let n = screen.getByTestId(id).parent; n; n = n.parent) expect(String(n.type)).not.toMatch(/ScrollView/);
      }
      expect(String(list.type)).toMatch(/ScrollView/);
    });

    it("makes room for results while searching, then brings the cards back", async () => {
      await renderApp(<Home />);
      await waitFor(() => expect(screen.getAllByTestId("place-row")).toHaveLength(24));
      await fireEvent(screen.getByTestId("search"), "focus");
      expect(screen.queryByTestId("stat-card-live")).toBeNull();
      expect(screen.queryByTestId("card-areas")).toBeNull();
      expect(screen.getByTestId("owner-name")).toBeTruthy();
      expect(screen.getAllByTestId("place-row")).toHaveLength(24);
      await fireEvent(screen.getByTestId("search"), "blur");
      expect(screen.getByTestId("stat-card-live")).toBeTruthy();
      expect(screen.getByTestId("card-areas")).toBeTruthy();
    });

    it("pulling the list down reloads places, inquiries and stats", async () => {
      await renderApp(<Home />);
      await waitFor(() => expect(screen.getAllByTestId("place-row")).toHaveLength(24));
      const counts = () => [fakeApi.listPlaces, fakeApi.listInquiries, fakeApi.getStats].map((f) => f.mock.calls.length);
      const before = counts();
      await act(async () => screen.getByTestId("place-list").props.refreshControl.props.onRefresh());
      expect(counts()).toEqual(before.map((n) => n + 1));
    });
  });
});
