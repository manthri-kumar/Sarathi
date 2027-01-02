import React from "react";
import { MemoryRouter } from "react-router-dom";
import { render, screen, waitFor } from "@testing-library/react";
import RecommendedPlaces from "./RecommendedPlaces";
import "../../i18n";

test("route remount during a search reuses the pending request", async () => {
  const originalFetch = global.fetch;
  let finish;
  global.fetch = jest.fn().mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const response = { ok: true, json: async () => ({
    recommendations: [{ id: "place-1", name: "Verified attraction", location: "Test city", lat: 18, lng: 83 }],
    coverage: { failedQueries: 0 },
  }) };
  try {
    const location = { lat: 18.1, lng: 83.1 };
    const first = render(<MemoryRouter><RecommendedPlaces userLocation={location} /></MemoryRouter>);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    first.unmount();
    render(<MemoryRouter><RecommendedPlaces userLocation={location} /></MemoryRouter>);
    finish(response);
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

test("quota response shows sourced city cards and honors Retry-After on remount", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({
    ok: false, status: 429, headers: new Headers({ "Retry-After": "90" }),
    json: async () => ({ code: "SERVICE_LIMIT" }),
  });
  const props = { userLocation: { lat: 17.69, lng: 83.22 }, city: "Visakhapatnam" };
  try {
    const first = render(<MemoryRouter><RecommendedPlaces {...props} /></MemoryRouter>);
    await screen.findAllByText("Kailasagiri");
    expect(screen.getAllByRole("link", { name: /Official guide/ })[0])
      .toHaveAttribute("href", "https://visakhapatnam.ap.gov.in/tourist-place/kailasagiri/");
    first.unmount();
    render(<MemoryRouter><RecommendedPlaces {...props} /></MemoryRouter>);
    await screen.findAllByText("Kailasagiri");
    expect(global.fetch).toHaveBeenCalledTimes(1);
  } finally {
    sessionStorage.clear();
    global.fetch = originalFetch;
  }
});
