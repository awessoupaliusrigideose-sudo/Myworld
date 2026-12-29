import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="pointer-events-none fixed bottom-16 left-3 z-40 flex items-center gap-2 rounded-lg border border-[#d99b38]/40 bg-[#121a24]/95 px-3 py-1.5 text-xs font-medium text-[#f3ede0] backdrop-blur-md sm:bottom-4 sm:left-auto sm:right-4">
      <WifiOff className="h-3.5 w-3.5 text-[#d99b38]" />
      <span>Mode hors ligne · Sauvegarde locale active</span>
    </div>
  );
}
