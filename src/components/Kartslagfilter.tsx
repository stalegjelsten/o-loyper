import { type Arkivkart, KARTSLAG, type Kartslag, kartslag } from '../lib/kartarkiv'

export interface KartslagfilterProps {
  /** Alle kartene, til tallet bak hvert slag. */
  kart: Pick<Arkivkart, 'norm' | 'målestokk'>[]
  /** Slaget som vises, eller `null` for alle. */
  valgt: Kartslag | null
  onVelg: (slag: Kartslag | null) => void
}

/**
 * Skog, sprint og annet i kartarkivet: knappene er både filteret og
 * tegnforklaringen til fargene i oversiktskartet (`slagfarge`). Et trykk på
 * slaget som er valgt, viser alle igjen. Se `kartslag` i `lib/kartarkiv.ts`.
 */
export function Kartslagfilter({ kart, valgt, onVelg }: KartslagfilterProps) {
  const antall = (slag: Kartslag) => kart.filter((k) => kartslag(k) === slag).length
  return (
    <div className="kartslagfilter" role="group" aria-label="Vis kartene">
      <button type="button" aria-pressed={valgt === null} onClick={() => onVelg(null)}>
        Alle <small>{kart.length}</small>
      </button>
      {KARTSLAG.map((s) => (
        <button
          key={s.verdi}
          type="button"
          aria-pressed={valgt === s.verdi}
          onClick={() => onVelg(valgt === s.verdi ? null : s.verdi)}
        >
          <span className="kartslag-prikk" style={{ background: s.farge }} aria-hidden />
          {s.navn} <small>{antall(s.verdi)}</small>
        </button>
      ))}
    </div>
  )
}
