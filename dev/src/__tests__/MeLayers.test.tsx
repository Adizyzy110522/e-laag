import { Children, isValidElement, type ReactNode } from "react";
import { render } from "@testing-library/react-native";
import { MeLayers } from "../components/map/MeLayers";

const maplibre = require("@maplibre/maplibre-react-native");

// The map library hands each child of a source its `source` id, so every child has to be a
// Layer itself (a Fragment can't take the prop and the phone shows a warning).
describe("MeLayers", () => {
  it("puts only layers directly inside the source", async () => {
    let kids: ReactNode[] = [];
    const real = maplibre.GeoJSONSource;
    maplibre.GeoJSONSource = ({ children }: { children: ReactNode }) => {
      kids = Children.toArray(children);
      return null;
    };
    try {
      await render(<MeLayers position={[124.79, 10.33]} lastKnown={null} accuracyM={10} quality="good" />);
    } finally {
      maplibre.GeoJSONSource = real;
    }
    expect(kids.length).toBeGreaterThan(0);
    for (const k of kids) expect(isValidElement(k) && k.type === maplibre.Layer).toBe(true);
  });
});
