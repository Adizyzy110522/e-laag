import { fireEvent, render, screen } from "@testing-library/react-native";
import { places } from "../../../data/mock";
import { ORIGINAL_TOWNS } from "../../../../../shared/towns";

// The towns the tests' content falls back to: the three first ones, all shown.
const areas = ORIGINAL_TOWNS.map((t) => ({ id: t.id, name: t.name, image: "" }));
import { searchIndex } from "../../../data/search";
import { SearchIndex } from "../SearchIndex";

jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);

// One coming-up event in Bato, alongside the sample places
const sinulog = {
  id: "e1",
  areaId: "bato",
  title: "Bato Sinulog",
  images: [],
  start: "2099-01-25",
  end: "2099-01-30",
  details: "",
  activities: [],
  partnerPlaceIds: [],
  sponsors: [],
};
jest.mock("../../../data/places", () => {
  const actual = jest.requireActual("../../../data/places");
  return { ...actual, usePlaces: () => ({ ...actual.usePlaces(), events: [sinulog] }) };
});

const noop = () => {};

test("areas come first, then places", async () => {
  await render(<SearchIndex q="matalom" onPickArea={noop} onPickPlace={noop} onPickEvent={noop} />);
  const rows = screen.getAllByTestId("search-row");
  expect(rows[0].props.accessibilityLabel).toBe("Matalom");
  const firstPlace = searchIndex("matalom", areas, places).places[0];
  expect(rows[1].props.accessibilityLabel).toBe(firstPlace.name);
});

test("place row shows type · area", async () => {
  await render(<SearchIndex q="resort" onPickArea={noop} onPickPlace={noop} onPickEvent={noop} />);
  const p = searchIndex("resort", areas, places).places[0];
  const area = areas.find((a) => a.id === p.areaId)!.name;
  expect(screen.getAllByText(`Resort · ${area}`).length).toBeGreaterThan(0);
});

test("tapping rows picks them", async () => {
  const onPickArea = jest.fn();
  const onPickPlace = jest.fn();
  await render(<SearchIndex q="matalom" onPickArea={onPickArea} onPickPlace={onPickPlace} onPickEvent={noop} />);
  await fireEvent.press(screen.getByLabelText("Matalom"));
  expect(onPickArea).toHaveBeenCalledWith("matalom");
  const p = searchIndex("matalom", areas, places).places[0];
  await fireEvent.press(screen.getAllByLabelText(p.name)[0]);
  expect(onPickPlace).toHaveBeenCalledWith(p.id);
});

test("empty text: nothing listed, no 'No matches'", async () => {
  await render(<SearchIndex q="" onPickArea={noop} onPickPlace={noop} onPickEvent={noop} />);
  expect(screen.queryAllByTestId("search-row")).toHaveLength(0);
  expect(screen.queryByText("No matches")).toBeNull();
});

test("no match shows 'No matches'", async () => {
  await render(<SearchIndex q="zzz" onPickArea={noop} onPickPlace={noop} onPickEvent={noop} />);
  expect(screen.getByText("No matches")).toBeTruthy();
});

test("lists matching events between towns and places, tagged EVENT, and opens one", async () => {
  const onPickEvent = jest.fn();
  await render(<SearchIndex q="bato" onPickArea={noop} onPickPlace={noop} onPickEvent={onPickEvent} />);
  const rows = screen.getAllByTestId("search-row");
  expect(rows[0].props.accessibilityLabel).toBe("Bato");
  expect(rows[1].props.accessibilityLabel).toBe("Bato Sinulog");
  const firstPlace = searchIndex("bato", areas, places).places[0];
  expect(rows[2].props.accessibilityLabel).toBe(firstPlace.name);
  expect(screen.getByText("Coming up · Jan 25 · Bato")).toBeTruthy();
  expect(screen.getByText("EVENT")).toBeTruthy();
  await fireEvent.press(rows[1]);
  expect(onPickEvent).toHaveBeenCalledWith("e1");
});
