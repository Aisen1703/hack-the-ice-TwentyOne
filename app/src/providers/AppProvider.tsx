"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  fetchMe,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
  type UserOut,
} from "@/lib/api";
import type { Lang } from "@/lib/i18n";

const LANG_STORAGE_KEY = "yakutsk_lang_v1";
const MY_DISTRICT_STORAGE_KEY = "yakutsk_my_district_v1";

function parseStoredDistrictId(raw: string | null): number | null {
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 15 ? parsed : null;
}

interface AppContextValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  toggleLang: () => void;
  myDistrictId: number | null;
  setMyDistrictId: (next: number | null) => void;
  token: string | null;
  user: UserOut | null;
  authReady: boolean;
  setAuthSession: (token: string, user: UserOut) => void;
  refreshUser: () => Promise<UserOut | null>;
  logout: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ru");
  const [myDistrictId, setMyDistrictIdState] = useState<number | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserOut | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const setMyDistrictId = useCallback((next: number | null) => {
    const valid = next !== null && Number.isInteger(next) && next >= 1 && next <= 15 ? next : null;
    setMyDistrictIdState(valid);
    try {
      if (valid === null) {
        localStorage.removeItem(MY_DISTRICT_STORAGE_KEY);
      } else {
        localStorage.setItem(MY_DISTRICT_STORAGE_KEY, String(valid));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = next === "sah" ? "sah" : "ru";
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "ru" ? "sah" : "ru");
  }, [lang, setLang]);

  const setAuthSession = useCallback((nextToken: string, nextUser: UserOut) => {
    setToken(nextToken);
    setUser(nextUser);
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    } catch {
      // ignore
    }
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const storedToken =
      token ||
      (typeof window !== "undefined" ? localStorage.getItem(TOKEN_STORAGE_KEY) : null);
    if (!storedToken) return null;
    try {
      const fresh = await fetchMe(storedToken);
      setToken(storedToken);
      setUser(fresh);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    } catch {
      logout();
      return null;
    }
  }, [token, logout]);

  useEffect(() => {
    let active = true;
    try {
      const savedLang = localStorage.getItem(LANG_STORAGE_KEY);
      if (savedLang === "sah" || savedLang === "ru") {
        setLangState(savedLang);
        document.documentElement.lang = savedLang;
      }

      setMyDistrictIdState(parseStoredDistrictId(localStorage.getItem(MY_DISTRICT_STORAGE_KEY)));

      const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      const savedUserRaw = localStorage.getItem(USER_STORAGE_KEY);
      if (savedToken) {
        setToken(savedToken);
        if (savedUserRaw) {
          try {
            setUser(JSON.parse(savedUserRaw) as UserOut);
          } catch {
            // ignore corrupted cache
          }
        }
        fetchMe(savedToken)
          .then((fresh) => {
            if (!active) return;
            setUser(fresh);
            localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(fresh));
          })
          .catch(() => {
            if (!active) return;
            logout();
          })
          .finally(() => {
            if (active) setAuthReady(true);
          });
        return () => {
          active = false;
        };
      }
    } catch {
      // ignore
    }
    setAuthReady(true);
    return () => {
      active = false;
    };
  }, [logout]);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        myDistrictId,
        setMyDistrictId,
        token,
        user,
        authReady,
        setAuthSession,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("AppProvider required");
  return ctx;
}
