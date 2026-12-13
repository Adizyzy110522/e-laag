import { Alert } from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import Editor from "../../app/place/[id]";
import { ApiError } from "../api";
import { places as samples } from "../../../mobile/src/data/mock";
import * as ImagePicker from "expo-image-picker";
import { fakeApi, memoryStore, renderApp, resetKit, signedIn } from "./testkit";

const matalom3 = samples.find((p) => p.id === "matalom-3")!;

// Opens the editor for an id ("new" for a blank form) and waits until it's ready.
async function open(id: string) {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id } as never);
  await renderApp(<Editor />);
  await screen.findByTestId("save");
  if (id !== "new") await waitFor(() => expect(screen.getByTestId("field-name").props.value).not.toBe(""));
}

const type = async (testID: string, text: string) => fireEvent.changeText(screen.getByTestId(testID), text);
const press = async (testID: string) => fireEvent.press(screen.getByTestId(testID));

// Presses a button in the most recent Alert by its label.
function pressAlert(label: string) {
  const calls = jest.mocked(Alert.alert).mock.calls;
  const buttons = calls[calls.length - 1][2] ?? [];
  const b = buttons.find((x) => x.text === label);
  if (!b) throw new Error(`no alert button "${label}"`);
  b.onPress?.();
}

// Taps the map the way the owner would (the stand-in map reports these coordinates).
async function tapMap(lng: number, lat: number, street?: string) {
  require("@maplibre/maplibre-react-native").__setFeatures(street ? [{ properties: { name: street, kind: "minor_road" } }] : []);
  const map = await screen.findByTestId("map");
  await act(async () => map.props.onPress({ nativeEvent: { lngLat: [lng, lat], point: [50, 50] } }));
}

async function fillRequired() {
  await type("field-name", "  Kuya's Grill  ");
  await press("chip-type-Restaurant");
  await press("chip-area-bato");
  await type("field-address", "Poblacion, Bato");
  await tapMap(124.79, 10.33);
}

describe("Place editor", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.mocked(router.back).mockClear();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    fakeApi.listPlaces.mockResolvedValue({ version: 1, places: samples });
    fakeApi.uploadPhoto.mockImplementation(async () => "https://api.test/v1/photos/1765500000000-abcdefgh.jpg");
  });
  afterEach(() => jest.restoreAllMocks());

  it("the page holds still while a finger is on the map", async () => {
    await open("new");
    const area = await screen.findByTestId("map-touch");
    await fireEvent(area, "touchStart");
    expect(screen.getByTestId("editor-scroll").props.scrollEnabled).toBe(false);
    await fireEvent(area, "touchEnd");
    expect(screen.getByTestId("editor-scroll").props.scrollEnabled).toBe(true);
  });

  // Android 12+ stretches a page pulled past its end; with the live map preview in it, the owner saw
  // the page blink on a real phone. The editor stops at its edges instead of stretching.
  it("the page doesn't stretch when pulled past its end", async () => {
    await open("new");
    expect(screen.getByTestId("editor-scroll").props.overScrollMode).toBe("never");
  });

  it("new place: missing required fields show errors and send nothing", async () => {
    await open("new");
    await press("save");
    expect(await screen.findByText("Name is required.")).toBeTruthy();
    expect(screen.getByText("Type is required.")).toBeTruthy();
    expect(screen.getByText("Area is required.")).toBeTruthy();
    expect(screen.getByText("Address is required.")).toBeTruthy();
    expect(screen.getByText("Drop a pin on the map.")).toBeTruthy();
    expect(fakeApi.createPlace).not.toHaveBeenCalled();
  });

  it("new place: a valid form creates and goes back", async () => {
    fakeApi.createPlace.mockResolvedValue({ ...matalom3, id: "bato-kuyas-grill-0000" });
    await open("new");
    await fillRequired();
    await press("save");
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(fakeApi.createPlace).toHaveBeenCalledTimes(1);
    const sent = fakeApi.createPlace.mock.calls[0][0];
    expect(sent.name).toBe("Kuya's Grill");
    expect(sent.areaId).toBe("bato");
    expect(sent.location).toMatchObject({ lat: 10.33, lng: 124.79 });
    expect(sent.images).toEqual([]);
  });

  it("edit: loads the place and saves changes", async () => {
    fakeApi.updatePlace.mockResolvedValue(matalom3);
    await open("matalom-3");
    expect(screen.getByTestId("field-name").props.value).toBe(matalom3.name);
    await type("field-name", "Renamed Spot");
    await press("save");
    await waitFor(() => expect(fakeApi.updatePlace).toHaveBeenCalledTimes(1));
    expect(fakeApi.updatePlace.mock.calls[0][0]).toBe("matalom-3");
    expect(fakeApi.updatePlace.mock.calls[0][1].name).toBe("Renamed Spot");
    expect(fakeApi.updatePlace.mock.calls[0][1].images).toEqual(matalom3.images);
  });

  it("double tap sends one request", async () => {
    let finish!: (v: unknown) => void;
    fakeApi.updatePlace.mockReturnValue(new Promise((r) => (finish = r)));
    await open("matalom-3");
    await press("save");
    await press("save");
    expect(fakeApi.updatePlace).toHaveBeenCalledTimes(1);
    await act(async () => finish(matalom3));
  });

  it("offline keeps the form as typed", async () => {
    fakeApi.updatePlace.mockRejectedValue(new ApiError("offline"));
    await open("matalom-3");
    await type("field-name", "Half-typed change");
    await press("save");
    expect(await screen.findByText("No connection, try again.")).toBeTruthy();
    expect(screen.getByTestId("field-name").props.value).toBe("Half-typed change");
    expect(router.back).not.toHaveBeenCalled();
  });

  it("an expired sign-in signs out with a notice", async () => {
    fakeApi.updatePlace.mockRejectedValue(new ApiError("unauthorized"));
    await open("matalom-3");
    await press("save");
    await waitFor(() => expect(memoryStore.has("elaag-dev-session")).toBe(false));
  });

  it("server field errors show under the field", async () => {
    fakeApi.updatePlace.mockRejectedValue(
      new ApiError("invalid", { "location.address": "Address must be in Leyte." }),
    );
    await open("matalom-3");
    await press("save");
    expect(await screen.findByText("Address must be in Leyte.")).toBeTruthy();
  });

  it("a place deleted elsewhere says so", async () => {
    await open("new"); // render once so the mock is set up
    fakeApi.listPlaces.mockResolvedValue({ version: 2, places: samples.filter((p) => p.id !== "matalom-3") });
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: "matalom-3" } as never);
    await renderApp(<Editor />);
    expect(await screen.findByText("This place was deleted elsewhere.")).toBeTruthy();
    expect(screen.queryByTestId("save")).toBeNull();
    expect(screen.queryByTestId("delete")).toBeNull();
  });

  it("a failed load offers Retry instead of a blank form that could overwrite the place", async () => {
    fakeApi.listPlaces.mockRejectedValueOnce(new ApiError("offline"));
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: "matalom-3" } as never);
    await renderApp(<Editor />);
    expect(await screen.findByText("No connection, try again.")).toBeTruthy();
    expect(screen.queryByTestId("save")).toBeNull();
    expect(screen.queryByTestId("delete")).toBeNull();
    await press("retry");
    await waitFor(() => expect(screen.getByTestId("field-name").props.value).toBe(matalom3.name));
    expect(screen.queryByText("No connection, try again.")).toBeNull();
  });

  it("back waits while a save is still being sent", async () => {
    let finish!: (v: unknown) => void;
    fakeApi.updatePlace.mockReturnValue(new Promise((r) => (finish = r)));
    await open("matalom-3");
    await type("field-name", "Renamed Spot");
    await press("save");
    await press("back");
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
    await act(async () => finish(matalom3));
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  });

  it("saves clock-made hours, picked amenities and photos", async () => {
    fakeApi.createPlace.mockResolvedValue(matalom3);
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "content://gallery/1" }] } as never);
    await open("new");
    await fillRequired();
    await press("hours-add");
    await press("amenity-beach");
    await press("photo-add-gallery");
    await waitFor(() => expect(screen.getByTestId("photo-0")).toBeTruthy());
    await press("save");
    await waitFor(() => expect(fakeApi.createPlace).toHaveBeenCalled());
    const sent = fakeApi.createPlace.mock.calls[0][0];
    expect(sent.hours).toEqual([{ label: "Daytime", time: "8:00 AM – 5:00 PM" }]);
    expect(sent.amenities).toEqual(["beach"]);
    expect(sent.images).toEqual(["https://api.test/v1/photos/1765500000000-abcdefgh.jpg"]);
  });

  it("uploads a phone photo, shrunk, before saving the place", async () => {
    fakeApi.createPlace.mockResolvedValue(matalom3);
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "content://gallery/1" }] } as never);
    await open("new");
    await fillRequired();
    await press("photo-add-gallery");
    await waitFor(() => expect(screen.getByTestId("photo-0")).toBeTruthy());
    await press("save");
    await waitFor(() => expect(fakeApi.createPlace).toHaveBeenCalled());
    expect(fakeApi.uploadPhoto).toHaveBeenCalledTimes(1);
    expect(fakeApi.uploadPhoto.mock.calls[0][0]).toMatch(/^file:\/\/\/cache\/shrunk-.+\.jpg$/);
  });

  it("shows upload progress on the Save button", async () => {
    let finish: (url: string) => void = () => {};
    fakeApi.uploadPhoto.mockImplementation(() => new Promise<string>((r) => (finish = r)));
    fakeApi.createPlace.mockResolvedValue(matalom3);
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "content://gallery/1" }] } as never);
    await open("new");
    await fillRequired();
    await press("photo-add-gallery");
    await waitFor(() => expect(screen.getByTestId("photo-0")).toBeTruthy());
    await press("save");
    await waitFor(() => expect(screen.getByText("Uploading 1/1…")).toBeTruthy());
    await act(async () => finish("https://api.test/v1/photos/1765500000000-abcdefgh.jpg"));
    await waitFor(() => expect(fakeApi.createPlace).toHaveBeenCalled());
  });

  it("a failed upload says so and saves nothing; trying again doesn't re-send what made it", async () => {
    fakeApi.createPlace.mockResolvedValue(matalom3);
    let n = 0;
    jest
      .mocked(ImagePicker.launchImageLibraryAsync)
      .mockImplementation(async () => ({ canceled: false, assets: [{ uri: `content://gallery/${++n}` }] }) as never);
    fakeApi.uploadPhoto
      .mockResolvedValueOnce("https://api.test/v1/photos/1765500000000-aaaaaaaa.jpg")
      .mockRejectedValueOnce(new ApiError("offline"));
    await open("new");
    await fillRequired();
    await press("photo-add-gallery");
    await waitFor(() => expect(screen.getByTestId("photo-0")).toBeTruthy());
    await press("photo-add-gallery");
    await waitFor(() => expect(screen.getByTestId("photo-1")).toBeTruthy());
    await press("save");
    await screen.findByText("Couldn't upload a photo. Check your connection and try again.");
    expect(fakeApi.createPlace).not.toHaveBeenCalled();
    expect(fakeApi.uploadPhoto).toHaveBeenCalledTimes(2);

    fakeApi.uploadPhoto.mockResolvedValueOnce("https://api.test/v1/photos/1765500000000-bbbbbbbb.jpg");
    await press("save");
    await waitFor(() => expect(fakeApi.createPlace).toHaveBeenCalled());
    expect(fakeApi.uploadPhoto).toHaveBeenCalledTimes(3);
    expect(fakeApi.createPlace.mock.calls[0][0].images).toEqual([
      "https://api.test/v1/photos/1765500000000-aaaaaaaa.jpg",
      "https://api.test/v1/photos/1765500000000-bbbbbbbb.jpg",
    ]);
  });

  it("a pin in Bato sets the area and fills the address from the street", async () => {
    await open("new");
    await tapMap(124.7882, 10.3291, "Rizal Street");
    await waitFor(() => expect(screen.getByTestId("field-address").props.value).toBe("Rizal Street, Bato"));
    expect(screen.getByTestId("chip-area-bato").props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId("pin-details")).toHaveTextContent("Bato · Rizal Street · Lat 10.3291 · Lng 124.7882");
  });

  it("offers every listed town, marking hidden ones, and a pin there picks it", async () => {
    fakeApi.listTowns.mockResolvedValue({
      version: 1,
      towns: [{ id: "bato", name: "Bato", shown: true }, { id: "tabango", name: "Tabango", shown: false }],
    });
    await open("new");
    expect(await screen.findByTestId("chip-area-tabango")).toHaveTextContent("Tabango (hidden)");
    expect(screen.getByTestId("chip-area-bato")).toHaveTextContent("Bato");
    expect(screen.queryByTestId("chip-area-matalom")).toBeNull();
    await tapMap(124.4, 11.31);
    await waitFor(() => expect(screen.getByTestId("chip-area-tabango").props.accessibilityState).toMatchObject({ selected: true }));
  });

  it("a pin outside E-Laag's towns keeps the area and says so", async () => {
    await open("new");
    await press("chip-area-matalom");
    await tapMap(124.9507, 10.6739);
    expect(await screen.findByText("Abuyog isn't one of E-Laag's towns yet.")).toBeTruthy();
    expect(screen.getByTestId("chip-area-matalom").props.accessibilityState).toMatchObject({ selected: true });
  });

  it("a pin at sea says it's outside the towns on the map", async () => {
    await open("new");
    await tapMap(124.5, 10.3);
    expect(await screen.findByText("This pin is outside the towns on the map.")).toBeTruthy();
  });

  it("an address the owner typed is never overwritten by a later pin", async () => {
    await open("new");
    await tapMap(124.7882, 10.3291, "Rizal Street");
    await waitFor(() => expect(screen.getByTestId("field-address").props.value).toBe("Rizal Street, Bato"));
    await tapMap(124.7882, 10.3291, "Burgos Street");
    await waitFor(() => expect(screen.getByTestId("field-address").props.value).toBe("Burgos Street, Bato"));
    await type("field-address", "Purok 3, Brgy. Poblacion, Bato");
    await tapMap(124.7615, 10.1917, "Main Road");
    expect(screen.getByTestId("field-address").props.value).toBe("Purok 3, Brgy. Poblacion, Bato");
  });

  it("TODAY fills the verified date", async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 11, 9), doNotFake: ["setTimeout", "setInterval", "queueMicrotask", "nextTick", "setImmediate"] });
    try {
      await open("new");
      await press("today");
      expect(screen.getByTestId("field-verified").props.value).toBe("December 11, 2026");
    } finally {
      jest.useRealTimers();
    }
  });

  it("amenity and open-day toggles round-trip", async () => {
    fakeApi.createPlace.mockResolvedValue(matalom3);
    await open("new");
    await fillRequired();
    await press("amenity-wifi");
    await press("day-1");
    await press("save");
    await waitFor(() => expect(fakeApi.createPlace).toHaveBeenCalled());
    expect(fakeApi.createPlace.mock.calls[0][0].amenities).toEqual(["wifi"]);
    expect(fakeApi.createPlace.mock.calls[0][0].openDays).toEqual([1]);
  });

  it("Other facilities says it's only for what the amenity icons don't cover", async () => {
    await open("new");
    expect(screen.getByText("Other facilities")).toBeTruthy();
    expect(screen.getByText("Only what the amenity icons don't cover.")).toBeTruthy();
    expect(screen.queryByText("Facilities")).toBeNull();
  });

  it("list rows can be added and removed", async () => {
    fakeApi.createPlace.mockResolvedValue(matalom3);
    await open("new");
    await fillRequired();
    await press("facilities-add");
    await type("facilities-0", "Boat rental");
    await press("facilities-add");
    await type("facilities-1", "Rooms");
    await press("facilities-remove-0");
    await press("fees-add");
    await type("fees-0-a", "Entrance");
    await type("fees-0-b", "₱50");
    await press("save");
    await waitFor(() => expect(fakeApi.createPlace).toHaveBeenCalled());
    expect(fakeApi.createPlace.mock.calls[0][0].facilities).toEqual(["Rooms"]);
    expect(fakeApi.createPlace.mock.calls[0][0].fees).toEqual([{ label: "Entrance", amount: "₱50" }]);
  });

  it("delete asks first, naming the place", async () => {
    fakeApi.deletePlace.mockResolvedValue(undefined);
    await open("matalom-3");
    await press("delete");
    expect(jest.mocked(Alert.alert).mock.calls.at(-1)![0]).toBe(`Delete ${matalom3.name}?`);
    pressAlert("Cancel");
    expect(fakeApi.deletePlace).not.toHaveBeenCalled();
    await press("delete");
    await act(async () => pressAlert("Delete"));
    await waitFor(() => expect(fakeApi.deletePlace).toHaveBeenCalledWith("matalom-3"));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
  });

  it("a new place has no delete button", async () => {
    await open("new");
    expect(screen.queryByTestId("delete")).toBeNull();
  });

  it("back with unsaved changes asks first", async () => {
    await open("matalom-3");
    await type("field-name", "Changed");
    await press("back");
    expect(jest.mocked(Alert.alert).mock.calls.at(-1)![0]).toBe("Discard changes?");
    expect(router.back).not.toHaveBeenCalled();
    pressAlert("Discard");
    expect(router.back).toHaveBeenCalled();
  });

  it("back with no changes leaves straight away", async () => {
    await open("matalom-3");
    await press("back");
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(router.back).toHaveBeenCalled();
  });
});
