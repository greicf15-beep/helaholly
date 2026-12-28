import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Lock,
  ShoppingBag,
  CheckCircle2,
  X,
  IceCream,
  User,
} from 'lucide-react';
import { HOLLYWOOD_STORES, PRODUCTS } from '../../constants';
import { CartItem, Category, Product, StoreLocation } from '../../types';
import { formatItemsForSaint } from '../../utils/saintUtils';
import { ProductCustomizer } from '../ProductCustomizer';
import { PWAInstallButton } from '../PWAInstallButton';
import { OfflineIndicator } from '../OfflineIndicator';
import { AuthenticatedTabletSession, TabletPinGate } from './TabletPinGate';
import { TabletOrderRecord, TabletOrdersQueue } from './TabletOrdersQueue';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

type TabletView = 'order' | 'queue';
type DocPrefix = 'V-' | 'E-' | 'J-' | 'G-';
type PaymentMethod = 'efectivo_usd' | 'punto' | 'pago_movil' | 'zelle';

const STAFF_PREF_KEY = 'holly_tablet_staff_name';

interface TabletAppProps {
  onGoToPublic?: () => void;
}

const PAYMENT_OPTIONS: Array<{ id: PaymentMethod; label: string }> = [
  { id: 'efectivo_usd', label: 'Efectivo $' },
  { id: 'punto', label: 'Punto' },
  { id: 'pago_movil', label: 'Pago Móvil' },
  { id: 'zelle', label: 'Zelle' },
];

function getItemKey(item: CartItem): string {
  return JSON.stringify({ id: item.id, customization: item.customization || null });
}

function formatCustomizationSummary(item: CartItem): string {
  const parts: string[] = [];
  if (item.customization?.size) parts.push(item.customization.size);
  if (item.customization?.flavor) parts.push(item.customization.flavor);
  if (item.customization?.premiumTopping) parts.push(item.customization.premiumTopping);
  if (item.customization?.magicLayer) parts.push(item.customization.magicLayer);
  if (item.customization?.toppings && item.customization.toppings.length > 0) {
    parts.push(item.customization.toppings.join(', '));
  }
  if (item.customization?.extraToppings && item.customization.extraToppings.length > 0) {
    parts.push(
      item.customization.extraToppings
        .map((e) => `+ ${e.name}${e.flavor ? ` (${e.flavor})` : ''}`)
        .join(', ')
    );
  }
  return parts.join(' · ');
}

export function TabletApp({ onGoToPublic }: TabletAppProps) {
  const isOnline = useOnlineStatus();

  // Session token & authenticated store context held strictly in memory
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [session, setSession] = useState<AuthenticatedTabletSession | null>(null);

  const selectedStore: StoreLocation | null = useMemo(() => {
    if (!session) return null;
    const match = HOLLYWOOD_STORES.find(
      (s) => s.storeCode === session.storeCode || s.id === session.storeId
    );
    if (match) return match;
    return {
      id: session.storeId,
      storeCode: session.storeCode,
      warehouseCode: session.warehouseCode,
      name: session.storeName,
      address: '',
      city: '',
      type: session.storeType,
      phone: '',
    } as StoreLocation;
  }, [session]);

  const [staffName, setStaffName] = useState<string>(() => {
    try {
      return localStorage.getItem(STAFF_PREF_KEY) || '';
    } catch {
      return '';
    }
  });

  // Navigation & catalog filters
  const [view, setView] = useState<TabletView>('order');
  const [category, setCategory] = useState<Category>('soft');
  const [searchQuery, setSearchQuery] = useState('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [isMobileTicketOpen, setIsMobileTicketOpen] = useState(false);

  // Isolated ticket cart
  const [cart, setCart] = useState<CartItem[]>([]);

  // Customer / Saint fiscal fields
  const [isConsumidorFinal, setIsConsumidorFinal] = useState(true);
  const [docPrefix, setDocPrefix] = useState<DocPrefix>('V-');
  const [docNumber, setDocNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [tableLabel, setTableLabel] = useState('');
  const [staffNotes, setStaffNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo_usd');

  // Submit & confirmation feedback
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastSentOrder, setLastSentOrder] = useState<{ id: string; totalUsd: number; customerName: string } | null>(null);

  // Live queue state
  const [queueOrders, setQueueOrders] = useState<TabletOrderRecord[]>([]);
  const [isLoadingQueue, setIsLoadingQueue] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);

  // Ensure category matches authenticated store concept (Soft vs Gelato)
  useEffect(() => {
    if (!session) return;
    setCategory(session.storeType === 'gelateria' ? 'gelato' : 'soft');
  }, [session]);

  useEffect(() => {
    try {
      localStorage.setItem(STAFF_PREF_KEY, staffName);
    } catch {
      // Ignore storage errors
    }
  }, [staffName]);

  const handleLock = useCallback(async () => {
    const token = authToken;
    setAuthToken(null);
    setSession(null);
    setCart([]);
    setLastSentOrder(null);
    setSubmitError(null);
    setQueueOrders([]);
    if (token) {
      try {
        await fetch('/api/tablet/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Non-blocking logout call
      }
    }
  }, [authToken]);

  const fetchQueue = useCallback(async () => {
    if (!authToken || !selectedStore) return;
    setIsLoadingQueue(true);
    setQueueError(null);
    try {
      const params = new URLSearchParams({
        store: selectedStore.storeCode || selectedStore.name,
        limit: '50',
      });
      const res = await fetch(`/api/tablet/orders?${params.toString()}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setAuthToken(null);
        setSession(null);
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        setQueueError(data.error || 'No se pudo cargar la lista de pedidos.');
        return;
      }
      setQueueOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setQueueError('Sin conexión con el servidor para actualizar pedidos.');
    } finally {
      setIsLoadingQueue(false);
    }
  }, [authToken, selectedStore]);

  useEffect(() => {
    if (!authToken || !selectedStore) return;
    fetchQueue();
    const interval = window.setInterval(fetchQueue, 15000);
    return () => window.clearInterval(interval);
  }, [authToken, selectedStore, fetchQueue]);

  const pendingCount = useMemo(
    () => queueOrders.filter((o) => o.status === 'pending' || o.status === 'en_caja').length,
    [queueOrders]
  );

  const visibleProducts = useMemo(() => {
    if (!selectedStore) return [];
    let list = PRODUCTS.filter((p) => !p.onlyDelivery && p.category === category);

    if (category === 'gelato' && selectedStore.type === 'soft') {
      list = list.filter((p) => p.isPackaged);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }
    return list;
  }, [selectedStore, category, searchQuery]);

  const addItemToCart = (item: Product | CartItem) => {
    setLastSentOrder(null);
    setSubmitError(null);
    const candidate: CartItem = 'quantity' in item ? item : { ...item, quantity: 1 };
    const key = getItemKey(candidate);

    setCart((prev) => {
      const idx = prev.findIndex((i) => getItemKey(i) === key);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + candidate.quantity };
        return updated;
      }
      return [...prev, candidate];
    });
  };

  const updateItemQty = (itemKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          getItemKey(item) === itemKey
            ? { ...item, quantity: Math.max(0, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeItem = (itemKey: string) => {
    setCart((prev) => prev.filter((item) => getItemKey(item) !== itemKey));
  };

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const cartTotal = useMemo(
    () => Number(cart.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)),
    [cart]
  );

  const handleSubmitOrder = async () => {
    if (!authToken || !selectedStore) return;
    if (cart.length === 0) {
      setSubmitError('Agrega al menos un producto al pedido.');
      return;
    }
    if (!isOnline) {
      setSubmitError('No hay conexión a internet. Reconecta la tablet antes de enviar.');
      return;
    }

    const cleanDocNum = docNumber.replace(/[^\d]/g, '');
    if (!isConsumidorFinal && cleanDocNum.length < 5) {
      setSubmitError('Ingresa un número de Cédula/RIF válido o marca Consumidor Final.');
      return;
    }

    setIsSubmittingOrder(true);
    setSubmitError(null);

    const docId = isConsumidorFinal ? 'V-00000000' : `${docPrefix}${cleanDocNum}`;
    const saintItems = formatItemsForSaint(cart, 0);

    try {
      const res = await fetch('/api/tablet/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          store: {
            storeCode: selectedStore.storeCode || '00000',
            storeName: selectedStore.name,
            warehouseCode: selectedStore.warehouseCode || '01B',
          },
          customer: {
            docId,
            name: customerName.trim() || 'Consumidor Final',
          },
          payment: {
            method: paymentMethod,
          },
          items: saintItems,
          tableLabel: tableLabel.trim() || null,
          staffName: staffName.trim() || null,
          staffNotes: staffNotes.trim() || null,
        }),
      });

      if (res.status === 401) {
        setAuthToken(null);
        setSession(null);
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        setSubmitError(data.error || 'No se pudo enviar el pedido a caja.');
        return;
      }

      const saved = data.order;
      setLastSentOrder({
        id: saved.id,
        totalUsd: Number(saved.financials?.totalUsd ?? saved.total ?? cartTotal),
        customerName: saved.customer?.name || 'Consumidor Final',
      });

      // Reset ticket cleanly for next customer in line
      setCart([]);
      setIsConsumidorFinal(true);
      setDocNumber('');
      setCustomerName('');
      setTableLabel('');
      setStaffNotes('');
      setPaymentMethod('efectivo_usd');
      setIsMobileTicketOpen(false);
      fetchQueue();
    } catch {
      setSubmitError('Error de red al enviar el pedido a caja. Intenta de nuevo.');
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  if (!authToken || !session || !selectedStore) {
    return (
      <>
        <TabletPinGate
          onAuthenticated={(token, authedSession) => {
            setAuthToken(token);
            setSession(authedSession);
            setCategory(authedSession.storeType === 'gelateria' ? 'gelato' : 'soft');
            setCart([]);
            setLastSentOrder(null);
            setSubmitError(null);
          }}
          onGoToPublic={onGoToPublic}
        />
        <OfflineIndicator />
      </>
    );
  }

  const ticketContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-holly-brown/10 flex items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-lg font-display font-bold text-holly-brown">
            Pedido actual
          </h2>
          <p className="text-xs text-holly-brown/60 tabular-nums">
            {cartCount} {cartCount === 1 ? 'producto' : 'productos'} · En espera de pago
          </p>
        </div>
        <div className="flex items-center gap-2">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="min-h-[40px] px-3 rounded-xl text-xs font-bold text-holly-brown/60 hover:text-red-600 transition-colors whitespace-nowrap shrink-0"
            >
              Vaciar
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsMobileTicketOpen(false)}
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-holly-brown hover:bg-holly-cream"
            aria-label="Cerrar pedido"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Items + customer fields scrollable body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {lastSentOrder && cart.length === 0 && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-900">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-bold">Pedido enviado a caja</p>
                <p className="text-xs text-emerald-800 mt-0.5 tabular-nums">
                  Ticket <strong className="font-mono">{lastSentOrder.id}</strong> · {lastSentOrder.customerName} · ${lastSentOrder.totalUsd.toFixed(2)}
                </p>
                <button
                  type="button"
                  onClick={() => setView('queue')}
                  className="mt-2.5 text-xs font-bold text-emerald-700 underline underline-offset-2"
                >
                  Ver en pedidos en espera
                </button>
              </div>
            </div>
          </div>
        )}

        {cart.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold text-holly-brown/75">
              Toca un producto para agregarlo
            </p>
            <p className="text-xs text-holly-brown/50 mt-1">
              El total se envía en espera a la caja de Saint.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-holly-brown/10">
            {cart.map((item) => {
              const key = getItemKey(item);
              const summary = formatCustomizationSummary(item);
              return (
                <li key={key} className="py-3 first:pt-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-holly-brown leading-snug">
                        {item.name}
                      </p>
                      {summary && (
                        <p className="text-xs text-holly-brown/60 mt-0.5 leading-snug">
                          {summary}
                        </p>
                      )}
                      <p className="text-xs font-semibold text-holly-orange mt-1 tabular-nums">
                        ${(item.price * item.quantity).toFixed(2)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(key)}
                      aria-label={`Quitar ${item.name}`}
                      className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-holly-brown/40 hover:text-red-600 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 mt-2.5">
                    <button
                      type="button"
                      onClick={() => updateItemQty(key, -1)}
                      aria-label="Disminuir cantidad"
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-holly-cream border border-holly-brown/10 flex items-center justify-center text-holly-brown hover:bg-holly-orange/15 active:scale-95 transition-all"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center text-sm font-bold text-holly-brown tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateItemQty(key, 1)}
                      aria-label="Aumentar cantidad"
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-holly-cream border border-holly-brown/10 flex items-center justify-center text-holly-brown hover:bg-holly-orange/15 active:scale-95 transition-all"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Customer / Fiscal details for Saint */}
        <div className="pt-4 border-t border-holly-brown/10 space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-holly-brown mb-2">
              Datos fiscales (Saint)
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-holly-cream rounded-xl">
              <button
                type="button"
                onClick={() => setIsConsumidorFinal(true)}
                className={`min-h-[40px] rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                  isConsumidorFinal
                    ? 'bg-white text-holly-brown shadow-sm'
                    : 'text-holly-brown/65 hover:text-holly-brown'
                }`}
              >
                Consumidor Final
              </button>
              <button
                type="button"
                onClick={() => setIsConsumidorFinal(false)}
                className={`min-h-[40px] rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                  !isConsumidorFinal
                    ? 'bg-white text-holly-brown shadow-sm'
                    : 'text-holly-brown/65 hover:text-holly-brown'
                }`}
              >
                Cédula / RIF
              </button>
            </div>
          </div>

          {!isConsumidorFinal && (
            <div className="flex gap-2">
              <select
                value={docPrefix}
                onChange={(e) => setDocPrefix(e.target.value as DocPrefix)}
                aria-label="Tipo de documento"
                className="min-h-[44px] px-2.5 rounded-xl border border-holly-brown/15 bg-white text-sm font-bold text-holly-brown focus:outline-none focus:border-holly-orange"
              >
                <option value="V-">V-</option>
                <option value="E-">E-</option>
                <option value="J-">J-</option>
                <option value="G-">G-</option>
              </select>
              <input
                type="text"
                inputMode="numeric"
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value.replace(/[^\d]/g, '').slice(0, 12))}
                placeholder="Número (ej. 18456789)"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown placeholder:text-holly-brown/40 focus:outline-none focus:border-holly-orange tabular-nums"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Nombre del cliente (opcional)"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown placeholder:text-holly-brown/40 focus:outline-none focus:border-holly-orange"
            />
            <input
              type="text"
              value={tableLabel}
              onChange={(e) => setTableLabel(e.target.value)}
              placeholder="Mesa / Turno (ej. Mesa 3 o Fila)"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown placeholder:text-holly-brown/40 focus:outline-none focus:border-holly-orange"
            />
            <input
              type="text"
              value={staffNotes}
              onChange={(e) => setStaffNotes(e.target.value)}
              placeholder="Nota para caja (opcional)"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown placeholder:text-holly-brown/40 focus:outline-none focus:border-holly-orange"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-holly-brown mb-2">
              Pago previsto en caja
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaymentMethod(opt.id)}
                  className={`min-h-[44px] rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                    paymentMethod === opt.id
                      ? 'border-holly-brown bg-holly-brown text-white'
                      : 'border-holly-brown/15 bg-white text-holly-brown hover:border-holly-orange'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Pinned submit footer */}
      <div className="px-5 py-4 border-t border-holly-brown/10 bg-white shrink-0 space-y-3">
        {submitError && (
          <p role="alert" className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
            {submitError}
          </p>
        )}

        <div className="flex items-baseline justify-between">
          <span className="text-sm font-semibold text-holly-brown/75">Total estimado</span>
          <span className="text-2xl font-display font-bold text-holly-brown tabular-nums">
            ${cartTotal.toFixed(2)}
          </span>
        </div>

        <button
          type="button"
          onClick={handleSubmitOrder}
          disabled={cart.length === 0 || isSubmittingOrder}
          className="w-full min-h-[52px] rounded-2xl bg-holly-orange text-white text-sm font-bold hover:bg-holly-brown active:scale-[0.98] transition-all disabled:opacity-45 disabled:hover:bg-holly-orange"
        >
          {isSubmittingOrder ? 'Enviando a caja...' : 'Enviar pedido a caja'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-holly-cream flex flex-col">
      {/* 3-Zone Single-Row Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-holly-brown/10 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        <span className="font-display font-bold text-lg text-holly-brown whitespace-nowrap shrink-0">
          HollyPOS
        </span>

        <nav className="flex items-center gap-4 sm:gap-6 text-sm font-semibold overflow-x-auto">
          <button
            type="button"
            onClick={() => setView('order')}
            className={`min-h-[44px] whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              view === 'order'
                ? 'border-holly-orange text-holly-brown'
                : 'border-transparent text-holly-brown/60 hover:text-holly-brown'
            }`}
          >
            Tomar pedido
          </button>
          <button
            type="button"
            onClick={() => {
              setView('queue');
              fetchQueue();
            }}
            className={`min-h-[44px] whitespace-nowrap shrink-0 border-b-2 transition-colors tabular-nums ${
              view === 'queue'
                ? 'border-holly-orange text-holly-brown'
                : 'border-transparent text-holly-brown/60 hover:text-holly-brown'
            }`}
          >
            En espera ({pendingCount})
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:block">
            <PWAInstallButton label="Instalar" />
          </div>
          <button
            type="button"
            onClick={handleLock}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-holly-brown text-white text-xs font-bold whitespace-nowrap shrink-0 hover:bg-holly-orange transition-colors"
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Bloquear</span>
          </button>
        </div>
      </header>

      {view === 'queue' ? (
        <main className="flex-1 pb-10">
          <TabletOrdersQueue
            orders={queueOrders}
            isLoading={isLoadingQueue}
            error={queueError}
            onRefresh={fetchQueue}
            storeName={selectedStore.name}
          />
        </main>
      ) : (
        <div className="flex-1 flex min-h-0">
          {/* Main Catalog Pane */}
          <main className="flex-1 min-w-0 px-4 sm:px-6 py-5 pb-28 lg:pb-8">
            {/* Workspace Toolbar: Store session context + Employee name */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5 pb-4 border-b border-holly-brown/10">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-holly-brown/70">
                <strong className="text-sm font-display text-holly-brown">
                  {selectedStore.name}
                </strong>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Sede {session.storeCode}</span>
                <span aria-hidden="true">·</span>
                <span className="font-bold text-holly-orange tabular-nums">
                  {session.terminalId} · Usuario {session.cashierUser}
                </span>
                <span aria-hidden="true">·</span>
                <span>{session.username}</span>
              </div>

              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-holly-brown/50 shrink-0" />
                <input
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Tu nombre (empleado)"
                  className="min-h-[40px] w-full md:w-52 px-3 rounded-xl border border-holly-brown/15 bg-white text-xs font-medium text-holly-brown placeholder:text-holly-brown/45 focus:outline-none focus:border-holly-orange"
                />
              </div>
            </div>

            {/* Category toggle + Search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-1.5 p-1 bg-holly-brown/5 rounded-2xl shrink-0">
                <button
                  type="button"
                  disabled={selectedStore.type === 'gelateria'}
                  onClick={() => setCategory('soft')}
                  className={`min-h-[44px] px-5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                    category === 'soft'
                      ? 'bg-white text-holly-brown shadow-sm'
                      : 'text-holly-brown/65 hover:text-holly-brown'
                  } ${selectedStore.type === 'gelateria' ? 'opacity-35 cursor-not-allowed' : ''}`}
                >
                  Soft Serve
                </button>
                <button
                  type="button"
                  onClick={() => setCategory('gelato')}
                  className={`min-h-[44px] px-5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                    category === 'gelato'
                      ? 'bg-white text-holly-brown shadow-sm'
                      : 'text-holly-brown/65 hover:text-holly-brown'
                  }`}
                >
                  Gelato
                </button>
              </div>

              <div className="relative flex-1 sm:max-w-xs">
                <Search className="w-4 h-4 text-holly-brown/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar producto..."
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown placeholder:text-holly-brown/45 focus:outline-none focus:border-holly-orange"
                />
              </div>
            </div>

            {lastSentOrder && cart.length === 0 && (
              <div className="lg:hidden mb-4 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between gap-3">
                <div className="text-xs text-emerald-900 min-w-0">
                  <strong className="font-mono">{lastSentOrder.id}</strong> enviado a caja · ${lastSentOrder.totalUsd.toFixed(2)}
                </div>
                <button
                  type="button"
                  onClick={() => setView('queue')}
                  className="text-xs font-bold text-emerald-700 underline whitespace-nowrap shrink-0"
                >
                  Ver cola
                </button>
              </div>
            )}

            {/* Fast Touch Product Grid */}
            {visibleProducts.length === 0 ? (
              <div className="rounded-3xl bg-white border border-holly-brown/10 py-14 text-center">
                <p className="text-sm font-bold text-holly-brown">No se encontraron productos</p>
                <p className="text-xs text-holly-brown/60 mt-1">
                  Prueba con otra búsqueda o categoría.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
                {visibleProducts.map((product) => {
                  const isBroken = Boolean(brokenImages[product.id]);
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => {
                        if (product.isCustomizable) {
                          setCustomizingProduct(product);
                        } else {
                          addItemToCart(product);
                        }
                      }}
                      className="text-left bg-white rounded-2xl border border-holly-brown/10 hover:border-holly-orange active:scale-[0.98] transition-all overflow-hidden flex flex-col"
                    >
                      <div className="relative aspect-[4/3] w-full bg-holly-cream overflow-hidden">
                        {isBroken ? (
                          <div className="w-full h-full flex flex-col items-center justify-center p-3 text-holly-brown/45 bg-gradient-to-br from-holly-cream to-holly-orange/10">
                            <IceCream className="w-7 h-7 mb-1" />
                            <span className="text-[11px] font-semibold text-center line-clamp-2">
                              {product.name}
                            </span>
                          </div>
                        ) : (
                          <img
                            src={product.image}
                            alt={product.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [product.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="p-3.5 flex flex-col flex-1 justify-between gap-1.5 w-full">
                        <div>
                          <h3 className="text-sm font-display font-bold text-holly-brown leading-snug line-clamp-2">
                            {product.name}
                          </h3>
                          <p className="text-[11px] text-holly-brown/55 mt-0.5 line-clamp-1">
                            {product.isCustomizable ? 'Personalizable' : 'Agregar directo'}
                          </p>
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-sm font-bold text-holly-orange tabular-nums">
                            {product.price > 0 ? `$${product.price.toFixed(2)}` : 'Ver opciones'}
                          </span>
                          <span className="w-8 h-8 rounded-xl bg-holly-cream text-holly-brown flex items-center justify-center">
                            <Plus className="w-4 h-4" />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </main>

          {/* Desktop / Landscape Tablet Pinned Ticket Pane */}
          <aside className="hidden lg:flex flex-col w-[360px] xl:w-[400px] shrink-0 bg-white border-l border-holly-brown/10 sticky top-16 h-[calc(100vh-4rem)]">
            {ticketContent}
          </aside>
        </div>
      )}

      {/* Mobile / Portrait Tablet Bottom Ticket Bar */}
      {view === 'order' && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 p-3 bg-white/95 backdrop-blur-md border-t border-holly-brown/10">
          <button
            type="button"
            onClick={() => setIsMobileTicketOpen(true)}
            className="w-full min-h-[52px] px-5 rounded-2xl bg-holly-brown text-white flex items-center justify-between gap-4 active:scale-[0.98] transition-transform"
          >
            <span className="inline-flex items-center gap-2 text-sm font-bold whitespace-nowrap">
              <ShoppingBag className="w-4 h-4" />
              <span>Ver pedido ({cartCount})</span>
            </span>
            <span className="text-base font-display font-bold tabular-nums">
              ${cartTotal.toFixed(2)}
            </span>
          </button>
        </div>
      )}

      {/* Mobile / Portrait Tablet Bottom Sheet Ticket */}
      {isMobileTicketOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 flex items-end">
          <div className="w-full max-h-[90vh] h-[85vh] bg-white rounded-t-3xl overflow-hidden flex flex-col">
            {ticketContent}
          </div>
        </div>
      )}

      {/* Reuse existing ProductCustomizer so sizes/flavors/toppings match the catalog */}
      {customizingProduct && (
        <ProductCustomizer
          product={customizingProduct}
          isOpen={!!customizingProduct}
          onClose={() => setCustomizingProduct(null)}
          onConfirm={(customizedItem) => {
            addItemToCart(customizedItem);
            setCustomizingProduct(null);
          }}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
