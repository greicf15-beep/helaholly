const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, 'public');
const distDir = path.join(__dirname, 'dist');

if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });

const outputPaths = [path.join(publicDir, 'guia-conexion-saint-hollywood.pdf')];
if (fs.existsSync(distDir)) {
  outputPaths.push(path.join(distDir, 'guia-conexion-saint-hollywood.pdf'));
}

function generateGuide(outputPath) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 32, bottom: 32, left: 42, right: 42 },
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: 'Guia Actualizada de Integracion App Tablet (HollyPOS) y Saint ERP v2.0',
        Author: 'Heladeria Hollywood C.A.',
        Subject: 'Resumen de cambios, endpoints REST, JSON v2 y checklist de pruebas',
      },
    });

    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);

    const PRIMARY = '#9A3412';
    const SECONDARY = '#431407';
    const TEXT = '#1E293B';
    const MUTED = '#64748B';
    const BG_SOFT = '#FFF7ED';
    const BORDER_SOFT = '#FED7AA';
    const BG_CODE = '#F8FAFC';
    const BORDER_CODE = '#CBD5E1';
    const ROW_ALT = '#FFFBEB';

    function drawHeader(title, subtitle) {
      doc.rect(42, 28, 511, 52).fill(BG_SOFT);
      doc.rect(42, 28, 511, 52).stroke(BORDER_SOFT);

      doc.fillColor(PRIMARY).fontSize(12).font('Helvetica-Bold')
        .text('HELADERIA HOLLYWOOD — GUIA DE INTEGRACION SAINT ERP v2.0', 54, 37, { lineBreak: false });

      doc.fillColor(SECONDARY).fontSize(9.2).font('Helvetica-Bold')
        .text(title, 54, 52, { lineBreak: false });

      doc.fillColor(MUTED).fontSize(7.6).font('Helvetica')
        .text(subtitle, 54, 65, { lineBreak: false });

      doc.y = 92;
    }

    function drawSectionTitle(title) {
      doc.moveDown(0.35);
      const y = doc.y;
      doc.rect(42, y, 4, 13).fill(PRIMARY);
      doc.fillColor(SECONDARY).fontSize(9.8).font('Helvetica-Bold')
        .text(title, 52, y + 1.5);
      doc.y = y + 18;
    }

    function drawBullet(lead, body) {
      const y = doc.y;
      doc.font('Helvetica-Bold').fillColor(PRIMARY).fontSize(7.9)
        .text('• ' + lead + ' ', 46, y, { continued: true, width: 505, lineGap: 1.2 });
      doc.font('Helvetica').fillColor(TEXT)
        .text(body, { width: 505, lineGap: 1.2 });
      doc.y += 3;
    }

    function drawCodeBlock(code, fontSize = 6.9) {
      const y = doc.y;
      doc.font('Courier').fontSize(fontSize);
      const textH = doc.heightOfString(code, { width: 495, lineGap: 0.7 });
      const height = Math.max(24, textH + 12);

      doc.rect(42, y, 511, height).fill(BG_CODE);
      doc.rect(42, y, 511, height).stroke(BORDER_CODE);

      doc.fillColor(TEXT).fontSize(fontSize).font('Courier')
        .text(code, 50, y + 6, { width: 495, lineGap: 0.7 });

      doc.y = y + height + 6;
    }

    function drawInfoBox(title, body) {
      const y = doc.y;
      doc.font('Helvetica').fontSize(7.8);
      const textH = doc.heightOfString(body, { width: 488, lineGap: 1.4 });
      const boxH = textH + 26;

      doc.rect(42, y, 511, boxH).fill(BG_SOFT);
      doc.rect(42, y, 511, boxH).stroke(BORDER_SOFT);

      doc.fillColor(PRIMARY).fontSize(8.2).font('Helvetica-Bold')
        .text(title, 52, y + 7, { width: 488 });
      doc.fillColor(TEXT).fontSize(7.8).font('Helvetica')
        .text(body, 52, y + 19, { width: 488, lineGap: 1.4 });

      doc.y = y + boxH + 7;
    }

    // ================= PAGINA 1 =================
    drawHeader(
      'RESUMEN DE CAMBIOS, ARQUITECTURA EN PRODUCCION Y ENDPOINTS API',
      'Actualizado: Diciembre 2026  |  Produccion: https://pedidos.helaholly.com  |  App Tablet: /appcaja'
    );

    drawSectionTitle('1. Que se cambio (listo en produccion)');
    drawBullet(
      'Separacion total Web vs. App Tablet:',
      'La web publica (https://pedidos.helaholly.com) ahora envia pedidos UNICAMENTE por WhatsApp. Solo los pedidos creados desde la App Tablet privada de empleados entran al endpoint de Saint (origin = "tablet").'
    );
    drawBullet(
      'Acceso privado por engranaje o enlace directo:',
      'Se agrego un icono discreto de engranaje en el pie de pagina de la web y los enlaces directos /appcaja y /tablet para abrir HollyPOS.'
    );
    drawBullet(
      'Usuario y contrasena por sede:',
      'Se reemplazo el PIN unico por credenciales independientes por sucursal (almacenadas con hash scrypt en servidor). Al iniciar sesion, el sistema fija automaticamente el CodSucu y bloquea la tablet a esa unica sede.'
    );
    drawBullet(
      'Estacion CAJA02 y Usuarios 1 al 5:',
      'En el login, el empleado selecciona su numero de usuario (1, 2, 3, 4 o 5) bajo la estacion CAJA02. Cada pedido incluye terminalId = "CAJA02", cashierUser ("1".."5") y staffUsername.'
    );
    drawBullet(
      'Menu automatico Soft / Gelato:',
      'Al autenticarse, la tablet muestra inmediatamente el catalogo correspondiente a su sede (Soft Serve o Gelato), excluyendo productos marcados solo para delivery.'
    );
    drawBullet(
      'Cedula / RIF obligatoria (sin Consumidor Final):',
      'Se elimino la opcion "Consumidor Final" de la App Tablet. Todo pedido exige tipo (V-, E-, J-, G-) y numero de documento antes de enviarse a caja, llegando siempre en customer.docId.'
    );
    drawBullet(
      'Servidor Node.js / Express activo en Hostinger:',
      'La aplicacion ya corre como App web de Node.js (Express, Node 22.x, dist/server.cjs) con la PWA habilitada solo en produccion.'
    );

    drawSectionTitle('2. Enlaces principales para pruebas');
    drawCodeBlock(
      'App Web Publica (solo WhatsApp) : https://pedidos.helaholly.com\n' +
      'App Tablet Privada (HollyPOS)   : https://pedidos.helaholly.com/appcaja  (alias: /tablet)\n' +
      'Estado del servidor (sin clave) : GET https://pedidos.helaholly.com/api/health\n' +
      'Archivo JSON v2 de referencia   : https://pedidos.helaholly.com/ejemplo-pedido-saint-v2.json\n' +
      'Esta guia en PDF                : https://pedidos.helaholly.com/guia-conexion-saint-hollywood.pdf',
      7.4
    );

    drawSectionTitle('3. Endpoints de la API para el orquestador Saint');
    drawInfoBox(
      'Autenticacion obligatoria en /api/sistema/*',
      'Enviar siempre el header HTTP:  x-api-key: <SISTEMA_API_KEY>   (o Authorization: Bearer <SISTEMA_API_KEY>).\n' +
      'La clave acordada se entrega por separado por canal privado (variable SISTEMA_API_KEY en el servidor).'
    );

    drawCodeBlock(
      '1) Health Check (publico)\n' +
      '   GET https://pedidos.helaholly.com/api/health\n' +
      '   Respuesta: { "status": "ok" }\n\n' +
      '2) Consultar pedidos en espera (DEVUELVE SOLO origin = "tablet" por defecto)\n' +
      '   GET https://pedidos.helaholly.com/api/sistema/orders?status=pending\n' +
      '   Filtros opcionales: &store=00007 (por CodSucu o nombre)  &limit=50  &status=all\n\n' +
      '3) Consultar un pedido puntual por ID\n' +
      '   GET https://pedidos.helaholly.com/api/sistema/orders/:id\n\n' +
      '4) Actualizar estado despues de inyectar / facturar en Saint\n' +
      '   PATCH https://pedidos.helaholly.com/api/sistema/orders/:id\n' +
      '   Body JSON (enviar al menos un campo):\n' +
      '   {\n' +
      '     "status": "en_caja" | "facturado" | "cancelado",\n' +
      '     "saintOrderNumber": "0001425",\n' +
      '     "invoiceNumber": "00048912",\n' +
      '     "terminalId": "CAJA02",\n' +
      '     "notes": "Inyectado y facturado en caja fiscal"\n' +
      '   }',
      7.1
    );

    drawSectionTitle('4. Seguridad garantizada en el backend');
    drawBullet('Bloqueo contra suplantacion:', 'store.storeCode, store.storeType, terminalId ("CAJA02"), cashierUser ("1".."5") y staffUsername son asignados por el servidor desde la sesion autenticada; el cliente no puede falsificar otra sede ni otro usuario.');
    drawBullet('Aislamiento de pedidos:', 'POST /api/orders y POST /api/sistema/orders requieren sesion de tablet o x-api-key. Ningun visitante externo puede inyectar pedidos a Saint.');
    drawBullet('Catalogo sincronizado:', 'Cualquier cambio de nombre, precio, sabor, topping o imagen en Soft o Gelato aplica automaticamente tanto en la web WhatsApp como en la App Tablet.');

    // ================= PAGINA 2 =================
    doc.addPage();
    drawHeader(
      'ESTRUCTURA EXACTA DEL JSON v2 (GET /api/sistema/orders)',
      'Campos devueltos por el servidor para mapear a Saint Enterprise ERP (SAFACT / SAITEMFAC / CodSucu)'
    );

    drawSectionTitle('5. Ejemplo completo de respuesta GET /api/sistema/orders?status=pending');
    drawCodeBlock(
      '{\n' +
      '  "success": true,\n' +
      '  "count": 1,\n' +
      '  "orders": [\n' +
      '    {\n' +
      '      "id": "TBL-2135-A4F2",\n' +
      '      "createdAt": "2026-12-28T01:35:10.120Z",\n' +
      '      "origin": "tablet",\n' +
      '      "terminalId": "CAJA02",\n' +
      '      "cashierUser": "1",\n' +
      '      "staffUsername": "cimasoft",\n' +
      '      "tableLabel": "Fila / Mesa 3",\n' +
      '      "staffName": "Maria Perez",\n' +
      '      "staffNotes": "Sin servilletas extra",\n' +
      '      "store": {\n' +
      '        "storeCode": "00002",\n' +
      '        "storeName": "Hollywood CC Cima Soft",\n' +
      '        "warehouseCode": "01B",\n' +
      '        "storeType": "soft"\n' +
      '      },\n' +
      '      "mode": "in-store",\n' +
      '      "vehicleType": null,\n' +
      '      "customer": {\n' +
      '        "docId": "V-18456789",\n' +
      '        "name": "Carlos Rodriguez",\n' +
      '        "phone": "",\n' +
      '        "address": "Consumo / Retiro en tienda",\n' +
      '        "location": null\n' +
      '      },\n' +
      '      "payment": {\n' +
      '        "method": "efectivo_usd",\n' +
      '        "amountUsd": 4.0,\n' +
      '        "amountBs": 200.0,\n' +
      '        "exchangeRate": 50.0,\n' +
      '        "notes": "Pedido tomado en tienda (Tablet Empleados) — En espera de pago en caja | CAJA02 | ..."\n' +
      '      },\n' +
      '      "items": [\n' +
      '        {\n' +
      '          "line": 1,\n' +
      '          "codProd": "010008",\n' +
      '          "id": "s8",\n' +
      '          "name": "Barquilla Tradicional",\n' +
      '          "quantity": 1,\n' +
      '          "priceUsd": 1.0,\n' +
      '          "subtotalUsd": 1.0,\n' +
      '          "isExempt": true,\n' +
      '          "customizationText": "Mantecado",\n' +
      '          "customization": { "flavor": "Mantecado" }\n' +
      '        },\n' +
      '        {\n' +
      '          "line": 2,\n' +
      '          "codProd": "010009",\n' +
      '          "id": "s9",\n' +
      '          "name": "Maxi Sundae",\n' +
      '          "quantity": 1,\n' +
      '          "priceUsd": 3.0,\n' +
      '          "subtotalUsd": 3.0,\n' +
      '          "isExempt": true,\n' +
      '          "customizationText": "Chocolate | Sirop Chocolate | Topping Oreo de Chocolate",\n' +
      '          "customization": { "flavor": "Chocolate", "toppings": ["Sirop Chocolate", "Topping Oreo de Chocolate"] }\n' +
      '        }\n' +
      '      ],\n' +
      '      "financials": { "subtotalUsd": 4.0, "deliveryFeeUsd": 0, "taxUsd": 0, "totalUsd": 4.0, "totalBs": 200.0, "exchangeRate": 50.0 },\n' +
      '      "subtotal": 4.0,\n' +
      '      "deliveryFee": 0,\n' +
      '      "total": 4.0,\n' +
      '      "status": "pending",\n' +
      '      "sistemaSync": {\n' +
      '        "syncedAt": null,\n' +
      '        "saintOrderNumber": null,\n' +
      '        "invoiceNumber": null,\n' +
      '        "terminalId": "CAJA02",\n' +
      '        "cashierUser": "1",\n' +
      '        "notes": "Pedido tomado en tienda (Tablet Empleados) — En espera de pago en caja | CAJA02 | ..."\n' +
      '      }\n' +
      '    }\n' +
      '  ]\n' +
      '}',
      5.8
    );

    drawSectionTitle('6. Referencia rapida de campos clave');
    drawBullet('origin:', 'Siempre "tablet" para pedidos de empleados en tienda (listos para Saint).');
    drawBullet('store.storeCode:', 'Codigo de sucursal Saint (CodSucu) de 5 digitos (00000 a 00009).');
    drawBullet('terminalId / cashierUser:', 'Siempre "CAJA02" y usuario "1", "2", "3", "4" o "5".');
    drawBullet('customer.docId:', 'Cedula o RIF obligatorio con prefijo V-, E-, J- o G-. Si el empleado no escribe nombre, llega el mismo docId en customer.name.');
    drawBullet('payment.method:', 'Valores posibles: "efectivo_usd", "punto", "pago_movil" o "zelle" (pago previsto en caja).');
    drawBullet('status:', 'Inicia en "pending" (en espera). Actualizar via PATCH a "en_caja" o "facturado" para que la tablet muestre el avance en la pestana "En espera".');

    // ================= PAGINA 3 =================
    doc.addPage();
    drawHeader(
      'CATALOGO DE LAS 10 SEDES (CodSucu) Y CHECKLIST DE PRUEBAS',
      'Mapeo exacto de sucursales, estacion CAJA02 y pasos para validar la integracion de punta a punta'
    );

    drawSectionTitle('7. Catalogo de sedes, CodSucu y usuarios sugeridos');
    const cols = [
      { label: 'CodSucu', x: 42, w: 54 },
      { label: 'storeId', x: 96, w: 84 },
      { label: 'Nombre de la sede', x: 180, w: 158 },
      { label: 'Menu', x: 338, w: 48 },
      { label: 'Usuario sug.', x: 386, w: 72 },
      { label: 'Estacion / Usr', x: 458, w: 95 },
    ];

    let ty = doc.y;
    doc.rect(42, ty, 511, 18).fill(SECONDARY);
    doc.fillColor('#FFFFFF').fontSize(7.4).font('Helvetica-Bold');
    cols.forEach((c) => {
      doc.text(c.label, c.x + 5, ty + 5, { width: c.w - 8, lineBreak: false });
    });
    ty += 18;

    const stores = [
      ['00000', 'mcbo-72', 'Hollywood Sede 72 (5 de Julio)', 'soft', 'sede72', 'CAJA02 · 1 al 5'],
      ['00001', 'mcbo-cima', 'Hollywood CC Cima Gelato', 'gelateria', 'cimagelato', 'CAJA02 · 1 al 5'],
      ['00002', 'mcbo-cima-soft', 'Hollywood CC Cima Soft', 'soft', 'cimasoft', 'CAJA02 · 1 al 5'],
      ['00003', 'mcbo-farmavid', 'Hollywood Farmavid', 'gelateria', 'farmavid', 'CAJA02 · 1 al 5'],
      ['00004', 'mcbo-zonanorte', 'Hollywood Zona Norte', 'gelateria', 'zonanorte', 'CAJA02 · 1 al 5'],
      ['00005', 'mcbo-mallpaseo', 'Hollywood CC Mall Paseo', 'soft', 'mallpaseo', 'CAJA02 · 1 al 5'],
      ['00006', 'mcbo-sanfelipe', 'Hollywood San Felipe', 'soft', 'sanfelipe', 'CAJA02 · 1 al 5'],
      ['00007', 'cab-farmak', 'Hollywood Farmak', 'gelateria', 'farmak', 'CAJA02 · 1 al 5'],
      ['00008', 'cab-costamall', 'Hollywood CC Costa Mall', 'soft', 'costamall', 'CAJA02 · 1 al 5'],
      ['00009', 'val-naguanagua', 'Hollywood Naguanagua', 'soft', 'naguanagua', 'CAJA02 · 1 al 5'],
    ];

    stores.forEach((row, idx) => {
      if (idx % 2 === 1) {
        doc.rect(42, ty, 511, 17).fill(ROW_ALT);
      }
      doc.rect(42, ty, 511, 17).stroke(BORDER_SOFT);
      doc.fillColor(TEXT).fontSize(7.4).font('Helvetica');
      row.forEach((val, ci) => {
        const c = cols[ci];
        doc.font(ci === 0 || ci === 4 ? 'Courier-Bold' : 'Helvetica')
          .fillColor(ci === 0 ? PRIMARY : TEXT)
          .text(val, c.x + 5, ty + 5, { width: c.w - 8, lineBreak: false });
      });
      ty += 17;
    });

    doc.y = ty + 10;
    doc.fillColor(MUTED).fontSize(7.2).font('Helvetica')
      .text('Nota: todas las sedes utilizan actualmente warehouseCode = "01B" y estacion CAJA02 con usuarios del 1 al 5.', 42, doc.y);
    doc.y += 14;

    drawSectionTitle('8. Checklist rapido de pruebas (paso a paso)');
    const steps = [
      ['Paso 1 — Verificar servidor:', 'Abrir https://pedidos.helaholly.com/api/health y confirmar respuesta { "status": "ok" }.'],
      ['Paso 2 — Probar login en tablet:', 'Entrar a https://pedidos.helaholly.com/appcaja con el usuario y contrasena de la sede de prueba (ej. farmak), elegir usuario 1..5 de CAJA02 y verificar que cargue automatico el menu correspondiente.'],
      ['Paso 3 — Enviar pedido de prueba:', 'Agregar 1 o 2 productos, ingresar Cedula/RIF obligatoria (ej. V-18456789), elegir metodo de pago previsto y pulsar "Enviar pedido a caja". Confirmar que se genera el ticket TBL-XXXX.'],
      ['Paso 4 — Leer desde el orquestador:', 'Llamar a GET /api/sistema/orders?status=pending con header x-api-key y verificar que lleguen store.storeCode, terminalId ("CAJA02"), cashierUser, staffUsername, customer.docId e items.'],
      ['Paso 5 — Inyectar en Saint y confirmar:', 'Inyectar el pedido en Saint bajo el CodSucu y estacion CAJA02 correspondiente, luego enviar PATCH /api/sistema/orders/:id con status="facturado", saintOrderNumber e invoiceNumber. Verificar en la pestana "En espera" de /appcaja que se actualice en vivo.'],
      ['Paso 6 — Habilitar el resto de sedes:', 'Una vez validada la prueba, el administrador crea las credenciales de las otras 9 sedes desde /appcaja -> boton "Sedes" usando la clave maestra.'],
    ];
    steps.forEach(([lead, body]) => drawBullet(lead, body));

    drawSectionTitle('9. Comandos cURL rapidos para validar la API');
    drawCodeBlock(
      '# 1. Consultar pedidos pendientes de las tablets\n' +
      'curl -H "x-api-key: <SISTEMA_API_KEY>" \\\n' +
      '  "https://pedidos.helaholly.com/api/sistema/orders?status=pending"\n\n' +
      '# 2. Marcar pedido como facturado en Saint\n' +
      'curl -X PATCH -H "x-api-key: <SISTEMA_API_KEY>" -H "Content-Type: application/json" \\\n' +
      '  -d \'{"status":"facturado","saintOrderNumber":"0001425","invoiceNumber":"00048912","terminalId":"CAJA02"}\' \\\n' +
      '  "https://pedidos.helaholly.com/api/sistema/orders/TBL-2135-A4F2"',
      6.9
    );

    drawInfoBox(
      'Soporte durante las pruebas',
      '• Si GET /api/sistema/orders devuelve count: 0, primero crea un pedido desde /appcaja (no desde la web publica, ya que la web solo envia por WhatsApp).\n' +
      '• Si necesitas filtrar por una sola sede mientras pruebas, agrega &store=00007 (reemplazando por el CodSucu de la sede).'
    );

    // Footers without line wrapping (temporarily zero bottom margin so PDFKit never spawns blank pages)
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const fy = doc.page.height - 24;
      doc.moveTo(42, fy - 4).lineTo(553, fy - 4).strokeColor(BORDER_SOFT).lineWidth(0.5).stroke();
      doc.fillColor(MUTED).fontSize(7).font('Helvetica')
        .text('Heladeria Hollywood C.A. — Integracion App Tablet (HollyPOS) <-> Saint ERP v2.0', 42, fy, {
          width: 390,
          lineBreak: false,
        });
      doc.text(`Pagina ${i + 1} de ${range.count}`, 450, fy, {
        width: 103,
        align: 'right',
        lineBreak: false,
      });
      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
    stream.on('finish', () => resolve(outputPath));
    stream.on('error', reject);
  });
}

(async () => {
  for (const target of outputPaths) {
    await generateGuide(target);
    console.log('Generated:', target);
  }
})().catch((err) => {
  console.error('Error generating PDF:', err);
  process.exit(1);
});
