import { describe, expect, it } from "vitest";
import { bearingFrom, coordinateLabel } from "./coordinates";

describe("map coordinates", () => {
  it("shows latitude and longitude with hemispheres", () => {
    expect(coordinateLabel(16.96036, 82.23809)).toBe("16.9604° N, 82.2381° E");
    expect(coordinateLabel(-12, -40)).toBe("12.0000° S, 40.0000° W");
  });
  it("calculates the initial compass bearing from the forecast location", () => {
    expect(bearingFrom(0, 0, 0, 1)).toEqual({ degrees: 90, direction: "E" });
    expect(bearingFrom(0, 0, 1, 0)).toEqual({ degrees: 0, direction: "N" });
    expect(bearingFrom(1, 2, 1, 2)).toBeNull();
  });
});
