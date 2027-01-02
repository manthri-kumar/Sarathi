import React from "react";
import { webcrypto } from "crypto";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ChatPanel from "./ChatPanel";
import "../../i18n";

const json = data => ({ ok: true, json: async () => data });
const frame = data => ({ value: new TextEncoder().encode(JSON.stringify(data) + "\n") });
const stream = read => ({
  ok: true, headers: { get: () => "application/x-ndjson" },
  body: { getReader: () => ({ read, cancel: async () => {}, releaseLock() {} }) },
});
const originalFetch = global.fetch;
beforeAll(() => Object.defineProperty(window, "crypto", { configurable: true, value: webcrypto }));
const fixture = [
  { role: "user", turnId: "t1", content: "Plan Alappuzha" },
  { role: "assistant", turnId: "t1", content: "Which dates?" },
  { role: "user", turnId: "t2", content: "Next month" },
  { role: "assistant", turnId: "t2", content: "Which day?" },
];
const press = name => fireEvent.click(screen.getByRole("button", { name }));
const sent = index => JSON.parse(global.fetch.mock.calls[index][1].body);

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValueOnce(json({ history: fixture, revision: 3 }));
});
afterEach(() => { global.fetch = originalFetch; });

test("streams text, cancels an edit without losing later messages, retries with the same ID and regenerates", async () => {
  let finish;
  const waiting = new Promise(resolve => { finish = resolve; });
  global.fetch.mockResolvedValueOnce(stream(jest.fn()
    .mockResolvedValueOnce(frame({ delta: "హలో" }))
    .mockReturnValueOnce(waiting)))
    .mockResolvedValueOnce(json({ reply: "Kochi itinerary", turnId: "t3", revision: 4 }))
    .mockResolvedValueOnce(json({ reply: "A revised reply", turnId: "t4", revision: 5 }))
    .mockResolvedValueOnce(json({ feedback: "up" }));
  render(<ChatPanel closeChat={jest.fn()} />);
  await screen.findByText("Next month");
  fireEvent.click(screen.getAllByRole("button", { name: "Edit message" })[0]);
  fireEvent.change(screen.getByLabelText("Edit your message"), { target: { value: "Plan Kochi" } });
  press("Save edit");
  await screen.findByText("హలో");
  expect(sent(1)).toMatchObject({ revision: 3, replaceTurnId: "t1", message: "Plan Kochi" });
  press("Stop response");
  expect(global.fetch.mock.calls[1][1].signal.aborted).toBe(true);
  expect(screen.getByText("Next month")).toBeVisible();
  press("Retry");
  await screen.findByText("Kochi itinerary");
  expect(sent(1)).toEqual(sent(2));
  expect(screen.queryByText("Next month")).toBeNull();
  await act(async () => finish(frame({ done: true, response: { reply: "Stale reply" } })));
  expect(screen.queryByText("Stale reply")).toBeNull();
  press("Regenerate response");
  await screen.findByText("A revised reply");
  expect(sent(3)).toMatchObject({ replaceTurnId: "t3", revision: 4, message: "Plan Kochi" });
  expect(screen.getAllByText("Plan Kochi")).toHaveLength(1);
  expect(screen.queryByText("Kochi itinerary")).toBeNull();
  press("Helpful");
  await waitFor(() => expect(screen.getByRole("button", { name: "Helpful" })).toHaveAttribute("aria-pressed", "true"));
  expect(sent(4)).toEqual({ turnId: "t4", feedback: "up" });
});

test("truncated streams preserve the prior thread and retry once without duplicating the question", async () => {
  global.fetch.mockResolvedValueOnce(stream(jest.fn()
    .mockResolvedValueOnce(frame({ delta: "Partial" })).mockResolvedValueOnce({ done: true })))
    .mockResolvedValueOnce(json({ reply: "मंदिर", turnId: "t5", revision: 4 }));
  render(<ChatPanel closeChat={jest.fn()} />);
  await screen.findByText("Next month");
  const input = screen.getByLabelText("Message Sarathi");
  fireEvent.change(input, { target: { value: "How to reach?" } });
  fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(input, { key: "Enter" });
  await screen.findByText("Retry");
  expect(screen.getByText("Which day?")).toBeVisible();
  expect(screen.queryByText("Partial")).toBeNull();
  press("Retry");
  await screen.findByText("मंदिर");
  expect(screen.getAllByText("How to reach?")).toHaveLength(1);
  expect(sent(1)).toEqual(sent(2));
});

test("owner history restores cards without replaying prices and uses returned revision", async () => {
  global.fetch.mockResolvedValueOnce(json({ conversations: [{ id: "c1", title: "Kerala route" }] }))
    .mockResolvedValueOnce(json({ revision: 7, history: [
      { role: "user", turnId: "m", content: "My trip" },
      { role: "assistant", turnId: "m", content: "Alappuzha", payload: { type: "tripSummary", summary: {
        to: "Alappuzha", pricing: { completeTotal: 9999 },
      } } },
    ] }))
    .mockResolvedValueOnce(json({ reply: "Choose your dates", revision: 8, turnId: "d" }));
  render(<ChatPanel closeChat={jest.fn()} />);
  await screen.findByText("Next month");
  press("Conversation history");
  await screen.findByText("Kerala route");
  press("Kerala route");
  await screen.findByText("Alappuzha");
  expect(screen.getByText(/Budget fit is unverified/)).toBeInTheDocument();
  expect(screen.queryByText(/9,999/)).toBeNull();
  press("Dates");
  await screen.findByText("Choose your dates");
  expect(sent(3)).toMatchObject({ message: "edit dates", revision: 7 });
});
