import React from "react";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LocationProvider, useLocationContext } from "./LocationContext";

function Probe() {
  const { gps, status, requestGps } = useLocationContext();
  return <><span>{gps?.city || status || "Waiting"}</span><button onClick={requestGps}>Retry GPS</button></>;
}
const originalFetch=global.fetch;
afterEach(() => {
  cleanup();
  global.fetch=originalFetch;
  localStorage.clear();
});
test("already granted permission restores GPS city from a verified reverse result", async () => {
  localStorage.setItem("token","test-token");
  Object.defineProperty(window,"isSecureContext",{configurable:true,value:true});
  Object.defineProperty(navigator,"permissions",{configurable:true,value:{query:async()=>({state:"granted"})}});
  const locate=jest.fn(success=>success({coords:{latitude:17.6868,longitude:83.2185}}));
  Object.defineProperty(navigator,"geolocation",{configurable:true,value:{getCurrentPosition:locate}});
  global.fetch=jest.fn(async()=>({ok:true,json:async()=>({status:"OK",results:[{address_components:[{types:["locality"],long_name:"Visakhapatnam"}]}]})}));
  render(<MemoryRouter initialEntries={["/dashboard"]}><LocationProvider><Probe/></LocationProvider></MemoryRouter>);
  await waitFor(()=>expect(screen.getByText("Visakhapatnam")).toBeInTheDocument());
  expect(locate).toHaveBeenCalledTimes(1);
  expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining("/api/geocode/reverse?lat=17.6868&lng=83.2185"));
});
test("prompt permission waits for an explicit GPS action", async () => {
  localStorage.setItem("token","test-token");
  Object.defineProperty(navigator,"permissions",{configurable:true,value:{query:async()=>({state:"prompt"})}});
  const locate=jest.fn();
  Object.defineProperty(navigator,"geolocation",{configurable:true,value:{getCurrentPosition:locate}});
  render(<MemoryRouter initialEntries={["/dashboard"]}><LocationProvider><Probe/></LocationProvider></MemoryRouter>);
  await waitFor(()=>expect(navigator.permissions.query).toBeDefined());
  expect(locate).not.toHaveBeenCalled();
});
test("denied permission exposes a recoverable status without inventing a city", async () => {
  localStorage.setItem("token", "test-token");
  Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
  Object.defineProperty(navigator, "permissions", { configurable: true, value: { query: async () => ({ state: "prompt" }) } });
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
    getCurrentPosition: (_success, failure) => failure({ code: 1 }),
  } });
  render(<MemoryRouter initialEntries={["/dashboard"]}><LocationProvider><Probe /></LocationProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Retry GPS" }));
  await waitFor(() => expect(screen.getByText("locationDenied")).toBeInTheDocument());
  expect(screen.queryByText("Visakhapatnam")).toBeNull();
});
