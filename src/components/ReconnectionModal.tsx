import { ReconnectionReport } from '../types/world';

interface ReconnectionModalProps {
  report: ReconnectionReport;
  onClose: () => void;
}

export function ReconnectionModal({ report, onClose }: ReconnectionModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a0f]/82 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-[#f3ede0]/15 bg-[#101822] text-[#f3ede0]">
        <div className="border-b border-[#f3ede0]/10 px-6 py-4">
          <p className="text-xs text-[#d99b38]">Rapport de reconnexion</p>
          <h2 className="mt-1 font-display text-xl font-semibold text-[#f8f3e8]">
            {report.worldName} a continué d’évoluer
          </h2>
          <p className="mt-1 text-xs text-[#f3ede0]/60 font-mono-tabular">
            Absence : {report.realMinutesAway} min · +{report.yearsSimulated} ans simulés (an {report.previousYear} → an {report.newYear})
          </p>
        </div>

        <div className="space-y-4 p-6">
          <div className="grid grid-cols-3 gap-4 border-b border-[#f3ede0]/10 pb-4 text-center">
            <div>
              <div className="font-mono-tabular text-xl font-semibold text-[#f8f3e8]">
                {report.births}
              </div>
              <div className="text-[11px] text-[#f3ede0]/55">Naissances</div>
            </div>
            <div>
              <div className="font-mono-tabular text-xl font-semibold text-[#f8f3e8]">
                {report.deaths}
              </div>
              <div className="text-[11px] text-[#f3ede0]/55">Décès</div>
            </div>
            <div>
              <div className="font-mono-tabular text-xl font-semibold text-[#d99b38]">
                {report.villagesFounded}
              </div>
              <div className="text-[11px] text-[#f3ede0]/55">Villages fondés</div>
            </div>
          </div>

          {report.newMilestones.length > 0 && (
            <div>
              <p className="text-xs font-medium text-[#d99b38]">Cycles historiques atteints</p>
              <div className="mt-2 space-y-2">
                {report.newMilestones.map((m) => (
                  <div key={m.id} className="text-xs text-[#f3ede0]/85">
                    <span className="font-semibold text-[#f8f3e8]">An {m.year} · {m.title}</span>
                    <p className="mt-0.5 text-[#f3ede0]/65">{m.majorShift}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {report.highlights.length > 0 && (
            <div>
              <p className="text-xs font-medium text-[#f3ede0]/65">Faits marquants</p>
              <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto atlas-scroll text-xs text-[#f3ede0]/80">
                {report.highlights.map((h) => (
                  <li key={h.id}>
                    <span className="font-mono-tabular text-[#f3ede0]/50">An {h.year} · </span>
                    <span>{h.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              onClick={onClose}
              className="rounded-lg bg-[#d99b38] px-5 py-2.5 text-xs font-semibold text-[#0b1118] transition-colors hover:bg-[#e7ad4f]"
            >
              Reprendre l’observation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
