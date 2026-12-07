"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { AuthContext } from "@/contexts/AuthContext";
import { isAdminRole } from "@/lib/roles";

const STORAGE_KEY = "ppe_site";

interface SiteContextValue {
  siteId: string | null;
  isReady: boolean;
  setSiteId: (id: string | null) => void;
}

const SiteContext = createContext<SiteContextValue | null>(null);

export function SiteProvider({ children }: { children: React.ReactNode }) {
  const auth = useContext(AuthContext);
  const [siteId, setSiteIdState] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  const user = auth?.user ?? null;
  const singleAssignedSiteId =
    user &&
    !isAdminRole(user.role) &&
    Array.isArray(user.siteIds) &&
    user.siteIds.length === 1
      ? user.siteIds[0]
      : null;

  // Hydrate từ localStorage sau mount — tránh mismatch SSR
  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (singleAssignedSiteId) {
      setSiteIdState(singleAssignedSiteId);
      window.localStorage.setItem(STORAGE_KEY, singleAssignedSiteId);
    } else if (stored) {
      setSiteIdState(stored);
    }
    setIsReady(true);
  }, [singleAssignedSiteId]);

  const setSiteId = (id: string | null) => {
    const nextId = singleAssignedSiteId ?? id;
    setSiteIdState(nextId);
    if (nextId) window.localStorage.setItem(STORAGE_KEY, nextId);
    else window.localStorage.removeItem(STORAGE_KEY);
  };

  return (
    <SiteContext.Provider value={{ siteId, setSiteId, isReady }}>
      {children}
    </SiteContext.Provider>
  );
}

export function useSite(): SiteContextValue {
  const ctx = useContext(SiteContext);
  if (!ctx) {
    return {
      siteId: null,
      isReady: true,
      setSiteId: () => {},
    };
  }
  return ctx;
}
