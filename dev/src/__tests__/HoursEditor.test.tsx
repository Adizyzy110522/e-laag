import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { HoursEditor } from "../components/HoursEditor";
import { ThemeProvider } from "../theme";

type Row = { label: string; time: string };
let latest: Row[] = [];
function Harness({ start }: { start: Row[] }) {
  const [rows, setRows] = useState(start);
  latest = rows;
  return <HoursEditor rows={rows} onChange={setRows} />;
}
const show = (start: Row[]) => render(<ThemeProvider><Harness start={start} /></ThemeProvider>);

// What the real clock dialog sends back when a time is chosen.
async function pickTime(h: number, m: number) {
  const picker = screen.getByTestId("time-picker");
  await act(async () => picker.props.onChange({ type: "set" }, new Date(2026, 0, 1, h, m)));
}

describe("HoursEditor", () => {
  it("a new row starts at 8:00 AM – 5:00 PM", async () => {
    await show([]);
    await fireEvent.press(screen.getByTestId("hours-add"));
    expect(latest).toEqual([{ label: "Daytime", time: "8:00 AM – 5:00 PM" }]);
  });

  it("times are picked on the clock, and overnight hours are fine", async () => {
    await show([{ label: "Nighttime", time: "8:00 AM – 5:00 PM" }]);
    await fireEvent.press(screen.getByTestId("hours-0-open"));
    await pickTime(18, 0);
    await fireEvent.press(screen.getByTestId("hours-0-close"));
    await pickTime(2, 0);
    expect(latest[0].time).toBe("6:00 PM – 2:00 AM");
  });

  it("closing the clock without choosing changes nothing", async () => {
    await show([{ label: "Daytime", time: "8:00 AM – 5:00 PM" }]);
    await fireEvent.press(screen.getByTestId("hours-0-open"));
    await act(async () => screen.getByTestId("time-picker").props.onChange({ type: "dismissed" }, undefined));
    expect(latest[0].time).toBe("8:00 AM – 5:00 PM");
    expect(screen.queryByTestId("time-picker")).toBeNull();
  });

  it("old free-text hours are kept and say how to fix them", async () => {
    await show([{ label: "Daytime", time: "Open until late" }]);
    expect(screen.getByText("Open until late")).toBeTruthy();
    expect(screen.getByText("Tap the times to set them.")).toBeTruthy();
  });

  it("rows can be renamed and removed", async () => {
    await show([{ label: "Daytime", time: "8:00 AM – 5:00 PM" }]);
    await fireEvent.changeText(screen.getByTestId("hours-0-label"), "Weekends");
    expect(latest[0].label).toBe("Weekends");
    await fireEvent.press(screen.getByTestId("hours-remove-0"));
    expect(latest).toEqual([]);
  });
});
