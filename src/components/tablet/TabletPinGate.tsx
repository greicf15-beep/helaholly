import React, { useEffect, useState } from 'react';
import {
  Lock,
  ShieldCheck,
  ArrowLeft,
  Settings,
  Eye,
  EyeOff,
  CheckCircle2,
  X,
  Download,
} from 'lucide-react';
import { logoBase64 } from '../../logoBase64';
import { PWAInstallButton } from '../PWAInstallButton';

export interface TabletStoreOption {
  storeId: string;
  storeCode: string;
  storeName: string;
  warehouseCode: string;
  storeType: 'soft' | 'gelateria';
  city: string;
  defaultUsername: string;
  configured: boolean;
  username?: string;
}

export interface AuthenticatedTabletSession {
  storeId: string;
  storeCode: string;
  storeName: string;
  warehouseCode: string;
  storeType: 'soft' | 'gelateria';
  username: string;
  terminalId: string;
  cashierUser: '1' | '2' | '3' | '4' | '5';
  expiresAt: number;
}

interface TabletPinGateProps {
  onAuthenticated: (token: string, session: AuthenticatedTabletSession) => void;
  onGoToPublic?: () => void;
}

const CASHIER_USERS: Array<'1' | '2' | '3' | '4' | '5'> = ['1', '2', '3', '4', '5'];
const LAST_USERNAME_KEY = 'holly_tablet_last_username';
const LAST_CASHIER_KEY = 'holly_tablet_last_cashier_user';

export function TabletPinGate({ onAuthenticated, onGoToPublic }: TabletPinGateProps) {
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [envManaged, setEnvManaged] = useState(false);
  const [stores, setStores] = useState<TabletStoreOption[]>([]);
  const [terminalId, setTerminalId] = useState('CAJA02');

  // Login fields
  const [username, setUsername] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_USERNAME_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [cashierUser, setCashierUser] = useState<'1' | '2' | '3' | '4' | '5'>(() => {
    try {
      const saved = localStorage.getItem(LAST_CASHIER_KEY);
      if (saved && (CASHIER_USERS as string[]).includes(saved)) {
        return saved as '1' | '2' | '3' | '4' | '5';
      }
    } catch {
      // ignore
    }
    return '1';
  });

  // First-run setup / admin manage fields
  const [showManageModal, setShowManageModal] = useState(false);
  const [selectedStoreCode, setSelectedStoreCode] = useState('00000');
  const [setupUsername, setSetupUsername] = useState('sede72');
  const [setupPassword, setSetupPassword] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [manageSuccess, setManageSuccess] = useState<string | null>(null);
  const [manageError, setManageError] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadStatus = async () => {
    try {
      const res = await fetch('/api/tablet/auth/status');
      const data = await res.json();
      setNeedsSetup(Boolean(data.needsSetup));
      setEnvManaged(Boolean(data.envManaged));
      setTerminalId(typeof data.terminalId === 'string' ? data.terminalId : 'CAJA02');
      if (Array.isArray(data.stores)) {
        setStores(data.stores);
        const first = data.stores.find((s: TabletStoreOption) => s.storeCode === selectedStoreCode) || data.stores[0];
        if (first) {
          setSelectedStoreCode(first.storeCode);
          setSetupUsername(first.username || first.defaultUsername);
        }
      }
    } catch {
      setNeedsSetup(false);
      setError('No se pudo conectar con el servidor. Verifica la red.');
    }
  };

  useEffect(() => {
    loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectSetupStore = (code: string) => {
    setSelectedStoreCode(code);
    setManageError(null);
    setManageSuccess(null);
    const found = stores.find((s) => s.storeCode === code);
    if (found) {
      setSetupUsername(found.username || found.defaultUsername);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    if (!username.trim() || !password) {
      setError('Ingresa tu usuario de sede y contraseña.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/tablet/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          password,
          cashierUser,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.token && data.session) {
        try {
          localStorage.setItem(LAST_USERNAME_KEY, username.trim().toLowerCase());
          localStorage.setItem(LAST_CASHIER_KEY, cashierUser);
        } catch {
          // ignore
        }
        onAuthenticated(data.token, data.session as AuthenticatedTabletSession);
      } else {
        setError(data.error || 'Usuario o contraseña incorrectos.');
        if (data.needsSetup) setNeedsSetup(true);
        setPassword('');
      }
    } catch {
      setError('Error de conexión con el servidor.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInitialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    if (!setupUsername.trim() || setupPassword.length < 4 || adminPassword.length < 4) {
      setError('Completa el usuario y ambas contraseñas (mínimo 4 caracteres).');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/tablet/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeCode: selectedStoreCode,
          username: setupUsername.trim().toLowerCase(),
          password: setupPassword,
          adminPassword,
          cashierUser,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.token && data.session) {
        try {
          localStorage.setItem(LAST_USERNAME_KEY, setupUsername.trim().toLowerCase());
          localStorage.setItem(LAST_CASHIER_KEY, cashierUser);
        } catch {
          // ignore
        }
        onAuthenticated(data.token, data.session as AuthenticatedTabletSession);
      } else {
        setError(data.error || 'No se pudo guardar la configuración inicial.');
      }
    } catch {
      setError('Error de conexión al guardar la configuración.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveStoreUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setManageError(null);
    setManageSuccess(null);

    if (!adminPassword || !setupUsername.trim() || setupPassword.length < 4) {
      setManageError('Ingresa la clave maestra, el usuario y una contraseña (mínimo 4 caracteres).');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/tablet/auth/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminPassword,
          storeCode: selectedStoreCode,
          username: setupUsername.trim().toLowerCase(),
          password: setupPassword,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setManageSuccess(
          `Acceso guardado para ${data.store?.storeName || selectedStoreCode} (usuario: ${data.username}).`
        );
        setSetupPassword('');
        if (data.status && Array.isArray(data.status.stores)) {
          setStores(data.status.stores);
        } else {
          loadStatus();
        }
      } else {
        setManageError(data.error || 'No se pudo guardar el usuario de esta sede.');
      }
    } catch {
      setManageError('Error de conexión al actualizar la sede.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-holly-cream flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-holly-brown/10">
        <div className="flex flex-col items-center text-center mb-6">
          <img
            src={logoBase64}
            alt="Heladería Hollywood"
            className="h-14 w-auto object-contain mb-4"
            referrerPolicy="no-referrer"
          />
          <div className="inline-flex items-center gap-2 text-xs font-bold text-holly-orange mb-1">
            {needsSetup ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>HollyPOS · {terminalId}</span>
          </div>
          <h1 className="text-2xl font-display font-bold text-holly-brown tracking-tight">
            {needsSetup === null
              ? 'Verificando acceso...'
              : needsSetup
                ? 'Configurar primera sede'
                : 'Acceso de Empleados'}
          </h1>
          <p className="text-sm text-holly-brown/70 mt-1 max-w-xs leading-relaxed">
            {needsSetup
              ? 'Crea el usuario y contraseña de una sede y tu clave maestra para administrar las demás.'
              : 'Inicia sesión con el usuario de tu sede para cargar tu menú y enviar pedidos a Saint.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold text-center"
          >
            {error}
          </div>
        )}

        {needsSetup ? (
          <form onSubmit={handleInitialSetup} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-holly-brown mb-1.5">
                Sede inicial
              </label>
              <select
                value={selectedStoreCode}
                onChange={(e) => handleSelectSetupStore(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown focus:outline-none focus:border-holly-orange"
              >
                {stores.map((s) => (
                  <option key={s.storeCode} value={s.storeCode}>
                    {s.storeCode} · {s.storeName} ({s.storeType === 'soft' ? 'Soft' : 'Gelato'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-holly-brown mb-1.5">
                Usuario de la sede
              </label>
              <input
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                value={setupUsername}
                onChange={(e) => setSetupUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                placeholder="ej. cimasoft"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown placeholder:text-holly-brown/40 focus:outline-none focus:border-holly-orange"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-holly-brown mb-1.5">
                Contraseña de esta sede
              </label>
              <input
                type="password"
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                placeholder="Mínimo 4 caracteres"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown placeholder:text-holly-brown/40 focus:outline-none focus:border-holly-orange"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-holly-brown mb-1.5">
                Clave maestra (para crear las demás sedes)
              </label>
              <input
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Guárdala en un lugar seguro"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown placeholder:text-holly-brown/40 focus:outline-none focus:border-holly-orange"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-holly-brown mb-2">
                Usuario de estación {terminalId}
              </label>
              <div className="grid grid-cols-5 gap-2">
                {CASHIER_USERS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setCashierUser(num)}
                    className={`min-h-[44px] rounded-xl text-sm font-bold border transition-all tabular-nums ${
                      cashierUser === num
                        ? 'bg-holly-brown text-white border-holly-brown'
                        : 'bg-holly-cream text-holly-brown border-holly-brown/10 hover:border-holly-orange'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[52px] rounded-2xl bg-holly-brown text-white text-sm font-bold hover:bg-holly-orange active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {isSubmitting ? 'Guardando...' : 'Guardar acceso y entrar'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-holly-brown mb-1.5">
                Usuario de sede
              </label>
              <input
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ej. cimasoft, sede72..."
                className="w-full min-h-[48px] px-4 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown placeholder:text-holly-brown/40 focus:outline-none focus:border-holly-orange"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-holly-brown mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña"
                  className="w-full min-h-[48px] pl-4 pr-11 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown placeholder:text-holly-brown/40 focus:outline-none focus:border-holly-orange"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-holly-brown/50 hover:text-holly-brown"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-holly-brown mb-2">
                Estación {terminalId} · Usuario (1 al 5)
              </label>
              <div className="grid grid-cols-5 gap-2">
                {CASHIER_USERS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setCashierUser(num)}
                    className={`min-h-[46px] rounded-xl text-sm font-bold border transition-all tabular-nums ${
                      cashierUser === num
                        ? 'bg-holly-brown text-white border-holly-brown shadow-sm'
                        : 'bg-holly-cream text-holly-brown border-holly-brown/10 hover:border-holly-orange'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={needsSetup === null || isSubmitting}
              className="w-full min-h-[52px] rounded-2xl bg-holly-brown text-white text-sm font-bold hover:bg-holly-orange active:scale-[0.98] transition-all disabled:opacity-45"
            >
              {isSubmitting ? 'Ingresando...' : 'Iniciar sesión en Tablet'}
            </button>
          </form>
        )}

        <div className="mt-5 pt-4 border-t border-holly-brown/10 flex flex-wrap items-center justify-between gap-2.5">
          {onGoToPublic ? (
            <button
              type="button"
              onClick={onGoToPublic}
              className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-semibold text-holly-brown/70 hover:text-holly-brown whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Web pública</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 shrink-0">
            {!needsSetup && !envManaged && (
              <button
                type="button"
                onClick={() => {
                  setManageError(null);
                  setManageSuccess(null);
                  setShowManageModal(true);
                }}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-holly-brown/15 bg-white text-xs font-bold text-holly-brown/80 hover:border-holly-orange hover:text-holly-brown transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Sedes</span>
              </button>
            )}
            <PWAInstallButton label="Instalar" />
          </div>
        </div>
      </div>

      {/* Admin modal to register/update store credentials */}
      {showManageModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-holly-brown/10 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-display font-bold text-holly-brown">
                  Configurar accesos por sede
                </h2>
                <p className="text-xs text-holly-brown/65 mt-0.5">
                  Crea o actualiza el usuario y contraseña de cualquier sucursal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowManageModal(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-holly-brown/60 hover:bg-holly-cream"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {manageError && (
              <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {manageError}
              </div>
            )}
            {manageSuccess && (
              <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{manageSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSaveStoreUser} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-holly-brown mb-1">
                  Clave maestra administradora
                </label>
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Ingresa tu clave maestra"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-holly-brown/15 text-sm text-holly-brown focus:outline-none focus:border-holly-orange"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-holly-brown mb-1">
                  Sede (CodSucu)
                </label>
                <select
                  value={selectedStoreCode}
                  onChange={(e) => handleSelectSetupStore(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-holly-brown/15 bg-white text-sm text-holly-brown focus:outline-none focus:border-holly-orange"
                >
                  {stores.map((s) => (
                    <option key={s.storeCode} value={s.storeCode}>
                      {s.storeCode} · {s.storeName} {s.configured ? '✓' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-holly-brown mb-1">
                  Usuario de la sede
                </label>
                <input
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={setupUsername}
                  onChange={(e) => setSetupUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                  placeholder="ej. farmavid"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-holly-brown/15 text-sm text-holly-brown focus:outline-none focus:border-holly-orange"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-holly-brown mb-1">
                  Nueva contraseña para esta sede
                </label>
                <input
                  type="password"
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Mínimo 4 caracteres"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-holly-brown/15 text-sm text-holly-brown focus:outline-none focus:border-holly-orange"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[48px] rounded-2xl bg-holly-orange text-white text-sm font-bold hover:bg-holly-brown transition-colors disabled:opacity-50"
              >
                {isSubmitting ? 'Guardando...' : 'Guardar usuario de sede'}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-holly-brown/10">
              <p className="text-xs font-bold text-holly-brown mb-2.5">
                Archivos para el programador (Saint)
              </p>
              <a
                href="/guia-saint"
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 mb-2 rounded-xl bg-holly-brown text-white text-xs font-bold hover:bg-holly-orange transition-colors"
              >
                <span>Ver Guía v2 en pantalla (o imprimir PDF)</span>
              </a>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href="/api/docs/saint-pdf?download=1"
                  download="guia-conexion-saint-hollywood.pdf"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl border border-holly-brown/15 bg-holly-cream text-xs font-bold text-holly-brown hover:border-holly-orange transition-colors"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>PDF Guía v2</span>
                </a>
                <a
                  href="/api/docs/saint-json?download=1"
                  download="ejemplo-pedido-saint-v2.json"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl border border-holly-brown/15 bg-holly-cream text-xs font-bold text-holly-brown hover:border-holly-orange transition-colors"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>JSON v2</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
