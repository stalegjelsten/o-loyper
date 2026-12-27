import { useState } from 'react'
import { type Løpsløype, type Løpsresultat, stemplingsposter, tidTekst } from '../lib/klokkelop'
import { lesTid, type Resultatendring } from '../lib/resultatretting'

/**
 * Å rette et resultat i et klokkeløp: navnet, løypa, klassen og tidene ved
 * postene, eller slette det. Vises under tabellen resultatet står i.
 */
export function Resultatretting({
  resultat: r,
  løyper,
  jobber,
  onLagre,
  onSlett,
  onLukk,
}: {
  /** Resultatet slik serveren har det: tidene er fra start, med pausene i en intervalløype. */
  resultat: Løpsresultat
  løyper: readonly Løpsløype[]
  jobber: boolean
  onLagre: (endring: Resultatendring) => void
  onSlett: () => void
  onLukk: () => void
}) {
  const [navn, setNavn] = useState(r.navn)
  const [løype, setLøype] = useState(r.løype)
  const [klasse, setKlasse] = useState(r.klasse ?? '')
  const [tider, setTider] = useState(() => r.tider.map((t) => (t === null ? '' : tidTekst(t))))
  const [godkjent, setGodkjent] = useState<ReadonlySet<number>>(() => new Set(r.godkjent ?? []))
  const valgt = løyper.find((l) => l.id === løype)
  const klasser = valgt?.klasser ?? []
  const flyttes = løype !== r.løype
  const poster = valgt && !flyttes ? stemplingsposter(valgt) : []
  const siste = r.tider.length - 1

  const lest = tider.map(lesTid)
  const ugyldig = !flyttes && lest.some((t) => t === undefined)
  const nå = lest.map((t) => t ?? null)
  const endredeTider = nå.some((t, i) => t !== r.tider[i])
  const godkjente = [...godkjent].filter((i) => nå[i] === null && i !== siste).sort((a, b) => a - b)
  const endretGodkjent = godkjente.join() !== (r.godkjent ?? []).join()
  let sist = 0
  const stiger = nå.every((t) => t === null || (t >= sist && ((sist = t), true)))

  const endring: Resultatendring = {
    ...(navn.trim() && navn.trim() !== r.navn ? { navn: navn.trim() } : {}),
    ...(flyttes ? { løype } : {}),
    ...(klasser.length > 1 && klasse && (flyttes || klasse !== r.klasse) ? { klasse } : {}),
    ...(!flyttes && (endredeTider || endretGodkjent) ? { tider: nå, godkjent: godkjente } : {}),
  }
  const kanLagre = !jobber && navn.trim().length > 0 && !ugyldig && Object.keys(endring).length > 0
  const id = `retting-${r.id}`

  return (
    <form
      className="kort klokkelop-retting"
      aria-label={`Rett resultatet til ${r.navn}`}
      onSubmit={(e) => {
        e.preventDefault()
        if (kanLagre) onLagre(endring)
      }}
    >
      <div className="klokkelop-retting-felt">
        <label htmlFor={`${id}-navn`}>
          Navn
          <input id={`${id}-navn`} value={navn} maxLength={60} autoFocus onChange={(e) => setNavn(e.target.value)} />
        </label>
        {løyper.length > 1 && (
          <label htmlFor={`${id}-løype`}>
            Løype
            <select
              id={`${id}-løype`}
              value={løype}
              onChange={(e) => {
                setLøype(e.target.value)
                const til = løyper.find((l) => l.id === e.target.value)?.klasser ?? []
                if (!til.includes(klasse)) setKlasse(til[0] ?? '')
              }}
            >
              {løyper.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.navn}
                </option>
              ))}
            </select>
          </label>
        )}
        {klasser.length > 1 && (
          <label htmlFor={`${id}-klasse`}>
            Klasse
            <select id={`${id}-klasse`} value={klasse} onChange={(e) => setKlasse(e.target.value)}>
              {!klasse && <option value="">Uten klasse</option>}
              {klasser.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      {flyttes ? (
        <p className="hjelp">
          Postene løypene har felles, beholder tidene, og resten leses av sporet når løperen har et.
        </p>
      ) : (
        <>
          <ol className="klokkelop-retting-poster">
            {poster.map((p, i) => {
              const post = p[3] === 'm' ? 'Mål' : `${i + 1} · ${p[0]}`
              return (
                <li key={i}>
                  <label htmlFor={`${id}-${i}`}>{post}</label>
                  <input
                    id={`${id}-${i}`}
                    value={tider[i] ?? ''}
                    placeholder="mangler"
                    inputMode="numeric"
                    aria-invalid={lest[i] === undefined}
                    onChange={(e) => setTider(tider.map((t, j) => (j === i ? e.target.value : t)))}
                  />
                  {nå[i] === null && i !== siste && (
                    <label className="avkryss">
                      <input
                        type="checkbox"
                        checked={godkjent.has(i)}
                        onChange={(e) => {
                          const ny = new Set(godkjent)
                          if (e.target.checked) ny.add(i)
                          else ny.delete(i)
                          setGodkjent(ny)
                        }}
                      />
                      Godkjent
                    </label>
                  )}
                </li>
              )
            })}
          </ol>
          {ugyldig && <p className="feil">Skriv tiden som 12:34, eller 1:02:03 over en time.</p>}
          {!ugyldig && !stiger && !valgt?.poeng && (
            <p className="hjelp">Tidene stiger ikke gjennom løypa, og løperen får da ingen plass.</p>
          )}
          <p className="hjelp">
            Tidene er fra start{valgt?.drag ? ', med pausene' : ''}. «Godkjent» gir løperen posten uten
            tid: sluttiden teller, men ikke strekkene til og fra posten. Målet må ha en tid.
          </p>
        </>
      )}

      <div className="knapperad">
        <button type="submit" className="primar" disabled={!kanLagre}>
          Lagre
        </button>
        <button type="button" disabled={jobber} onClick={onLukk}>
          Avbryt
        </button>
        {r.rettelse && (
          <button type="button" disabled={jobber} onClick={() => onLagre({ nullstill: true })}>
            Fjern rettelsene
          </button>
        )}
        <button
          type="button"
          className="fare"
          disabled={jobber}
          onClick={() => {
            const mer =
              r.kilde === 'eventor'
                ? 'Løperen kommer tilbake hvis brikketidene hentes på nytt.'
                : 'Sporet slettes også, og det kan ikke angres.'
            if (confirm(`Slette resultatet til ${r.navn}? ${mer}`)) onSlett()
          }}
        >
          Slett resultatet
        </button>
      </div>
    </form>
  )
}
