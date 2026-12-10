"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getApiBaseUrl } from "@/lib/api-url";
import { hasFullProductAccess, isStaffAppRole, planLabelForDisplay } from "@/lib/entitlements";

export type DashboardEntitlementsValue = {
  licenseActive: boolean;
  appRole: string;
  loading: boolean;
  error: string | null;
  /** True once a successful `/api/payments/status` response was applied. */
  ready: boolean;
  refresh: () => Promise<void>;
  /** Until `ready`, prefer SSR hint for Staff nav to avoid link flicker. */
  staffNavFallback: boolean;
  fullAccess: boolean;
  planLabel: string;
  isStaff: boolean;
};

const DashboardEntitlementsContext = createContext<DashboardEntitlementsValue | null>(null);

type AccountStatus =
  | { kind: "signed-out" }
  | { kind: "error"; message: string }
  | { kind: "ok"; licenseActive: boolean; appRole: string };

function statusErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : "Could not reach the Recount API.";
  return raw === "Failed to fetch"
    ? "Failed to fetch (API unreachable or CORS). Start the API with npm run dev:api; ALLOWED_ORIGINS must include your browser origin (e.g. http://127.0.0.1:3000 if you open the app that way)."
    : raw;
}

async function fetchAccountStatus(): Promise<AccountStatus> {
  try {
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) return { kind: "signed-out" };
    const res = await fetch(`${getApiBaseUrl()}/api/payments/status`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as {
      data?: { license_active?: boolean; app_role?: string };
      error?: string;
    };
    if (!res.ok) {
      return { kind: "error", message: typeof body.error === "string" ? body.error : `HTTP ${res.status}` };
    }
    if (!body.data) return { kind: "error", message: "Could not load account status." };
    return {
      kind: "ok",
      licenseActive: Boolean(body.data.license_active),
      appRole: typeof body.data.app_role === "string" ? body.data.app_role : "user",
    };
  } catch (error) {
    return { kind: "error", message: statusErrorMessage(error) };
  }
}

export function DashboardEntitlementsProvider({
  children,
  staffNavFallback,
}: {
  children: React.ReactNode;
  /** From server: Supabase `profiles.app_role` (nav SSR hint). */
  staffNavFallback: boolean;
}) {
  const [licenseActive, setLicenseActive] = useState(false);
  const [appRole, setAppRole] = useState("user");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const statusGen = useRef(0);

  const applyStatus = useCallback((result: AccountStatus) => {
    if (result.kind === "signed-out") {
      setReady(false);
      setError("Not signed in");
      setLoading(false);
      return;
    }
    if (result.kind === "error") {
      setReady(false);
      setError(result.message);
      setLoading(false);
      return;
    }
    setLicenseActive(result.licenseActive);
    setAppRole(result.appRole);
    setError(null);
    setReady(true);
    setLoading(false);
  }, []);

  const load = useCallback(async () => {
    const id = ++statusGen.current;
    setLoading(true);
    const result = await fetchAccountStatus();
    if (id !== statusGen.current) return;
    applyStatus(result);
  }, [applyStatus]);

  useEffect(() => {
    const id = ++statusGen.current;
    let unsubscribe = () => {};
    void (async () => {
      const result = await fetchAccountStatus();
      if (id !== statusGen.current) return;
      applyStatus(result);
      try {
        const supabase = createClient();
        if (id !== statusGen.current) return;
        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange(() => {
          void load();
        });
        if (id !== statusGen.current) {
          subscription.unsubscribe();
          return;
        }
        unsubscribe = () => subscription.unsubscribe();
      } catch (error) {
        if (id !== statusGen.current) return;
        applyStatus({ kind: "error", message: statusErrorMessage(error) });
      }
    })();
    return () => {
      statusGen.current += 1;
      unsubscribe();
    };
  }, [applyStatus, load]);

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === "visible") void load();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  useEffect(() => {
    function onExternalRefresh() {
      void load();
    }
    window.addEventListener("recount:entitlements-refresh", onExternalRefresh);
    return () => window.removeEventListener("recount:entitlements-refresh", onExternalRefresh);
  }, [load]);

  const value = useMemo<DashboardEntitlementsValue>(
    () => ({
      licenseActive,
      appRole,
      loading,
      error,
      ready,
      refresh: load,
      staffNavFallback,
      fullAccess: hasFullProductAccess(licenseActive, appRole),
      planLabel: planLabelForDisplay(licenseActive, appRole),
      isStaff: isStaffAppRole(appRole),
    }),
    [licenseActive, appRole, loading, error, ready, load, staffNavFallback]
  );

  return <DashboardEntitlementsContext.Provider value={value}>{children}</DashboardEntitlementsContext.Provider>;
}

export function useDashboardEntitlements(): DashboardEntitlementsValue {
  const ctx = useContext(DashboardEntitlementsContext);
  if (!ctx) {
    throw new Error("useDashboardEntitlements must be used under DashboardEntitlementsProvider");
  }
  return ctx;
}
