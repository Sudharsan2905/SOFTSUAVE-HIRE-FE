import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import AccessRequestsPage from "./AccessRequestsPage";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";

vi.mock("@/utils/api", () => ({
  api: { get: vi.fn(), post: vi.fn() },
  default: { get: vi.fn(), post: vi.fn() },
}));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/layout/Header", () => ({
  Header: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock("@/components/shared/FilterBar", () => ({
  FilterBar: ({
    onSearchChange,
    onRefresh,
  }: {
    onSearchChange: (v: string) => void;
    onRefresh: () => void;
  }) => (
    <div>
      <input data-testid="search" onChange={(e) => onSearchChange(e.target.value)} />
      <button onClick={onRefresh}>refresh</button>
    </div>
  ),
}));

import { api } from "@/utils/api";
const mockGet = api.get as ReturnType<typeof vi.fn>;

const renderPage = () =>
  renderWithProviders(
    <Routes>
      <Route path="/workspaces/:workspaceId/access-requests" element={<AccessRequestsPage />} />
    </Routes>,
    { routerProps: { initialEntries: ["/workspaces/ws-9/access-requests"] } }
  );

describe("AccessRequestsPage", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockGet.mockResolvedValue({
      data: {
        data: { requests: [], pagination: { page: 1, page_size: 10, total: 0, total_pages: 0 } },
      },
    });
  });

  it("renders the heading and loads pending requests", async () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Access Requests" })).toBeInTheDocument();
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    // the workspace comes from the URL
    expect(mockGet.mock.calls[0][0]).toBe("/api/workspaces/ws-9/access-requests");
    expect(mockGet.mock.calls[0][1].params).toMatchObject({ status: "pending" });
  });

  it("searches (debounced) and refreshes", async () => {
    renderPage();
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByTestId("search"), { target: { value: "alice" } });
    await waitFor(
      () => expect(mockGet.mock.calls.at(-1)?.[1].params).toMatchObject({ search: "alice" }),
      { timeout: 2000 }
    );

    const before = mockGet.mock.calls.length;
    fireEvent.click(screen.getByText("refresh"));
    await waitFor(() => expect(mockGet.mock.calls.length).toBeGreaterThan(before));
  });
});
