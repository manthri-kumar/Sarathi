import React from "react";
import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import RecommendedPlaces from "./RecommendedPlaces";
import "../../i18n";

test("route remount does not automatically repeat the costly recommendation search", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({
    recommendations: [{ id: "place-1", name: "Verified attraction", location: "Test city", lat: 18, lng: 83 }],
    coverage: { failedQueries: 0 },
  }) });
  try {
    const location = { lat: 18.1, lng: 83.1 };
    const first = render(<MemoryRouter><RecommendedPlaces userLocation={location} /></MemoryRouter>);
    await screen.findAllByText("Verified attraction");
    expect(global.fetch).toHaveBeenCalledTimes(1);
    first.unmount();
    render(<MemoryRouter><RecommendedPlaces userLocation={location} /></MemoryRouter>);
    await screen.findByText(/already requested here/);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  } finally {
    global.fetch = originalFetch;
  }
});
