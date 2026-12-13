import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import Home from "../../app/index";
import { ApiError } from "../api";
import { sampleInquiries } from "../seed/inquiries";
import { places as samples } from "../../../mobile/src/data/mock";
import { fakeApi, renderApp, resetKit, signedIn } from "./testkit";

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
});
