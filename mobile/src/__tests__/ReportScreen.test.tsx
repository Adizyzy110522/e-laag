import { act, fireEvent, render, screen } from "@testing-library/react-native";
import ReportScreen from "../../app/report";
import { sendReport } from "../services/reports";

// Route params for each test (empty = opened from Home).
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  useNavigation: () => ({ addListener: () => () => {}, dispatch: jest.fn() }),
}));
jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("../services/reports", () => ({ sendReport: jest.fn(() => Promise.resolve()) }));

const PLACE_UPDATE_HINT = "Which place, and what changed? (hours, prices, closed days, photos…)";
const NAMED_PLACE_HINT = "What changed? (hours, prices, closed days, photos…)";
const NEW_PLACE_HINT = "Place name, area, address, what it offers, opening hours, fees, social links…";

const sendMessage = async (placeholder: string) => {
  await act(async () => fireEvent.changeText(screen.getByPlaceholderText(placeholder), "Now closed on Mondays"));
  await act(async () => fireEvent.press(screen.getByText("SEND REPORT")));
};

beforeEach(() => {
  (sendReport as jest.Mock).mockClear();
  mockParams = {};
});

it("opened from a place: starts on Place update, names the place, and sends its id", async () => {
  mockParams = { type: "place_update", placeId: "matalom-1" };
  await render(<ReportScreen />);
  expect(screen.getByText("About: Sample Resort 1")).toBeTruthy();
  await sendMessage(NAMED_PLACE_HINT);
  expect(sendReport).toHaveBeenCalledWith(
    expect.objectContaining({ type: "place_update", placeId: "matalom-1", message: "Now closed on Mondays" }),
  );
});

it("opened from Home: starts on New place, no place named, no place id sent", async () => {
  await render(<ReportScreen />);
  expect(screen.queryByText(/^About:/)).toBeNull();
  await sendMessage(NEW_PLACE_HINT);
  const sent = (sendReport as jest.Mock).mock.calls[0][0];
  expect(sent.type).toBe("new_place");
  expect(sent.placeId).toBeUndefined();
});

it("unknown type or place in the link: falls back to New place with no place", async () => {
  mockParams = { type: "nonsense", placeId: "nope" };
  await render(<ReportScreen />);
  expect(screen.queryByText(/^About:/)).toBeNull();
  await sendMessage(NEW_PLACE_HINT);
  const sent = (sendReport as jest.Mock).mock.calls[0][0];
  expect(sent.type).toBe("new_place");
  expect(sent.placeId).toBeUndefined();
});

it("opened from a place, then switched to another type: the place is dropped", async () => {
  mockParams = { type: "place_update", placeId: "matalom-1" };
  await render(<ReportScreen />);
  await act(async () => fireEvent.press(screen.getByText("App bug")));
  expect(screen.queryByText(/^About:/)).toBeNull();
  await sendMessage("What happened, which screen, and what did you expect?");
  const sent = (sendReport as jest.Mock).mock.calls[0][0];
  expect(sent.type).toBe("app_bug");
  expect(sent.placeId).toBeUndefined();
});

it("a place in the link without the Place update type: no place shown or sent", async () => {
  mockParams = { placeId: "matalom-1" };
  await render(<ReportScreen />);
  expect(screen.queryByText(/^About:/)).toBeNull();
  await sendMessage(NEW_PLACE_HINT);
  expect((sendReport as jest.Mock).mock.calls[0][0].placeId).toBeUndefined();
});

it("with the place already named, the hint just asks what changed", async () => {
  mockParams = { type: "place_update", placeId: "matalom-1" };
  await render(<ReportScreen />);
  expect(screen.getByPlaceholderText(NAMED_PLACE_HINT)).toBeTruthy();
});

it("Place update picked by hand (no place named) still asks which place", async () => {
  await render(<ReportScreen />);
  await act(async () => fireEvent.press(screen.getByText("Place update")));
  expect(screen.getByPlaceholderText(PLACE_UPDATE_HINT)).toBeTruthy();
});
