import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import CandidateProfilePage from "./CandidateProfilePage";
import { renderWithProviders } from "@/test/utils";
import { api } from "@/utils/api";

vi.mock("@/utils/api", () => ({
  default: { get: vi.fn(), post: vi.fn() },
  api: { get: vi.fn(), post: vi.fn() },
}));

vi.mock("@/components/layout/Header", () => ({
  Header: ({ title }: { title: string }) => <div>{title}</div>,
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => ({
  ...(await vi.importActual<typeof import("react-router-dom")>("react-router-dom")),
  useNavigate: () => mockNavigate,
}));

const mockGet = (api as unknown as { get: ReturnType<typeof vi.fn> }).get;

const candidate = {
  id: "cand-1",
  first_name: "Alice",
  last_name: "Smith",
  email: "alice@example.com",
  created_at: "2024-01-01T00:00:00Z",
};

function setup(history: object[]) {
  mockGet.mockImplementation((url: string) =>
    Promise.resolve({
      data: { data: url.includes("submissions") ? history : candidate },
    })
  );
  return renderWithProviders(
    <Routes>
      <Route path="/candidates/:candidateId" element={<CandidateProfilePage />} />
    </Routes>,
    { routerProps: { initialEntries: ["/candidates/cand-1"] } }
  );
}

describe("CandidateProfilePage assessment history navigation", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockGet.mockReset();
  });

  it("View details navigates to the candidate assessment details page", async () => {
    setup([
      {
        id: "sub-1",
        assessment_id: "asm-1",
        workspace_id: "ws-1",
        assessment_name: "JS Test",
        status: "completed",
      },
    ]);
    await waitFor(() => expect(screen.getByText("JS Test")).toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: /view assessment details/i }));

    expect(mockNavigate).toHaveBeenCalledWith(
      "/workspaces/ws-1/assessments/asm-1/candidates/cand-1"
    );
  });

  it("clicking the row also navigates", async () => {
    setup([
      {
        id: "sub-1",
        assessment_id: "asm-1",
        workspace_id: "ws-1",
        assessment_name: "JS Test",
        status: "completed",
      },
    ]);
    await waitFor(() => expect(screen.getByText("JS Test")).toBeInTheDocument());

    await userEvent.click(screen.getByText("JS Test"));

    expect(mockNavigate).toHaveBeenCalledWith(
      "/workspaces/ws-1/assessments/asm-1/candidates/cand-1"
    );
  });

  it("disables navigation when the submission has no workspace/assessment ids", async () => {
    setup([{ id: "sub-1", assessment_name: "Legacy", status: "completed" }]);
    await waitFor(() => expect(screen.getByText("Legacy")).toBeInTheDocument());

    expect(screen.getByRole("button", { name: /view assessment details/i })).toBeDisabled();
    await userEvent.click(screen.getByText("Legacy"));
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
