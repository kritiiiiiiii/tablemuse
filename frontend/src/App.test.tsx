import { render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import App from "./App";
import { BRAND } from "./theme/tokens";

describe("TableMuse application shell", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("renders TableMuse Frosted Winter landing page and sidebar navigation", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/events")) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ status: "healthy" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    render(<App />);

    expect(screen.getAllByText(BRAND.name).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(BRAND.tagline).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole("button", { name: /Launch Sharma Wedding Demo/i })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/No Event Selected/i)).toBeInTheDocument();
    });
  });
});
