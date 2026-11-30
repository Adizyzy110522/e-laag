import { fireEvent, render, screen } from "@testing-library/react-native";
import { areas, places } from "../../../data/mock";
import { searchIndex } from "../../../data/search";
import { SearchIndex } from "../SearchIndex";

jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);

const noop = () => {};

test("areas come first, then places", async () => {
  await render(<SearchIndex q="matalom" onPickArea={noop} onPickPlace={noop} />);
  const rows = screen.getAllByTestId("search-row");
  expect(rows[0].props.accessibilityLabel).toBe("Matalom");
  const firstPlace = searchIndex("matalom", areas, places).places[0];
  expect(rows[1].props.accessibilityLabel).toBe(firstPlace.name);
});

test("place row shows type · area", async () => {
  await render(<SearchIndex q="resort" onPickArea={noop} onPickPlace={noop} />);
  const p = searchIndex("resort", areas, places).places[0];
  const area = areas.find((a) => a.id === p.areaId)!.name;
  expect(screen.getAllByText(`Resort · ${area}`).length).toBeGreaterThan(0);
});

test("tapping rows picks them", async () => {
  const onPickArea = jest.fn();
  const onPickPlace = jest.fn();
  await render(<SearchIndex q="matalom" onPickArea={onPickArea} onPickPlace={onPickPlace} />);
  await fireEvent.press(screen.getByLabelText("Matalom"));
  expect(onPickArea).toHaveBeenCalledWith("matalom");
  const p = searchIndex("matalom", areas, places).places[0];
  await fireEvent.press(screen.getAllByLabelText(p.name)[0]);
  expect(onPickPlace).toHaveBeenCalledWith(p.id);
});

test("empty text: nothing listed, no 'No matches'", async () => {
  await render(<SearchIndex q="" onPickArea={noop} onPickPlace={noop} />);
  expect(screen.queryAllByTestId("search-row")).toHaveLength(0);
  expect(screen.queryByText("No matches")).toBeNull();
});

test("no match shows 'No matches'", async () => {
  await render(<SearchIndex q="zzz" onPickArea={noop} onPickPlace={noop} />);
  expect(screen.getByText("No matches")).toBeTruthy();
});
