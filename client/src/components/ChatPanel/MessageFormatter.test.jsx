import React from "react";
import { render, screen } from "@testing-library/react";
import MessageFormatter from "./MessageFormatter";

test("renders safe travel Markdown without exposing raw markup", () => {
  const { container } = render(<MessageFormatter text={"## Route\n1. Visit the fort\n2. Return by train\n> Check current hours\n[Official site](https://example.org/visit)"} />);
  expect(screen.getByRole("heading", { name: "Route" })).toBeTruthy();
  expect(container.querySelectorAll("ol li")).toHaveLength(2);
  expect(container.querySelector("blockquote")).toHaveTextContent("Check current hours");
  expect(screen.getByRole("link", { name: "Official site" })).toHaveAttribute("href", "https://example.org/visit");
});

test("renders a compact Markdown comparison table", () => {
  render(<MessageFormatter text={"| Mode | Status |\n| --- | --- |\n| Train | Unverified |"} />);
  expect(screen.getByRole("table")).toBeTruthy();
  expect(screen.getByRole("columnheader", { name: "Mode" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "Unverified" })).toBeTruthy();
});
