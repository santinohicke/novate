"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type PropsWithChildren,
} from "react";
import useSWR, { useSWRConfig } from "swr";
import { useCluster } from "../../components/cluster-context";
import { useSendTransaction } from "../hooks/use-send-transaction";
import { useSolanaClient } from "../solana-client-context";
import { useWallet } from "../wallet/context";
import {
  getDealsSnapshot,
  getNegotiationsSnapshot,
  novateMockClient,
  subscribeDeals,
  subscribeNegotiations,
} from "./client";
import { createSeedDeals, createSeedNegotiations } from "./mock-data";
import {
  createOnchainNovateClient,
  fetchOnchainDeal,
  listOnchainDeals,
  listOnchainNegotiationsForWallet,
} from "./onchain";
import {
  DEMO_WALLETS,
  IS_MOCK_MODE,
  type Deal,
  type Negotiation,
  type NovateClient,
} from "./types";

const SERVER_DEALS_SNAPSHOT: Deal[] = createSeedDeals(1_795_830_000);
const SERVER_NEGOTIATIONS_SNAPSHOT: Negotiation[] =
  createSeedNegotiations(1_795_830_000);

function getServerDealsSnapshot(): Deal[] {
  return SERVER_DEALS_SNAPSHOT;
}

function getServerNegotiationsSnapshot(): Negotiation[] {
  return SERVER_NEGOTIATIONS_SNAPSHOT;
}

const EMPTY_DEALS: Deal[] = [];
const EMPTY_NEGOTIATIONS: Negotiation[] = [];

export function useNovateDealsState(): {
  deals: Deal[];
  isLoading: boolean;
  error: unknown;
  refresh: () => Promise<Deal[] | undefined>;
} {
  const { cluster } = useCluster();
  const { rpc } = useSolanaClient();

  const mockDeals = useSyncExternalStore(
    subscribeDeals,
    getDealsSnapshot,
    getServerDealsSnapshot
  );

  const { data, error, isLoading, mutate } = useSWR<Deal[]>(
    IS_MOCK_MODE ? null : ["novate", "deals", cluster],
    () => listOnchainDeals(rpc),
    {
      refreshInterval: 15_000,
      revalidateOnFocus: true,
    }
  );

  if (IS_MOCK_MODE) {
    return {
      deals: mockDeals,
      isLoading: false,
      error: null,
      refresh: async () => getDealsSnapshot(),
    };
  }

  return {
    deals: data ?? EMPTY_DEALS,
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

export function useNovateDeals(): Deal[] {
  return useNovateDealsState().deals;
}

export function useNovateDealState(id: string): {
  deal: Deal | null;
  isLoading: boolean;
  error: unknown;
  refresh: () => Promise<Deal | null | undefined>;
} {
  const { cluster } = useCluster();
  const { rpc } = useSolanaClient();
  const mockDeals = useSyncExternalStore(
    subscribeDeals,
    getDealsSnapshot,
    getServerDealsSnapshot
  );

  const { data, error, isLoading, mutate } = useSWR<Deal | null>(
    IS_MOCK_MODE || !id ? null : ["novate", "deal", cluster, id],
    () => fetchOnchainDeal(rpc, id),
    {
      refreshInterval: 10_000,
      revalidateOnFocus: true,
    }
  );

  const mockDeal = useMemo(
    () => mockDeals.find((d) => d.id === id) ?? null,
    [mockDeals, id]
  );

  if (IS_MOCK_MODE) {
    return {
      deal: mockDeal,
      isLoading: false,
      error: null,
      refresh: async () =>
        getDealsSnapshot().find((d) => d.id === id) ?? null,
    };
  }

  return {
    deal: data ?? null,
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

export function useNovateDeal(id: string): Deal | null {
  return useNovateDealState(id).deal;
}

/**
 * Negociaciones privadas visibles únicamente para sus dos partes (punto 12 del intent).
 * Si no hay wallet conectada, devuelve siempre vacío.
 */
export function useNovateNegotiationsState(): {
  negotiations: Negotiation[];
  isLoading: boolean;
  error: unknown;
  refresh: () => Promise<Negotiation[] | undefined>;
} {
  const { cluster } = useCluster();
  const { rpc } = useSolanaClient();
  const identity = useActiveIdentity();
  const walletAddress = identity.address;

  const mockAll = useSyncExternalStore(
    subscribeNegotiations,
    getNegotiationsSnapshot,
    getServerNegotiationsSnapshot
  );

  const mockForWallet = useMemo(() => {
    if (!walletAddress) return EMPTY_NEGOTIATIONS;
    return mockAll
      .filter((n) => n.dev === walletAddress || n.operator === walletAddress)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [mockAll, walletAddress]);

  const { data, error, isLoading, mutate } = useSWR<Negotiation[]>(
    IS_MOCK_MODE || !walletAddress
      ? null
      : ["novate", "negotiations", cluster, walletAddress],
    () => listOnchainNegotiationsForWallet(rpc, walletAddress!),
    {
      refreshInterval: 15_000,
      revalidateOnFocus: true,
    }
  );

  if (!walletAddress) {
    return {
      negotiations: EMPTY_NEGOTIATIONS,
      isLoading: false,
      error: null,
      refresh: async () => EMPTY_NEGOTIATIONS,
    };
  }

  if (IS_MOCK_MODE) {
    return {
      negotiations: mockForWallet,
      isLoading: false,
      error: null,
      refresh: async () =>
        getNegotiationsSnapshot().filter(
          (n) => n.dev === walletAddress || n.operator === walletAddress
        ),
    };
  }

  return {
    negotiations: data ?? EMPTY_NEGOTIATIONS,
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

export function useNovateNegotiations(): Negotiation[] {
  return useNovateNegotiationsState().negotiations;
}

// Reloj compartido para actualizar cuentas regresivas de períodos y reversión.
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

// Identidad activa: on-chain exige wallet conectada; en NEXT_PUBLIC_NOVATE_MOCK=1 permite roles demo.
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
const ClientContext = createContext<NovateClient | null>(null);

export function NovateIdentityProvider({ children }: PropsWithChildren) {
  const { wallet, status, signer } = useWallet();
  const { rpc } = useSolanaClient();
  const { send } = useSendTransaction();
  const { mutate } = useSWRConfig();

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

  const identity = useMemo<ActiveIdentity>(() => {
    if (status === "connected" && wallet?.account.address) {
      return {
        address: wallet.account.address,
        source: "wallet",
        roleLabel: "Wallet",
        demoWalletId,
        setDemoWalletId,
      };
    }

    if (IS_MOCK_MODE) {
      const demo =
        DEMO_WALLETS.find((w) => w.id === demoWalletId) ?? DEMO_WALLETS[0];
      return {
        address: demo.address,
        source: "demo",
        roleLabel: `Demo: ${demo.role}`,
        demoWalletId: demo.id,
        setDemoWalletId,
      };
    }

    return {
      address: null,
      source: "none",
      roleLabel: "No wallet",
      demoWalletId,
      setDemoWalletId,
    };
  }, [status, wallet, demoWalletId, setDemoWalletId]);

  const novateClient = useMemo<NovateClient>(() => {
    if (IS_MOCK_MODE) {
      return novateMockClient;
    }

    return createOnchainNovateClient({
      rpc,
      signer,
      send,
      onMutated: async () => {
        await mutate(
          (key: unknown) => Array.isArray(key) && key[0] === "novate"
        );
      },
    });
  }, [rpc, signer, send, mutate]);

  return (
    <IdentityContext.Provider value={identity}>
      <ClientContext.Provider value={novateClient}>
        {children}
      </ClientContext.Provider>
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

export function useNovateClient(): NovateClient {
  const ctx = useContext(ClientContext);
  if (!ctx) {
    throw new Error(
      "useNovateClient debe usarse dentro de NovateIdentityProvider"
    );
  }
  return ctx;
}
