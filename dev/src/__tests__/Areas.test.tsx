import { Alert } from "react-native";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import Areas from "../../app/areas/index";
import AreaPlaces from "../../app/areas/[areaId]";
import { places as samples } from "../../../mobile/src/data/mock";
import { fakeApi, renderApp, resetKit, signedIn } from "./testkit";

const count = (area: string) => samples.filter((p) => p.areaId === area).length;

describe("Municipalities", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.mocked(router.push).mockClear();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    fakeApi.listPlaces.mockResolvedValue({ version: 1, places: samples });
  });
  afterEach(() => jest.restoreAllMocks());

  it("lists each area with its number of places, and opens it", async () => {
    await renderApp(<Areas />);
    await waitFor(() => expect(within(screen.getByTestId("area-bato")).getByText(`${count("bato")} places`)).toBeTruthy());
    expect(screen.getByTestId("area-matalom")).toBeTruthy();
    expect(screen.getByTestId("area-hilongos")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("area-bato"));
    expect(router.push).toHaveBeenCalledWith("/areas/bato");
  });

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
