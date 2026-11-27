"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type PropsWithChildren,
} from "react";
import { useWallet } from "../wallet/context";
import { getDealsSnapshot, subscribeDeals } from "./client";
import { createSeedDeals } from "./mock-data";
import { DEMO_WALLETS, type Deal } from "./types";

const SERVER_DEALS_SNAPSHOT: Deal[] = createSeedDeals(1_795_830_000);

function getServerDealsSnapshot(): Deal[] {
  return SERVER_DEALS_SNAPSHOT;
}

export function useNovateDeals(): Deal[] {
  return useSyncExternalStore(
    subscribeDeals,
    getDealsSnapshot,
    getServerDealsSnapshot
  );
}

export function useNovateDeal(id: string): Deal | null {
  const deals = useNovateDeals();
  return useMemo(() => deals.find((d) => d.id === id) ?? null, [deals, id]);
}

// Reloj compartido para actualizar cuentas regresivas de períodos y reversión sin setState en useEffect.
let currentNowSec = Math.floor(Date.now() / 1000);
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | null = null;

function subscribeClock(listener: () => void): () => void {
  clockListeners.add(listener);
  if (clockListeners.size === 1 && typeof window !== "undefined") {
    currentNowSec = Math.floor(Date.now() / 1000);
    clockTimer = setInterval(() => {
      currentNowSec = Math.floor(Date.now() / 1000);
      clockListeners.forEach((cb) => cb());
    }, 1000);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && clockTimer !== null) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

function getClockSnapshot(): number {
  return currentNowSec;
}

function getServerClockSnapshot(): number {
  return 1_795_830_000;
}

export function useNowSeconds(): number {
  return useSyncExternalStore(
    subscribeClock,
    getClockSnapshot,
    getServerClockSnapshot
  );
}

// Identidad activa: prioriza la wallet real conectada; si no hay una, permite simular roles de demo.
const DEMO_ROLE_STORAGE_KEY = "novate:demo-wallet-id";
const roleListeners = new Set<() => void>();

function subscribeDemoRole(listener: () => void): () => void {
  roleListeners.add(listener);
  return () => roleListeners.delete(listener);
}

function getDemoRoleSnapshot(): string {
  if (typeof window === "undefined") return DEMO_WALLETS[0].id;
  return (
    window.localStorage.getItem(DEMO_ROLE_STORAGE_KEY) ?? DEMO_WALLETS[0].id
  );
}

function getServerDemoRoleSnapshot(): string {
  return DEMO_WALLETS[0].id;
}

export type ActiveIdentity = {
  address: string | null;
  source: "wallet" | "demo" | "none";
  roleLabel: string;
  demoWalletId: string;
  setDemoWalletId: (id: string) => void;
};

const IdentityContext = createContext<ActiveIdentity | null>(null);

export function NovateIdentityProvider({ children }: PropsWithChildren) {
  const { wallet, status } = useWallet();
  const demoWalletId = useSyncExternalStore(
    subscribeDemoRole,
    getDemoRoleSnapshot,
    getServerDemoRoleSnapshot
  );

  const setDemoWalletId = useCallback((id: string) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DEMO_ROLE_STORAGE_KEY, id);
    }
    roleListeners.forEach((cb) => cb());
  }, []);

  const value = useMemo<ActiveIdentity>(() => {
    if (status === "connected" && wallet?.account.address) {
      return {
        address: wallet.account.address,
        source: "wallet",
        roleLabel: "Wallet conectada",
        demoWalletId,
        setDemoWalletId,
      };
    }

    const demo =
      DEMO_WALLETS.find((w) => w.id === demoWalletId) ?? DEMO_WALLETS[0];
    return {
      address: demo.address,
      source: "demo",
      roleLabel: `Demo: ${demo.role}`,
      demoWalletId: demo.id,
      setDemoWalletId,
    };
  }, [status, wallet, demoWalletId, setDemoWalletId]);

  return (
    <IdentityContext.Provider value={value}>
      {children}
    </IdentityContext.Provider>
  );
}

export function useActiveIdentity(): ActiveIdentity {
  const ctx = useContext(IdentityContext);
  if (!ctx) {
    throw new Error(
      "useActiveIdentity debe usarse dentro de NovateIdentityProvider"
    );
  }
  return ctx;
}
