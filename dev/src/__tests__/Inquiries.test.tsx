import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import Inquiries from "../../app/inquiries";
import { sampleInquiries } from "../seed/inquiries";
import { places as samples } from "../../../mobile/src/data/mock";
import { fakeApi, renderApp, resetKit, signedIn } from "./testkit";

describe("Inquiries", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.mocked(router.push).mockClear();
    fakeApi.listPlaces.mockResolvedValue({ version: 1, places: samples });
    fakeApi.listInquiries.mockResolvedValue(sampleInquiries);
    fakeApi.setInquiryDone.mockResolvedValue(undefined);
  });

  it("shows open inquiries by default, with where they came from", async () => {
    await renderApp(<Inquiries />);
    await waitFor(() => expect(screen.getAllByTestId(/^inquiry-card-/)).toHaveLength(4));
    expect(screen.getAllByText("FROM E-LAAG").length).toBeGreaterThan(0);
    expect(screen.getAllByText("FROM OVERSEER").length).toBeGreaterThan(0);
    expect(screen.getByText("The entrance fee is now ₱60, not ₱50.")).toBeTruthy();
    expect(screen.queryByText("The map took a while to show my location.")).toBeNull();
  });

  it("marking one done moves it to Done and saves it", async () => {
    await renderApp(<Inquiries />);
    await fireEvent.press(await screen.findByTestId("done-inq-1"));
    expect(fakeApi.setInquiryDone).toHaveBeenCalledWith("inq-1", true);
    await waitFor(() => expect(screen.queryByTestId("inquiry-card-inq-1")).toBeNull());
    await fireEvent.press(screen.getByTestId("filter-done"));
    expect(await screen.findByTestId("inquiry-card-inq-1")).toBeTruthy();
    expect(screen.getByTestId("inquiry-card-inq-4")).toBeTruthy();
  });

  it("the place an inquiry is about opens its editor", async () => {
    const m1 = samples.find((p) => p.id === "matalom-1")!;
    await renderApp(<Inquiries />);
    const link = await screen.findByTestId("inquiry-place-inq-1");
    expect(link).toHaveTextContent(m1.name);
    await fireEvent.press(link);
    expect(router.push).toHaveBeenCalledWith("/place/matalom-1");
  });

  it("an empty filter says so", async () => {
    fakeApi.listInquiries.mockResolvedValue(sampleInquiries.filter((i) => !i.done));
    await renderApp(<Inquiries />);
    await screen.findAllByTestId(/^inquiry-card-/);
    await fireEvent.press(screen.getByTestId("filter-done"));
    expect(await screen.findByText("Nothing here.")).toBeTruthy();
  });
});
