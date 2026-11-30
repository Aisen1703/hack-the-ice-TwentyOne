"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type FontSize = 100 | 125 | 150;
export type ColorScheme = "default" | "mono" | "yellow" | "blue";

interface A11ySettings {
  enabled: boolean;
  fontSize: FontSize;
  colorScheme: ColorScheme;
  hideImages: boolean;
}

const DEFAULTS: A11ySettings = {
  enabled: false,
  fontSize: 100,
  colorScheme: "default",
  hideImages: false,
};

const STORAGE_KEY = "yakutsk-accessibility";
const EVENT_NAME = "yakutsk-accessibility-change";
const INITIAL = JSON.stringify(DEFAULTS);
let fallback: string | null = null;

function snapshot(): string {
  try {
    return (
      fallback ??
      localStorage.getItem(STORAGE_KEY) ??
      (localStorage.getItem("yak-contrast") === "true"
        ? JSON.stringify({
            enabled: true,
            fontSize: 125,
            colorScheme: "yellow",
            hideImages: false,
          })
        : INITIAL)
    );
  } catch {
    return fallback ?? INITIAL;
  }
}

function subscribe(fn: () => void) {
  window.addEventListener(EVENT_NAME, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT_NAME, fn);
    window.removeEventListener("storage", fn);
  };
}

function parse(raw: string): A11ySettings {
  try {
    const v = JSON.parse(raw);
    const scheme: ColorScheme =
      v.colorScheme === "mono" || v.colorScheme === "yellow" || v.colorScheme === "blue"
        ? v.colorScheme
        : "default";
    const size: FontSize = v.fontSize === 125 || v.fontSize === 150 ? v.fontSize : 100;
    return {
      enabled: v.enabled === true,
      fontSize: size,
      colorScheme: scheme,
      hideImages: v.hideImages === true,
    };
  } catch {
    return DEFAULTS;
  }
}

function save(v: A11ySettings) {
  const s = JSON.stringify(v);
  try {
    localStorage.setItem(STORAGE_KEY, s);
    fallback = null;
  } catch {
    fallback = s;
  }
  window.dispatchEvent(new Event(EVENT_NAME));
}

interface A11yContextValue extends A11ySettings {
  toggle: () => void;
  setFontSize: (v: FontSize) => void;
  setColorScheme: (v: ColorScheme) => void;
  toggleHideImages: () => void;
  reset: () => void;
}

const Context = createContext<A11yContextValue | null>(null);

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const s = parse(useSyncExternalStore(subscribe, snapshot, () => INITIAL));
  const { enabled, fontSize, colorScheme, hideImages } = s;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.accessibility = String(enabled);
    root.dataset.colorScheme = enabled ? colorScheme : "default";
    root.dataset.hideImages = enabled && hideImages ? "true" : "false";
    root.style.fontSize = enabled ? `${fontSize}%` : "";
    return () => {
      delete root.dataset.accessibility;
      delete root.dataset.colorScheme;
      delete root.dataset.hideImages;
      root.style.fontSize = "";
    };
  }, [enabled, fontSize, colorScheme, hideImages]);

  return (
    <Context.Provider
      value={{
        ...s,
        toggle: () => {
          const cur = parse(snapshot());
          save({ ...cur, enabled: !cur.enabled });
        },
        setFontSize: (v) => save({ ...parse(snapshot()), fontSize: v }),
        setColorScheme: (v) => save({ ...parse(snapshot()), colorScheme: v }),
        toggleHideImages: () => {
          const cur = parse(snapshot());
          save({ ...cur, hideImages: !cur.hideImages });
        },
        reset: () => save({ ...DEFAULTS, enabled: true }),
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useAccessibility() {
  const c = useContext(Context);
  if (!c) throw new Error("AccessibilityProvider required");
  return c;
}
