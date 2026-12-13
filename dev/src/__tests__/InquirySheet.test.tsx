import { act, render, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { InquirySheet } from "../components/InquirySheet";
import { ThemeProvider } from "../theme";
import { sampleInquiries } from "../seed/inquiries";
import { places as samples } from "../../../mobile/src/data/mock";
import type { Inquiry } from "../api";

const inq = sampleInquiries.find((i) => i.id === "inq-1")!; // Ana, place update about matalom-1
const place = samples.find((p) => p.id === "matalom-1")!;

function setup(over: Partial<Inquiry> | null = {}, withPlace = true) {
  const handlers = { onClose: jest.fn(), onArchive: jest.fn(), onDelete: jest.fn(), onOpenPlace: jest.fn() };
  const inquiry = over === null ? null : { ...inq, ...over };
  return {
    handlers,
    inquiry,
    view: render(
      <ThemeProvider>
        <InquirySheet inquiry={inquiry} place={withPlace ? place : undefined} {...handlers} />
      </ThemeProvider>,
    ),
  };
}

// True when `node` sits somewhere inside the element with `testID`.
type Node = { parent: Node | null; props: { testID?: string } };
const isInside = (node: Node, testID: string) => {
  for (let n = node.parent; n; n = n.parent) if (n.props.testID === testID) return true;
  return false;
};

describe("InquirySheet", () => {
  it("shows nothing when closed", async () => {
    await setup(null).view;
    expect(screen.queryByTestId("inquiry-sheet")).toBeNull();
  });

  it("reads like a message", async () => {
    await setup().view;
    expect(screen.getByTestId("sheet-label")).toHaveTextContent("PLACE UPDATE · FROM E-LAAG");
    expect(screen.getByTestId("sheet-sender")).toHaveTextContent("Ana");
    expect(screen.getByTestId("sheet-message")).toHaveTextContent(inq.message);
    expect(screen.getByTestId("sheet-date")).toHaveTextContent(/2026/);
  });

  it("an empty sender shows Someone", async () => {
    await setup({ name: "" }).view;
    expect(screen.getByTestId("sheet-sender")).toHaveTextContent("Someone");
  });

  it("shows the place it's about", async () => {
    await setup().view;
    expect(screen.getByTestId("sheet-place")).toHaveTextContent(`About: ${place.name} →`);
  });

  it("opens the place through its handler", async () => {
    const { handlers, view } = setup();
    await view;
    await fireEvent.press(screen.getByTestId("sheet-place"));
    await waitFor(() => expect(handlers.onOpenPlace).toHaveBeenCalledWith(place));
  });

  it("has no About line when the place is gone", async () => {
    await setup({}, false).view;
    expect(screen.queryByTestId("sheet-place")).toBeNull();
  });

  it("archive says MOVE TO INBOX when already archived, and hands the inquiry over", async () => {
    const { handlers, view, inquiry } = setup({ done: true });
    await view;
    expect(screen.getByTestId("sheet-archive")).toHaveTextContent("MOVE TO INBOX");
    await fireEvent.press(screen.getByTestId("sheet-archive"));
    await waitFor(() => expect(handlers.onArchive).toHaveBeenCalledWith(inquiry));
  });

  it("archive says ARCHIVE in the inbox", async () => {
    await setup().view;
    expect(screen.getByTestId("sheet-archive")).toHaveTextContent("ARCHIVE");
  });

  it("delete hands the inquiry to the screen", async () => {
    const { handlers, view, inquiry } = setup();
    await view;
    await fireEvent.press(screen.getByTestId("sheet-delete"));
    expect(handlers.onDelete).toHaveBeenCalledWith(inquiry);
  });

  it("tapping outside closes it", async () => {
    const { handlers, view } = setup();
    await view;
    await fireEvent.press(screen.getByTestId("sheet-backdrop"));
    await waitFor(() => expect(handlers.onClose).toHaveBeenCalled());
  });

  it("a long message scrolls while the buttons stay put", async () => {
    await setup({ message: "x".repeat(2000) }).view;
    expect(isInside(screen.getByTestId("sheet-message") as unknown as Node, "sheet-scroll")).toBe(true);
    expect(isInside(screen.getByTestId("sheet-archive") as unknown as Node, "sheet-scroll")).toBe(false);
    expect(isInside(screen.getByTestId("sheet-delete") as unknown as Node, "sheet-scroll")).toBe(false);
  });

  it("a second tap while it's sliding away does nothing", async () => {
    const { handlers, view, inquiry } = setup();
    await view;
    await fireEvent.press(screen.getByTestId("sheet-archive"));
    await fireEvent.press(screen.getByTestId("sheet-archive"));
    await fireEvent.press(screen.getByTestId("sheet-backdrop"));
    await act(() => new Promise((r) => setTimeout(r, 800)));
    expect(handlers.onArchive).toHaveBeenCalledTimes(1);
    expect(handlers.onArchive).toHaveBeenCalledWith(inquiry);
    expect(handlers.onClose).not.toHaveBeenCalled();
  });
});
