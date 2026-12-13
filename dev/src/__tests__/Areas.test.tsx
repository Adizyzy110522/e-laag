import { Alert } from "react-native";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { usePreventRemove } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import Areas from "../../app/areas/index";
import AreaPlaces from "../../app/areas/[areaId]";
import { places as samples } from "../../../mobile/src/data/mock";
import { fakeApi, renderApp, resetKit, signedIn } from "./testkit";

const count = (area: string) => samples.filter((p) => p.areaId === area).length;

const LOGO = "https://api.test/v1/photos/1700000000000-abcdefgh.png";
const COVER = "https://api.test/v1/photos/1700000000002-covercov.jpg";
const saved = [
  { id: "matalom", name: "Matalom", shown: true, logo: LOGO },
  { id: "bato", name: "Bato", shown: true, cover: COVER },
  { id: "hilongos", name: "Hilongos", shown: false },
];
const rowOrder = () => screen.getAllByTestId(/^town-row-/).map((n) => n.props.testID.replace("town-row-", ""));
const holding = () => jest.mocked(usePreventRemove).mock.calls.at(-1)?.[0];
const lastAlert = () => jest.mocked(Alert.alert).mock.calls.at(-1)!;

describe("Municipalities: the one town list", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.mocked(router.push).mockClear();
    jest.mocked(usePreventRemove).mockClear();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    fakeApi.listPlaces.mockResolvedValue({ version: 1, places: samples });
    fakeApi.listEvents.mockResolvedValue({ version: 1, events: [] });
    fakeApi.listTowns.mockResolvedValue({ version: 5, towns: saved });
    fakeApi.saveTowns.mockImplementation(async (towns: unknown) => ({ version: 6, towns }));
    fakeApi.uploadPhoto.mockResolvedValue("https://api.test/v1/photos/1700000000001-newphoto.jpg");
  });
  afterEach(() => jest.restoreAllMocks());

  it("lists the towns in order, with logo, cover, place count and whether each shows", async () => {
    await renderApp(<Areas />);
    await waitFor(() => expect(rowOrder()).toEqual(["matalom", "bato", "hilongos"]));
    expect(within(screen.getByTestId("town-row-bato")).getByText(`${count("bato")} places`)).toBeTruthy();
    expect(screen.getByTestId("logo-image-matalom").props.source).toEqual({ uri: LOGO });
    expect(screen.getByTestId("cover-image-bato").props.source).toEqual({ uri: COVER });
    expect(screen.queryByTestId("cover-image-matalom")).toBeNull();
    expect(screen.getByTestId("shown-matalom")).toHaveTextContent("SHOWN");
    expect(screen.getByTestId("shown-hilongos")).toHaveTextContent("HIDDEN");
  });

  it("opens a town's places from its name", async () => {
    await renderApp(<Areas />);
    await fireEvent.press(await screen.findByTestId("open-bato"));
    expect(router.push).toHaveBeenCalledWith("/areas/bato");
  });

  it("adds a town from the picker, hidden, at the end", async () => {
    await renderApp(<Areas />);
    await waitFor(() => screen.getByTestId("town-row-bato"));
    await fireEvent.press(screen.getByTestId("add-town"));
    // Towns already listed aren't offered again.
    expect(screen.queryByTestId("pick-town-bato")).toBeNull();
    await fireEvent.changeText(screen.getByTestId("town-search"), "taba");
    expect(screen.queryByTestId("pick-town-abuyog")).toBeNull();
    await fireEvent.press(screen.getByTestId("pick-town-tabango"));
    expect(rowOrder()).toEqual(["matalom", "bato", "hilongos", "tabango"]);
    expect(screen.getByTestId("shown-tabango")).toHaveTextContent("HIDDEN");
    expect(holding()).toBe(true);
  });

  it("offers REMOVE only for a town with no places or events, and asks first", async () => {
    fakeApi.listEvents.mockResolvedValue({ version: 1, events: [{ id: "e1", areaId: "hilongos" }] });
    fakeApi.listTowns.mockResolvedValue({ version: 5, towns: [...saved, { id: "tabango", name: "Tabango", shown: false }] });
    await renderApp(<Areas />);
    await waitFor(() => screen.getByTestId("town-row-tabango"));
    expect(screen.queryByTestId("remove-bato")).toBeNull();
    expect(screen.queryByTestId("remove-hilongos")).toBeNull();
    await fireEvent.press(screen.getByTestId("remove-tabango"));
    expect(lastAlert()[0]).toBe("Remove Tabango?");
    await act(async () => lastAlert()[2]!.find((b) => b.text === "Remove")!.onPress?.());
    expect(rowOrder()).toEqual(["matalom", "bato", "hilongos"]);
  });

  it("moves a town up and down, with the arrows off at the ends", async () => {
    await renderApp(<Areas />);
    await waitFor(() => screen.getByTestId("town-row-bato"));
    expect(screen.getByTestId("up-matalom")).toBeDisabled();
    expect(screen.getByTestId("down-hilongos")).toBeDisabled();
    await fireEvent.press(screen.getByTestId("up-hilongos"));
    expect(rowOrder()).toEqual(["matalom", "hilongos", "bato"]);
  });

  it("keeps Save off until something changes", async () => {
    await renderApp(<Areas />);
    await waitFor(() => screen.getByTestId("town-row-bato"));
    expect(screen.getByTestId("save")).toBeDisabled();
    expect(holding()).toBe(false);
    await fireEvent.press(screen.getByTestId("shown-bato"));
    expect(screen.getByTestId("save")).toBeEnabled();
    expect(holding()).toBe(true);
  });

  it("picks a cover at a wide crop and saves everything, uploading new photos first", async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///picked/m.jpg" }] } as never);
    await renderApp(<Areas />);
    await waitFor(() => screen.getByTestId("town-row-bato"));
    await fireEvent.press(screen.getByTestId("cover-matalom"));
    await waitFor(() => screen.getByTestId("cover-image-matalom"));
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ allowsEditing: true, aspect: [16, 9] }));
    await fireEvent.press(screen.getByTestId("save"));
    await waitFor(() => expect(fakeApi.saveTowns).toHaveBeenCalled());
    expect(fakeApi.uploadPhoto).toHaveBeenCalledWith(expect.stringMatching(/\.jpg$/));
    expect(fakeApi.saveTowns).toHaveBeenCalledWith([
      { ...saved[0], cover: "https://api.test/v1/photos/1700000000001-newphoto.jpg" },
      saved[1],
      saved[2],
    ]);
    await waitFor(() => expect(screen.getByText("Saved.")).toBeTruthy());
    expect(screen.getByTestId("save")).toBeDisabled();
  });

  it("shows why a save was refused", async () => {
    const why = { towns: "Bato still has places or events. Hide it instead, or move them first." };
    fakeApi.saveTowns.mockRejectedValue(new (require("../api").ApiError)("invalid", why));
    await renderApp(<Areas />);
    await waitFor(() => screen.getByTestId("town-row-bato"));
    await fireEvent.press(screen.getByTestId("shown-bato"));
    await fireEvent.press(screen.getByTestId("save"));
    expect(await screen.findByText(why.towns)).toBeTruthy();
  });

  it("says so when the towns can't load", async () => {
    fakeApi.listTowns.mockRejectedValue(new (require("../api").ApiError)("offline"));
    await renderApp(<Areas />);
    expect(await screen.findByText("No connection, try again.")).toBeTruthy();
    expect(screen.getByTestId("retry")).toBeTruthy();
  });
});

describe("A town's places", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.mocked(router.push).mockClear();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    fakeApi.listPlaces.mockResolvedValue({ version: 1, places: samples });
  });
  afterEach(() => jest.restoreAllMocks());

  it("an area shows only its own places, and opens one to edit", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ areaId: "bato" } as never);
    await renderApp(<AreaPlaces />);
    await waitFor(() => expect(screen.getAllByTestId("place-row")).toHaveLength(count("bato")));
    await fireEvent.press(screen.getAllByTestId("place-row")[0]);
    expect(router.push).toHaveBeenCalledWith("/place/bato-1");
  });

  it("delete asks first; cancel keeps the place, confirm removes it", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ areaId: "bato" } as never);
    fakeApi.deletePlace.mockResolvedValue(undefined);
    const bato1 = samples.find((p) => p.id === "bato-1")!;
    await renderApp(<AreaPlaces />);
    await fireEvent.press(await screen.findByTestId("delete-bato-1"));
    const call = jest.mocked(Alert.alert).mock.calls.at(-1)!;
    expect(call[0]).toBe(`Delete ${bato1.name}?`);
    call[2]!.find((b) => b.text === "Cancel")!.onPress?.();
    expect(fakeApi.deletePlace).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId("delete-bato-1"));
    const again = jest.mocked(Alert.alert).mock.calls.at(-1)!;
    await act(async () => again[2]!.find((b) => b.text === "Delete")!.onPress?.());
    expect(fakeApi.deletePlace).toHaveBeenCalledWith("bato-1");
    await waitFor(() => expect(screen.queryByTestId("delete-bato-1")).toBeNull());
    expect(screen.getAllByTestId("place-row")).toHaveLength(count("bato") - 1);
  });
});
