import * as RN from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as phoneStore from "../phoneStore";
import { cleanName, EditableName } from "../components/EditableName";
import { ThemeProvider } from "../theme";

const show = () => render(<ThemeProvider><EditableName /></ThemeProvider>);
const savedName = (name: string | null) =>
  jest.spyOn(phoneStore, "readSetting").mockImplementation((k) => (k === "elaag-dev-name" ? name : null));

describe("EditableName", () => {
  let write: jest.SpyInstance;
  beforeEach(() => {
    jest.spyOn(RN, "useColorScheme").mockReturnValue("light");
    write = jest.spyOn(phoneStore, "writeSetting").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("asks for a name until one is set", async () => {
    savedName(null);
    await show();
    expect(screen.getByTestId("owner-name")).toHaveTextContent("Your name");
  });

  it("shows the saved name", async () => {
    savedName("Zy");
    await show();
    expect(screen.getByTestId("owner-name")).toHaveTextContent("Zy");
  });

  it("edits in place and saves on Done, trimmed", async () => {
    savedName("Zy");
    await show();
    await fireEvent.press(screen.getByTestId("owner-name"));
    const input = screen.getByTestId("owner-name-input");
    expect(input.props.value).toBe("Zy");
    await fireEvent.changeText(input, "  New Name  ");
    await fireEvent(input, "submitEditing");
    expect(screen.getByTestId("owner-name")).toHaveTextContent("New Name");
    expect(write).toHaveBeenCalledWith("elaag-dev-name", "New Name");
  });

  it("saves when the field loses focus too", async () => {
    savedName("Zy");
    await show();
    await fireEvent.press(screen.getByTestId("owner-name"));
    await fireEvent.changeText(screen.getByTestId("owner-name-input"), "Owner");
    await fireEvent(screen.getByTestId("owner-name-input"), "blur");
    expect(screen.getByTestId("owner-name")).toHaveTextContent("Owner");
    expect(write).toHaveBeenCalledWith("elaag-dev-name", "Owner");
  });

  it("cuts a long name to 24 characters", async () => {
    savedName(null);
    await show();
    await fireEvent.press(screen.getByTestId("owner-name"));
    await fireEvent.changeText(screen.getByTestId("owner-name-input"), "x".repeat(40));
    await fireEvent(screen.getByTestId("owner-name-input"), "submitEditing");
    expect(screen.getByTestId("owner-name")).toHaveTextContent("x".repeat(24));
    expect(write).toHaveBeenCalledWith("elaag-dev-name", "x".repeat(24));
  });

  it("goes back to the placeholder when only spaces are saved", async () => {
    savedName("Zy");
    await show();
    await fireEvent.press(screen.getByTestId("owner-name"));
    await fireEvent.changeText(screen.getByTestId("owner-name-input"), "   ");
    await fireEvent(screen.getByTestId("owner-name-input"), "submitEditing");
    expect(screen.getByTestId("owner-name")).toHaveTextContent("Your name");
    expect(write).toHaveBeenCalledWith("elaag-dev-name", "");
  });

  it("keeps the new name for now when saving fails", async () => {
    savedName("Zy");
    write.mockImplementation(() => {
      throw new Error("no storage");
    });
    await show();
    await fireEvent.press(screen.getByTestId("owner-name"));
    await fireEvent.changeText(screen.getByTestId("owner-name-input"), "Kept");
    await fireEvent(screen.getByTestId("owner-name-input"), "submitEditing");
    expect(screen.getByTestId("owner-name")).toHaveTextContent("Kept");
  });
});

describe("cleanName", () => {
  it("trims and caps at 24", () => {
    expect(cleanName(" a ")).toBe("a");
    expect(cleanName("x".repeat(30))).toBe("x".repeat(24));
  });
});
