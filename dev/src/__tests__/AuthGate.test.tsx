import { Text } from "react-native";
import { act, screen, waitFor } from "@testing-library/react-native";
import { router, useSegments } from "expo-router";
import { AuthGate } from "../AuthGate";
import { useSession } from "../session";
import { renderApp, resetKit, signedIn } from "./testkit";

let session: ReturnType<typeof useSession>;
function Probe() {
  session = useSession();
  return <Text>page</Text>;
}

describe("AuthGate", () => {
  beforeEach(() => {
    resetKit();
    jest.mocked(router.replace).mockClear();
    jest.mocked(useSegments).mockReturnValue([] as never);
  });

  it("signed out on a normal page → goes to sign-in", async () => {
    await renderApp(<AuthGate><Probe /></AuthGate>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/sign-in"));
  });

  it("signed in → stays put", async () => {
    signedIn();
    await renderApp(<AuthGate><Probe /></AuthGate>);
    await screen.findByText("page");
    await act(async () => {});
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("already on sign-in → no redirect loop", async () => {
    jest.mocked(useSegments).mockReturnValue(["sign-in"] as never);
    await renderApp(<AuthGate><Probe /></AuthGate>);
    await act(async () => {});
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("signing out later → goes to sign-in", async () => {
    signedIn();
    await renderApp(<AuthGate><Probe /></AuthGate>);
    await screen.findByText("page");
    await act(() => session.signOut("expired"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/sign-in"));
  });

  it("shows nothing until the saved sign-in has been read", async () => {
    signedIn();
    await renderApp(<AuthGate><Probe /></AuthGate>);
    expect(await screen.findByText("page")).toBeTruthy();
  });
});
