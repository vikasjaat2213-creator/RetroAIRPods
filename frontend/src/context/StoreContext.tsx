import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import type {
  Address,
  CartItem,
  CustomerUser,
  Product,
  ProductVariant,
  PublicStoreConfig,
} from '../types/api';

const GUEST_CART_KEY = 'retropods_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'retropods_guest_wishlist_v1';
const RECENT_VIEWED_KEY = 'retropods_recently_viewed_v1';

interface StoreContextValue {
  config: PublicStoreConfig | null;
  configLoading: boolean;
  user: CustomerUser | null;
  addresses: Address[];
  authLoading: boolean;
  cartItems: CartItem[];
  cartCount: number;
  wishlistProductIds: string[];
  recentlyViewedIds: string[];
  refreshConfig: () => Promise<void>;
  refreshAuthAndData: () => Promise<void>;
  logoutCustomer: () => Promise<void>;
  addToCart: (product: Product, variant: ProductVariant, quantity?: number) => Promise<void>;
  updateCartQuantity: (variantId: string, quantity: number) => Promise<void>;
  removeFromCart: (variantId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  toggleWishlist: (productId: string, variantId?: string) => Promise<boolean>;
  isWishlisted: (productId: string) => boolean;
  recordRecentlyViewed: (productId: string) => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<PublicStoreConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [user, setUser] = useState<CustomerUser | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [cartItems, setCartItems] = useState<CartItem[]>(() => readJsonStorage(GUEST_CART_KEY, []));
  const [wishlistProductIds, setWishlistProductIds] = useState<string[]>(() =>
    readJsonStorage(GUEST_WISHLIST_KEY, [])
  );
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    readJsonStorage(RECENT_VIEWED_KEY, [])
  );

  const refreshConfig = useCallback(async () => {
    try {
      const data = await apiRequest<PublicStoreConfig>('/store/config');
      setConfig(data);
    } finally {
      setConfigLoading(false);
    }
  }, []);

  const refreshAuthAndData = useCallback(async () => {
    setAuthLoading(true);
    try {
      const authData = await apiRequest<{ user: CustomerUser | null; addresses: Address[] }>(
        '/auth/me'
      );
      setUser(authData.user);
      setAddresses(authData.addresses || []);

      if (authData.user) {
        // Merge any guest cart/wishlist items into database cleanly
        const guestCart = readJsonStorage<CartItem[]>(GUEST_CART_KEY, []);
        if (guestCart.length > 0) {
          await apiRequest<{ items: CartItem[] }>('/cart/sync', {
            method: 'POST',
            body: JSON.stringify({
              items: guestCart.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
            }),
          }).catch(() => null);
          localStorage.removeItem(GUEST_CART_KEY);
        }

        const guestWishlist = readJsonStorage<string[]>(GUEST_WISHLIST_KEY, []);
        if (guestWishlist.length > 0) {
          await apiRequest('/wishlist/sync', {
            method: 'POST',
            body: JSON.stringify({ productIds: guestWishlist }),
          }).catch(() => null);
          localStorage.removeItem(GUEST_WISHLIST_KEY);
        }

        const [cartRes, wishRes] = await Promise.all([
          apiRequest<{ items: CartItem[] }>('/cart'),
          apiRequest<Array<{ productId: string }>>('/wishlist'),
        ]);
        setCartItems(cartRes.items || []);
        setWishlistProductIds((wishRes || []).map((w) => w.productId));
      } else {
        setCartItems(readJsonStorage<CartItem[]>(GUEST_CART_KEY, []));
        setWishlistProductIds(readJsonStorage<string[]>(GUEST_WISHLIST_KEY, []));
      }
    } catch {
      setUser(null);
      setAddresses([]);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshConfig();
    refreshAuthAndData();
  }, [refreshConfig, refreshAuthAndData]);

  const logoutCustomer = useCallback(async () => {
    await apiRequest('/auth/logout', { method: 'POST' });
    setUser(null);
    setAddresses([]);
    setCartItems([]);
    setWishlistProductIds([]);
  }, []);

  const addToCart = useCallback(
    async (product: Product, variant: ProductVariant, quantity = 1) => {
      if (variant.stock <= 0) {
        throw new Error('This iPod configuration is currently out of stock.');
      }

      if (user) {
        const res = await apiRequest<{ items: CartItem[] }>('/cart/items', {
          method: 'POST',
          body: JSON.stringify({ variantId: variant.id, quantity }),
        });
        setCartItems(res.items);
        return;
      }

      setCartItems((prev) => {
        const existing = prev.find((i) => i.variantId === variant.id);
        const nextQty = Math.min((existing?.quantity ?? 0) + quantity, variant.stock);
        const nextItem: CartItem = {
          variantId: variant.id,
          productId: product.id,
          productName: product.name,
          slug: product.slug,
          categoryName: product.category.name,
          generation: product.generation,
          condition: variant.condition,
          storageCapacity: variant.storageCapacity,
          color: variant.color,
          batteryHealthPct: variant.batteryHealthPct,
          cosmeticCondition: variant.cosmeticCondition,
          unitPriceInr: variant.effectivePriceInr,
          originalPriceInr: variant.priceInr,
          quantity: nextQty,
          lineTotalInr: variant.effectivePriceInr * nextQty,
          availableStock: variant.stock,
          inStock: variant.stock > 0,
          imageUrl: product.primaryImage?.url ?? null,
        };
        const next = existing
          ? prev.map((i) => (i.variantId === variant.id ? nextItem : i))
          : [...prev, nextItem];
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
        return next;
      });
    },
    [user]
  );

  const updateCartQuantity = useCallback(
    async (variantId: string, quantity: number) => {
      if (quantity < 1) return;
      if (user) {
        const res = await apiRequest<{ items: CartItem[] }>(`/cart/items/${variantId}`, {
          method: 'PATCH',
          body: JSON.stringify({ quantity }),
        });
        setCartItems(res.items);
        return;
      }
      setCartItems((prev) => {
        const next = prev.map((i) =>
          i.variantId === variantId
            ? {
                ...i,
                quantity: Math.min(quantity, i.availableStock),
                lineTotalInr: i.unitPriceInr * Math.min(quantity, i.availableStock),
              }
            : i
        );
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
        return next;
      });
    },
    [user]
  );

  const removeFromCart = useCallback(
    async (variantId: string) => {
      if (user) {
        const res = await apiRequest<{ items: CartItem[] }>(`/cart/items/${variantId}`, {
          method: 'DELETE',
        });
        setCartItems(res.items);
        return;
      }
      setCartItems((prev) => {
        const next = prev.filter((i) => i.variantId !== variantId);
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
        return next;
      });
    },
    [user]
  );

  const clearCart = useCallback(async () => {
    if (user) {
      await apiRequest('/cart', { method: 'DELETE' });
    } else {
      localStorage.removeItem(GUEST_CART_KEY);
    }
    setCartItems([]);
  }, [user]);

  const toggleWishlist = useCallback(
    async (productId: string, variantId?: string) => {
      const exists = wishlistProductIds.includes(productId);
      if (user) {
        if (exists) {
          await apiRequest(`/wishlist/${productId}`, { method: 'DELETE' });
          setWishlistProductIds((prev) => prev.filter((id) => id !== productId));
          return false;
        }
        await apiRequest('/wishlist', {
          method: 'POST',
          body: JSON.stringify({ productId, variantId }),
        });
        setWishlistProductIds((prev) => [...prev, productId]);
        return true;
      }

      const next = exists
        ? wishlistProductIds.filter((id) => id !== productId)
        : [...wishlistProductIds, productId];
      localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
      setWishlistProductIds(next);
      return !exists;
    },
    [user, wishlistProductIds]
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlistProductIds.includes(productId),
    [wishlistProductIds]
  );

  const recordRecentlyViewed = useCallback((productId: string) => {
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
      localStorage.setItem(RECENT_VIEWED_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <StoreContext.Provider
      value={{
        config,
        configLoading,
        user,
        addresses,
        authLoading,
        cartItems,
        cartCount,
        wishlistProductIds,
        recentlyViewedIds,
        refreshConfig,
        refreshAuthAndData,
        logoutCustomer,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        toggleWishlist,
        isWishlisted,
        recordRecentlyViewed,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
