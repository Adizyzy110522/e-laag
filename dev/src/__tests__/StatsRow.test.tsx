import * as RN from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { lightTheme } from "../../../shared/theme";
import type { Stats } from "../../../shared/stats";
import * as phoneStore from "../phoneStore";
import { StatsRow } from "../components/StatsRow";
import { ThemeProvider } from "../theme";
import { sampleStats } from "./testkit";

const show = (stats: Stats | null, onPress = jest.fn()) =>
  render(<ThemeProvider><StatsRow stats={stats} onPress={onPress} /></ThemeProvider>);

const withBuckets = (a: number, b: number) =>
  sampleStats({
    storage: {
      limitBytes: 10_000_000_000,
      measuredAt: null,
      buckets: [
        { name: "e-laag-photos", bytes: a, objects: 1 },
        { name: "cazmirecreates", bytes: b, objects: 1 },
      ],
    },
  });

const colourOf = (id: string) => {
  const style = screen.getByTestId(id).props.style;
  return (Array.isArray(style) ? Object.assign({}, ...style.flat()) : style).color;
};

describe("StatsRow", () => {
  beforeEach(() => {
    jest.spyOn(RN, "useColorScheme").mockReturnValue("light");
    jest.spyOn(phoneStore, "readSetting").mockReturnValue(null);
  });
  afterEach(() => jest.restoreAllMocks());

  it("shows the three numbers with their labels and notes", async () => {
    await show(sampleStats());
    expect(screen.getByTestId("stats-live")).toHaveTextContent("3");
    expect(screen.getByTestId("stats-installs")).toHaveTextContent("128");
    expect(screen.getByTestId("stats-storage")).toHaveTextContent("1.2 GB");
    expect(screen.getByTestId("stats-live-note")).toHaveTextContent("right now");
    expect(screen.getByTestId("stats-installs-note")).toHaveTextContent("0 downloads");
    expect(screen.getByTestId("stats-storage-note")).toHaveTextContent("of 10 GB");
    for (const label of ["LIVE", "INSTALLS", "STORAGE"]) expect(screen.getByText(new RegExp(`${label}$`))).toBeTruthy();
  });

  it("shows dashes when there are no stats", async () => {
    await show(null);
    for (const id of ["stats-live", "stats-installs", "stats-storage"]) expect(screen.getByTestId(id)).toHaveTextContent("—");
  });

  it("dashes only the storage when its reading is missing", async () => {
    await show(sampleStats({ storage: null }));
    expect(screen.getByTestId("stats-storage")).toHaveTextContent("—");
    expect(screen.getByTestId("stats-live")).toHaveTextContent("3");
    expect(screen.getByTestId("stats-installs")).toHaveTextContent("128");
  });

  it("turns storage red at 80% of the ceiling", async () => {
    await show(withBuckets(6_000_000_000, 2_000_000_000));
    expect(colourOf("stats-storage")).toBe(lightTheme.accent);
  });

  it("keeps storage plain just under 80%", async () => {
    await show(withBuckets(6_000_000_000, 1_999_999_999));
    expect(colourOf("stats-storage")).not.toBe(lightTheme.accent);
  });

  it("every card opens Stats", async () => {
    const onPress = jest.fn();
    await show(sampleStats(), onPress);
    for (const id of ["stat-card-live", "stat-card-installs", "stat-card-storage"]) await fireEvent.press(screen.getByTestId(id));
    expect(onPress).toHaveBeenCalledTimes(3);
  });
});
