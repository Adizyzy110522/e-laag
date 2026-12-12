import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import SignIn from "../../app/sign-in";
import { ApiError } from "../api";
import { fakeApi, renderApp, resetKit } from "./testkit";

async function typeAndSubmit(pw = "secret") {
  await renderApp(<SignIn />);
  await fireEvent.changeText(await screen.findByTestId("password"), pw);
  await fireEvent.press(screen.getByTestId("sign-in"));
}

describe("Sign-in screen", () => {
  beforeEach(() => {
    resetKit();
    jest.mocked(router.replace).mockClear();
  });

  it("shows the app's name", async () => {
    await renderApp(<SignIn />);
    expect(await screen.findByText("E-laag: Dev")).toBeTruthy();
  });

  it("a wrong password says so and keeps the field filled", async () => {
    fakeApi.signIn.mockRejectedValue(new ApiError("wrong_password"));
    await typeAndSubmit("nope");
    expect(await screen.findByText("That password isn't right.")).toBeTruthy();
    expect(screen.getByTestId("password").props.value).toBe("nope");
  });

  it("too many tries says how long to wait", async () => {
    fakeApi.signIn.mockRejectedValue(new ApiError("rate_limited", undefined, 600));
    await typeAndSubmit();
    expect(await screen.findByText("Too many tries. Try again in 10 minutes.")).toBeTruthy();
  });

  it("no connection says so", async () => {
    fakeApi.signIn.mockRejectedValue(new ApiError("offline"));
    await typeAndSubmit();
    expect(await screen.findByText("No connection, try again.")).toBeTruthy();
  });

  it("the button is disabled while empty or while signing in", async () => {
    // Hold the request open until the end of the test.
    let finish!: (v: unknown) => void;
    fakeApi.signIn.mockReturnValue(new Promise((r) => (finish = r)));
    await renderApp(<SignIn />);
    expect((await screen.findByTestId("sign-in")).props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("password"), "pw");
    expect(screen.getByTestId("sign-in").props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(screen.getByTestId("sign-in"));
    expect(screen.getByTestId("sign-in").props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId("sign-in"));
    expect(fakeApi.signIn).toHaveBeenCalledTimes(1);
    await act(async () => finish({ token: "t", expiresAt: Date.now() + 1000 }));
  });

  it("success goes to the places list", async () => {
    fakeApi.signIn.mockResolvedValue({ token: "t", expiresAt: Date.now() + 1000 });
    await typeAndSubmit();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });
});
