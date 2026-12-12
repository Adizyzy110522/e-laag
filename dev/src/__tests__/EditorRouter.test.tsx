// These tests use the real expo-router navigator (not the stand-in from jest.setup.js), because
// the phone's back button and the sign-in redirect only behave truthfully with real navigation.
jest.unmock("expo-router");

import { Alert, Text } from "react-native";
import { router, Stack } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import Editor from "../../app/place/[id]";
import SignIn from "../../app/sign-in";
import { AuthGate } from "../AuthGate";
import { ApiError } from "../api";
import { SessionProvider } from "../session";
import { ThemeProvider } from "../theme";
import { places as samples } from "../../../mobile/src/data/mock";
import { fakeApi, resetKit, signedIn } from "./testkit";

const matalom3 = samples.find((p) => p.id === "matalom-3")!;

// The real app's shell, minus fonts and the splash screen.
function Layout() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <AuthGate>
          <Stack screenOptions={{ headerShown: false }} />
        </AuthGate>
      </SessionProvider>
    </ThemeProvider>
  );
}

// Opens the list first, then the editor on top, like the owner would.
async function openEditor() {
  await renderRouter(
    { _layout: Layout, index: () => <Text>Places list</Text>, "sign-in": SignIn, "place/[id]": Editor },
    { initialUrl: "/" },
  );
  await screen.findByText("Places list");
  await act(async () => router.push("/place/matalom-3"));
  await waitFor(() => expect(screen.getByTestId("field-name").props.value).toBe(matalom3.name));
}

const lastAlertTitle = () => jest.mocked(Alert.alert).mock.calls.at(-1)?.[0];

describe("Editor with real navigation", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    fakeApi.listPlaces.mockResolvedValue({ version: 1, places: samples });
  });
  afterEach(() => jest.restoreAllMocks());

  it("the phone's back button asks before throwing away unsaved changes", async () => {
    await openEditor();
    await fireEvent.changeText(screen.getByTestId("field-name"), "Half-typed");
    await act(async () => router.back()); // what the hardware back button does
    expect(lastAlertTitle()).toBe("Discard changes?");
    expect(screen).toHavePathname("/place/matalom-3");

    const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)![2]!;
    await act(async () => buttons.find((b) => b.text === "Discard")!.onPress!());
    await waitFor(() => expect(screen).toHavePathname("/"));
  });

  it("the phone's back button leaves quietly when nothing changed", async () => {
    await openEditor();
    await act(async () => router.back());
    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("an expired sign-in while saving goes straight to sign-in, with no discard prompt", async () => {
    fakeApi.updatePlace.mockRejectedValue(new ApiError("unauthorized"));
    await openEditor();
    await fireEvent.changeText(screen.getByTestId("field-name"), "Renamed Spot");
    await fireEvent.press(screen.getByTestId("save"));
    await waitFor(() => expect(screen).toHavePathname("/sign-in"));
    expect(screen.getByText("Your sign-in expired. Please sign in again.")).toBeTruthy();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("a successful save goes back without a discard prompt", async () => {
    fakeApi.updatePlace.mockResolvedValue(matalom3);
    await openEditor();
    await fireEvent.changeText(screen.getByTestId("field-name"), "Renamed Spot");
    await fireEvent.press(screen.getByTestId("save"));
    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});
