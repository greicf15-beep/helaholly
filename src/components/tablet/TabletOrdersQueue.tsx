import React, { useMemo, useState } from 'react';
import { RefreshCw, Clock, CheckCircle2, XCircle, Receipt } from 'lucide-react';

export interface TabletOrderRecord {
  id: string;
  createdAt: string;
  terminalId?: string | null;
  cashierUser?: string | null;
  staffUsername?: string | null;
  tableLabel?: string | null;
  staffName?: string | null;
  staffNotes?: string | null;
  store?: { storeCode?: string; storeName?: string; storeType?: string } | string;
  customer?: { docId?: string; name?: string };
  payment?: { method?: string; amountUsd?: number };
  items: Array<{
    codProd?: string;
    name: string;
    quantity: number;
    priceUsd?: number;
    subtotalUsd?: number;
    customizationText?: string;
  }>;
  financials?: { totalUsd?: number };
  total?: number;
  status: string;
  sistemaSync?: {
    saintOrderNumber?: string | null;
    invoiceNumber?: string | null;
    terminalId?: string | null;
    notes?: string;
  };
}

interface TabletOrdersQueueProps {
  orders: TabletOrderRecord[];
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
  storeName: string;
}

type StatusFilter = 'all' | 'pending' | 'en_caja' | 'facturado';

const PAYMENT_LABELS: Record<string, string> = {
  efectivo_usd: 'Efectivo USD',
  punto: 'Punto de Venta',
  pago_movil: 'Pago Móvil',
  zelle: 'Zelle',
};

function getStatusDisplay(status: string) {
  switch (status.toLowerCase()) {
    case 'pending':
      return { label: 'En espera', color: 'text-amber-700', Icon: Clock };
    case 'en_caja':
      return { label: 'En caja', color: 'text-sky-700', Icon: Receipt };
    case 'facturado':
      return { label: 'Facturado', color: 'text-emerald-700', Icon: CheckCircle2 };
    case 'cancelado':
      return { label: 'Cancelado', color: 'text-red-700', Icon: XCircle };
    default:
      return { label: status, color: 'text-holly-brown', Icon: Clock };
  }
}

export function TabletOrdersQueue({
  orders,
  isLoading,
  error,
  onRefresh,
  storeName,
}: TabletOrdersQueueProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');

  const counts = useMemo(() => {
    return {
      all: orders.length,
      pending: orders.filter((o) => o.status === 'pending').length,
      en_caja: orders.filter((o) => o.status === 'en_caja').length,
      facturado: orders.filter((o) => o.status === 'facturado').length,
    };
  }, [orders]);

  const visibleOrders = useMemo(() => {
    if (filter === 'all') return orders;
    return orders.filter((o) => o.status.toLowerCase() === filter);
  }, [orders, filter]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-semibold text-holly-orange mb-1">
            {storeName}
          </p>
          <h2 className="text-2xl font-display font-bold text-holly-brown tracking-tight">
            Pedidos enviados a caja
          </h2>
          <p className="text-sm text-holly-brown/65 mt-0.5">
            Solo aparecen los pedidos registrados desde las tablets de empleados.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-holly-brown/15 bg-white text-holly-brown text-xs font-bold hover:border-holly-orange hover:text-holly-orange whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* Interactive filter controls */}
      <div className="flex items-center gap-1.5 p-1 bg-holly-brown/5 rounded-2xl mb-6 overflow-x-auto">
        {(
          [
            ['all', `Todos (${counts.all})`],
            ['pending', `En espera (${counts.pending})`],
            ['en_caja', `En caja (${counts.en_caja})`],
            ['facturado', `Facturados (${counts.facturado})`],
          ] as Array<[StatusFilter, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all tabular-nums ${
              filter === key
                ? 'bg-white text-holly-brown shadow-sm'
                : 'text-holly-brown/65 hover:text-holly-brown'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-5 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {visibleOrders.length === 0 ? (
        <div className="rounded-3xl bg-white border border-holly-brown/10 py-14 px-6 text-center">
          <p className="text-base font-display font-bold text-holly-brown">
            {isLoading ? 'Cargando pedidos...' : 'No hay pedidos en esta vista'}
          </p>
          <p className="text-sm text-holly-brown/60 mt-1">
            Los pedidos que envíes desde la pestaña Tomar pedido aparecerán aquí en espera de pago.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleOrders.map((order) => {
            const totalUsd = Number(order.financials?.totalUsd ?? order.total ?? 0);
            const createdDate = new Date(order.createdAt);
            const timeLabel = Number.isNaN(createdDate.getTime())
              ? ''
              : createdDate.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
            const statusInfo = getStatusDisplay(order.status);
            const StatusIcon = statusInfo.Icon;
            const paymentLabel = PAYMENT_LABELS[order.payment?.method || ''] || order.payment?.method || 'Por definir';

            return (
              <article
                key={order.id}
                className="bg-white rounded-2xl border border-holly-brown/10 p-4 sm:p-5 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-holly-brown/65 tabular-nums">
                      <span className="font-mono font-bold text-holly-brown">{order.id}</span>
                      {timeLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{timeLabel}</span>
                        </>
                      )}
                      {order.tableLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-holly-brown">{order.tableLabel}</span>
                        </>
                      )}
                      {(order.terminalId || order.cashierUser) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-holly-brown tabular-nums">
                            {order.terminalId || 'CAJA02'} · Usuario {order.cashierUser || '-'}
                          </span>
                        </>
                      )}
                      {order.staffName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Atendió: {order.staffName}</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-display font-bold text-holly-brown mt-1 truncate">
                      {order.customer?.name || 'Consumidor Final'}
                      <span className="font-sans font-normal text-xs text-holly-brown/60 ml-2 tabular-nums">
                        {order.customer?.docId || 'V-00000000'}
                      </span>
                    </h3>
                  </div>

                  <div className="flex flex-col items-end shrink-0">
                    <span className="text-lg font-display font-bold text-holly-brown tabular-nums">
                      ${totalUsd.toFixed(2)}
                    </span>
                    <div className={`inline-flex items-center gap-1.5 text-xs font-bold mt-0.5 ${statusInfo.color}`}>
                      <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{statusInfo.label}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-holly-brown/8 space-y-1.5">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="flex items-start justify-between gap-4 text-sm">
                      <div className="min-w-0">
                        <span className="font-bold text-holly-brown tabular-nums mr-1.5">
                          {item.quantity}x
                        </span>
                        <span className="text-holly-brown">{item.name}</span>
                        {item.customizationText && (
                          <p className="text-xs text-holly-brown/60 mt-0.5 leading-snug">
                            {item.customizationText}
                          </p>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-holly-brown/75 tabular-nums shrink-0">
                        ${Number(item.subtotalUsd ?? 0).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2.5 border-t border-holly-brown/8 flex flex-wrap items-center justify-between gap-2 text-xs text-holly-brown/65">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>Pago previsto: <strong className="text-holly-brown">{paymentLabel}</strong></span>
                    {order.sistemaSync?.saintOrderNumber && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Saint: <strong className="font-mono text-holly-brown">{order.sistemaSync.saintOrderNumber}</strong></span>
                      </>
                    )}
                    {order.sistemaSync?.invoiceNumber && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Factura: <strong className="font-mono text-emerald-700">{order.sistemaSync.invoiceNumber}</strong></span>
                      </>
                    )}
                  </div>
                  {order.staffNotes && (
                    <span className="text-holly-brown/75 truncate max-w-full">
                      Nota: {order.staffNotes}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
