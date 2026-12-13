import { screen, waitFor, within } from "@testing-library/react-native";
import Stats from "../../app/stats";
import { fakeApi, renderApp, resetKit, sampleStats, signedIn } from "./testkit";

describe("Stats", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
  });

  it("shows users, installs and downloads, with a note on downloads", async () => {
    await renderApp(<Stats />);
    await waitFor(() => expect(screen.getByTestId("stat-live")).toHaveTextContent("3"));
    expect(screen.getByTestId("stat-installs")).toHaveTextContent("128");
    expect(screen.getByTestId("stat-downloads")).toHaveTextContent("0");
    expect(screen.getByText("Counted once the website is up.")).toBeTruthy();
  });

  it("splits storage by bucket, with what's used and what's free", async () => {
    await renderApp(<Stats />);
    const photos = await screen.findByTestId("bucket-e-laag-photos");
    expect(within(photos).getByText("E-Laag photos")).toBeTruthy();
    expect(within(photos).getByText("900 MB")).toBeTruthy();
    const gallery = screen.getByTestId("bucket-cazmirecreates");
    expect(within(gallery).getByText("Cazmire Creates")).toBeTruthy();
    expect(within(gallery).getByText("300 MB")).toBeTruthy();
    expect(screen.getByTestId("storage-free")).toHaveTextContent("8.8 GB");
    expect(screen.getByTestId("storage-total")).toHaveTextContent("1.2 / 10 GB");
  });

  it("explains a missing storage reading, with no bucket rows", async () => {
    fakeApi.getStats.mockResolvedValue(sampleStats({ storage: null }));
    await renderApp(<Stats />);
    expect(await screen.findByTestId("storage-missing")).toHaveTextContent(
      "Storage needs the Cloudflare access key. See the README.",
    );
    expect(screen.queryByTestId(/^bucket-/)).toBeNull();
  });

  it("shows the database size against its limit", async () => {
    await renderApp(<Stats />);
    await waitFor(() => expect(screen.getByTestId("database-size")).toHaveTextContent("111 KB / 500 MB"));
  });
});
