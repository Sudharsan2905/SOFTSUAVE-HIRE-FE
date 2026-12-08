import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useRef } from "react";
import { useTabMonitoring } from "./useTabMonitoring";
import { fireEvent } from "@testing-library/dom";

const TAB_SWITCH_GRACE_MS = 1_000;

// performance.now() is what the hook's violation lock reads. Drive it together with the
// fake timers so "time passing" is consistent for both.
let clock = 0;
function advance(ms: number) {
  clock += ms;
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function setup(enabled = true, examActive = true, permissionFlowActive = false) {
  const onTabSwitch = vi.fn();
  const onFocusViolation = vi.fn();

  const { result, unmount } = renderHook(() => {
    const examActiveRef = useRef(examActive);
    const isPermissionFlowActiveRef = useRef(permissionFlowActive);
    useTabMonitoring({
      enabled,
      examActiveRef,
      isPermissionFlowActiveRef,
      onTabSwitch,
      onFocusViolation,
    });
    return { examActiveRef, isPermissionFlowActiveRef };
  });

  return { onTabSwitch, onFocusViolation, result, unmount };
}

function setVisibility(state: "hidden" | "visible") {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

function setFullscreen(on: boolean) {
  Object.defineProperty(document, "fullscreenElement", {
    value: on ? document.documentElement : null,
    configurable: true,
  });
}

describe("useTabMonitoring", () => {
  beforeEach(() => {
    clock = 10_000; // well past the violation lock window
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.spyOn(performance, "now").mockImplementation(() => clock);
    setFullscreen(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    setFullscreen(false);
  });

  it("does not fire when enabled=false", () => {
    const { onTabSwitch, unmount } = setup(false);

    setVisibility("hidden");
    advance(TAB_SWITCH_GRACE_MS + 500);
    setVisibility("visible");

    expect(onTabSwitch).not.toHaveBeenCalled();
    unmount();
  });

  it("fires a violation when the tab stays hidden longer than the grace period", () => {
    const { onTabSwitch, unmount } = setup();

    setVisibility("hidden");
    advance(TAB_SWITCH_GRACE_MS + 100);

    expect(onTabSwitch).toHaveBeenCalledTimes(1);
    expect(onTabSwitch).toHaveBeenCalledWith(
      expect.stringContaining("away from the assessment tab")
    );
    unmount();
  });

  it("does NOT fire when the tab comes back within the grace period", () => {
    const { onTabSwitch, unmount } = setup();

    setVisibility("hidden");
    advance(500);
    setVisibility("visible");
    advance(TAB_SWITCH_GRACE_MS * 2);

    expect(onTabSwitch).not.toHaveBeenCalled();
    unmount();
  });

  it("counts repeated quick switches as one violation after the third", () => {
    const { onTabSwitch, unmount } = setup();

    for (let i = 0; i < 2; i += 1) {
      setVisibility("hidden");
      advance(200);
      setVisibility("visible");
      advance(200);
    }
    expect(onTabSwitch).not.toHaveBeenCalled();

    setVisibility("hidden");
    advance(200);
    setVisibility("visible");

    expect(onTabSwitch).toHaveBeenCalledTimes(1);
    expect(onTabSwitch).toHaveBeenCalledWith(expect.stringContaining("repeatedly switched"));
    unmount();
  });

  it("does NOT fire when the exam is not active", () => {
    const { onTabSwitch, unmount } = setup(true, false);

    setVisibility("hidden");
    advance(TAB_SWITCH_GRACE_MS + 500);

    expect(onTabSwitch).not.toHaveBeenCalled();
    unmount();
  });

  it("does NOT fire during a permission flow", () => {
    const { onTabSwitch, unmount } = setup(true, true, true);

    setVisibility("hidden");
    advance(TAB_SWITCH_GRACE_MS + 500);

    expect(onTabSwitch).not.toHaveBeenCalled();
    unmount();
  });

  it("fires a focus violation when the window loses focus in fullscreen", () => {
    const { onFocusViolation, onTabSwitch, unmount } = setup();
    setFullscreen(true);

    fireEvent.blur(globalThis as unknown as Window);
    advance(TAB_SWITCH_GRACE_MS + 100);

    expect(onFocusViolation).toHaveBeenCalledTimes(1);
    expect(onTabSwitch).not.toHaveBeenCalled();
    unmount();
  });

  it("ignores focus loss when the page is not in fullscreen", () => {
    const { onFocusViolation, unmount } = setup();

    fireEvent.blur(globalThis as unknown as Window);
    advance(TAB_SWITCH_GRACE_MS + 100);

    expect(onFocusViolation).not.toHaveBeenCalled();
    unmount();
  });

  it("does NOT fire a focus violation when focus returns within the grace period", () => {
    const { onFocusViolation, unmount } = setup();
    setFullscreen(true);

    fireEvent.blur(globalThis as unknown as Window);
    advance(400);
    fireEvent.focus(globalThis as unknown as Window);
    advance(TAB_SWITCH_GRACE_MS * 2);

    expect(onFocusViolation).not.toHaveBeenCalled();
    unmount();
  });

  it("suppresses a second violation that lands inside the violation lock", () => {
    const { onTabSwitch, onFocusViolation, unmount } = setup();
    setFullscreen(true);

    // Tab switch fires at the end of its grace period (lock starts there).
    setVisibility("hidden");
    advance(TAB_SWITCH_GRACE_MS + 100);
    expect(onTabSwitch).toHaveBeenCalledTimes(1);

    // Back on the page, then a blur whose grace period ends exactly one lock window
    // after the tab-switch violation: it must be swallowed.
    setVisibility("visible");
    fireEvent.blur(globalThis as unknown as Window);
    advance(TAB_SWITCH_GRACE_MS);

    expect(onFocusViolation).not.toHaveBeenCalled();
    unmount();
  });

  it("cleans up event listeners on unmount", () => {
    const removeSpy = vi.spyOn(document, "removeEventListener");
    const { unmount } = setup();
    unmount();
    expect(removeSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
  });
});
