import { useCallback, useMemo, useRef, useState } from 'react'
import { grunnløyper, type Klokkeløp, MAKS_TILDELTE, type Tildelt } from '../lib/klokkelop'
import { listaAvTildelingen, tildelingAvLista } from '../lib/klokkelopgafling'
import { listeinnhold, type Listeløper, type Løperlister } from '../lib/loperliste'
import { Løperliste } from './Loperliste'

/**
 * Gaflingene i et klokkeløp fordelt på løperne på forhånd. Klokka som kobler
 * seg til med navnet, får gaflingen øverst i lista over løyper; de andre velger
 * selv. Hver endring lagres med en gang, med hele lista (`Klokkeløp.tildeling`).
 * Løperlista i arrangementet følger med når løpet lages, og kan hentes igjen.
 */
export function Gaflingstildeling({
  løp,
  løperlister,
  onSett,
}: {
  løp: Pick<Klokkeløp, 'id' | 'tittel' | 'løyper' | 'tildeling'>
  løperlister?: Løperlister
  /** Lagrer tildelingen. Svarer om det gikk. */
  onSett: (tildeling: Tildelt[]) => Promise<boolean>
}) {
  const gaflede = useMemo(() => grunnløyper(løp.løyper).filter((g) => g.varianter[0].gafling), [løp.løyper])
  const [valgt, setValgt] = useState<string | null>(null)
  const løype = gaflede.find((g) => g.id === valgt) ?? gaflede[0]
  const alle = løp.tildeling
  const løpere = useMemo(() => (løype ? listaAvTildelingen(alle ?? [], løype.varianter) : []), [alle, løype])
  const koder = useMemo(() => løype?.varianter.flatMap((v) => v.gafling?.kode ?? []) ?? [], [løype])

  // Én endring om gangen til serveren: kommer to fram i feil rekkefølge, ville
  // den eldste blitt stående.
  const kø = useRef<Promise<unknown>>(Promise.resolve())
  const nyeste = useRef({ alle, onSett })
  nyeste.current = { alle, onSett }
  const lagre = useCallback(
    (neste: Listeløper[]) => {
      const varianter = løype!.varianter
      const iLøypa = new Set(varianter.map((v) => v.id))
      const sendt = kø.current.then(() => {
        const { alle: nå, onSett: send } = nyeste.current
        return send([...(nå ?? []).filter((t) => !iLøypa.has(t.løype)), ...tildelingAvLista(neste, varianter)])
      })
      kø.current = sendt.catch(() => undefined)
      return sendt
    },
    [løype],
  )

  if (!løype) return null
  const andre = (alle ?? []).length - løpere.length
  const iLista = tildelingAvLista(løperlister?.[løype.id] ?? [], løype.varianter)
  const somLista = listaAvTildelingen(iLista, løype.varianter)
  const ulik = listeinnhold(somLista) !== listeinnhold(løpere)
  return (
    <div data-omvisning="klokkelop-gaflinger">
      {gaflede.length > 1 && (
        <div className="felt">
          <label htmlFor={`gaflinger-${løp.id}`}>Løype</label>
          <select id={`gaflinger-${løp.id}`} value={løype.id} onChange={(e) => setValgt(e.target.value)}>
            {gaflede.map((g) => (
              <option key={g.id} value={g.id}>
                {g.navn}
              </option>
            ))}
          </select>
        </div>
      )}
      <p className="hjelp">
        Når løperen taster koden, står gaflingen hens øverst på klokka, merket «Din». Navnet må være det som står i
        klokkeappen, og må stå der før koden tastes. De som ikke står her, velger gafling selv. Velger noen feil, retter
        serveren det av sporet etterpå.
      </p>
      {iLista.length > 0 && ulik && (
        <p>
          <button className="liten" onClick={() => void lagre(somLista)}>
            Hent løperlista fra arrangementet ({iLista.length === 1 ? '1 løper' : `${iLista.length} løpere`})
          </button>
        </p>
      )}
      <Løperliste
        key={løype.id}
        løpere={løpere}
        koder={koder}
        maks={MAKS_TILDELTE - andre}
        kreverNavn
        filnavn={`${løp.tittel} ${løype.navn} løpere`.replace(/[\\/:*?"<>|]+/g, '-')}
        onEndre={lagre}
      />
    </div>
  )
}
