import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import AuthPage from "./AuthPage";

const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }));
jest.mock("./GoogleSignInButton", () => () => null);
jest.mock("axios");

beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
});

function fillLogin() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
}

test("switches tabs with the keyboard and toggles password visibility", () => {
  render(<AuthPage />);
  const signup = screen.getByRole("tab", { name: "Sign Up" });
  fireEvent.keyDown(signup, { key: "ArrowRight" });
  expect(screen.getByRole("tab", { name: "Log In" })).toHaveAttribute("aria-selected", "true");
  expect(screen.queryByLabelText("Username")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Show password" }));
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
  fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
});

test("validates required fields and opens email verification after signup", async () => {
  axios.post.mockResolvedValueOnce({ data: {} });
  render(<AuthPage />);
  fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));
  expect(axios.post).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "Traveller" } });
  fillLogin();
  fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));
  expect(await screen.findByRole("dialog", { name: "Verify Your Email" })).toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/api\/auth\/send-otp$/), {
    username: "Traveller", email: "test@example.com", password: "password123",
  });
});

test("shows login loading and errors, then stores a successful session", async () => {
  let rejectLogin;
  axios.post.mockReturnValueOnce(new Promise((_, reject) => { rejectLogin = reject; }));
  render(<AuthPage />);
  fireEvent.click(screen.getByRole("tab", { name: "Log In" }));
  fillLogin();
  fireEvent.click(screen.getByRole("button", { name: "Log In" }));
  expect(screen.getByRole("button", { name: "Logging in…" })).toBeDisabled();
  await act(async () => rejectLogin({ response: { data: { message: "Invalid credentials" } } }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Invalid credentials");
  axios.post.mockResolvedValueOnce({ data: { token: "test-session", user: { _id: "test-user" } } });
  fireEvent.click(screen.getByRole("button", { name: "Log In" }));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/dashboard"));
  expect(localStorage.getItem("token")).toBe("test-session");
});

test("completes the password recovery steps through the existing endpoints", async () => {
  axios.post
    .mockResolvedValueOnce({ data: {} })
    .mockResolvedValueOnce({ data: { resetToken: "test-reset" } })
    .mockResolvedValueOnce({ data: {} });
  render(<AuthPage />);
  fireEvent.click(screen.getByRole("tab", { name: "Log In" }));
  fireEvent.click(screen.getByRole("button", { name: "Forgot Password?" }));
  const dialog = screen.getByRole("dialog", { name: "Password recovery" });
  fireEvent.change(within(dialog).getByPlaceholderText("Your email address"), { target: { value: "test@example.com" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Send Verification Code" }));
  await within(dialog).findByText("Enter Verification Code");
  for (let i = 1; i <= 6; i++) {
    fireEvent.change(within(dialog).getByLabelText(`Reset verification digit ${i}`), { target: { value: String(i) } });
  }
  fireEvent.click(within(dialog).getByRole("button", { name: "Verify Code" }));
  await within(dialog).findByText("Set New Password");
  fireEvent.change(within(dialog).getByPlaceholderText("New password (min. 6 characters)"), { target: { value: "password123" } });
  fireEvent.change(within(dialog).getByPlaceholderText("Confirm new password"), { target: { value: "password123" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Reset Password" }));
  await waitFor(() => expect(axios.post).toHaveBeenLastCalledWith(
    expect.stringMatching(/\/api\/auth\/forgot-password\/reset$/),
    { resetToken: "test-reset", newPassword: "password123" }
  ));
});
