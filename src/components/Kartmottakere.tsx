import { useEffect, useState } from 'react'
import type { Mottakertreff } from '../lib/kartarkiv'
import { type ServerConfig, søkKartmottakere } from '../lib/server'

/** Nøkkelen til en mottaker eller et treff: bruker-id-en, ellers medlemmet. */
export function mottakernøkkel(m: Mottakertreff): string {
  return m.brukerId !== undefined ? `b:${m.brukerId}` : `e:${m.eksternId}`
}

/**
 * «Gi kartet til enkelte»: brukerne som har fått akkurat dette kartet i
 * kartarkivet, og et søk etter flere. De ser og bruker kartet uansett hvem
 * det ellers er synlig for, uten å kunne endre det. Eieren av tilstanden
 * lagrer: med en gang for et kart i arkivet, med opplastingen for et nytt.
 */
export function Kartmottakere({
  config,
  mottakere,
  utenOmriss,
  disabled,
  onGi,
  onTa,
}: {
  config: ServerConfig
  mottakere: Mottakertreff[]
  /** Et kart som ikke er georeferert, kan ikke gis til andre. */
  utenOmriss: boolean
  disabled: boolean
  onGi: (m: Mottakertreff) => void
  onTa: (m: Mottakertreff) => void
}) {
  const [søk, setSøk] = useState('')
  const [treff, setTreff] = useState<Mottakertreff[] | null>(null)
  const [feil, setFeil] = useState<string | null>(null)

  // Søker når det har vært stille i feltet en liten stund, ikke per tastetrykk.
  useEffect(() => {
    const tekst = søk.trim()
    setTreff(null)
    setFeil(null)
    if (tekst.length < 2) return
    let avbrutt = false
    const tidtaker = setTimeout(() => {
      søkKartmottakere(config, tekst)
        .then((svar) => {
          if (!avbrutt) setTreff(svar)
        })
        .catch((err: unknown) => {
          if (!avbrutt) setFeil(err instanceof Error ? err.message : String(err))
        })
    }, 250)
    return () => {
      avbrutt = true
      clearTimeout(tidtaker)
    }
  }, [config, søk])

  const har = new Set(mottakere.map(mottakernøkkel))
  const nye = treff?.filter((t) => !har.has(mottakernøkkel(t)))

  return (
    <div className="felt">
      <label htmlFor="kartmottakersok">Gi kartet til enkelte brukere</label>
      {mottakere.length > 0 && (
        <ul className="tilgangsliste" aria-label="Har fått kartet">
          {mottakere.map((m) => (
            <li key={mottakernøkkel(m)}>
              <span>{m.navn}</span>
              <button
                type="button"
                className="liten"
                disabled={disabled}
                aria-label={`Ta kartet fra ${m.navn}`}
                onClick={() => onTa(m)}
              >
                Ta bort
              </button>
            </li>
          ))}
        </ul>
      )}
      {utenOmriss ? (
        <p className="hjelp">Kartet må være georeferert før det kan gis til andre.</p>
      ) : (
        <>
          <input
            id="kartmottakersok"
            type="search"
            autoComplete="off"
            placeholder="Søk etter navn"
            value={søk}
            disabled={disabled}
            onChange={(e) => setSøk(e.target.value)}
          />
          {nye && nye.length === 0 && (
            <p className="hjelp">
              {treff!.length > 0 ? 'Alle som passer, har alt fått kartet.' : 'Fant ingen med det navnet.'}
            </p>
          )}
          {nye && nye.length > 0 && (
            <ul className="tilgangsliste" aria-label="Treff">
              {nye.map((m) => (
                <li key={mottakernøkkel(m)}>
                  <span>
                    {m.navn}
                    {m.eksternId !== undefined && (
                      <small className="svak"> · har ikke logget inn ennå</small>
                    )}
                  </span>
                  <button
                    type="button"
                    className="liten"
                    disabled={disabled}
                    aria-label={`Gi kartet til ${m.navn}`}
                    onClick={() => {
                      onGi(m)
                      setSøk('')
                    }}
                  >
                    Gi kartet
                  </button>
                </li>
              ))}
            </ul>
          )}
          {feil && <p className="feil">{feil}</p>}
          <p className="hjelp">
            De ser kartet og kan lage løp med det, også uten tilgang til resten av kartarkivet. De
            kan ikke endre det.
          </p>
        </>
      )}
    </div>
  )
}
