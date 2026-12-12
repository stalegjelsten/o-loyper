import { useEffect, useMemo, useRef, useState } from 'react'
import './KartflettingDialog.css'
import { ArkHank } from './Ark'
import { norskDato } from '../lib/eksport'
import {
  endringerFra,
  flett,
  forhåndsvalg,
  lesKartobjekter,
  type Kartendring,
  type Flettestatus,
} from '../lib/kartfletting'
import { hvaEndret, størrelse, symbolnummer } from '../lib/kartendringsrapport'
import type { Kartutkast } from '../lib/kartobjekt'
import type { MapRevision } from '../lib/revisions'

type Lest = Awaited<ReturnType<typeof lesKartobjekter>>

const ARTNAVN: Record<Kartendring['art'], string> = {
  ny: 'Ny',
  endret: 'Endret',
  slettet: 'Slettet',
}

const STATUSNAVN: Record<Flettestatus['kind'], string> = {
  klar: 'kan legges inn',
  finnes: 'finnes alt',
  konflikt: 'konflikt',
}

/**
 * Endringer fra tidligere kartversjoner, lagt inn på kartet som gjelder.
 *
 * Når karttegneren sender et nytt kart, står det som er rettet i appen på de
 * gamle versjonene. Her vises hver av de endringene, med om den kan legges inn
 * på det nye kartet, finnes der alt, eller krasjer med noe karttegneren har
 * gjort. De som velges, blir et utkast i kartredigereren, der de kan sees over
 * før det lages en kartversjon av dem.
 */
export function KartflettingDialog({
  kilder,
  gjeldende,
  hentKart,
  utkast,
  onFlett,
  onClose,
}: {
  /** Kartversjonene med endringer som ikke er med i kartet som gjelder. */
  kilder: MapRevision[]
  /** Kartversjonen endringene skal inn på. */
  gjeldende: MapRevision
  hentKart: () => Promise<ArrayBuffer | undefined>
  /** Utkastet som alt ligger på kartversjonen som gjelder, om noe. */
  utkast: Kartutkast | null
  onFlett: (utkast: Kartutkast) => void
  onClose: () => void
}) {
  // Lista lages på nytt hver gang App tegnes; innholdet er det samme.
  const kildenøkkel = kilder.map((k) => k.id).join(',')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const endringer = useMemo(() => endringerFra(kilder), [kildenøkkel])
  const hentKartRef = useRef(hentKart)
  hentKartRef.current = hentKart
  const [lest, setLest] = useState<Lest | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [valgt, setValgt] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    let aktiv = true
    void (async () => {
      try {
        const buffer = await hentKartRef.current()
        if (!buffer) throw new Error('Fant ikke kartfila til kartversjonen som er i bruk.')
        const l = await lesKartobjekter(buffer)
        if (aktiv) setLest(l)
      } catch (err) {
        if (aktiv) setFeil(err instanceof Error ? err.message : String(err))
      }
    })()
    return () => {
      aktiv = false
    }
  }, [gjeldende.id])

  // Fra start er alt som kan legges inn, valgt.
  useEffect(() => {
    if (lest) setValgt(forhåndsvalg(endringer, lest.objekter, lest.symboler))
  }, [lest, endringer])

  const fletting = useMemo(
    () => (lest ? flett(endringer, lest.objekter, lest.symboler, valgt, utkast ?? undefined) : null),
    [lest, endringer, valgt, utkast],
  )

  const navn = (sym: number) => lest?.navn.get(sym) ?? symbolnummer(sym)
  const veksle = (id: string) =>
    setValgt((v) => {
      const ny = new Set(v)
      if (ny.has(id)) ny.delete(id)
      else ny.add(id)
      return ny
    })

  const perVersjon = kilder.map((k) => ({
    versjon: k,
    endringer: endringer.filter((e) => e.revId === k.id),
  }))

  const legg = () => {
    if (!fletting) return
    onFlett({
      ...fletting.utkast,
      overførtFra: [...new Set([...(fletting.utkast.overførtFra ?? []), ...kilder.map((k) => k.id)])],
    })
  }

  return (
    <div className="overlegg" onClick={onClose}>
      <div
        className="dialog kartfletting"
        role="dialog"
        aria-label="Overfør kartendringer"
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={onClose} />
        <h2>Overfør endringer til kartversjon v{gjeldende.n}</h2>
        <p className="hjelp">
          Det som er rettet i appen på tidligere kartversjoner, og som ikke er med i kartet som er i
          bruk. Velg hva som skal inn. Endringene legges i kartredigereren som et utkast, der du
          kan se over dem før du lager en ny kartversjon.
        </p>
        {feil && <p className="feil">{feil}</p>}
        {!lest && !feil && <p className="hjelp">Leser kartet …</p>}
        {lest &&
          fletting &&
          perVersjon.map(({ versjon, endringer: liste }) => (
            <section key={versjon.id} className="kartfletting-versjon">
              <h3>
                Fra kartversjon v{versjon.n}
                <small>
                  {' '}
                  · {norskDato(new Date(versjon.at))}
                  {versjon.by ? ` · ${versjon.by}` : ''}
                </small>
              </h3>
              {liste.length === 0 && (
                <p className="hjelp">Endringene herfra er alt med fra en annen versjon.</p>
              )}
              {liste.map((e) => {
                const status = fletting.status.get(e.id) ?? { kind: 'klar' }
                const o = (e.etter ?? e.før)!
                const detalj =
                  e.art === 'endret'
                    ? hvaEndret(e.før!, e.etter!, lest.målestokk, navn)
                    : størrelse(o, lest.målestokk)
                return (
                  <label
                    className={`avkryss kartfletting-endring ${status.kind}`}
                    key={e.id}
                    title={'grunn' in status ? status.grunn : undefined}
                  >
                    <input
                      type="checkbox"
                      checked={status.kind === 'klar' && valgt.has(e.id)}
                      disabled={status.kind !== 'klar'}
                      onChange={() => veksle(e.id)}
                    />
                    <span>
                      {ARTNAVN[e.art]}: {navn(o.sym)}{' '}
                      <span className={`kartfletting-status ${status.kind}`}>
                        {STATUSNAVN[status.kind]}
                      </span>
                      <small>
                        {detalj}
                        {'grunn' in status ? ` — ${status.grunn}` : ''}
                      </small>
                    </span>
                  </label>
                )
              })}
            </section>
          ))}
        <div className="knapperad fyll">
          <button className="primar" disabled={!fletting || fletting.lagtInn === 0} onClick={legg}>
            {fletting && fletting.lagtInn > 0
              ? `Legg inn ${fletting.lagtInn} ${fletting.lagtInn === 1 ? 'endring' : 'endringer'}`
              : 'Legg inn'}
          </button>
          <button onClick={onClose}>Avbryt</button>
        </div>
      </div>
    </div>
  )
}
