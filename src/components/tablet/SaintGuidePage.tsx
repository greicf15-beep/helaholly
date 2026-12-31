import React from 'react';
import { ArrowLeft, Download, FileJson, Printer } from 'lucide-react';

interface SaintGuidePageProps {
  onBack: () => void;
}

const STORES_TABLE = [
  ['00000', 'mcbo-72', 'Hollywood Sede 72 (5 de Julio)', 'soft', 'sede72'],
  ['00001', 'mcbo-cima', 'Hollywood CC Cima Gelato', 'gelateria', 'cimagelato'],
  ['00002', 'mcbo-cima-soft', 'Hollywood CC Cima Soft', 'soft', 'cimasoft'],
  ['00003', 'mcbo-farmavid', 'Hollywood Farmavid', 'gelateria', 'farmavid'],
  ['00004', 'mcbo-zonanorte', 'Hollywood Zona Norte', 'gelateria', 'zonanorte'],
  ['00005', 'mcbo-mallpaseo', 'Hollywood CC Mall Paseo', 'soft', 'mallpaseo'],
  ['00006', 'mcbo-sanfelipe', 'Hollywood San Felipe', 'soft', 'sanfelipe'],
  ['00007', 'cab-farmak', 'Hollywood Farmak', 'gelateria', 'farmak'],
  ['00008', 'cab-costamall', 'Hollywood CC Costa Mall', 'soft', 'costamall'],
  ['00009', 'val-naguanagua', 'Hollywood Naguanagua', 'soft', 'naguanagua'],
];

const SAMPLE_JSON = `{
  "success": true,
  "count": 1,
  "orders": [
    {
      "id": "TBL-2135-A4F2",
      "createdAt": "2026-12-28T01:35:10.120Z",
      "origin": "tablet",
      "terminalId": "CAJA02",
      "cashierUser": "1",
      "staffUsername": "cimasoft",
      "tableLabel": "Fila / Mesa 3",
      "staffName": "Maria Perez",
      "staffNotes": "Sin servilletas extra",
      "store": {
        "storeCode": "00002",
        "storeName": "Hollywood CC Cima Soft",
        "warehouseCode": "01B",
        "storeType": "soft"
      },
      "mode": "in-store",
      "vehicleType": null,
      "customer": {
        "docId": "V-18456789",
        "name": "Carlos Rodriguez",
        "phone": "",
        "address": "Consumo / Retiro en tienda",
        "location": null
      },
      "payment": {
        "method": "efectivo_usd",
        "amountUsd": 4.0,
        "amountBs": 200.0,
        "exchangeRate": 50.0
      },
      "items": [
        {
          "line": 1,
          "codProd": "010008",
          "id": "s8",
          "name": "Barquilla Tradicional",
          "quantity": 1,
          "priceUsd": 1.0,
          "subtotalUsd": 1.0,
          "isExempt": true,
          "customizationText": "Mantecado"
        },
        {
          "line": 2,
          "codProd": "010009",
          "id": "s9",
          "name": "Maxi Sundae",
          "quantity": 1,
          "priceUsd": 3.0,
          "subtotalUsd": 3.0,
          "isExempt": true,
          "customizationText": "Chocolate | Sirop Chocolate | Topping Oreo de Chocolate"
        }
      ],
      "financials": { "subtotalUsd": 4.0, "deliveryFeeUsd": 0, "taxUsd": 0, "totalUsd": 4.0, "totalBs": 200.0, "exchangeRate": 50.0 },
      "status": "pending",
      "sistemaSync": {
        "syncedAt": null,
        "saintOrderNumber": null,
        "invoiceNumber": null,
        "terminalId": "CAJA02",
        "cashierUser": "1"
      }
    }
  ]
}`;

export function SaintGuidePage({ onBack }: SaintGuidePageProps) {
  return (
    <div className="min-h-screen bg-holly-cream text-holly-brown px-4 py-6 sm:px-8 print:bg-white print:p-0">
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 print:hidden">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-white border border-holly-brown/15 text-sm font-bold text-holly-brown hover:border-holly-orange transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver a App Tablet
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-holly-orange text-white text-sm font-bold hover:bg-holly-brown transition-colors"
            >
              <Printer className="w-4 h-4" />
              Imprimir / Guardar PDF
            </button>
            <a
              href="/api/docs/saint-pdf?download=1"
              download="guia-conexion-saint-hollywood.pdf"
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-white border border-holly-brown/15 text-sm font-bold text-holly-brown hover:border-holly-orange transition-colors"
            >
              <Download className="w-4 h-4" />
              Descargar PDF v2
            </a>
            <a
              href="/api/docs/saint-json?download=1"
              download="ejemplo-pedido-saint-v2.json"
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-white border border-holly-brown/15 text-sm font-bold text-holly-brown hover:border-holly-orange transition-colors"
            >
              <FileJson className="w-4 h-4" />
              JSON v2
            </a>
          </div>
        </div>

        <article className="bg-white rounded-3xl border border-holly-brown/10 shadow-sm p-6 sm:p-10 space-y-7 print:shadow-none print:border-0 print:p-0">
          <header className="rounded-2xl bg-holly-cream border border-holly-orange/25 p-5">
            <p className="text-xs font-extrabold uppercase tracking-wide text-holly-orange">
              Heladería Hollywood — Guía de Integración Saint ERP v2.0
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-holly-brown mt-1">
              App Tablet (HollyPOS) → Saint Enterprise ERP
            </h1>
            <p className="text-xs sm:text-sm text-holly-brown/70 mt-1">
              Actualizado: Diciembre 2026 · Producción: https://pedidos.helaholly.com · App Tablet: /appcaja
            </p>
          </header>

          <section className="space-y-2.5">
            <h2 className="text-base font-extrabold text-holly-brown border-l-4 border-holly-orange pl-3">
              1. Qué se cambió (solo flujo App Tablet → Saint)
            </h2>
            <ul className="space-y-2 text-sm text-holly-brown/85 list-disc pl-5">
              <li>
                <strong>Separación total Web vs. App Tablet:</strong> La web pública (
                <code>https://pedidos.helaholly.com</code>) envía pedidos <strong>únicamente por WhatsApp</strong>.
                Solo los pedidos creados en la App Tablet privada (<code>/appcaja</code>) entran a Saint con{' '}
                <code>origin = "tablet"</code>.
              </li>
              <li>
                <strong>Usuario y contraseña por sede:</strong> Cada sucursal tiene sus propias credenciales
                (hash <code>scrypt</code> en servidor). Al iniciar sesión se fija automáticamente el{' '}
                <code>CodSucu</code> y se bloquea la tablet a esa sede.
              </li>
              <li>
                <strong>Estación CAJA02 y Usuarios 1 al 5:</strong> En el login el empleado elige su número de
                usuario (1..5). Cada pedido envía <code>terminalId: "CAJA02"</code>, <code>cashierUser</code> y{' '}
                <code>staffUsername</code>.
              </li>
              <li>
                <strong>Menú automático Soft / Gelato:</strong> Carga el catálogo de la sede sin productos exclusivos
                de delivery. Cualquier cambio en productos aplica tanto en web WhatsApp como en App Tablet.
              </li>
              <li>
                <strong>Cédula / RIF obligatoria (sin Consumidor Final):</strong> Se eliminó el botón Consumidor
                Final de la App Tablet; todo pedido exige prefijo (V-, E-, J-, G-) y número en{' '}
                <code>customer.docId</code>.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-extrabold text-holly-brown border-l-4 border-holly-orange pl-3">
              2. Enlaces y endpoints de la API
            </h2>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs sm:text-sm text-holly-brown">
              <strong>Autenticación obligatoria en /api/sistema/*:</strong> Enviar el header{' '}
              <code>x-api-key: &lt;SISTEMA_API_KEY&gt;</code> (o{' '}
              <code>Authorization: Bearer &lt;SISTEMA_API_KEY&gt;</code>). La clave se entrega por canal privado.
            </div>
            <pre className="rounded-xl bg-slate-900 text-slate-100 p-4 text-xs overflow-x-auto leading-relaxed">
{`App Web Pública (solo WhatsApp) : https://pedidos.helaholly.com
App Tablet Privada (HollyPOS)   : https://pedidos.helaholly.com/appcaja  (alias: /tablet)
Health Check (público)          : GET https://pedidos.helaholly.com/api/health
PDF Guía v2 (sin caché SW)      : https://pedidos.helaholly.com/api/docs/saint-pdf
JSON v2 (sin caché SW)          : https://pedidos.helaholly.com/api/docs/saint-json

1) Consultar pedidos pendientes (DEVUELVE SOLO origin = "tablet"):
   GET https://pedidos.helaholly.com/api/sistema/orders?status=pending
   Filtros opcionales: &store=00007  &limit=50  &status=all

2) Consultar un pedido puntual:
   GET https://pedidos.helaholly.com/api/sistema/orders/:id

3) Actualizar estado tras inyectar / facturar en Saint:
   PATCH https://pedidos.helaholly.com/api/sistema/orders/:id
   Body:
   {
     "status": "en_caja" | "facturado" | "cancelado",
     "saintOrderNumber": "0001425",
     "invoiceNumber": "00048912",
     "terminalId": "CAJA02",
     "notes": "Inyectado y facturado en caja fiscal"
   }`}
            </pre>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-extrabold text-holly-brown border-l-4 border-holly-orange pl-3">
              3. Ejemplo exacto JSON v2 (GET /api/sistema/orders?status=pending)
            </h2>
            <pre className="rounded-xl bg-slate-900 text-slate-100 p-4 text-[11px] overflow-x-auto leading-relaxed">
              {SAMPLE_JSON}
            </pre>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-extrabold text-holly-brown border-l-4 border-holly-orange pl-3">
              4. Catálogo de las 10 sedes (CodSucu)
            </h2>
            <div className="overflow-x-auto rounded-xl border border-holly-brown/15">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-holly-brown text-white">
                  <tr>
                    <th className="px-3 py-2 font-bold">CodSucu</th>
                    <th className="px-3 py-2 font-bold">storeId</th>
                    <th className="px-3 py-2 font-bold">Nombre</th>
                    <th className="px-3 py-2 font-bold">Menú</th>
                    <th className="px-3 py-2 font-bold">Usuario sug.</th>
                    <th className="px-3 py-2 font-bold">Estación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-holly-brown/10">
                  {STORES_TABLE.map(([code, id, name, type, user], idx) => (
                    <tr key={code} className={idx % 2 === 1 ? 'bg-holly-cream/60' : 'bg-white'}>
                      <td className="px-3 py-2 font-mono font-bold text-holly-orange">{code}</td>
                      <td className="px-3 py-2 font-mono text-xs">{id}</td>
                      <td className="px-3 py-2">{name}</td>
                      <td className="px-3 py-2">{type}</td>
                      <td className="px-3 py-2 font-mono font-bold">{user}</td>
                      <td className="px-3 py-2">CAJA02 · 1..5</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-holly-brown/65">
              Todas las sedes utilizan actualmente <code>warehouseCode = "01B"</code> y estación{' '}
              <code>CAJA02</code> con usuarios del 1 al 5.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-extrabold text-holly-brown border-l-4 border-holly-orange pl-3">
              5. Checklist rápido de pruebas
            </h2>
            <ol className="space-y-1.5 text-sm text-holly-brown/85 list-decimal pl-5">
              <li>Verificar <code>GET https://pedidos.helaholly.com/api/health</code> → <code>{"{ \"status\": \"ok\" }"}</code>.</li>
              <li>Iniciar sesión en <code>/appcaja</code> con la sede de prueba (ej. <code>farmak</code>) y elegir usuario 1..5.</li>
              <li>Enviar un pedido con Cédula / RIF obligatoria (ej. <code>V-18456789</code>) y confirmar ticket <code>TBL-XXXX</code>.</li>
              <li>Leer <code>GET /api/sistema/orders?status=pending</code> con header <code>x-api-key</code>.</li>
              <li>Inyectar en Saint bajo <code>CodSucu</code> y <code>CAJA02</code>, luego enviar <code>PATCH</code> con <code>status: "facturado"</code>.</li>
              <li>Crear credenciales del resto de sedes desde <code>/appcaja → Sedes</code> con la clave maestra.</li>
            </ol>
          </section>
        </article>
      </div>
    </div>
  );
}
