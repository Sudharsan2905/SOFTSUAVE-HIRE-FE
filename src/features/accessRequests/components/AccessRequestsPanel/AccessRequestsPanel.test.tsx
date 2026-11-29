import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor, fireEvent, within } from "@testing-library/react";
import { AccessRequestsPanel, daysLeft } from "./index";
import { renderWithProviders } from "@/test/utils";
import { ACCESS_REQUESTS_CHANGED_EVENT } from "../../constants";

vi.mock("@/utils/api", () => ({
  api: { get: vi.fn(), post: vi.fn() },
  default: { get: vi.fn(), post: vi.fn() },
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: toast }));

import { api } from "@/utils/api";
const mockGet = api.get as ReturnType<typeof vi.fn>;
const mockPost = api.post as ReturnType<typeof vi.fn>;

const soon = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const row = (over: object = {}) => ({
  id: "r1",
  candidate_id: "c1",
  candidate_name: "Alice Smith",
  candidate_email: "alice@example.com",
  assessment_id: "a2",
  assessment_name: "Java Test",
  workspace_id: "w1",
  status: "pending",
  prior_assessment_count: 2,
  requested_at: "2024-01-01T10:00:00Z",
  expires_at: soon(10),
  ...over,
});

const list = (requests: object[]) => ({
  data: {
    data: {
      requests,
      pagination: { page: 1, page_size: 10, total: requests.length, total_pages: 1 },
    },
  },
});

describe("AccessRequestsPanel", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    toast.success.mockReset();
  });

  it("lists pending requests with candidate, assessment and time left", async () => {
    mockGet.mockResolvedValue(list([row()]));
    renderWithProviders(<AccessRequestsPanel workspaceId="ws-1" />);
    expect(await screen.findByText("Alice Smith")).toBeInTheDocument();
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();
    expect(screen.getByText("Java Test")).toBeInTheDocument();
    expect(screen.getByText("10 days left")).toBeInTheDocument();
    // workspace level: the request is made against the workspace's own endpoint
    expect(mockGet.mock.calls[0][0]).toBe("/api/workspaces/ws-1/access-requests");
    expect(mockGet.mock.calls[0][1].params).toMatchObject({ status: "pending", page: 1 });
  });

  it("passes the assessment / candidate / search filters to the API", async () => {
    mockGet.mockResolvedValue(list([]));
    renderWithProviders(
      <AccessRequestsPanel workspaceId="ws-1" assessmentId="a2" candidateId="c1" search="ali" />
    );
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    expect(mockGet.mock.calls[0][1].params).toMatchObject({
      assessment_id: "a2",
      candidate_id: "c1",
      search: "ali",
    });
  });

  it("shows the empty state", async () => {
    mockGet.mockResolvedValue(list([]));
    renderWithProviders(<AccessRequestsPanel workspaceId="ws-1" />);
    expect(await screen.findByText("No pending access requests")).toBeInTheDocument();
  });

  it("renders nothing when embedded and there is nothing to act on", async () => {
    mockGet.mockResolvedValue(list([]));
    const { container } = renderWithProviders(
      <AccessRequestsPanel workspaceId="ws-1" hideWhenEmpty />
    );
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    await waitFor(() => expect(container.querySelector("section")).toBeNull());
  });

  it("approve posts straight away, refreshes the list and the sidebar badge", async () => {
    mockGet.mockResolvedValueOnce(list([row()])).mockResolvedValue(list([]));
    mockPost.mockResolvedValue({ data: { success: true } });
    const changed = vi.fn();
    globalThis.addEventListener(ACCESS_REQUESTS_CHANGED_EVENT, changed);

    renderWithProviders(<AccessRequestsPanel workspaceId="ws-1" />);
    fireEvent.click(await screen.findByRole("button", { name: /approve alice smith/i }));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/api/workspaces/ws-1/access-requests/r1/approve")
    );
    await waitFor(() => expect(screen.queryByText("Alice Smith")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalled();
    expect(changed).toHaveBeenCalled();
    globalThis.removeEventListener(ACCESS_REQUESTS_CHANGED_EVENT, changed);
  });

  it("reject asks for confirmation first and only then deletes", async () => {
    mockGet.mockResolvedValueOnce(list([row()])).mockResolvedValue(list([]));
    mockPost.mockResolvedValue({ data: { success: true } });
    renderWithProviders(<AccessRequestsPanel workspaceId="ws-1" />);

    fireEvent.click(await screen.findByRole("button", { name: /reject alice smith/i }));
    // dialog explains the 30 minute wait and that it expires for other admins
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/cannot ask again for 30 minutes/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/every other administrator/i)).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: /reject request/i }));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/api/workspaces/ws-1/access-requests/r1/reject")
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("cancelling the confirmation does nothing", async () => {
    mockGet.mockResolvedValue(list([row()]));
    renderWithProviders(<AccessRequestsPanel workspaceId="ws-1" />);
    fireEvent.click(await screen.findByRole("button", { name: /reject alice smith/i }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: /cancel/i })
    );
    expect(mockPost).not.toHaveBeenCalled();
  });

  it("when another admin already decided (404) it just refreshes the list", async () => {
    mockGet.mockResolvedValueOnce(list([row()])).mockResolvedValue(list([]));
    mockPost.mockRejectedValue({ response: { status: 404 } });
    renderWithProviders(<AccessRequestsPanel workspaceId="ws-1" />);
    fireEvent.click(await screen.findByRole("button", { name: /approve alice smith/i }));
    await waitFor(() => expect(screen.queryByText("Alice Smith")).not.toBeInTheDocument());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("flags requests close to expiry", async () => {
    mockGet.mockResolvedValue(list([row({ expires_at: soon(1) })]));
    renderWithProviders(<AccessRequestsPanel workspaceId="ws-1" />);
    expect(await screen.findByText("1 day left")).toBeInTheDocument();
  });
});

describe("daysLeft", () => {
  it("rounds up and never goes below zero", () => {
    const now = Date.parse("2024-01-01T00:00:00Z");
    expect(daysLeft("2024-01-03T01:00:00Z", now)).toBe(3);
    expect(daysLeft("2024-01-01T12:00:00Z", now)).toBe(1);
    expect(daysLeft("2023-12-01T00:00:00Z", now)).toBe(0);
  });
});
