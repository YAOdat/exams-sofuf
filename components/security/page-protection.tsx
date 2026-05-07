"use client";

import { useEffect, useState } from "react";

/**
 * Best-effort anti-cheat controls in the browser.
 * Browsers cannot fully block OS-level screenshots.
 */
export default function PageProtection() {
  const [blackout, setBlackout] = useState(false);

  useEffect(() => {
    const block = (event: Event) => event.preventDefault();

    const blockKeyDown = (event: KeyboardEvent) => {
      const key = String(event.key ?? "").toLowerCase();
      if (!key) return;
      if ((event.ctrlKey || event.metaKey) && ["c", "x", "v", "p", "s"].includes(key)) {
        event.preventDefault();
      }
    };

    const onKeyUp = async (event: KeyboardEvent) => {
      if (String(event.key ?? "") !== "PrintScreen") return;

      setBlackout(true);
      setTimeout(() => setBlackout(false), 800);

      try {
        await navigator.clipboard.writeText("");
      } catch {
        // Ignore clipboard permission errors.
      }
    };

    document.addEventListener("copy", block);
    document.addEventListener("cut", block);
    document.addEventListener("paste", block);
    document.addEventListener("contextmenu", block);
    document.addEventListener("dragstart", block);
    document.addEventListener("selectstart", block);
    window.addEventListener("keydown", blockKeyDown);
    window.addEventListener("keyup", onKeyUp);

    return () => {
      document.removeEventListener("copy", block);
      document.removeEventListener("cut", block);
      document.removeEventListener("paste", block);
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("dragstart", block);
      document.removeEventListener("selectstart", block);
      window.removeEventListener("keydown", blockKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  if (!blackout) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[9999] bg-black"
    />
  );
}
