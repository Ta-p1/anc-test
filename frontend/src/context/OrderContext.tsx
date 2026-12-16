'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from 'react';
import type {
  BuyerInfo,
  InsuredPersonForm,
  OrderResponse,
  Plan,
} from '@/types/insurance';

const STORAGE_KEY = 'anc_insurance_order_v1';

interface PersistedState {
  selectedPlans: Plan[];
  insuredByPlan: Record<string, InsuredPersonForm[]>;
  buyer: BuyerInfo;
  lastOrder: OrderResponse | null;
}

const DEFAULT_BUYER: BuyerInfo = {
  full_name: '',
  email: '',
  phone: '',
  shipping_address: '',
};

const DEFAULT_STATE: PersistedState = {
  selectedPlans: [],
  insuredByPlan: {},
  buyer: DEFAULT_BUYER,
  lastOrder: null,
};

function createEmptyPerson(): InsuredPersonForm {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `person-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    national_id: '',
    full_name: '',
    date_of_birth: '',
  };
}

function normalizePersistedState(
  rawState: Partial<PersistedState> | null | undefined,
): PersistedState {
  if (!rawState || typeof rawState !== 'object') {
    return DEFAULT_STATE;
  }

  const selectedPlans = Array.isArray(rawState.selectedPlans)
    ? rawState.selectedPlans
    : [];
  const rawInsured =
    rawState.insuredByPlan && typeof rawState.insuredByPlan === 'object'
      ? rawState.insuredByPlan
      : {};

  const insuredByPlan: Record<string, InsuredPersonForm[]> = { ...rawInsured };
  for (const plan of selectedPlans) {
    const persons = insuredByPlan[plan.id];
    if (!Array.isArray(persons) || persons.length === 0) {
      insuredByPlan[plan.id] = [createEmptyPerson()];
    }
  }

  return {
    selectedPlans,
    insuredByPlan,
    buyer: {
      ...DEFAULT_BUYER,
      ...(rawState.buyer ?? {}),
    },
    lastOrder: rawState.lastOrder ?? null,
  };
}

let cachedRaw: string | null | undefined;
let cachedSnapshot: PersistedState = DEFAULT_STATE;
const listeners = new Set<() => void>();

function subscribeStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getClientSnapshot(): PersistedState {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    if (!raw) {
      cachedSnapshot = DEFAULT_STATE;
    } else {
      cachedSnapshot = normalizePersistedState(
        JSON.parse(raw) as Partial<PersistedState>,
      );
    }
  } catch {
    cachedSnapshot = DEFAULT_STATE;
  }
  return cachedSnapshot;
}

function getServerSnapshot(): PersistedState {
  return DEFAULT_STATE;
}

function updateStore(updater: (prev: PersistedState) => PersistedState): void {
  const prev = getClientSnapshot();
  const next = updater(prev);
  try {
    const serialized = JSON.stringify(next);
    cachedRaw = serialized;
    cachedSnapshot = next;
    window.sessionStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    cachedSnapshot = next;
  }
  listeners.forEach((listener) => listener());
}

const noopSubscribe = () => () => {};

interface OrderContextValue {
  selectedPlans: Plan[];
  insuredByPlan: Record<string, InsuredPersonForm[]>;
  buyer: BuyerInfo;
  lastOrder: OrderResponse | null;
  isHydrated: boolean;
  isPlanSelected: (planId: string) => boolean;
  togglePlan: (plan: Plan) => void;
  removePlan: (planId: string) => void;
  addInsuredPerson: (planId: string) => void;
  removeInsuredPerson: (planId: string, personId: string) => void;
  updateInsuredPerson: (
    planId: string,
    personId: string,
    patch: Partial<Omit<InsuredPersonForm, 'id'>>,
  ) => void;
  setBuyer: (patch: Partial<BuyerInfo>) => void;
  setLastOrder: (order: OrderResponse | null) => void;
  completeOrder: (order: OrderResponse) => void;
  clearCart: () => void;
}

const OrderContext = createContext<OrderContextValue | null>(null);

export function OrderProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(
    subscribeStore,
    getClientSnapshot,
    getServerSnapshot,
  );
  const isHydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  const isPlanSelected = useCallback(
    (planId: string) => state.selectedPlans.some((p) => p.id === planId),
    [state.selectedPlans],
  );

  const removePlan = useCallback((planId: string) => {
    updateStore((prev) => {
      const nextInsured = { ...prev.insuredByPlan };
      delete nextInsured[planId];
      return {
        ...prev,
        selectedPlans: prev.selectedPlans.filter((p) => p.id !== planId),
        insuredByPlan: nextInsured,
      };
    });
  }, []);

  const togglePlan = useCallback(
    (plan: Plan) => {
      updateStore((prev) => {
        const exists = prev.selectedPlans.some((p) => p.id === plan.id);
        if (exists) {
          const nextInsured = { ...prev.insuredByPlan };
          delete nextInsured[plan.id];
          return {
            ...prev,
            selectedPlans: prev.selectedPlans.filter((p) => p.id !== plan.id),
            insuredByPlan: nextInsured,
          };
        }

        const existingPersons = prev.insuredByPlan[plan.id];
        return {
          ...prev,
          selectedPlans: [...prev.selectedPlans, plan],
          insuredByPlan: {
            ...prev.insuredByPlan,
            [plan.id]:
              existingPersons && existingPersons.length > 0
                ? existingPersons
                : [createEmptyPerson()],
          },
        };
      });
    },
    [],
  );

  const addInsuredPerson = useCallback((planId: string) => {
    updateStore((prev) => {
      const current = prev.insuredByPlan[planId] ?? [];
      return {
        ...prev,
        insuredByPlan: {
          ...prev.insuredByPlan,
          [planId]: [...current, createEmptyPerson()],
        },
      };
    });
  }, []);

  const removeInsuredPerson = useCallback((planId: string, personId: string) => {
    updateStore((prev) => {
      const current = prev.insuredByPlan[planId] ?? [];
      if (current.length <= 1) {
        return prev;
      }
      return {
        ...prev,
        insuredByPlan: {
          ...prev.insuredByPlan,
          [planId]: current.filter((p) => p.id !== personId),
        },
      };
    });
  }, []);

  const updateInsuredPerson = useCallback(
    (
      planId: string,
      personId: string,
      patch: Partial<Omit<InsuredPersonForm, 'id'>>,
    ) => {
      updateStore((prev) => {
        const current = prev.insuredByPlan[planId] ?? [];
        return {
          ...prev,
          insuredByPlan: {
            ...prev.insuredByPlan,
            [planId]: current.map((p) =>
              p.id === personId ? { ...p, ...patch } : p,
            ),
          },
        };
      });
    },
    [],
  );

  const setBuyer = useCallback((patch: Partial<BuyerInfo>) => {
    updateStore((prev) => ({
      ...prev,
      buyer: { ...prev.buyer, ...patch },
    }));
  }, []);

  const setLastOrder = useCallback((order: OrderResponse | null) => {
    updateStore((prev) => ({
      ...prev,
      lastOrder: order,
    }));
  }, []);

  const completeOrder = useCallback((order: OrderResponse) => {
    updateStore((prev) => ({
      ...prev,
      selectedPlans: [],
      insuredByPlan: {},
      lastOrder: order,
    }));
  }, []);

  const clearCart = useCallback(() => {
    cachedRaw = null;
    cachedSnapshot = DEFAULT_STATE;
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    listeners.forEach((listener) => listener());
  }, []);

  const value = useMemo<OrderContextValue>(
    () => ({
      selectedPlans: state.selectedPlans,
      insuredByPlan: state.insuredByPlan,
      buyer: state.buyer,
      lastOrder: state.lastOrder,
      isHydrated,
      isPlanSelected,
      togglePlan,
      removePlan,
      addInsuredPerson,
      removeInsuredPerson,
      updateInsuredPerson,
      setBuyer,
      setLastOrder,
      completeOrder,
      clearCart,
    }),
    [
      state.selectedPlans,
      state.insuredByPlan,
      state.buyer,
      state.lastOrder,
      isHydrated,
      isPlanSelected,
      togglePlan,
      removePlan,
      addInsuredPerson,
      removeInsuredPerson,
      updateInsuredPerson,
      setBuyer,
      setLastOrder,
      completeOrder,
      clearCart,
    ],
  );

  return (
    <OrderContext.Provider value={value}>{children}</OrderContext.Provider>
  );
}

export function useOrder(): OrderContextValue {
  const ctx = useContext(OrderContext);
  if (!ctx) {
    throw new Error('useOrder must be used within OrderProvider');
  }
  return ctx;
}
