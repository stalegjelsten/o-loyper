import { Check, Map as MapIcon, MapPinned, Plus, Route, Sparkles, type LucideIcon } from 'lucide-react'
import { MODULER, ordnet, type Modul } from '../lib/moduler'

const IKON: Record<Modul, LucideIcon> = {
  kart: MapIcon,
  poster: MapPinned,
  løyper: Route,
  spesialkart: Sparkles,
}

/**
 * Modulene som kort med +: et trykk tar modulen med, et trykk til tar den ut.
 * Står på startsida første gang, bak «Nytt», og i «Moduler» i menyen bak
 * tittelen. Se `lib/moduler.ts`.
 */
export function Modulvalg({
  valgt,
  onEndre,
  låst = {},
}: {
  valgt: readonly Modul[]
  onEndre: (moduler: Modul[]) => void
  /** Moduler som ikke kan velges nå, med hvorfor. */
  låst?: Partial<Record<Modul, string>>
}) {
  const bytt = (id: Modul) =>
    onEndre(ordnet(valgt.includes(id) ? valgt.filter((m) => m !== id) : [...valgt, id]))
  return (
    <div className="modulvalg" role="group" aria-label="Moduler">
      {MODULER.map((m) => {
        const Ikon = IKON[m.id]
        const på = valgt.includes(m.id)
        const hvorfor = låst[m.id]
        return (
          <button
            key={m.id}
            type="button"
            className={`modul ${på ? 'valgt' : ''}`}
            aria-pressed={på}
            disabled={Boolean(hvorfor)}
            data-omvisning={`modul-${m.id}`}
            onClick={() => bytt(m.id)}
          >
            <span className="modul-topp">
              <Ikon aria-hidden="true" className="modul-ikon" />
              <strong>{m.navn}</strong>
              <span className="modul-merke" aria-hidden="true">
                {på ? <Check /> : <Plus />}
              </span>
            </span>
            <span className="modul-passer">{hvorfor ?? m.passer}</span>
            <span className="modul-kan">
              {m.kan.map((k) => (
                <span key={k}>{k}</span>
              ))}
            </span>
          </button>
        )
      })}
    </div>
  )
}
