import { useEffect, useState } from 'react'
import { MAKS_KLOKKEAVVIK } from '../lib/engangsloype'

/** Sekundene som «+27 s», «−1:05». */
export function visAvvik(sek: number): string {
  const tegn = sek < 0 ? '−' : '+'
  const s = Math.abs(Math.round(sek))
  if (s < 60) return `${tegn}${s} s`
  const t = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return t > 0 ? `${tegn}${t}:${String(m).padStart(2, '0')}:${ss}` : `${tegn}${m}:${ss}`
}

/**
 * Klokkeavviket i en engangsløype på eget kart med stemplinger
 * (lib/stemplingsmerker.ts): sekunder som legges til stemplingene før de
 * settes på sporet. Kartarkivet foreslår et; løperen flytter alle merkene
 * like mye til de står der hen vet at postene var.
 */
export function Klokkeavvikpanel({
  verdi,
  forslag,
  onEndre,
  onLeggPoster,
}: {
  verdi: number
  forslag: number
  onEndre: (sek: number) => void
  /**
   * «Legg postene på merkene» (lib/postforslag.ts): setter postene der
   * løperen trolig var ved hver stempling. Gir det som skjedde, til kortet.
   */
  onLeggPoster?: () => string
}) {
  const [tekst, setTekst] = useState(String(verdi))
  const [kvittering, setKvittering] = useState<string | null>(null)
  useEffect(() => setTekst(String(verdi)), [verdi])
  const sett = (v: number) => {
    if (!Number.isFinite(v)) return
    onEndre(Math.max(-MAKS_KLOKKEAVVIK, Math.min(MAKS_KLOKKEAVVIK, Math.round(v))))
  }
  return (
    <div className="klokkeavvik-kort" role="group" aria-label="Klokkeavvik">
      <span
        className="klokkeavvik-tittel"
        title="Sekunder som legges til stemplingene før de settes på sporet. Flytt merkene til de står der postene var."
      >
        Klokkeavvik {visAvvik(verdi)}
      </span>
      <div className="klokkeavvik-knapper">
        <button type="button" onClick={() => sett(verdi - 10)} aria-label="10 sekunder tidligere">
          −10
        </button>
        <button type="button" onClick={() => sett(verdi - 1)} aria-label="Ett sekund tidligere">
          −1
        </button>
        <input
          type="number"
          inputMode="numeric"
          step={1}
          aria-label="Klokkeavvik i sekunder"
          value={tekst}
          onChange={(e) => setTekst(e.target.value)}
          onBlur={() => sett(Number(tekst))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') sett(Number(tekst))
          }}
        />
        <button type="button" onClick={() => sett(verdi + 1)} aria-label="Ett sekund senere">
          +1
        </button>
        <button type="button" onClick={() => sett(verdi + 10)} aria-label="10 sekunder senere">
          +10
        </button>
      </div>
      {verdi !== forslag && (
        <button type="button" className="lenkeknapp" onClick={() => sett(forslag)}>
          Tilbake til forslaget ({visAvvik(forslag)})
        </button>
      )}
      {onLeggPoster && (
        <button
          type="button"
          title="Setter postene der løperen trolig var ved hver stempling: det roligste punktet på sporet like rundt stemplingstiden. Poster som finnes fra før, flyttes."
          onClick={() => setKvittering(onLeggPoster())}
        >
          Legg postene på merkene
        </button>
      )}
      {kvittering && (
        <span className="klokkeavvik-kvittering" role="status">
          {kvittering}
        </span>
      )}
    </div>
  )
}
