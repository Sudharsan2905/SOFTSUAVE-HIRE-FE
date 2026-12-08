import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent } from "@testing-library/react";
import { Sidebar } from "./index";
import { renderWithProviders } from "@/test/utils";
import { makeAdminUser, makeSuperAdminUser } from "@/test/mocks";

vi.mock("@/assets/favicon.svg", () => ({ default: "/logo.svg" }));
vi.mock("@/assets/icons", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/assets/icons")>()),
  IconQuestionBank: () => <svg data-testid="icon-vault" />,
  IconAssessment: () => <svg data-testid="icon-assessment" />,
  IconChartBar: () => <svg data-testid="icon-chart-bar" />,
  IconUserSetting: () => <svg data-testid="icon-user-setting" />,
  IconLiveInterview: () => <svg data-testid="icon-live" />,
  IconUsers: () => <svg data-testid="icon-users" />,
  IconDotsVertical: () => <svg data-testid="icon-dots" />,
  IconUserCheck: () => <svg data-testid="icon-user-check" />,
}));
const mockPending = vi.hoisted(() => vi.fn((_ws?: string) => 0));
vi.mock("@/features/accessRequests/hooks/usePendingAccessRequestCount", () => ({
  usePendingAccessRequestCount: (ws?: string) => mockPending(ws),
}));
vi.mock("../WorkspaceSwitcher", () => ({
  WorkspaceSwitcher: ({ collapsed }: { collapsed: boolean }) => (
    <div data-testid="workspace-switcher" data-collapsed={String(collapsed)} />
  ),
}));

const workspace = {
  id: "ws-1",
  name: "Test Workspace",
  description: "",
  created_by: "user-1",
  members: [],
  created_at: "2024-01-01T00:00:00Z",
  updated_at: "2024-01-01T00:00:00Z",
};

function makeAuthState(user = makeAdminUser()) {
  return {
    user,
    isAuthenticated: true,
    isLoading: false,
    accessToken: null,
    refreshToken: null,
  };
}

function renderSidebar() {
  return renderWithProviders(<Sidebar />, {
    preloadedState: {
      auth: makeAuthState(),
      workspace: { activeWorkspace: workspace, workspaces: [workspace] },
    },
  });
}

describe("Sidebar", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("renders brand logo image", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.getByAltText("Talentia")).toBeInTheDocument();
  });

  it("renders brand name text when expanded", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.getByText("Talentia")).toBeInTheDocument();
  });

  it("renders Knowledge Vault navigation link", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.getByText("Knowledge Vault")).toBeInTheDocument();
  });

  it("renders Live Interviews navigation link", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.getByText("Live Interviews")).toBeInTheDocument();
  });

  it("renders Assessments link when activeWorkspace is set", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.getByText("Assessments")).toBeInTheDocument();
  });

  it("does not render Assessments link when there is no activeWorkspace", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: null, workspaces: [] },
      },
    });
    expect(screen.queryByText("Assessments")).not.toBeInTheDocument();
  });

  it("renders Candidate Results link directly below Assessments, scoped to the workspace", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    const assessments = screen.getByRole("link", { name: "Assessments" });
    const scoreFilter = screen.getByRole("link", { name: "Candidate Results" });

    expect(scoreFilter).toHaveAttribute("href", "/workspaces/ws-1/candidate-results");
    expect(assessments.compareDocumentPosition(scoreFilter)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(assessments.parentElement?.parentElement).toBe(scoreFilter.parentElement?.parentElement);
  });

  it("does not render Candidate Results link when there is no activeWorkspace", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: null, workspaces: [] },
      },
    });
    expect(screen.queryByText("Candidate Results")).not.toBeInTheDocument();
  });

  it("renders Administrators link for super admin", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(makeSuperAdminUser()),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.getByText("Administrators")).toBeInTheDocument();
  });

  it("does not render Administrators link for regular admin", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(makeAdminUser()),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.queryByText("Administrators")).not.toBeInTheDocument();
  });

  it("shows Collapse sidebar button when expanded", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.getByLabelText("Collapse sidebar")).toBeInTheDocument();
  });

  it("collapses sidebar when collapse button is clicked", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    fireEvent.click(screen.getByLabelText("Collapse sidebar"));
    expect(screen.queryByText("Talentia")).not.toBeInTheDocument();
  });

  it("saves collapsed state to sessionStorage on toggle", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    fireEvent.click(screen.getByLabelText("Collapse sidebar"));
    expect(sessionStorage.getItem("talentia_sidebar_collapsed")).toBe("true");
  });

  it("reads collapsed state from sessionStorage on mount", () => {
    sessionStorage.setItem("talentia_sidebar_collapsed", "true");
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.queryByText("Talentia")).not.toBeInTheDocument();
  });

  it("shows Expand sidebar button when collapsed", () => {
    sessionStorage.setItem("talentia_sidebar_collapsed", "true");
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.getByLabelText("Expand sidebar")).toBeInTheDocument();
  });

  it("expands sidebar on expand button click", () => {
    sessionStorage.setItem("talentia_sidebar_collapsed", "true");
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    fireEvent.click(screen.getByLabelText("Expand sidebar"));
    expect(screen.getByText("Talentia")).toBeInTheDocument();
  });

  it("passes collapsed prop to WorkspaceSwitcher", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.getByTestId("workspace-switcher")).toHaveAttribute("data-collapsed", "false");
  });

  it("renders main navigation landmark", () => {
    renderWithProviders(<Sidebar />, {
      preloadedState: {
        auth: makeAuthState(),
        workspace: { activeWorkspace: workspace, workspaces: [workspace] },
      },
    });
    expect(screen.getByRole("navigation", { name: /main navigation/i })).toBeInTheDocument();
  });

  describe("Access Requests link", () => {
    it("lives in the Workspace section and points at the active workspace", () => {
      mockPending.mockReturnValue(0);
      renderSidebar();
      const link = screen.getByRole("link", { name: /access requests/i });
      expect(link).toHaveAttribute("href", "/workspaces/ws-1/access-requests");
      expect(screen.getByTestId("icon-user-check")).toBeInTheDocument();
    });

    it("is hidden when there is no active workspace (it is a workspace-level feature)", () => {
      renderWithProviders(<Sidebar />, {
        preloadedState: {
          auth: makeAuthState(),
          workspace: { activeWorkspace: null, workspaces: [] },
        },
      });
      expect(screen.queryByText("Access Requests")).not.toBeInTheDocument();
    });

    it("asks for the count of the active workspace only", () => {
      mockPending.mockClear();
      renderSidebar();
      expect(mockPending).toHaveBeenCalledWith("ws-1");
    });

    it("is shown without a badge when nothing is pending", () => {
      mockPending.mockReturnValue(0);
      renderSidebar();
      expect(screen.getByText("Access Requests")).toBeInTheDocument();
      expect(screen.queryByLabelText(/pending access requests/i)).not.toBeInTheDocument();
    });

    it("shows the pending count badge", () => {
      mockPending.mockReturnValue(4);
      renderSidebar();
      expect(screen.getByLabelText("4 pending access requests")).toHaveTextContent("4");
    });

    it("caps the badge at 99+", () => {
      mockPending.mockReturnValue(250);
      renderSidebar();
      expect(screen.getByLabelText("250 pending access requests")).toHaveTextContent("99+");
    });
  });
});
