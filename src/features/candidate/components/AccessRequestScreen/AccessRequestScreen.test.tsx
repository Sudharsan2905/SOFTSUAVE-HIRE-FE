import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { AccessRequestScreen } from "./index";
import { ACCESS_REQUEST_POLL_MS } from "../../constants/messages";

vi.mock("@/utils/api", () => ({
  api: { get: vi.fn() },
  default: { get: vi.fn() },
}));
vi.mock("../LinkStatusScreen", () => ({
  LinkStatusScreen: ({
    status,
    message,
    children,
  }: {
    status: string;
    message?: string;
    children?: React.ReactNode;
  }) => (
    <div data-testid={`screen-${status}`}>
      <p>{message}</p>
      {children}
    </div>
  ),
}));

import { api } from "@/utils/api";
const mockGet = api.get as ReturnType<typeof vi.fn>;

const pending = {
  status: "pending" as const,
  requested_at: "2024-01-01T10:00:00Z",
  expires_at: "2024-01-16T10:00:00Z",
};

function setup(initial = pending) {
  const onApproved = vi.fn();
  const onRequestAgain = vi.fn();
  render(
    <AccessRequestScreen
      shareLink="abc"
      initial={initial}
      onApproved={onApproved}
      onRequestAgain={onRequestAgain}
    />
  );
  return { onApproved, onRequestAgain };
}

const tick = async (ms = ACCESS_REQUEST_POLL_MS) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe("AccessRequestScreen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockGet.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("shows the pending state with request and expiry dates", () => {
    setup();
    expect(screen.getByTestId("screen-approval_pending")).toBeInTheDocument();
    expect(screen.getByText(/Requested/)).toBeInTheDocument();
    expect(screen.getByText(/Request expires/)).toBeInTheDocument();
  });

  it("polls the status endpoint and proceeds when approved", async () => {
    mockGet.mockResolvedValue({ data: { data: { status: "approved" } } });
    const { onApproved } = setup();
    expect(mockGet).not.toHaveBeenCalled();
    await tick();
    expect(mockGet).toHaveBeenCalledWith(expect.stringContaining("/assessment/abc/access-request"));
    expect(onApproved).toHaveBeenCalledTimes(1);
  });

  it("keeps waiting while the request is still pending", async () => {
    mockGet.mockResolvedValue({ data: { data: pending } });
    const { onApproved } = setup();
    await tick();
    await tick();
    expect(mockGet).toHaveBeenCalledTimes(2);
    expect(onApproved).not.toHaveBeenCalled();
    expect(screen.getByTestId("screen-approval_pending")).toBeInTheDocument();
  });

  it("does not poll while the tab is hidden", async () => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    mockGet.mockResolvedValue({ data: { data: pending } });
    setup();
    await tick(ACCESS_REQUEST_POLL_MS * 2);
    expect(mockGet).not.toHaveBeenCalled();
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("after a rejection shows the waiting period with the button disabled, then enables it", async () => {
    const retry = new Date(Date.now() + 30 * 60_000).toISOString();
    mockGet.mockResolvedValue({ data: { data: { status: "cooldown", retry_at: retry } } });
    const { onRequestAgain } = setup();
    await tick();
    expect(screen.getByTestId("screen-approval_declined")).toBeInTheDocument();
    expect(screen.getByText(/You can send a new request at/)).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /request again/i });
    expect(btn).toBeDisabled();

    await tick(30 * 60_000 + 2000);
    expect(screen.getByRole("button", { name: /request again/i })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: /request again/i }));
    expect(onRequestAgain).toHaveBeenCalledTimes(1);
  });

  it("an expired request (status none) lets the candidate ask again straight away", async () => {
    mockGet.mockResolvedValue({ data: { data: { status: "none" } } });
    setup();
    await tick();
    expect(screen.getByRole("button", { name: /request again/i })).toBeEnabled();
  });

  it("opens straight into the cooldown state when the API says so", () => {
    setup({
      status: "cooldown" as never,
      retry_at: new Date(Date.now() + 60_000).toISOString(),
    } as never);
    expect(screen.getByTestId("screen-approval_declined")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /request again/i })).toBeDisabled();
  });

  it("survives a failed status poll", async () => {
    mockGet.mockRejectedValue(new Error("offline"));
    const { onApproved } = setup();
    await tick();
    expect(onApproved).not.toHaveBeenCalled();
    expect(screen.getByTestId("screen-approval_pending")).toBeInTheDocument();
  });
});
