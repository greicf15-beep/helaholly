import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  label = 'Instalar App',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-holly-orange text-white text-xs font-bold whitespace-nowrap shrink-0 hover:bg-holly-brown transition-colors active:scale-[0.98] ${className}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-holly-brown/20 bg-white text-holly-brown text-xs font-bold whitespace-nowrap shrink-0 hover:border-holly-orange hover:text-holly-orange transition-colors ${className}`}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Instalar en iPad</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-holly-brown/10">
              <div className="flex items-start justify-between gap-4 mb-3">
                <h3 className="text-lg font-display font-bold text-holly-brown">
                  Instalar en iPad / iPhone
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-holly-brown/60 hover:bg-holly-cream"
                  aria-label="Cerrar instrucciones"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-holly-brown/80 leading-relaxed">
                1. Toca el botón <strong>Compartir</strong> en la barra de Safari.<br />
                2. Desliza hacia abajo y selecciona <strong>Agregar a pantalla de inicio</strong>.<br />
                3. Confirma para abrir <strong>HollyPOS</strong> a pantalla completa.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[48px] rounded-2xl bg-holly-brown text-white text-sm font-bold hover:bg-holly-orange transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
