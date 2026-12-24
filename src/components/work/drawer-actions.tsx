"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";
import type { ReactNode } from "react";

/**
 * The drawer's two ways out, handed across the server boundary. `Reader` and the
 * index are server-rendered, so the controls inside them cannot receive
 * functions; the client shell provides them through context instead.
 *
 * `close` leaves the whole drawer (the logo, and Esc on the index).
 * `stepBack` goes from a project to the index inside the drawer ("← Work",
 * browser Back, Esc and the backdrop on a project).
 * `exit` is Esc's whole gesture: step back from a project, close from the
 * index, including the 350ms burst guard that follows a step-back. The index's
 * × uses it, so it closes through the same lifecycle and guards as Esc.
 * `guardEscape` lets the open page take Esc before the drawer acts on it (the
 * canvas study plays its exit first); it returns the unregister.
 */
export type DrawerActions = {
  close: () => void;
  stepBack: () => void;
  exit: () => void;
  guardEscape?: (guard: EscapeGuard) => () => void;
};

/** Returns true when it took this Escape; the drawer then leaves it alone. */
export type EscapeGuard = (event: KeyboardEvent) => boolean;

const DrawerActionsContext = createContext<DrawerActions | null>(null);

export function DrawerActionsProvider({
  close,
  stepBack,
  exit,
  guardEscape,
  children,
}: DrawerActions & { children: ReactNode }) {
  return (
    <DrawerActionsContext.Provider
      value={{ close, stepBack, exit, guardEscape }}
    >
      {children}
    </DrawerActionsContext.Provider>
  );
}

/** The drawer's actions, for anything inside a server-rendered page. */
export function useDrawerActions(): DrawerActions | null {
  return useContext(DrawerActionsContext);
}

/**
 * Escape runs the drawer's own step-back-or-close from anywhere, nav included.
 * Returns `guardEscape` for the provider: a registered guard sees each Escape
 * first, inside this one listener, so the order is fixed by the code rather
 * than by which effect registered its window listener last.
 */
export function useEscToClose(onEscape: (() => void) | undefined) {
  const guardRef = useRef<EscapeGuard | null>(null);

  const guardEscape = useCallback((guard: EscapeGuard) => {
    guardRef.current = guard;
    return () => {
      if (guardRef.current === guard) guardRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!onEscape) return;

    const handle = onEscape;

    // A popover that handled this Escape calls preventDefault(). ThemeToggle
    // listens on document, which is on the event's path before window, so its
    // decision is already recorded by the time this runs: one Esc dismisses the
    // open row or menu, the next one steps the drawer back or closes it.
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Auto-repeat from a held key is not a fresh press.
      if (event.repeat) return;
      event.preventDefault();
      if (guardRef.current?.(event)) return;
      handle();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onEscape]);

  return guardEscape;
}
