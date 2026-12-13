import { render, screen } from "@testing-library/react-native";
import { DevStatusLine } from "../components/DevStatusLine";
import { darkTheme, lightTheme } from "../theme/brand";

let mockOnline: boolean | null = null;
jest.mock("../data/presence", () => ({ useDevOnline: () => mockOnline }));

const dotColour = () => {
  const row = screen.getByTestId("dev-status");
  const dot = screen.getByTestId("dev-status-dot");
  expect(row).toBeTruthy();
  return dot.props.style.backgroundColor;
};

describe("DevStatusLine", () => {
  it("says Dev is online, with a green dot", async () => {
    mockOnline = true;
    await render(<DevStatusLine />);
    expect(screen.getByText("Dev is online!")).toBeTruthy();
    expect([lightTheme.online, darkTheme.online]).toContain(dotColour());
  });

  it("says Dev is offline but people can still write, with a red dot", async () => {
    mockOnline = false;
    await render(<DevStatusLine />);
    expect(screen.getByText("Dev is offline, but you can still send your report and concerns!")).toBeTruthy();
    expect(dotColour()).toBe(lightTheme.accent);
  });

  it("says nothing while the status is unknown", async () => {
    mockOnline = null;
    await render(<DevStatusLine />);
    expect(screen.queryByTestId("dev-status")).toBeNull();
  });
});
