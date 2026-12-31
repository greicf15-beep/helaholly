import express from 'express';
import path from 'path';
import fs from 'fs';
import { getAllOrders, addOrder, updateOrder } from './server_orders';
import crypto from 'crypto';
import { 
  findCustomerByPhone, 
  registerCashierCustomer, 
  addStampToCustomer, 
  redeemStampRewardInCashier, 
  redeemBirthdayRewardInCashier,
  getAllCustomers,
  cleanPhoneNumber
} from './server_loyalty';
import {
  getTabletAuthStatus,
  setupInitialTabletUsers,
  upsertStoreUser,
  isValidCashierUser,
  isRateLimited,
  recordFailedAttempt,
  clearFailedAttempts,
  verifyTabletCredentials,
  issueTabletSession,
  getTabletSession,
  validateTabletSession,
  revokeTabletSession,
  serializeSessionForClient,
  type TabletSession,
} from './server_tablet_auth';

const rootDir = process.cwd();
const publicDir = path.join(rootDir, 'public');
const distDir = path.join(rootDir, 'dist');

function getFilePath(filename: string): string {
  const distCandidate = path.join(distDir, filename);
  if (fs.existsSync(distCandidate)) return distCandidate;

  const publicCandidate = path.join(publicDir, filename);
  if (fs.existsSync(publicCandidate)) return publicCandidate;

  return path.join(rootDir, filename);
}

const SISTEMA_API_KEY = process.env.SISTEMA_API_KEY || 'holly_sistema_sec_2026';
const CAJA_PIN = process.env.CAJA_PIN || '0304';

async function startServer() {
  const app = express();
  // Dev server and internal backend MUST run on port 3000 (nginx listens on 8080 and proxies to 3000)
  const PORT = Number(process.env.PORT) || 3000;

  // Middleware for JSON request bodies
  app.use(express.json());

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Direct PDF, JSON and Documentation files (/api/docs/* bypasses Service Worker cache)
  app.get(['/ejemplo-pedido-saint-v2.json', '/ejemplo-pedido-saint.json', '/api/docs/saint-json'], (req, res) => {
    const jsonPath = getFilePath('ejemplo-pedido-saint-v2.json');
    if (fs.existsSync(jsonPath)) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Disposition', `${disposition}; filename="ejemplo-pedido-saint-v2.json"`);
      return res.sendFile(jsonPath);
    }
    return res.status(404).json({ error: 'Archivo JSON de ejemplo no encontrado' });
  });

  app.get(['/guia-conexion-saint-hollywood.pdf', '/guia-saint.pdf', '/api/docs/saint-pdf'], (req, res) => {
    const pdfPath = getFilePath('guia-conexion-saint-hollywood.pdf');
    if (fs.existsSync(pdfPath)) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Cache-Control', 'no-store');
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Disposition', `${disposition}; filename="guia-conexion-saint-hollywood.pdf"`);
      return res.sendFile(pdfPath);
    }
    return res.status(404).send('Archivo PDF no encontrado');
  });

  app.get(['/api-respuesta-saint-hollywood.pdf', '/respuesta-saint.pdf'], (req, res) => {
    const pdfPath = getFilePath('api-respuesta-saint-hollywood.pdf');
    if (fs.existsSync(pdfPath)) {
      res.setHeader('Content-Type', 'application/pdf');
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Disposition', `${disposition}; filename="api-respuesta-saint-hollywood.pdf"`);
      return res.sendFile(pdfPath);
    }
    return res.status(404).send('Archivo PDF no encontrado');
  });

  app.get(['/api-sistema-hollywood.pdf', '/api/docs/pdf', '/api/sistema/docs/pdf', '/api-docs.pdf'], (req, res) => {
    const pdfPath = getFilePath('api-sistema-hollywood.pdf');
    if (fs.existsSync(pdfPath)) {
      res.setHeader('Content-Type', 'application/pdf');
      // If user passed ?download=1 force download, otherwise inline view
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Disposition', `${disposition}; filename="api-sistema-hollywood.pdf"`);
      return res.sendFile(pdfPath);
    }
    return res.status(404).send('Archivo PDF no encontrado');
  });

  app.get(['/api-docs', '/api-docs.html', '/documentacion-api'], (req, res) => {
    const htmlPath = getFilePath('api-docs.html');
    if (fs.existsSync(htmlPath)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.sendFile(htmlPath);
    }
    return res.status(404).send('Documentación no encontrada');
  });

  const extractBearerToken = (req: express.Request): string | null => {
    const authHeader = req.headers['authorization'];
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    return null;
  };

  interface TabletAuthedRequest extends express.Request {
    tabletSession?: TabletSession;
  }

  const authenticateTablet = (req: TabletAuthedRequest, res: express.Response, next: express.NextFunction) => {
    const token = extractBearerToken(req);
    const session = getTabletSession(token);
    if (!session) {
      return res.status(401).json({
        success: false,
        error: 'Sesión de tablet no válida o expirada. Inicia sesión nuevamente.',
      });
    }
    req.tabletSession = session;
    next();
  };

  // Helper to validate x-api-key or Bearer SISTEMA_API_KEY
  const hasValidSistemaKey = (req: express.Request): boolean => {
    const apiKeyHeader = req.headers['x-api-key'] || req.headers['authorization'];
    const token = typeof apiKeyHeader === 'string' && apiKeyHeader.startsWith('Bearer ')
      ? apiKeyHeader.slice(7).trim()
      : typeof apiKeyHeader === 'string'
        ? apiKeyHeader.trim()
        : '';
    if (!token) return false;
    const bufA = Buffer.from(token);
    const bufB = Buffer.from(SISTEMA_API_KEY);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  };

  // Allowed payment methods for in-store Saint orders
  const ALLOWED_TABLET_PAYMENTS = new Set(['efectivo_usd', 'punto', 'pago_movil', 'zelle']);

  // Internal/protected endpoint to register orders (requires Saint API key or Tablet session)
  app.post(['/api/orders', '/api/sistema/orders'], (req, res) => {
    try {
      const isSistema = hasValidSistemaKey(req);
      const isTablet = validateTabletSession(extractBearerToken(req));
      if (!isSistema && !isTablet) {
        return res.status(401).json({
          success: false,
          error: 'No autorizado. Solo la App Tablet de empleados o el sistema administrativo pueden registrar pedidos en caja.',
        });
      }

      const orderData = req.body;
      if (!orderData || !orderData.customer || !Array.isArray(orderData.items) || orderData.items.length === 0) {
        return res.status(400).json({ error: 'Datos de pedido inválidos' });
      }

      const savedOrder = addOrder({
        ...orderData,
        origin: isTablet ? 'tablet' : (typeof orderData.origin === 'string' ? orderData.origin : 'sistema'),
      });

      return res.status(201).json({ success: true, order: savedOrder });
    } catch (err: any) {
      console.error('Error saving order in server:', err);
      return res.status(500).json({ error: 'Error interno guardando pedido' });
    }
  });

  // ==========================================
  // API APP TABLET PRIVADA (EMPLEADOS EN TIENDA -> SAINT)
  // ==========================================

  app.get('/api/tablet/auth/status', (_req, res) => {
    res.json({ success: true, ...getTabletAuthStatus() });
  });

  app.post('/api/tablet/auth/setup', (req, res) => {
    const { adminPassword, storeCode, username, password, cashierUser } = req.body || {};
    const selectedCashier = isValidCashierUser(String(cashierUser ?? '1')) ? String(cashierUser ?? '1') as '1' | '2' | '3' | '4' | '5' : '1';

    const result = setupInitialTabletUsers({
      adminPassword: typeof adminPassword === 'string' ? adminPassword : '',
      storeCode: typeof storeCode === 'string' ? storeCode : '',
      username: typeof username === 'string' ? username : '',
      password: typeof password === 'string' ? password : '',
    });

    if (!result.success || !result.store || !result.username) {
      return res.status(400).json({ success: false, error: result.error || 'No se pudo configurar el acceso.' });
    }

    const session = issueTabletSession({
      store: result.store,
      username: result.username,
      cashierUser: selectedCashier,
    });

    return res.status(201).json({
      success: true,
      token: session.token,
      expiresAt: session.expiresAt,
      session: serializeSessionForClient(session),
    });
  });

  app.post('/api/tablet/auth/users', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(ip)) {
      return res.status(429).json({
        success: false,
        error: 'Demasiados intentos fallidos. Espera 5 minutos antes de intentar de nuevo.',
      });
    }

    const { adminPassword, storeCode, username, password } = req.body || {};
    const result = upsertStoreUser({
      adminPassword: typeof adminPassword === 'string' ? adminPassword : '',
      storeCode: typeof storeCode === 'string' ? storeCode : '',
      username: typeof username === 'string' ? username : '',
      password: typeof password === 'string' ? password : '',
    });

    if (!result.success) {
      if (result.status === 401) recordFailedAttempt(ip);
      return res.status(result.status || 400).json({ success: false, error: result.error });
    }

    clearFailedAttempts(ip);
    return res.json({
      success: true,
      store: result.store,
      username: result.username,
      status: getTabletAuthStatus(),
    });
  });

  app.post('/api/tablet/auth', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(ip)) {
      return res.status(429).json({
        success: false,
        error: 'Demasiados intentos fallidos. Espera 5 minutos antes de intentar de nuevo.',
      });
    }

    const status = getTabletAuthStatus();
    if (status.needsSetup) {
      return res.status(409).json({
        success: false,
        needsSetup: true,
        error: 'Primero configura el usuario y contraseña inicial de la sede.',
      });
    }

    const { username, password, cashierUser } = req.body || {};
    const cleanCashier = String(cashierUser ?? '1').trim();
    if (!isValidCashierUser(cleanCashier)) {
      return res.status(400).json({
        success: false,
        error: 'Selecciona un usuario de CAJA02 válido (del 1 al 5).',
      });
    }

    const verified =
      typeof username === 'string' && typeof password === 'string'
        ? verifyTabletCredentials(username, password)
        : null;

    if (!verified) {
      recordFailedAttempt(ip);
      return res.status(401).json({ success: false, error: 'Usuario o contraseña incorrectos.' });
    }

    clearFailedAttempts(ip);
    const session = issueTabletSession({
      store: verified.store,
      username: verified.username,
      cashierUser: cleanCashier,
    });

    return res.json({
      success: true,
      token: session.token,
      expiresAt: session.expiresAt,
      session: serializeSessionForClient(session),
    });
  });

  app.post('/api/tablet/logout', (req, res) => {
    revokeTabletSession(extractBearerToken(req));
    return res.json({ success: true });
  });

  app.get('/api/tablet/orders', authenticateTablet, (req: TabletAuthedRequest, res) => {
    try {
      const session = req.tabletSession!;
      let orders = getAllOrders().filter(o => {
        if (o.origin !== 'tablet') return false;
        const sCode = typeof o.store === 'object' && o.store?.storeCode ? o.store.storeCode : '';
        return sCode === session.storeCode;
      });
      const { limit } = req.query;

      const maxItems = limit && !isNaN(Number(limit)) ? Math.min(Math.max(Number(limit), 1), 100) : 40;
      orders = orders.slice(0, maxItems);

      return res.json({
        success: true,
        count: orders.length,
        orders,
      });
    } catch (err) {
      console.error('Error in GET /api/tablet/orders:', err);
      return res.status(500).json({ success: false, error: 'Error al consultar pedidos de la tablet.' });
    }
  });

  app.post('/api/tablet/orders', authenticateTablet, (req: TabletAuthedRequest, res) => {
    try {
      const session = req.tabletSession!;
      const body = req.body;
      if (!body || typeof body !== 'object') {
        return res.status(400).json({ success: false, error: 'Cuerpo de pedido inválido.' });
      }

      // Store, terminalId (CAJA02), cashierUser (1-5) and username ALWAYS come from the verified session
      const storeCode = session.storeCode;
      const storeName = session.storeName;
      const warehouseCode = session.warehouseCode;
      const storeType = session.storeType;
      const terminalId = session.terminalId;
      const cashierUser = session.cashierUser;
      const staffUsername = session.username;

      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 60) {
        return res.status(400).json({ success: false, error: 'El pedido debe contener entre 1 y 60 productos.' });
      }

      const sanitizedItems = [];
      let subtotalUsd = 0;

      for (let i = 0; i < body.items.length; i++) {
        const rawItem = body.items[i];
        const name = typeof rawItem?.name === 'string' ? rawItem.name.trim().slice(0, 120) : '';
        const codProd = typeof rawItem?.codProd === 'string' ? rawItem.codProd.trim().slice(0, 32) : '010001';
        const qty = Number(rawItem?.quantity);
        const unitPrice = Number(rawItem?.priceUsd ?? rawItem?.price);

        if (!name || !Number.isFinite(qty) || qty < 1 || qty > 99 || !Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 1000) {
          return res.status(400).json({ success: false, error: 'Uno de los productos del pedido no es válido.' });
        }

        const lineSubtotal = Number((qty * unitPrice).toFixed(2));
        subtotalUsd = Number((subtotalUsd + lineSubtotal).toFixed(2));

        sanitizedItems.push({
          line: i + 1,
          codProd,
          id: typeof rawItem?.id === 'string' ? rawItem.id.slice(0, 64) : undefined,
          name,
          quantity: qty,
          priceUsd: Number(unitPrice.toFixed(2)),
          subtotalUsd: lineSubtotal,
          isExempt: rawItem?.isExempt !== false,
          customizationText: typeof rawItem?.customizationText === 'string' ? rawItem.customizationText.trim().slice(0, 300) : undefined,
          customization: rawItem?.customization && typeof rawItem.customization === 'object' ? rawItem.customization : null,
        });
      }

      const customerNameRaw = typeof body.customer?.name === 'string' ? body.customer.name.trim().slice(0, 100) : '';
      const customerDocRaw = typeof body.customer?.docId === 'string' ? body.customer.docId.trim().slice(0, 24) : '';
      const customerPhoneRaw = typeof body.customer?.phone === 'string' ? body.customer.phone.trim().slice(0, 24) : '';

      const docId = customerDocRaw || 'V-00000000';
      const customerName = customerNameRaw || 'Consumidor Final';

      const paymentMethodRaw = typeof body.payment?.method === 'string' ? body.payment.method.trim() : 'efectivo_usd';
      const paymentMethod = ALLOWED_TABLET_PAYMENTS.has(paymentMethodRaw) ? paymentMethodRaw : 'efectivo_usd';

      const exchangeRate = Number.isFinite(Number(body.financials?.exchangeRate)) && Number(body.financials.exchangeRate) > 0
        ? Number(body.financials.exchangeRate)
        : 50.0;
      const totalBs = Number((subtotalUsd * exchangeRate).toFixed(2));

      const tableLabel = typeof body.tableLabel === 'string' ? body.tableLabel.trim().slice(0, 40) : null;
      const staffName = typeof body.staffName === 'string' ? body.staffName.trim().slice(0, 60) : null;
      const staffNotes = typeof body.staffNotes === 'string' ? body.staffNotes.trim().slice(0, 200) : null;

      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const orderId = `TBL-${hhmm}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const noteParts = [
        'Pedido tomado en tienda (Tablet Empleados) — En espera de pago en caja',
        `${terminalId}`,
        `Usuario: ${cashierUser} (${staffUsername})`,
      ];
      if (tableLabel) noteParts.push(`Ref: ${tableLabel}`);
      if (staffName) noteParts.push(`Atendido por: ${staffName}`);
      if (staffNotes) noteParts.push(`Nota: ${staffNotes}`);

      const savedOrder = addOrder({
        id: orderId,
        origin: 'tablet',
        terminalId,
        cashierUser,
        staffUsername,
        tableLabel,
        staffName,
        staffNotes,
        store: {
          storeCode,
          storeName,
          warehouseCode,
          storeType,
        },
        mode: 'in-store',
        vehicleType: null,
        customer: {
          docId,
          name: customerName,
          phone: customerPhoneRaw,
          address: 'Consumo / Retiro en tienda',
          location: null,
        },
        payment: {
          method: paymentMethod,
          amountUsd: subtotalUsd,
          amountBs: totalBs,
          exchangeRate,
          notes: noteParts.join(' | '),
        },
        items: sanitizedItems,
        financials: {
          subtotalUsd,
          deliveryFeeUsd: 0,
          taxUsd: 0,
          totalUsd: subtotalUsd,
          totalBs,
          exchangeRate,
        },
        subtotal: subtotalUsd,
        deliveryFee: 0,
        total: subtotalUsd,
        status: 'pending',
        sistemaSync: {
          syncedAt: null,
          saintOrderNumber: null,
          invoiceNumber: null,
          terminalId,
          cashierUser,
          notes: noteParts.join(' | '),
        },
      });

      return res.status(201).json({ success: true, order: savedOrder });
    } catch (err) {
      console.error('Error in POST /api/tablet/orders:', err);
      return res.status(500).json({ success: false, error: 'Error interno al enviar el pedido a caja.' });
    }
  });

  // ==========================================
  // API TERMINAL DE CAJA (MÉTODO TIENDA FÍSICA)
  // ==========================================

  // 1. Verificación de PIN de caja
  app.post('/api/caja/auth', (req, res) => {
    const { pin } = req.body;
    if (pin === CAJA_PIN) {
      return res.json({ success: true, message: 'Acceso autorizado' });
    }
    return res.status(401).json({ success: false, error: 'PIN de caja incorrecto' });
  });

  // 2. Búsqueda de cliente por teléfono
  app.get('/api/caja/search', (req, res) => {
    const phone = req.query.phone as string;
    if (!phone) {
      return res.status(400).json({ error: 'Número de teléfono requerido' });
    }
    const customer = findCustomerByPhone(phone);
    return res.json({ found: Boolean(customer), customer });
  });

  // 3. Sumar sello por compra (mínimo $4.00)
  app.post('/api/caja/stamp', (req, res) => {
    try {
      const { phone, amount, store } = req.body;
      if (!phone) return res.status(400).json({ error: 'Teléfono requerido' });
      const purchaseAmount = Number(amount);
      if (isNaN(purchaseAmount) || purchaseAmount < 4.0) {
        return res.status(400).json({ error: 'La compra mínima debe ser de $4.00 para sumar un sello.' });
      }
      const updated = addStampToCustomer(phone, purchaseAmount, store);
      return res.json({ success: true, customer: updated });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message || 'Error procesando sello' });
    }
  });

  // 4. Canjear premio de 5 sellos
  app.post('/api/caja/redeem-stamp', (req, res) => {
    try {
      const { phone, rewardItem, store } = req.body;
      if (!phone || !rewardItem) {
        return res.status(400).json({ error: 'Faltan parámetros requeridos (phone, rewardItem)' });
      }
      const updated = redeemStampRewardInCashier(phone, rewardItem, store);
      return res.json({ success: true, customer: updated, message: `Premio ${rewardItem} canjeado exitosamente` });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message || 'Error canjeando premio de sellos' });
    }
  });

  // 5. Canjear regalo de cumpleaños (Sundae de Película)
  app.post('/api/caja/redeem-birthday', (req, res) => {
    try {
      const { phone, store } = req.body;
      if (!phone) return res.status(400).json({ error: 'Teléfono requerido' });
      const updated = redeemBirthdayRewardInCashier(phone, store);
      return res.json({ success: true, customer: updated, message: 'Sundae de Cumpleaños canjeado exitosamente' });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message || 'Error canjeando regalo de cumpleaños' });
    }
  });

  // 6. Registro rápido de cliente en caja (en 5 segundos)
  app.post('/api/caja/register', (req, res) => {
    try {
      const { name, phone, birthdate, store, initialAmount } = req.body;
      if (!name || !phone) {
        return res.status(400).json({ error: 'Nombre y teléfono son obligatorios' });
      }
      const newCust = registerCashierCustomer({
        name,
        phone,
        birthdate: birthdate || '',
        store,
        initialAmount: Number(initialAmount) || 0,
      });
      return res.status(201).json({ success: true, customer: newCust });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message || 'Error registrando cliente' });
    }
  });

  // 7. Lista de clientes para la caja
  app.get('/api/caja/customers', (req, res) => {
    const list = getAllCustomers();
    return res.json({ success: true, count: list.length, customers: list });
  });

  // ==========================================
  // API DEL SISTEMA (ADMINISTRATIVO)
  // ==========================================

  // Authentication middleware for Sistema
  const authenticateSistema = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!hasValidSistemaKey(req)) {
      return res.status(401).json({
        success: false,
        error: 'No autorizado. Se requiere x-api-key o Bearer token válido.',
      });
    }
    next();
  };

  // 1. Verificación de conexión / Ping
  app.get('/api/sistema/health', authenticateSistema, (req, res) => {
    res.json({
      success: true,
      service: 'Hollywood Pedidos API - Sistema',
      status: 'online',
      timestamp: new Date().toISOString(),
    });
  });

  // 2. Obtener lista de pedidos (SOLO pedidos origin: 'tablet' por defecto para proteger caja/Saint)
  app.get('/api/sistema/orders', authenticateSistema, (req, res) => {
    try {
      let orders = getAllOrders();
      const { status, store, limit, origin } = req.query;

      // Seguridad: solo pedidos de la App Tablet entran por defecto a Saint
      if (origin !== 'all') {
        const expectedOrigin = typeof origin === 'string' && origin.trim() ? origin.trim().toLowerCase() : 'tablet';
        orders = orders.filter(o => (o.origin || 'web').toLowerCase() === expectedOrigin);
      }

      if (status && typeof status === 'string' && status !== 'all') {
        orders = orders.filter(o => o.status.toLowerCase() === status.toLowerCase());
      }

      if (store && typeof store === 'string') {
        orders = orders.filter(o => {
          const sName = typeof o.store === 'object' && o.store?.storeName ? o.store.storeName : String(o.store || '');
          const sCode = typeof o.store === 'object' && o.store?.storeCode ? o.store.storeCode : '';
          return sName.toLowerCase().includes(store.toLowerCase()) || sCode.toLowerCase().includes(store.toLowerCase());
        });
      }

      if (limit && !isNaN(Number(limit))) {
        orders = orders.slice(0, Number(limit));
      }

      res.json({
        success: true,
        count: orders.length,
        orders,
      });
    } catch (err: any) {
      console.error('Error in GET /api/sistema/orders:', err);
      res.status(500).json({ success: false, error: 'Error al consultar pedidos' });
    }
  });

  // 3. Obtener un pedido específico por ID
  app.get('/api/sistema/orders/:id', authenticateSistema, (req, res) => {
    try {
      const orders = getAllOrders();
      const order = orders.find(o => o.id === req.params.id);

      if (!order) {
        return res.status(404).json({ success: false, error: 'Pedido no encontrado' });
      }

      res.json({ success: true, order });
    } catch (err: any) {
      console.error('Error in GET /api/sistema/orders/:id:', err);
      res.status(500).json({ success: false, error: 'Error al buscar el pedido' });
    }
  });

  // 4. Actualizar estado del pedido desde el Sistema (marcar como sincronizado, facturado, etc.)
  app.patch('/api/sistema/orders/:id', authenticateSistema, (req, res) => {
    try {
      const { id } = req.params;
      const { status, saintOrderNumber, invoiceNumber, terminalId, notes } = req.body;

      if (!status && !saintOrderNumber && !invoiceNumber && !terminalId && !notes) {
        return res.status(400).json({
          success: false,
          error: 'Debe enviar al menos uno de los campos a actualizar: status, saintOrderNumber, invoiceNumber, terminalId, notes',
        });
      }

      const updatedOrder = updateOrder(id, { status, saintOrderNumber, invoiceNumber, terminalId, notes });
      if (!updatedOrder) {
        return res.status(404).json({ success: false, error: 'Pedido no encontrado para actualizar' });
      }

      res.json({
        success: true,
        message: 'Pedido actualizado correctamente en el sistema',
        order: updatedOrder,
      });
    } catch (err: any) {
      console.error('Error in PATCH /api/sistema/orders/:id:', err);
      res.status(500).json({ success: false, error: 'Error al actualizar el pedido' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa',
      })
    );

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        // HMR is disabled in this environment; keep Vite client exports (styles/hot context)
        // while preventing @vite/client from opening a failing WebSocket connection.
        if (req.path === '/@vite/client') {
          const transformed = await vite.transformRequest('/@vite/client');
          if (transformed?.code) {
            const patched = transformed.code
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR disabled: skip WebSocket connect */'
              )
              .replace(
                'throw new Error("send was called before connect");',
                'return; /* HMR disabled: ignore send */'
              );
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            return res.send(patched);
          }
        }
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on port ${PORT}`);
  });

  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`Port ${PORT} in use, retrying in 1s...`);
      setTimeout(() => {
        server.close();
        server.listen(PORT, '0.0.0.0');
      }, 1000);
    } else {
      console.error('Server error:', err);
    }
  });
}

startServer();
