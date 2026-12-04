import { render, screen } from "@testing-library/react";

import Home from "../../app/page";

describe("Home", () => {
  test("renders the welcome heading and the edit hint", () => {
    render(<Home />);
    expect(
      screen.getByRole("heading", { name: "Welcome to your Custom App" }),
    ).toBeInTheDocument();
    expect(screen.getByText("app/page.tsx")).toBeInTheDocument();
  });
});
