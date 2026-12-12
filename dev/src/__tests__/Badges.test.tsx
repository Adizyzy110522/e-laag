import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { usePreventRemove } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import BadgesScreen from "../../app/badges";
import { fakeApi, renderApp, resetKit, signedIn } from "./testkit";

const LOGO = "https://api.test/v1/photos/1700000000000-abcdefgh.png";
const saved = [
  { areaId: "matalom", shown: true, logo: LOGO },
  { areaId: "bato", shown: true },
  { areaId: "hilongos", shown: false },
];

const rowOrder = () => screen.getAllByTestId(/^badge-row-/).map((n) => n.props.testID.replace("badge-row-", ""));
const holding = () => jest.mocked(usePreventRemove).mock.calls.at(-1)?.[0];

describe("Badges screen", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.mocked(usePreventRemove).mockClear();
    fakeApi.listBadges.mockResolvedValue({ version: 5, badges: saved });
    fakeApi.saveBadges.mockImplementation(async (badges: unknown) => ({ version: 6, badges }));
    fakeApi.uploadPhoto.mockResolvedValue("https://api.test/v1/photos/1700000000001-newlogo1.png");
  });

  it("lists every town's badge in order, with its logo or initial and whether it shows", async () => {
    await renderApp(<BadgesScreen />);
    await waitFor(() => expect(rowOrder()).toEqual(["matalom", "bato", "hilongos"]));
    expect(screen.getByTestId("badge-logo-matalom").props.source).toEqual({ uri: LOGO });
    expect(screen.getByTestId("badge-initial-bato")).toHaveTextContent("B");
    expect(screen.getByTestId("badge-shown-matalom")).toHaveTextContent("SHOWN");
    expect(screen.getByTestId("badge-shown-hilongos")).toHaveTextContent("HIDDEN");
  });

  it("paints the Carmine circle only behind an initial, never behind a (maybe see-through) logo", async () => {
    await renderApp(<BadgesScreen />);
    await waitFor(() => screen.getByTestId("badge-row-bato"));
    const fill = (id: string) => require("react-native").StyleSheet.flatten(screen.getByTestId(`badge-pick-${id}`).props.style).backgroundColor;
    expect(fill("matalom")).toBe("transparent");
    expect(fill("bato")).not.toBe("transparent");
  });

  it("keeps Save off until something changes", async () => {
    await renderApp(<BadgesScreen />);
    await waitFor(() => screen.getByTestId("badge-row-bato"));
    expect(screen.getByTestId("save")).toBeDisabled();
    expect(holding()).toBe(false);
    await fireEvent.press(screen.getByTestId("badge-shown-bato"));
    expect(screen.getByTestId("save")).toBeEnabled();
    // Leaving now would ask "Discard changes?" first.
    expect(holding()).toBe(true);
  });

  it("moves a badge up and down, with the arrows off at the ends", async () => {
    await renderApp(<BadgesScreen />);
    await waitFor(() => screen.getByTestId("badge-row-bato"));
    expect(screen.getByTestId("badge-up-matalom")).toBeDisabled();
    expect(screen.getByTestId("badge-down-hilongos")).toBeDisabled();
    await fireEvent.press(screen.getByTestId("badge-up-hilongos"));
    expect(rowOrder()).toEqual(["matalom", "hilongos", "bato"]);
    await fireEvent.press(screen.getByTestId("badge-down-matalom"));
    expect(rowOrder()).toEqual(["hilongos", "matalom", "bato"]);
  });

  it("removes a logo, back to the initial", async () => {
    await renderApp(<BadgesScreen />);
    await waitFor(() => screen.getByTestId("badge-logo-matalom"));
    await fireEvent.press(screen.getByTestId("badge-remove-matalom"));
    expect(screen.queryByTestId("badge-logo-matalom")).toBeNull();
    expect(screen.getByTestId("badge-initial-matalom")).toHaveTextContent("M");
  });

  it("saves the whole list, uploading a newly picked logo first", async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///picked/bato.jpg" }],
    } as never);
    await renderApp(<BadgesScreen />);
    await waitFor(() => screen.getByTestId("badge-row-bato"));
    await fireEvent.press(screen.getByTestId("badge-pick-bato"));
    await waitFor(() => screen.getByTestId("badge-logo-bato"));
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ allowsEditing: true, aspect: [1, 1] }));
    await fireEvent.press(screen.getByTestId("badge-shown-hilongos"));
    await fireEvent.press(screen.getByTestId("save"));
    await waitFor(() => expect(fakeApi.saveBadges).toHaveBeenCalled());
    expect(fakeApi.uploadPhoto).toHaveBeenCalledWith(expect.stringMatching(/\.png$/));
    expect(fakeApi.saveBadges).toHaveBeenCalledWith([
      { areaId: "matalom", shown: true, logo: LOGO },
      { areaId: "bato", shown: true, logo: "https://api.test/v1/photos/1700000000001-newlogo1.png" },
      { areaId: "hilongos", shown: true },
    ]);
    await waitFor(() => expect(screen.getByTestId("save")).toBeDisabled());
    expect(screen.getByText("Saved.")).toBeTruthy();
  });

  it("says so when the badges can't load", async () => {
    fakeApi.listBadges.mockRejectedValue(new (require("../api").ApiError)("offline"));
    await renderApp(<BadgesScreen />);
    await waitFor(() => screen.getByText("No connection, try again."));
    expect(screen.getByTestId("retry")).toBeTruthy();
  });
});
