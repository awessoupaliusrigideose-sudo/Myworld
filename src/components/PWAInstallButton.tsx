import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`flex items-center gap-1.5 rounded-lg border border-[#d99b38]/40 bg-[#101924]/85 text-[#f3ede0] transition-colors hover:border-[#d99b38] hover:bg-[#172332] whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs font-medium' : 'px-4 py-3 text-sm font-medium'
        }`}
      >
        {isIOS ? (
          <Smartphone className="h-4 w-4 text-[#d99b38]" />
        ) : (
          <Download className="h-4 w-4 text-[#d99b38]" />
        )}
        <span>{isInstallable ? 'Installer l’app' : 'Ajouter à l’écran'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#060a0f]/82 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-xl border border-[#f3ede0]/15 bg-[#101822] p-6 text-[#f3ede0]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#f8f3e8]">
                Jouer hors ligne sur votre appareil
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fermer"
                className="rounded p-1.5 text-[#f3ede0]/60 hover:bg-[#f3ede0]/10 hover:text-[#f3ede0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2 text-xs leading-relaxed text-[#f3ede0]/85">
                <li>1. Appuyez sur le bouton <strong>Partager</strong> dans Safari.</li>
                <li>2. Faites défiler et sélectionnez <strong>Sur l’écran d’accueil</strong>.</li>
                <li>3. Ouvrez <strong>Genesis</strong> depuis votre écran d’accueil : le jeu reste jouable sans connexion.</li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2 text-xs leading-relaxed text-[#f3ede0]/85">
                <li>1. Ouvrez le menu de votre navigateur (Chrome, Edge ou Android).</li>
                <li>2. Choisissez <strong>Installer l’application</strong> ou <strong>Ajouter à l’écran d’accueil</strong>.</li>
                <li>3. Une fois les fichiers mis en cache, vous pourrez jouer et sauvegarder en local sans connexion Google ni internet.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-[#d99b38] py-2.5 text-xs font-semibold text-[#0b1118] transition-colors hover:bg-[#e7ad4f]"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
