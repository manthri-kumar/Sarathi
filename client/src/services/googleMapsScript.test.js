import { loadGoogleMaps } from "./googleMapsScript";

afterEach(() => document.querySelectorAll("script[data-sarathi-maps]").forEach((script) => script.remove()));

test("does not request Maps with an absent or placeholder key", () => {
  for (const key of [undefined, "", "YOUR_API_KEY", "%REACT_APP_GOOGLE_MAPS_KEY%"]) loadGoogleMaps(key);
  expect(document.querySelector("script[data-sarathi-maps]")).toBeNull();
});

test("loads Maps once with the configured key", () => {
  loadGoogleMaps("test-key");
  loadGoogleMaps("test-key");
  const scripts = document.querySelectorAll("script[data-sarathi-maps]");
  expect(scripts).toHaveLength(1);
  expect(new URL(scripts[0].src).searchParams.get("key")).toBe("test-key");
});
