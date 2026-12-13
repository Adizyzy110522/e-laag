import { useEffect } from "react";
import { Alert } from "react-native";
import * as expoRouter from "expo-router";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import Inquiries from "../../app/inquiries";
import { sampleInquiries } from "../seed/inquiries";
import { places as samples } from "../../../mobile/src/data/mock";
import { fakeApi, renderApp, resetKit, signedIn } from "./testkit";

type AlertButton = { text?: string; style?: string; onPress?: () => void };

// Opens an inquiry from the list and waits for its sheet.
async function open(id: string) {
  await fireEvent.press(await screen.findByTestId(`inquiry-row-${id}`));
  await screen.findByTestId("inquiry-sheet");
}

// Presses the sheet's Delete and returns the buttons of the question it asks.
async function askDelete() {
  const ask = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await fireEvent.press(screen.getByTestId("sheet-delete"));
  expect(ask).toHaveBeenCalledWith("Delete this inquiry?", "This can't be undone.", expect.any(Array));
  return ask.mock.calls[0][2] as AlertButton[];
}

describe("Inquiries", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.mocked(router.push).mockClear();
    fakeApi.listPlaces.mockResolvedValue({ version: 1, places: samples });
    fakeApi.listInquiries.mockResolvedValue(sampleInquiries);
    fakeApi.setInquiryDone.mockResolvedValue(undefined);
    fakeApi.deleteInquiry.mockResolvedValue(undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("Inbox shows open inquiries as short rows, with a count", async () => {
    await renderApp(<Inquiries />);
    await waitFor(() => expect(screen.getAllByTestId(/^inquiry-row-/)).toHaveLength(4));
    expect(screen.getByTestId("tab-inbox")).toHaveTextContent("INBOX 4");
    expect(screen.getByTestId("tab-archived")).toHaveTextContent("ARCHIVED");
    const row = screen.getByTestId("inquiry-row-inq-1");
    expect(row).toHaveTextContent(/PLACE UPDATE/);
    expect(row).toHaveTextContent(/Ana/);
    expect(screen.getByTestId("inquiry-preview-inq-1").props.numberOfLines).toBe(1);
    expect(screen.queryByTestId("inquiry-row-inq-4")).toBeNull();
  });

  it("tapping a row opens it as a message", async () => {
    await renderApp(<Inquiries />);
    await open("inq-1");
    expect(screen.getByTestId("sheet-message")).toHaveTextContent("The entrance fee is now ₱60, not ₱50.");
  });

  it("archive moves it to Archived and saves it", async () => {
    await renderApp(<Inquiries />);
    await open("inq-1");
    await fireEvent.press(screen.getByTestId("sheet-archive"));
    await waitFor(() => expect(fakeApi.setInquiryDone).toHaveBeenCalledWith("inq-1", true));
    await waitFor(() => expect(screen.queryByTestId("inquiry-sheet")).toBeNull());
    expect(screen.queryByTestId("inquiry-row-inq-1")).toBeNull();
    await fireEvent.press(screen.getByTestId("tab-archived"));
    expect(screen.getByTestId("inquiry-row-inq-1")).toBeTruthy();
    expect(screen.getByTestId("inquiry-row-inq-4")).toBeTruthy();
  });

  it("move to inbox brings an archived one back", async () => {
    await renderApp(<Inquiries />);
    await screen.findAllByTestId(/^inquiry-row-/);
    await fireEvent.press(screen.getByTestId("tab-archived"));
    await open("inq-4");
    expect(screen.getByTestId("sheet-archive")).toHaveTextContent("MOVE TO INBOX");
    await fireEvent.press(screen.getByTestId("sheet-archive"));
    await waitFor(() => expect(fakeApi.setInquiryDone).toHaveBeenCalledWith("inq-4", false));
    await fireEvent.press(screen.getByTestId("tab-inbox"));
    expect(await screen.findByTestId("inquiry-row-inq-4")).toBeTruthy();
  });

  it("a failed archive puts it back and says so", async () => {
    fakeApi.setInquiryDone.mockRejectedValue(new Error("offline"));
    await renderApp(<Inquiries />);
    await open("inq-1");
    await fireEvent.press(screen.getByTestId("sheet-archive"));
    expect(await screen.findByText("Couldn't save that. Try again.")).toBeTruthy();
    expect(screen.getByTestId("inquiry-row-inq-1")).toBeTruthy();
  });

  it("delete asks first, then removes it for good", async () => {
    await renderApp(<Inquiries />);
    await open("inq-1");
    const buttons = await askDelete();
    expect(buttons.map((b) => b.text)).toEqual(["Cancel", "Delete"]);
    expect(buttons[1].style).toBe("destructive");
    await act(async () => buttons[1].onPress?.());
    await waitFor(() => expect(fakeApi.deleteInquiry).toHaveBeenCalledWith("inq-1"));
    await waitFor(() => expect(screen.queryByTestId("inquiry-row-inq-1")).toBeNull());
    expect(screen.queryByTestId("inquiry-sheet")).toBeNull();
    await fireEvent.press(screen.getByTestId("tab-archived"));
    expect(screen.queryByTestId("inquiry-row-inq-1")).toBeNull();
  });

  it("cancelling delete keeps it", async () => {
    await renderApp(<Inquiries />);
    await open("inq-1");
    const buttons = await askDelete();
    await act(async () => buttons[0].onPress?.());
    expect(fakeApi.deleteInquiry).not.toHaveBeenCalled();
    expect(screen.getByTestId("inquiry-sheet")).toBeTruthy();
  });

  it("a failed delete puts it back and says so", async () => {
    fakeApi.deleteInquiry.mockRejectedValue(new Error("offline"));
    await renderApp(<Inquiries />);
    await open("inq-1");
    const buttons = await askDelete();
    await act(async () => buttons[1].onPress?.());
    expect(await screen.findByText("Couldn't delete that. Try again.")).toBeTruthy();
    expect(screen.getByTestId("inquiry-row-inq-1")).toBeTruthy();
  });

  it("the place an inquiry is about opens its editor", async () => {
    const m1 = samples.find((p) => p.id === "matalom-1")!;
    await renderApp(<Inquiries />);
    await open("inq-1");
    expect(screen.getByTestId("sheet-place")).toHaveTextContent(`About: ${m1.name} →`);
    await fireEvent.press(screen.getByTestId("sheet-place"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/place/matalom-1"));
    expect(screen.queryByTestId("inquiry-sheet")).toBeNull();
  });

  it("an empty tab says so", async () => {
    fakeApi.listInquiries.mockResolvedValue(sampleInquiries.filter((i) => !i.done));
    await renderApp(<Inquiries />);
    await screen.findAllByTestId(/^inquiry-row-/);
    await fireEvent.press(screen.getByTestId("tab-archived"));
    expect(await screen.findByText("Nothing here.")).toBeTruthy();
  });

  let restoreFocus = () => {};
  afterEach(() => restoreFocus());

  // Lets a test bring the screen back into view, the way returning from another screen does.
  function catchFocus() {
    const seen: { refocus?: () => void } = {};
    const real = jest.mocked(expoRouter.useFocusEffect).getMockImplementation();
    jest.mocked(expoRouter.useFocusEffect).mockImplementation((cb) => {
      seen.refocus = cb as () => void;
      useEffect(cb as () => void, []); // eslint-disable-line react-hooks/exhaustive-deps
    });
    restoreFocus = () => jest.mocked(expoRouter.useFocusEffect).mockImplementation(real!);
    return seen;
  }

  it("a reload while an archive is saving doesn't bring it back", async () => {
    const focus = catchFocus();
    let finish!: () => void;
    fakeApi.setInquiryDone.mockReturnValue(new Promise<void>((r) => (finish = r)));
    await renderApp(<Inquiries />);
    await open("inq-1");
    await fireEvent.press(screen.getByTestId("sheet-archive"));
    await waitFor(() => expect(fakeApi.setInquiryDone).toHaveBeenCalled());
    expect(focus.refocus).toBeDefined();
    await act(async () => focus.refocus?.()); // the server still says inq-1 is open
    await waitFor(() => expect(fakeApi.listInquiries).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("inquiry-row-inq-1")).toBeNull();
    await act(async () => finish());
  });

  it("a failed delete after a reload shows the inquiry once", async () => {
    const focus = catchFocus();
    let fail!: (e: Error) => void;
    fakeApi.deleteInquiry.mockReturnValue(new Promise<void>((_r, j) => (fail = j)));
    await renderApp(<Inquiries />);
    await open("inq-1");
    const buttons = await askDelete();
    await act(async () => buttons[1].onPress?.());
    await act(async () => focus.refocus?.());
    await waitFor(() => expect(fakeApi.listInquiries).toHaveBeenCalledTimes(2));
    await act(async () => fail(new Error("offline")));
    expect(await screen.findByText("Couldn't delete that. Try again.")).toBeTruthy();
    expect(screen.getAllByTestId("inquiry-row-inq-1")).toHaveLength(1);
  });
});
