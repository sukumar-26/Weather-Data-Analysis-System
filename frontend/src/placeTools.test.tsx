import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { PlaceTools } from "./components/PlaceTools";
import type { Location } from "./weather";

const city: Location = { id: 1, name: "Kakinada", latitude: 16.96, longitude: 82.23, country_code: "IN" };
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("saved places", () => {
  it("saves, selects and removes a place", () => {
    localStorage.clear();
    const element = document.createElement("div");
    document.body.append(element);
    const root = createRoot(element);
    const selected: Location[] = [];
    act(() => root.render(<PlaceTools location={city} onSelect={(place) => selected.push(place)} />));
    function click(text: string) {
      const button = Array.from(element.querySelectorAll("button")).find((item) => item.textContent?.includes(text) || item.getAttribute("aria-label") === text);
      if (!button) throw new Error(`Button not found: ${text}`);
      act(() => button.click());
    }
    click("Save place");
    expect(JSON.parse(localStorage.getItem("skycast.favorites") || "[]")).toEqual([city]);
    click("Saved places");
    click("Kakinada");
    expect(selected).toEqual([city]);
    click("Saved places");
    click("Remove Kakinada from saved places");
    expect(JSON.parse(localStorage.getItem("skycast.favorites") || "[]")).toEqual([]);
    act(() => root.unmount());
    element.remove();
  });
});
