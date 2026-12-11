import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import * as cartService from "../services/cartService";
import { getApiErrorMessage } from "../utils/apiError";
import { useAuth } from "./AuthContext";

const CartContext = createContext(null);

const EMPTY_CART = {
  id: null,
  items: [],
  item_count: 0,
  total_quantity: 0,
  subtotal: "0.00",
};

function normalizeCart(data) {
  if (!data || !Array.isArray(data.items)) {
    return EMPTY_CART;
  }
  return {
    id: data.id ?? null,
    items: data.items,
    item_count: data.item_count ?? data.items.length,
    total_quantity:
      data.total_quantity ??
      data.items.reduce((total, item) => total + (item.quantity || 0), 0),
    subtotal: data.subtotal ?? "0.00",
  };
}

function CartStateProvider({ userId, initializing, children }) {
  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState(null);
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const [reloadToken, setReloadToken] = useState(0);

  const versionRef = useRef(0);
  const fetchRef = useRef(null);
  const queueRef = useRef(Promise.resolve());

  useEffect(() => {
    if (initializing || !userId) {
      return undefined;
    }
    let cancelled = false;
    const key = `${userId}:${reloadToken}`;
    if (!fetchRef.current || fetchRef.current.key !== key) {
      fetchRef.current = { key, promise: cartService.fetchCart() };
    }
    const entry = fetchRef.current;
    const version = versionRef.current;

    entry.promise.then(
      (data) => {
        if (cancelled) {
          return;
        }
        if (versionRef.current === version) {
          setCart(normalizeCart(data));
        }
        setLoading(false);
      },
      (requestError) => {
        if (cancelled) {
          return;
        }
        setError(getApiErrorMessage(requestError, "Unable to load your cart."));
        setLoading(false);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [initializing, userId, reloadToken]);

  const runCartMutation = useCallback((bookId, operation) => {
    versionRef.current += 1;
    const version = versionRef.current;
    setPendingIds((current) => new Set(current).add(bookId));

    const run = queueRef.current.then(async () => {
      try {
        const data = await operation();
        if (versionRef.current === version) {
          setCart(normalizeCart(data));
        }
        return data;
      } catch (mutationError) {
        if (versionRef.current === version) {
          // A discarded in-flight fetch could leave stale state; reload authoritative data.
          setReloadToken((token) => token + 1);
        }
        throw mutationError;
      }
    });

    const settled = run.finally(() => {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(bookId);
        return next;
      });
    });
    queueRef.current = settled.catch(() => {});
    return settled;
  }, []);

  const addItem = useCallback(
    (bookId, quantity = 1) =>
      runCartMutation(bookId, () => cartService.addCartItem(bookId, quantity)),
    [runCartMutation]
  );

  const updateQuantity = useCallback(
    (bookId, quantity) =>
      runCartMutation(bookId, () => cartService.updateCartItem(bookId, quantity)),
    [runCartMutation]
  );

  const removeItem = useCallback(
    (bookId) => runCartMutation(bookId, () => cartService.removeCartItem(bookId)),
    [runCartMutation]
  );

  const refresh = useCallback(() => {
    if (!userId) {
      return;
    }
    setLoading(true);
    setError(null);
    setReloadToken((token) => token + 1);
  }, [userId]);

  const isPending = useCallback((bookId) => pendingIds.has(bookId), [pendingIds]);

  const value = useMemo(
    () => ({
      cart,
      items: cart.items,
      itemCount: cart.total_quantity,
      subtotal: cart.subtotal,
      loading,
      error,
      refresh,
      addItem,
      updateQuantity,
      removeItem,
      isPending,
    }),
    [cart, loading, error, refresh, addItem, updateQuantity, removeItem, isPending]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function CartProvider({ children }) {
  const { user, initializing } = useAuth();
  const userId = user?.id ?? null;

  return (
    <CartStateProvider
      key={userId ?? "guest"}
      userId={userId}
      initializing={initializing}
    >
      {children}
    </CartStateProvider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
