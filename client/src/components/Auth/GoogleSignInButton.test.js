import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import GoogleSignInButton from "./GoogleSignInButton";
import { exchangeGoogleCredential } from "./googleSignIn";

jest.mock("axios");

const originalClientId = process.env.REACT_APP_GOOGLE_CLIENT_ID;

beforeEach(() => {
  process.env.REACT_APP_GOOGLE_CLIENT_ID = "test-web-client";
  window.google = { accounts: { id: { initialize: jest.fn(), renderButton: jest.fn() } } };
  axios.get.mockResolvedValue({ data: { nonce: "test-nonce", challenge: "signed-challenge" } });
});

afterEach(() => {
  delete window.google;
  jest.clearAllMocks();
  if (originalClientId === undefined) delete process.env.REACT_APP_GOOGLE_CLIENT_ID;
  else process.env.REACT_APP_GOOGLE_CLIENT_ID = originalClientId;
});

test("renders the Google button with the server nonce and forwards the ID credential", async () => {
  const onCredential = jest.fn();
  render(<GoogleSignInButton apiBase="https://api.example" onCredential={onCredential} />);
  await waitFor(() => expect(window.google.accounts.id.renderButton).toHaveBeenCalled());
  const options = window.google.accounts.id.initialize.mock.calls[0][0];
  expect(options.client_id).toBe("test-web-client");
  expect(options.nonce).toBe("test-nonce");
  expect(window.google.accounts.id.renderButton.mock.calls[0][1].text).toBe("continue_with");
  act(() => options.callback({ credential: "id-token" }));
  expect(onCredential).toHaveBeenCalledWith({ credential: "id-token" }, "signed-challenge");
});

test("resizes the official button without requesting a new challenge", async () => {
  const originalObserver = global.ResizeObserver;
  const disconnect = jest.fn();
  let resize;
  let width = 350;
  global.ResizeObserver = class {
    constructor(callback) { resize = callback; }
    observe() {}
    disconnect() { disconnect(); }
  };
  try {
    const { container, unmount } = render(<GoogleSignInButton apiBase="https://api.example" onCredential={jest.fn()} />);
    Object.defineProperty(container.querySelector(".google-signin-slot"), "clientWidth", { get: () => width });
    await waitFor(() => expect(window.google.accounts.id.renderButton).toHaveBeenCalled());
    expect(window.google.accounts.id.renderButton.mock.calls[0][1].width).toBe("350");
    width = 270;
    act(() => resize());
    expect(window.google.accounts.id.renderButton.mock.calls[1][1].width).toBe("270");
    expect(window.google.accounts.id.initialize).toHaveBeenCalledTimes(1);
    expect(axios.get).toHaveBeenCalledTimes(1);
    unmount();
    expect(disconnect).toHaveBeenCalled();
  } finally {
    global.ResizeObserver = originalObserver;
  }
});

test("retries after a challenge failure without falling back to userinfo", async () => {
  axios.get.mockRejectedValueOnce(new Error("unavailable"));
  render(<GoogleSignInButton apiBase="https://api.example" onCredential={jest.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "Retry Google sign-in" }));
  await waitFor(() => expect(window.google.accounts.id.renderButton).toHaveBeenCalled());
  expect(axios.get).toHaveBeenCalledTimes(2);
});

test("posts only the ID credential and challenge", async () => {
  await exchangeGoogleCredential("https://api.example", { credential: "id-token", access_token: "ignored" }, "signed-challenge");
  expect(axios.post).toHaveBeenCalledWith("https://api.example/api/auth/google", {
    credential: "id-token", challenge: "signed-challenge",
  });
});

test("rejects an access-token-only response without posting", async () => {
  await expect(exchangeGoogleCredential("https://api.example", { access_token: "access-token" }, "signed-challenge")).rejects.toThrow();
  expect(axios.post).not.toHaveBeenCalled();
});
