import React from "react";
import { MemoryRouter } from "react-router-dom";
import { render, screen, waitFor } from "@testing-library/react";
import RecommendedPlaces from "./RecommendedPlaces";
import "../../i18n";

test("route remount reuses cards and does not show a retry gate", async () => {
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
    await screen.findAllByText("Verified attraction");
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/already requested here/)).not.toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});

test("concurrent mounts share one in-flight provider request", async () => {
  const originalFetch = global.fetch;
  let resolveFetch;
  global.fetch = jest.fn().mockReturnValue(new Promise(resolve => { resolveFetch = resolve; }));
  try {
    const location = { lat: 18.2, lng: 83.2 };
    render(<MemoryRouter><RecommendedPlaces userLocation={location} /></MemoryRouter>);
    render(<MemoryRouter><RecommendedPlaces userLocation={location} /></MemoryRouter>);
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
    resolveFetch({ ok: true, json: async () => ({ recommendations: [{ id: "shared", name: "Shared result", lat: 18, lng: 83 }] }) });
    await screen.findAllByText("Shared result");
  } finally {
    global.fetch = originalFetch;
  }
});
