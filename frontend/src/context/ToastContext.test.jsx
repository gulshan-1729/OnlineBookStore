import { StrictMode, useEffect } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider, useToast } from "./ToastContext";

function Harness() {
  const { showToast } = useToast();
  return (
    <div>
      <button type="button" onClick={() => showToast("Saved.", "success")}>
        show saved
      </button>
      <button type="button" onClick={() => showToast("Saved.", "success")}>
        show saved again
      </button>
      <button type="button" onClick={() => showToast("First message")}>
        show first
      </button>
      <button type="button" onClick={() => showToast("Second message")}>
        show second
      </button>
      <button type="button" onClick={() => showToast("Saved.", "error")}>
        show saved error
      </button>
    </div>
  );
}

function RepeatedEffectHarness() {
  const { showToast } = useToast();

  useEffect(() => {
    showToast("Loaded once.", "success");
    showToast("Loaded once.", "success");
  }, [showToast]);

  return null;
}

function setup(ui = <Harness />) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("ToastProvider", () => {
  it("auto-dismisses a notification after four seconds", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "show saved" }));

    expect(screen.getByText("Saved.")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3999);
    });
    expect(screen.getByText("Saved.")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText("Saved.")).not.toBeInTheDocument();
  });

  it("dismisses a notification when it is clicked", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "show first" }));
    fireEvent.click(screen.getByRole("button", { name: "show second" }));

    fireEvent.click(screen.getByRole("button", { name: "First message" }));

    expect(screen.queryByText("First message")).not.toBeInTheDocument();
    expect(screen.getByText("Second message")).toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(1);
  });

  it("pauses while hovered and resumes with the remaining time", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "show saved" }));
    const notification = screen.getByRole("button", { name: "Saved." });

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    fireEvent.mouseEnter(notification);
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByText("Saved.")).toBeInTheDocument();

    fireEvent.mouseLeave(notification);
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(screen.getByText("Saved.")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText("Saved.")).not.toBeInTheDocument();
  });

  it("stacks notifications with independent timers", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "show first" }));

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    fireEvent.click(screen.getByRole("button", { name: "show second" }));

    expect(screen.getByText("First message")).toBeInTheDocument();
    expect(screen.getByText("Second message")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByText("First message")).not.toBeInTheDocument();
    expect(screen.getByText("Second message")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByText("Second message")).not.toBeInTheDocument();
  });

  it("suppresses identical active notifications", () => {
    setup();
    const showSaved = screen.getByRole("button", { name: "show saved" });

    fireEvent.click(showSaved);
    fireEvent.click(showSaved);

    expect(screen.getAllByText("Saved.")).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("suppresses duplicates caused by a repeated effect", () => {
    setup(
      <StrictMode>
        <RepeatedEffectHarness />
      </StrictMode>
    );

    expect(screen.getAllByText("Loaded once.")).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("keeps notifications with the same message but different variants", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "show saved" }));
    fireEvent.click(screen.getByRole("button", { name: "show saved error" }));

    expect(screen.getAllByText("Saved.")).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(2);
  });

  it("clears pending timers when the provider unmounts", () => {
    const { unmount } = setup();

    fireEvent.click(screen.getByRole("button", { name: "show first" }));
    fireEvent.click(screen.getByRole("button", { name: "show second" }));
    expect(vi.getTimerCount()).toBe(2);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("renders notifications in a polite live region", () => {
    const { container } = setup();
    fireEvent.click(screen.getByRole("button", { name: "show saved" }));

    expect(container.querySelector('[aria-live="polite"]')).toContainElement(
      screen.getByRole("button", { name: "Saved." })
    );
  });
});
