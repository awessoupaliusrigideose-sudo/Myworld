import { User } from 'firebase/auth';
import { FolderOpen, LogIn, LogOut, Plus, Settings, Shield } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface MainMenuProps {
  user: User | null;
  isAdmin: boolean;
  authLoading: boolean;
  onNewWorld: () => void;
  onOpenWorlds: () => void;
  onOpenSettings: () => void;
  onOpenAdmin: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  authError: string | null;
}

export function MainMenu({
  user,
  isAdmin,
  authLoading,
  onNewWorld,
  onOpenWorlds,
  onOpenSettings,
  onOpenAdmin,
  onSignIn,
  onSignOut,
  authError,
}: MainMenuProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between bg-gradient-to-r from-[#080e14]/92 via-[#080e14]/68 to-[#080e14]/20 p-6 sm:p-12">
      {/* Top minimal bar */}
      <div className="pointer-events-auto flex items-center justify-between gap-4">
        <div className="font-display text-sm tracking-[0.22em] text-[#f3ede0]/85 whitespace-nowrap">
          Genesis World
        </div>

        <div className="flex items-center gap-2.5">
          {isAdmin && (
            <button
              onClick={onOpenAdmin}
              className="flex items-center gap-1.5 rounded-lg border border-[#d99b38]/55 bg-[#d99b38]/15 px-3 py-2 text-xs font-semibold text-[#f0be59] transition-colors hover:bg-[#d99b38]/25 whitespace-nowrap shrink-0"
            >
              <Shield className="h-3.5 w-3.5" />
              Administration
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-2.5 text-xs text-[#f3ede0]/80">
              <span className="hidden sm:inline truncate max-w-[160px]">
                {user.displayName || 'Créateur'}
              </span>
              <button
                onClick={onSignOut}
                className="flex items-center gap-1.5 rounded-lg border border-[#f3ede0]/15 bg-[#0f1722]/80 px-3 py-2 text-xs font-medium text-[#f3ede0]/90 transition-colors hover:border-[#f3ede0]/35 hover:bg-[#172231] whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                Déconnexion
              </button>
            </div>
          ) : (
            <button
              onClick={onSignIn}
              disabled={authLoading}
              className="flex items-center gap-1.5 rounded-lg border border-[#f3ede0]/20 bg-[#0f1722]/80 px-3.5 py-2 text-xs font-medium text-[#f3ede0] transition-colors hover:border-[#d99b38]/60 hover:bg-[#172231] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5 text-[#d99b38]" />
              Connexion Google
            </button>
          )}
        </div>
      </div>

      {/* Main focal title & actions */}
      <div className="pointer-events-auto max-w-xl">
        <h1 className="font-display text-[clamp(2.5rem,5.4vw,4.6rem)] font-bold leading-[1.04] tracking-tight text-[#f8f3e8] [text-wrap:balance]">
          Genesis World
        </h1>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#f3ede0]/78">
          Façonnez des continents vivants, observez les premiers habitants bâtir leurs cités et suivez l’évolution des civilisations au fil des siècles — en ligne ou hors ligne, même sans compte Google.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            onClick={onNewWorld}
            className="flex items-center gap-2 rounded-lg bg-[#d99b38] px-6 py-3 text-sm font-semibold text-[#0b1118] transition-all hover:bg-[#e7ad4f] active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Nouveau monde
          </button>

          <button
            onClick={onOpenWorlds}
            className="flex items-center gap-2 rounded-lg border border-[#f3ede0]/20 bg-[#101924]/85 px-5 py-3 text-sm font-medium text-[#f3ede0] transition-colors hover:border-[#f3ede0]/40 hover:bg-[#172332] whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-4 w-4 text-[#d99b38]" />
            Charger / Sauvegardes
          </button>

          <PWAInstallButton />

          <button
            onClick={onOpenSettings}
            className="flex items-center gap-2 rounded-lg border border-[#f3ede0]/12 bg-[#101924]/70 px-4 py-3 text-sm font-medium text-[#f3ede0]/85 transition-colors hover:border-[#f3ede0]/30 hover:bg-[#172332] whitespace-nowrap shrink-0"
          >
            <Settings className="h-4 w-4" />
            Paramètres
          </button>
        </div>

        {authError && (
          <p className="mt-4 text-xs text-[#e37d7d]">{authError}</p>
        )}
      </div>

      {/* Subtle footer metadata (no pill boxes) */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#f3ede0]/50">
        <span>Jouable sans connexion Google</span>
        <span aria-hidden="true">·</span>
        <span>Sauvegardes locales & export JSON</span>
        <span aria-hidden="true">·</span>
        <span>{user ? (isAdmin ? 'Session administrateur vérifiée' : 'Sauvegarde cloud active') : 'Mode invité hors ligne prêt'}</span>
      </div>
    </div>
  );
}
