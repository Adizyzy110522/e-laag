import { Text } from "react-native";
import { act, screen, waitFor } from "@testing-library/react-native";
import { useSession } from "../session";
import { fakeApi, memoryStore, renderApp, resetKit, signedIn } from "./testkit";

let session: ReturnType<typeof useSession>;
function Probe() {
  session = useSession();
  return <Text testID="token">{session.ready ? (session.token ?? "none") : "loading"}</Text>;
}

describe("session", () => {
  beforeEach(resetKit);

  it("a saved, unexpired session signs you in on launch", async () => {
    signedIn();
    await renderApp(<Probe />);
    await waitFor(() => expect(screen.getByTestId("token")).toHaveTextContent("tkn"));
  });

  it("an expired session is cleared on launch", async () => {
    memoryStore.set("elaag-dev-session", JSON.stringify({ token: "old", expiresAt: Date.now() - 1 }));
    await renderApp(<Probe />);
    await waitFor(() => expect(screen.getByTestId("token")).toHaveTextContent("none"));
    expect(memoryStore.has("elaag-dev-session")).toBe(false);
  });

  it("an unreadable session is treated as signed out", async () => {
    memoryStore.set("elaag-dev-session", "{not json");
    await renderApp(<Probe />);
    await waitFor(() => expect(screen.getByTestId("token")).toHaveTextContent("none"));
  });

  it("signIn saves the token; signOut clears it", async () => {
    fakeApi.signIn.mockResolvedValue({ token: "new", expiresAt: Date.now() + 1000 });
    await renderApp(<Probe />);
    await waitFor(() => expect(screen.getByTestId("token")).toHaveTextContent("none"));
    await act(() => session.signIn("pw"));
    expect(fakeApi.signIn).toHaveBeenCalledWith("pw");
    expect(screen.getByTestId("token")).toHaveTextContent("new");
    expect(JSON.parse(memoryStore.get("elaag-dev-session")!).token).toBe("new");
    await act(() => session.signOut());
    expect(screen.getByTestId("token")).toHaveTextContent("none");
    expect(memoryStore.has("elaag-dev-session")).toBe(false);
  });

  it('signOut("expired") leaves a notice for the sign-in screen', async () => {
    signedIn();
    await renderApp(<Probe />);
    await waitFor(() => expect(screen.getByTestId("token")).toHaveTextContent("tkn"));
    await act(() => session.signOut("expired"));
    expect(session.notice).toBe("Your sign-in expired. Please sign in again.");
  });
});

describe("session in local mode", () => {
  beforeEach(resetKit);

  it("is ready and signed in straight away, without a password", async () => {
    const { SessionProvider } = require("../session");
    const { ThemeProvider } = require("../theme");
    const { render } = require("@testing-library/react-native");
    await render(
      <ThemeProvider>
        <SessionProvider mode="local">
          <Probe />
        </SessionProvider>
      </ThemeProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("token")).toHaveTextContent("local"));
    expect(fakeApi.signIn).not.toHaveBeenCalled();
  });
});
