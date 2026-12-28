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
      margins: { top: 38, bottom: 38, left: 42, right: 42 },
      bufferPages: true,
      info: {
        Title: 'Guia Paso a Paso de Conexion Saint Enterprise ERP v2.0 - Heladeria Hollywood',
        Author: 'Heladeria Hollywood C.A.',
        Subject: 'Pasos de integracion API Web <-> Saint Enterprise ERP',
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

    function drawHeader(title, subtitle) {
      doc.rect(42, 30, 511, 54).fill(BG_SOFT);
      doc.rect(42, 30, 511, 54).stroke(BORDER_SOFT);

      doc.fillColor(PRIMARY).fontSize(12.5).font('Helvetica-Bold')
        .text('HELADERIA HOLLYWOOD — GUIA DE CONEXION CON SAINT ERP', 54, 40);

      doc.fillColor(SECONDARY).fontSize(9.5).font('Helvetica-Bold')
        .text(title, 54, 56);

      doc.fillColor(MUTED).fontSize(7.8).font('Helvetica')
        .text(subtitle, 54, 69);

      doc.y = 96;
    }

    function drawSectionTitle(title) {
      doc.moveDown(0.5);
      const y = doc.y;
      doc.rect(42, y, 4, 14).fill(PRIMARY);
      doc.fillColor(SECONDARY).fontSize(10.2).font('Helvetica-Bold')
        .text(title, 52, y + 1.5);
      doc.y = y + 19;
    }

    function drawBullet(lead, body) {
      const y = doc.y;
      doc.font('Helvetica-Bold').fillColor(PRIMARY).fontSize(8.2)
        .text('• ' + lead + ' ', 46, y, { continued: true, width: 505 });
      doc.font('Helvetica').fillColor(TEXT)
        .text(body, { width: 505, lineGap: 1.4 });
      doc.y += 4;
    }

    function drawCodeBlock(code, fontSize = 7.4) {
      const y = doc.y;
      const lines = code.split('\n');
      const height = Math.max(24, lines.length * (fontSize + 2.3) + 12);

      doc.rect(42, y, 511, height).fill(BG_CODE);
      doc.rect(42, y, 511, height).stroke(BORDER_CODE);

      doc.fillColor(TEXT).fontSize(fontSize).font('Courier')
        .text(code, 50, y + 6, { width: 495, lineGap: 1.1 });

      doc.y = y + height + 6;
    }

    // ================= PAGINA 1 =================
    drawHeader(
      'PASOS DE IMPLEMENTACION TECNICA (API REST v2.0)',
      'Documento operativo para el desarrollador encargado de la integracion con Saint Enterprise ERP'
    );

    doc.font('Helvetica').fontSize(8.4).fillColor(TEXT).lineGap(1.5).text(
      'Este documento resume los pasos exactos para conectar la plataforma web de pedidos de Heladeria Hollywood con Saint Enterprise ERP. Toda la API REST v2.0, el mapeo de sucursales (CodSucu), los codigos de producto (SAPROD.CodProd) y la captura fiscal en el checkout ya se encuentran implementados en la aplicacion web.',
      42,
      doc.y,
      { width: 511 }
    );

    drawSectionTitle('FLUJO OPERATIVO GENERAL (WEB -> WHATSAPP -> SAINT)');
    drawBullet('1. Cliente realiza pedido en la web:', 'Elige sede, modalidad (Delivery o Pick-Up), productos personalizados y completa sus datos fiscales (Cedula/RIF o Consumidor Final V-00000000) y metodo de pago previsto.');
    drawBullet('2. Registro inmediato en API:', 'El checkout envia el pedido a POST /api/sistema/orders con estado "pending" y simultaneamente abre el chat de WhatsApp de la sede seleccionada.');
    drawBullet('3. Descarga automatica en Saint:', 'El conector local (SaintWebSyncWorker) consulta cada 15-30s los pedidos pendientes de cada sede, crea la Nota de Pedido (SAFACT Tipo "E") y marca el pedido como "en_caja".');
    drawBullet('4. Cierre y facturacion:', 'La cajera valida el comprobante de pago en WhatsApp y pulsa Totalizar en Saint. Al emitirse la factura, el conector notifica el estado "facturado" con su numero de factura.');

    drawSectionTitle('PASO 1: ENTORNO DE PRODUCCION, SEGURIDAD Y ENDPOINTS');
    drawBullet('Servidor recomendado (Node.js):', 'Desplegar ejecutando "npm run build" y "npm start" (node dist/server.cjs). El servidor Express (server.ts) implementa la especificacion completa v2.0. Nota: Si se usa hosting compartido Apache/PHP (public/api/sistema/index.php), primero debe actualizarse dicho PHP para soportar filtros de sede y PATCH v2.0.');
    drawBullet('Autenticacion obligatoria:', 'Todas las consultas y actualizaciones de Saint deben incluir el encabezado HTTP "x-api-key" (o "Authorization: Bearer <clave>").');
    drawBullet('Variable de entorno:', 'Configurar SISTEMA_API_KEY en el servidor de produccion (clave actual por defecto para pruebas: holly_sistema_sec_2026).');

    drawCodeBlock(
`ENDPOINTS ACTIVOS PARA SAINT (v2.0):
  GET   /api/sistema/health                     -> Verifica conexion (200 OK)
  GET   /api/sistema/orders?status=pending      -> Lista pedidos (filtros opcionales: status, store, limit)
  GET   /api/sistema/orders/{id}                -> Consulta un pedido puntual por ID
  PATCH /api/sistema/orders/{id}                -> Actualiza estado: "en_caja" o "facturado"`
    );

    drawSectionTitle('PASO 2: HOMOLOGACION DE SUCURSALES, SERVICIO Y TASA EN SAINT');
    doc.font('Helvetica').fontSize(8.1).fillColor(TEXT).text(
      'Verificar en SQL Server de Saint que existan los codigos de sucursal (SAFACT.CodSucu) y deposito (CodUbic = 01B):',
      42,
      doc.y
    );
    doc.y += 14;

    const stores = [
      ['00000', '01B', 'Hollywood Sede 72 (5 de Julio)', 'Maracaibo'],
      ['00001', '01B', 'Hollywood CC Cima Gelato', 'Maracaibo'],
      ['00002', '01B', 'Hollywood CC Cima Soft', 'Maracaibo'],
      ['00003', '01B', 'Hollywood Farmavid', 'Maracaibo'],
      ['00004', '01B', 'Hollywood Zona Norte', 'Maracaibo'],
      ['00005', '01B', 'Hollywood CC Mall Paseo', 'San Francisco'],
      ['00006', '01B', 'Hollywood San Felipe', 'Maracaibo'],
      ['00007', '01B', 'Hollywood Farmak', 'Cabimas'],
      ['00008', '01B', 'Hollywood CC Costa Mall', 'Cabimas'],
      ['00009', '01B', 'Hollywood Naguanagua', 'Valencia'],
    ];

    const headerY1 = doc.y;
    doc.font('Helvetica-Bold').fontSize(7.6).fillColor(SECONDARY);
    doc.text('CodSucu', 46, headerY1, { width: 55, lineBreak: false });
    doc.text('CodUbic', 105, headerY1, { width: 55, lineBreak: false });
    doc.text('Sucursal', 165, headerY1, { width: 220, lineBreak: false });
    doc.text('Ciudad', 390, headerY1, { width: 120, lineBreak: false });
    doc.y = headerY1 + 13;

    stores.forEach(([sc, wh, nm, city], idx) => {
      const y = doc.y;
      if (idx % 2 === 0) {
        doc.rect(42, y - 1, 511, 12.5).fill('#FFFBF5');
      }
      doc.font('Courier-Bold').fillColor(PRIMARY).fontSize(7.5).text(sc, 46, y + 1, { width: 55, lineBreak: false });
      doc.font('Courier-Bold').fillColor(PRIMARY).text(wh, 105, y + 1, { width: 55, lineBreak: false });
      doc.font('Helvetica-Bold').fillColor(TEXT).text(nm, 165, y + 1, { width: 220, lineBreak: false });
      doc.font('Helvetica').fillColor(MUTED).text(city, 390, y + 1, { width: 140, lineBreak: false });
      doc.y = y + 12.5;
    });

    doc.y += 6;
    drawBullet('Servicio de Flete (SERV-DELIV):', 'Crear en Saint el codigo de servicio SERV-DELIV (con la alicuota fiscal correspondiente) para registrar el renglon de delivery cuando mode = "delivery".');
    drawBullet('Tasa de Cambio (Bs):', 'La web envia los precios reales en USD y un valor referencial en Bs. Al importar la Nota de Pedido en Saint, el conector debe aplicar la tasa BCV vigente configurada en Saint si la facturacion fiscal se emite en bolivares.');

    // ================= PAGINA 2 =================
    doc.addPage();
    drawHeader(
      'PASO 3: CATALOGO HOMOLOGADO DE SKUS ACTUALIZADO (SAPROD.CodProd)',
      'Verificar que cada CodProd exista en la tabla SAPROD de SQL Server antes de activar el worker'
    );

    doc.font('Helvetica').fontSize(8.2).fillColor(TEXT).text(
      'Tabla actualizada con los nombres y precios vigentes de la plataforma web (incluye Barquilla Tradicional a $1.00 y Maxi Sundae):',
      42,
      doc.y,
      { width: 511 }
    );
    doc.y += 18;

    const skus = [
      ['SERV-DELIV', 'Servicio de Delivery / Flete', 'Servicio', 'Calculado segun km'],
      ['010040', 'Barquilla Tradicional', 'Soft', '$1.00'],
      ['010010', 'Tina Holly 6 oz (3 contornos gratis)', 'Soft', '$3.30'],
      ['010011', 'Tina Holly 12 oz (3 contornos gratis)', 'Soft', '$4.15'],
      ['010012', 'Tina Holly 16 oz (3 contornos gratis)', 'Soft', '$5.97'],
      ['010014', 'Tina Galleta 14 oz', 'Soft', '$4.75'],
      ['010060', 'Bubble Waffle 16 oz', 'Soft', '$6.50'],
      ['010030', 'Sundae 7 oz', 'Soft', '$1.80'],
      ['010032', 'Sundae 12 oz', 'Soft', '$3.00'],
      ['010031', 'Sundae Frutas 7 oz', 'Soft', '$2.00'],
      ['010035', 'Frosty Tradicional 7 oz', 'Soft', '$1.70'],
      ['010036', 'Frosty Tradicional 12 oz', 'Soft', '$2.60'],
      ['010037', 'Frosty Especial 12 oz', 'Soft', '$3.30'],
      ['010065', 'Maxi Sundae', 'Soft', '$3.30'],
      ['010050', 'Milkshakes Soft (Tradicional / Especial)', 'Soft', '$4.40 / $5.60'],
      ['010055', 'Frappuccinos Soft (Orig / Tiramisu / Nutella)', 'Soft', '$4.95 / $8.15'],
      ['010045', 'Barquilla Gelato 1 Porcion', 'Gelato', '$1.72 a $4.97 segun linea'],
      ['010046', 'Barquillon Gelato 1 Porcion', 'Gelato', '$2.48 a $5.73 segun linea'],
      ['010047', 'Barquillon Gelato 2 Porciones', 'Gelato', '$3.87 a $10.35 segun linea'],
      ['010048', 'Tina Gelato 1 Porcion', 'Gelato', '$1.70 a $4.95 segun linea'],
      ['010049', 'Tina Gelato 2 Porciones', 'Gelato', '$3.09 a $9.57 segun linea'],
      ['010025', 'Tina Gelato 16 oz', 'Gelato', 'Segun linea seleccionada'],
      ['010020', '1LT Gelato Linea Basica', 'Gelato', '$9.65'],
      ['010021', '1LT Gelato Linea Premium', 'Gelato', '$12.95'],
      ['010022', '1LT Gelato Linea de Pelicula', 'Gelato', '$16.10'],
      ['010023', '1LT Gelato Linea Deluxe', 'Gelato', '$23.50'],
      ['010070', 'Concha de Coco', 'Gelato', '$4.95'],
      ['010075', 'Merengadas Gelato', 'Gelato', '$7.80'],
      ['010080', 'Frappuccinos Gelato', 'Gelato', '$7.34'],
      ['010085', 'Cookies Chip', 'Gelato', '$4.83'],
      ['010090', 'Brownie Fudge', 'Gelato', '$5.11'],
      ['010095', 'Promos / Combos (010096 - 010100)', 'Gelato', 'Segun combo elegido'],
    ];

    const headerY2 = doc.y;
    doc.font('Helvetica-Bold').fontSize(7.6).fillColor(SECONDARY);
    doc.text('CodProd', 46, headerY2, { width: 70, lineBreak: false });
    doc.text('Nombre / Descripcion', 120, headerY2, { width: 225, lineBreak: false });
    doc.text('Linea', 350, headerY2, { width: 55, lineBreak: false });
    doc.text('Precio Referencial', 410, headerY2, { width: 140, lineBreak: false });
    doc.y = headerY2 + 14;

    skus.forEach(([sku, desc, cat, obs], idx) => {
      const y = doc.y;
      if (idx % 2 === 0) {
        doc.rect(42, y - 1, 511, 14).fill('#FFFBF5');
      }
      doc.font('Courier-Bold').fillColor(PRIMARY).fontSize(7.4).text(sku, 46, y + 1.5, { width: 70, lineBreak: false });
      doc.font('Helvetica-Bold').fillColor(TEXT).text(desc, 120, y + 1.5, { width: 225, lineBreak: false });
      doc.font('Helvetica').fillColor(MUTED).text(cat, 350, y + 1.5, { width: 55, lineBreak: false });
      doc.font('Helvetica').fillColor(TEXT).text(obs, 410, y + 1.5, { width: 140, lineBreak: false });
      doc.y = y + 14;
    });

    doc.y += 10;
    drawBullet('Personalizacion y Extras:', 'Cada item incluye el campo "customizationText" con sabores, siropes, toppings y extras elegidos por el cliente. Insertar este texto en los comentarios del renglon / comanda de preparacion para cocina.');

    // ================= PAGINA 3 =================
    doc.addPage();
    drawHeader(
      'PASO 4: LOGICA DEL SERVICIO PUENTE (SaintWebSyncWorker)',
      'Ciclo de sondeo, insercion en SQL Server y actualizacion de estados via PATCH'
    );

    drawSectionTitle('1. SONDEO PERIODICO DE PEDIDOS (CADA 15 A 30 SEGUNDOS)');
    doc.font('Helvetica').fontSize(8.2).fillColor(TEXT).text(
      'El servicio Windows instalado en el servidor de Saint consulta los pedidos pendientes filtrando por sucursal:',
      42,
      doc.y,
      { width: 511 }
    );
    doc.y += 14;
    drawCodeBlock(
`GET /api/sistema/orders?status=pending&store=00000 HTTP/1.1
Host: pedidos.helaholly.com
x-api-key: holly_sistema_sec_2026`
    );

    drawSectionTitle('2. RESPUESTA JSON QUE RECIBE SAINT (ESQUEMA v2.0)');
    drawCodeBlock(
`{
  "id": "ORD-1726912345-ABCD",
  "store": { "storeCode": "00000", "storeName": "Hollywood Sede 72", "warehouseCode": "01B" },
  "mode": "delivery",
  "customer": {
    "docId": "V-18456789",          // o "V-00000000" si selecciono Consumidor Final
    "name": "Maria Gonzalez",
    "phone": "584121234567",
    "address": "Calle 72 con Av. 15"
  },
  "payment": {
    "method": "pago_movil",           // pago_movil | zelle | efectivo_usd | punto
    "amountUsd": 4.30,
    "notes": "Pago acordado y validado por el operador en el chat de WhatsApp de la sede"
  },
  "items": [
    {
      "line": 1, "codProd": "010040", "name": "Barquilla Tradicional",
      "quantity": 1, "priceUsd": 1.00, "subtotalUsd": 1.00, "isExempt": true,
      "customizationText": "Sabor: Mantecado"
    },
    {
      "line": 2, "codProd": "SERV-DELIV", "name": "Servicio de Delivery",
      "quantity": 1, "priceUsd": 3.30, "subtotalUsd": 3.30, "isExempt": false
    }
  ],
  "financials": { "subtotalUsd": 1.00, "deliveryFeeUsd": 3.30, "taxUsd": 0.00, "totalUsd": 4.30 },
  "status": "pending"
}`, 7.1
    );

    drawSectionTitle('3. INGESTA EN SAINT Y BLOQUEO DE DUPLICADOS (MOMENTO 1 -> "en_caja")');
    drawBullet('Clientes (SACLIE):', 'Buscar por CodClie / ID3 usando customer.docId. Si no existe, crearlo automaticamente antes de insertar la nota de pedido.');
    drawBullet('Nota de Pedido (SAFACT / SAITEMFAC):', 'Insertar documento Tipo "E" en la sucursal store.storeCode y deposito store.warehouseCode. Guardar el metodo de pago previsto y telefono en observaciones para el cajero.');
    drawBullet('Callback inmediato:', 'Apenas Saint guarde la Nota de Pedido, enviar PATCH para cambiar el estado a "en_caja" y evitar que el siguiente sondeo vuelva a descargar el mismo pedido:');
    drawCodeBlock(
`PATCH /api/sistema/orders/ORD-1726912345-ABCD HTTP/1.1
x-api-key: holly_sistema_sec_2026
Content-Type: application/json

{ "status": "en_caja", "saintOrderNumber": "PED-000412", "notes": "Comanda en Saint ERP" }`
    );

    drawSectionTitle('4. CONFIRMACION AL TOTALIZAR EN CAJA (MOMENTO 2 -> "facturado")');
    doc.font('Helvetica').fontSize(8.1).fillColor(TEXT).text(
      'Cuando la cajera valide el pago por WhatsApp y emita la factura en Saint, el worker envia el cierre:',
      42,
      doc.y,
      { width: 511 }
    );
    doc.y += 14;
    drawCodeBlock(
`PATCH /api/sistema/orders/ORD-1726912345-ABCD HTTP/1.1
x-api-key: holly_sistema_sec_2026
Content-Type: application/json

{ "status": "facturado", "invoiceNumber": "FAC-001245", "terminalId": "CAJA-1", "notes": "Facturado" }`
    );

    // ================= PAGINA 4 =================
    doc.addPage();
    drawHeader(
      'PASO 5: CHECKLIST DE PRUEBAS Y PUESTA EN PRODUCCION',
      'Verificacion previa antes de habilitar las 10 sucursales'
    );

    drawSectionTitle('LISTA DE VERIFICACION PREVIA AL LANZAMIENTO');
    const checklist = [
      ['1. Prueba de Conectividad (Health Check):', 'Ejecutar GET /api/sistema/health desde el servidor donde correra el SaintWebSyncWorker usando el header x-api-key y confirmar respuesta {"status": "online"}.'],
      ['2. Validacion de Catalogo en SQL Server:', 'Confirmar que los 31 CodProd de productos y SERV-DELIV existen en SAPROD/SASERV de Saint con sus precios actualizados (especialmente 010040 Barquilla Tradicional a $1.00 y 010065 Maxi Sundae a $3.30).'],
      ['3. Pedido de Prueba Pick-Up (Consumidor Final):', 'Realizar un pedido desde la web eligiendo "Consumidor Final" (V-00000000), confirmar que llega a GET /api/sistema/orders?status=pending y que Saint lo importa sin error de cliente.'],
      ['4. Pedido de Prueba Delivery (Con RIF/Cedula y Flete):', 'Realizar un pedido delivery con una cedula real y verificar que Saint cree el cliente en SACLIE y cargue el renglon adicional SERV-DELIV correctamente.'],
      ['5. Prueba de No-Duplicacion (en_caja -> facturado):', 'Confirmar que tras el primer PATCH ("en_caja"), el pedido desaparece de la consulta ?status=pending y que al totalizar en Saint se registra el numero de factura con el segundo PATCH ("facturado").'],
      ['6. Persistencia del Servidor Web:', 'Los pedidos en el servidor Node se almacenan en la carpeta data/orders.json. Asegurar que dicha carpeta tenga persistencia en disco en el servidor de produccion y que SISTEMA_API_KEY este configurada en las variables de entorno.'],
    ];

    checklist.forEach(([title, desc]) => {
      const y = doc.y;
      doc.rect(46, y + 2, 8, 8).stroke(PRIMARY);
      doc.font('Helvetica-Bold').fillColor(SECONDARY).fontSize(8.6)
        .text(title, 60, y, { width: 488 });
      doc.font('Helvetica').fillColor(TEXT).fontSize(8.2)
        .text(desc, 60, doc.y + 1, { width: 488, lineGap: 1.8 });
      doc.y += 10;
    });

    drawSectionTitle('RESUMEN DE CONTACTO Y RECURSOS DISPONIBLES EN LA WEB');
    drawBullet('Esta Guia de Pasos (PDF):', '/guia-conexion-saint-hollywood.pdf (descarga directa: ?download=1)');
    drawBullet('Especificacion Tecnica Completa (PDF):', '/api-respuesta-saint-hollywood.pdf');
    drawBullet('Documentacion Interactiva Web:', '/api-docs');

    doc.moveDown(0.8);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(SECONDARY)
      .text('Heladeria Hollywood C.A. — Documentacion de Integracion Saint Enterprise ERP v2.0', 42, doc.y);

    // Footer with page numbers (lineBreak: false so no trailing blank pages are created)
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.font('Helvetica').fontSize(7.5).fillColor(MUTED)
        .text(`Heladeria Hollywood — Guia de Conexion Saint ERP | Pagina ${i + 1} de ${range.count}`, 42, 792, {
          width: 511,
          align: 'center',
          lineBreak: false,
        });
    }

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

(async () => {
  for (const out of outputPaths) {
    await generateGuide(out);
    console.log('Generated:', out);
  }
})();
