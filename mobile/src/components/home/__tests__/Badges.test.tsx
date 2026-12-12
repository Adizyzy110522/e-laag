import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Badges, BADGES } from "../Badges";
import type { Area } from "../../../data/mock";

const area = (name: string, logo?: string): Area => ({ id: name.toLowerCase(), name, image: "", ...(logo ? { logo } : {}) });
const three = [area("Matalom"), area("Bato"), area("Hilongos")];
const five = [...three, area("Inopacan"), area("Hindang")];
const marginOf = (id: string) => StyleSheet.flatten(screen.getByTestId(`badge-${id}`).props.style).marginLeft ?? 0;

test("a few towns sit in a row with a gap between them", async () => {
  await render(<Badges areas={three} />);
  expect(marginOf("matalom")).toBe(0);
  expect(marginOf("bato")).toBe(BADGES.gap);
  expect(marginOf("hilongos")).toBe(BADGES.gap);
});

test("from five towns on, the badges overlap like a stack", async () => {
  await render(<Badges areas={five} />);
  expect(marginOf("matalom")).toBe(0);
  for (const id of ["bato", "hilongos", "inopacan", "hindang"]) expect(marginOf(id)).toBe(-BADGES.overlap);
});

test("a town without a logo shows its initial; one with a logo shows the logo", async () => {
  await render(<Badges areas={[area("Matalom"), area("Bato", "https://img/bato-seal.png")]} />);
  expect(screen.getByText("M")).toBeTruthy();
  expect(screen.queryByText("B")).toBeNull();
  expect([screen.getByTestId("badge-logo-bato").props.source].flat()).toEqual([{ uri: "https://img/bato-seal.png" }]);
});

test("the badges are display only, read out as one line", async () => {
  await render(<Badges areas={three} />);
  const row = screen.getByTestId("badges");
  expect(row.props.accessibilityLabel).toBe("Towns on E-Laag: Matalom, Bato, Hilongos");
  expect(row.props.accessibilityRole).not.toBe("button");
  expect(row.props.onPress).toBeUndefined();
});

test("no towns, no badges", async () => {
  const r = await render(<Badges areas={[]} />);
  expect(r.toJSON()).toBeNull();
});

// Logos are PNGs that may have see-through backgrounds, so nothing is painted behind them.
test("a badge with a logo has no Carmine fill behind it", async () => {
  await render(<Badges areas={[area("Matalom"), area("Bato", "https://img/bato-seal.png")]} />);
  const fill = (id: string) => StyleSheet.flatten(screen.getByTestId(`badge-${id}`).props.style).backgroundColor;
  expect(fill("matalom")).toBe("#B72133");
  expect(fill("bato")).toBe("transparent");
});
