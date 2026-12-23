import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Grunneierliste } from './Grunneiere'
import { Dialog } from './Dialog'
import {
  annenKlubb,
  type Arkivkart,
  KARTSLAG,
  type Kartslag,
  kartslag,
  normnavn,
  slagfarge,
  søketekst,
} from '../lib/kartarkiv'
import { målestokkTekst } from '../lib/kartnorm'
import { Kartslagfilter } from './Kartslagfilter'
import { AndreKlubberBryter, medAndreKlubber, useAndreKlubber } from './AndreKlubber'
import { lazyNamed } from './lazyNamed'
const KartarkivKart = lazyNamed(() => import('./KartarkivKart'), 'KartarkivKart')

export interface KartarkivVelgerProps {
  /** Kartene i kartarkivet den innloggede ser. */
  kart: Arkivkart[]
  /** Kartet som alt er valgt som bakgrunnskart, og står merket når velgeren åpnes. */
  valgt?: string | null
  /** Henter kartet og tar det inn som bakgrunnskart. */
  onBruk: (id: string) => void
  onClose: () => void
}

/** Hvordan kartene vises: bare tabellen, eller oversiktskartet ved siden av den. */
export type Arkivvisning = 'tabell' | 'kart'

const VISNING_NØKKEL = 'kartarkiv.visning'

function lesVisning(): Arkivvisning | null {
  try {
    const v = localStorage.getItem(VISNING_NØKKEL)
    return v === 'tabell' || v === 'kart' ? v : null
  } catch {
    return null
  }
}

/**
 * Velg et kart fra kartarkivet når et nytt løp lages (`ImportView`). Kartene
 * står i en tabell med opplysningene om hvert kart, og i «Kart og tabell»
 * også i oversiktskartet med omrisset. De to følger hverandre: et trykk på et
 * omriss merker raden i tabellen (og ruller den fram), og et trykk på en rad
 * merker omrisset i kartet (og flytter kartet dit om det står utenfor). Først
 * «Bruk kartet» (eller dobbeltklikk på raden) henter det. Visningen huskes på
 * enheten. Se `lib/kartarkiv.ts`.
 */
export function KartarkivVelger({ kart, valgt = null, onBruk, onClose }: KartarkivVelgerProps) {
  const harOmriss = kart.some((k) => k.omriss)
  const [visning, setVisning] = useState<Arkivvisning>(
    () => lesVisning() ?? (harOmriss ? 'kart' : 'tabell'),
  )
  const medKart = harOmriss && visning === 'kart'
  const [merket, setMerket] = useState<string | null>(valgt)
  const [søk, setSøk] = useState('')
  /** Slaget som vises, eller `null` for alle. */
  const [slag, setSlag] = useState<Kartslag | null>(null)
  const [andreKlubber, setAndreKlubber] = useAndreKlubber()
  const rader = useRef(new Map<string, HTMLTableRowElement>())

  const byttVisning = (v: Arkivvisning) => {
    setVisning(v)
    try {
      localStorage.setItem(VISNING_NØKKEL, v)
    } catch {
      // Uten lagring huskes den bare til velgeren lukkes.
    }
  }

  const søkte = useMemo(() => {
    const ord = søk.trim().toLowerCase()
    const vist = medAndreKlubber(kart, andreKlubber)
    if (!ord) return vist
    return vist.filter((k) => søketekst(k).includes(ord))
  }, [kart, søk, andreKlubber])
  const synlige = useMemo(
    () => (slag ? søkte.filter((k) => kartslag(k) === slag) : søkte),
    [søkte, slag],
  )

  // Escape lukker velgeren, ikke skjemaet bak den.
  useEffect(() => {
    const påTast = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', påTast, true)
    return () => window.removeEventListener('keydown', påTast, true)
  }, [onClose])

  /** Merker et kart fra oversiktskartet, og ruller raden fram i tabellen. */
  const merkFraKartet = (id: string) => {
    setMerket(id)
    if (!synlige.some((k) => k.id === id)) {
      setSøk('')
      setSlag(null)
    }
    requestAnimationFrame(() =>
      rader.current.get(id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
    )
  }

  const merketKart = kart.find((k) => k.id === merket) ?? null

  return (
    <Dialog
      label="Velg fra kartarkivet"
      className={`kartarkivvelger${medKart ? ' med-kart' : ''}`}
      onClose={onClose}
    >
        <div className="kartarkivvelger-topp">
          <h2>Velg fra kartarkivet</h2>
          {harOmriss && (
            <div className="veksler" role="tablist" aria-label="Visning">
              <button
                type="button"
                role="tab"
                aria-selected={visning === 'tabell'}
                onClick={() => byttVisning('tabell')}
              >
                Tabell
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={visning === 'kart'}
                onClick={() => byttVisning('kart')}
              >
                Kart og tabell
              </button>
            </div>
          )}
          {!medKart && kart.length > 0 && (
            <Kartslagfilter kart={søkte} valgt={slag} onVelg={setSlag} />
          )}
          <input
            type="search"
            className="kartarkivvelger-søk"
            placeholder="Søk i navn, karteier …"
            aria-label="Søk i kartarkivet"
            value={søk}
            onChange={(e) => setSøk(e.target.value)}
          />
          <AndreKlubberBryter kart={kart} vis={andreKlubber} onEndre={setAndreKlubber} />
        </div>

        <div className="kartarkivvelger-innhold">
          {medKart && (
            <Suspense fallback={<p className="hjelp">Laster kartet …</p>}>
              <KartarkivKart
                kart={synlige}
                valgt={merket}
                onVelg={merkFraKartet}
                className="kartarkivvelger-kart"
              >
                <Kartslagfilter kart={søkte} valgt={slag} onVelg={setSlag} />
              </KartarkivKart>
            </Suspense>
          )}

          <div className="kartarkivvelger-tabell">
            {synlige.length === 0 ? (
              <p className="hjelp">
                {slag
                  ? `Ingen ${KARTSLAG.find((s) => s.verdi === slag)?.navn.toLowerCase()}kart passer.`
                  : 'Ingen kart passer søket.'}
              </p>
            ) : (
              <table className="rapport-tabell">
                <thead>
                  <tr>
                    <th>Kart</th>
                    <th>Norm</th>
                    <th>Karteier</th>
                    <th>Utgitt</th>
                    <th>Revidert</th>
                    <th className="rapport-tall">Ekv.</th>
                    <th>Fil</th>
                    <th>Lagt til</th>
                  </tr>
                </thead>
                <tbody>
                  {synlige.map((k) => {
                    const info = k.kartinfo ?? {}
                    const erMerket = k.id === merket
                    return (
                      <tr
                        key={k.id}
                        ref={(el) => {
                          if (el) rader.current.set(k.id, el)
                          else rader.current.delete(k.id)
                        }}
                        className={`rapport-klikkbar${erMerket ? ' merket' : ''}`}
                        aria-selected={erMerket}
                        onClick={() => setMerket(k.id)}
                        onDoubleClick={() => onBruk(k.id)}
                      >
                        <td className="rapport-navn">
                          <strong>{k.navn}</strong>
                          {info.navn && info.navn !== k.navn && <small> ({info.navn})</small>}
                          {annenKlubb(k) && (
                            <>
                              <br />
                              <small className="kartarkiv-eier">{annenKlubb(k)}</small>
                            </>
                          )}
                          {k.beskrivelse && (
                            <>
                              <br />
                              <small className="svak">{k.beskrivelse}</small>
                            </>
                          )}
                          {k.utsnittAv && (
                            <>
                              <br />
                              <small className="svak">
                                Utsnitt av{' '}
                                {kart.find((f) => f.id === k.utsnittAv)?.navn ?? 'et større kart'}
                              </small>
                            </>
                          )}
                          {k.merknader && (
                            <>
                              {' '}
                              <small className="svak" title={k.merknader}>
                                · merknader
                              </small>
                            </>
                          )}
                          {k.deltMedMeg && (
                            <>
                              <br />
                              <small className="svak">
                                Gitt til deg{k.privatForNavn ? ` av ${k.privatForNavn}` : ''}
                              </small>
                            </>
                          )}
                          {!k.deltMedMeg && k.synlig === 'admin' && (
                            <>
                              <br />
                              <small className="svak">Bare administratorer</small>
                            </>
                          )}
                          {!k.deltMedMeg && k.synlig === 'privat' && (
                            <>
                              <br />
                              <small className="svak">
                                {k.privatForNavn ? `Privat for ${k.privatForNavn}` : 'Privat, bare for deg'}
                              </small>
                            </>
                          )}
                          {medKart && !k.omriss && (
                            <>
                              <br />
                              <small className="kartarkiv-advarsel">Ikke i kartet</small>
                            </>
                          )}
                        </td>
                        <td className="kartarkivvelger-norm">
                          <span
                            className="kartslag-prikk"
                            style={{ background: slagfarge(kartslag(k)) }}
                            aria-hidden
                          />
                          {normnavn(k) || KARTSLAG.find((s) => s.verdi === kartslag(k))?.navn}
                          {k.målestokk && (
                            <>
                              <br />
                              <small className="svak">{målestokkTekst(k.målestokk)}</small>
                            </>
                          )}
                        </td>
                        <td>
                          {info.karteier || '–'}
                          {k.annenEier && (
                            <>
                              <br />
                              <small className="kartarkivvelger-avtale">
                                {k.bruksavtale ? 'Bruksavtale' : 'Uten bruksavtale'}
                              </small>
                            </>
                          )}
                        </td>
                        <td>{info.utgitt || '–'}</td>
                        <td>{info.revidert || '–'}</td>
                        <td className="rapport-tall">
                          {info.ekvidistanse ? `${info.ekvidistanse.replace(/\s*m$/, '')} m` : '–'}
                        </td>
                        <td className="kartarkivvelger-fil">
                          {filtypeAv(k.filnavn)}
                          <br />
                          <small className="svak">{(k.størrelse / 1e6).toFixed(1)} MB</small>
                        </td>
                        <td className="kartarkivvelger-dato">
                          {new Date(k.lagtTil).toLocaleDateString('nb-NO')}
                          {k.lagtTilAv && (
                            <>
                              <br />
                              <small className="svak">{k.lagtTilAv}</small>
                            </>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {merketKart?.merknader && (
          <p className="hjelp kartarkivvelger-merknader">
            <strong>{merketKart.navn}:</strong> {merketKart.merknader}
          </p>
        )}
        {merketKart && <Grunneierliste grunneiere={merketKart.grunneiere ?? []} />}

        <div className="knapperad">
          <button
            type="button"
            className="gronn"
            disabled={!merketKart}
            onClick={() => merketKart && onBruk(merketKart.id)}
          >
            {merketKart ? `Bruk «${merketKart.navn}»` : 'Velg et kart'}
          </button>
          <button type="button" onClick={onClose}>
            Avbryt
          </button>
        </div>
    </Dialog>
  )
}

/** «OCAD», «OOM» eller etternavnet med store bokstaver. */
function filtypeAv(filnavn: string): string {
  const ending = /\.([A-Za-z0-9]{2,5})$/.exec(filnavn)?.[1]?.toLowerCase()
  if (ending === 'ocd') return 'OCAD'
  if (ending === 'omap' || ending === 'xmap') return 'OOM'
  return ending ? ending.toUpperCase() : '–'
}
