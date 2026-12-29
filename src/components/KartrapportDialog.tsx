import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { ArkHank } from './Ark'
import { lastNedFil, norskDato } from '../lib/eksport'
import { mmToWgs84 } from '../lib/geo'
import {
  deltelling,
  endringerGeoJson,
  endringerGpx,
  endringsposter,
  SLAGNAVN,
  symbolnavnFra,
  symbolnummer,
} from '../lib/kartendringsrapport'
import {
  endringsposterIRapport,
  flyttPost,
  grunnkart,
  kartId,
  leggTilPoster,
  medKommentar,
  nyKartrapport,
  oppføringerFra,
  originaler,
  utenPost,
  type Kartrapport,
  type Rapportkart,
  type Rapportoppføring,
} from '../lib/kartrapport'
import { finnOriginal, huskOriginal } from '../lib/originalfiler'
import { påAffin } from '../lib/kartforskjell'
import type { lesOcadFil as LesOcadFil } from '../lib/ocadLes'
import { georefFromMap, mapCrsFraOcad, type OcadCrs } from '../lib/ocadGeoref'
import { erOmap, lesOmapFil, type OmapKart } from '../lib/omapLes'
import { fileNameSafe, medDato, type MapRevision } from '../lib/revisions'
import { ENDRET_AV_ANDRE, ServerFeil } from '../lib/server'
import type { RapportKart } from '../lib/trykk/kartendringsPdf'
import type { Georef } from '../lib/types'

/** Rapportene på serveren, for arrangementet som er åpent. */
export interface Rapportlager {
  hent: () => Promise<Kartrapport[]>
  /** `forrige` er `endret` på utgaven den bygger på (ingen for en ny). */
  lagre: (rapport: Kartrapport, forrige: string | undefined) => Promise<Kartrapport>
  slett: (id: string) => Promise<void>
}

type Filslag = 'pdf' | 'gpx' | 'geojson'
type Lest = Awaited<ReturnType<typeof LesOcadFil>> | OmapKart

/** Hvor lenge appen venter etter siste tastetrykk før rapporten lagres. */
const LAGREPAUSE_MS = 1200

function tittelFor(p: Rapportoppføring): string {
  if (p.slag === 'retting') return `${SLAGNAVN.retting}: ${deltelling(p.deler ?? [])}`
  const o = p.etter ?? p.før
  return `${SLAGNAVN[p.slag]}${o ? `: ${symbolnummer(o.sym)}` : ''}`
}

function kildeFor(p: Rapportoppføring): string {
  return p.versjon !== undefined
    ? `Kartredigereren, ${p.etterKart.navn}`
    : `${p.førKart.navn} → ${p.etterKart.navn}`
}

/**
 * Rapportene til karttegneren som er lagret på serveren (`lib/kartrapport.ts`).
 *
 * En rapport lages fra «Rapport» i «Sammenlign kart», og kan fylles på derfra
 * eller med endringene fra kartredigereren her. Kommentarene kan rettes, poster
 * tas ut eller flyttes, og PDF, GPX og GeoJSON lages av den når som helst.
 * Endringene lagres av seg selv.
 */
export function KartrapportDialog({
  lager,
  redigerteKart,
  kartversjoner,
  gjeldendeRevId,
  hentKart,
  hentArkivkart,
  georef,
  event,
  åpneId,
  onSammenlign,
  onClose,
}: {
  lager: Rapportlager
  /** Kartversjonene med endringer gjort i appen: de kan legges til. */
  redigerteKart: MapRevision[]
  kartversjoner: MapRevision[]
  gjeldendeRevId: string
  /** Kartfila for en versjon, hentet fra serveren om den ikke ligger på enheten. */
  hentKart: (revId: string) => Promise<ArrayBuffer | undefined>
  /** Kartfila til et kart i kartarkivet. */
  hentArkivkart?: (id: string) => Promise<ArrayBuffer>
  georef: Georef | null
  event: { title: string; eventDate: string }
  /** Rapporten som skal stå åpen med en gang. */
  åpneId?: string
  /** Åpner «Sammenlign kart» med kartene i rapporten, så nye forskjeller kan legges til. */
  onSammenlign?: (rapport: Kartrapport) => void
  onClose: () => void
}) {
  const [rapporter, setRapporter] = useState<Kartrapport[] | null>(null)
  const [åpen, setÅpen] = useState<string | null>(åpneId ?? null)
  const [utkast, setUtkast] = useState<Kartrapport | null>(null)
  /** `endret` på utgaven utkastet bygger på; `undefined` for en ny som ikke er lagret. */
  const grunnlag = useRef<string | undefined>(undefined)
  const [usendt, setUsendt] = useState(false)
  const [lagrer, setLagrer] = useState(false)
  const [konflikt, setKonflikt] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const [lagerFil, setLagerFil] = useState<Filslag | null>(null)

  const hentAlle = useCallback(async () => {
    try {
      setRapporter(await lager.hent())
      setFeil(null)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Fikk ikke hentet rapportene.')
      setRapporter((r) => r ?? [])
    }
  }, [lager])
  useEffect(() => void hentAlle(), [hentAlle])

  // Utkastet følger rapporten som er åpen, til den endres her.
  useEffect(() => {
    if (!åpen) {
      setUtkast(null)
      return
    }
    const r = rapporter?.find((x) => x.id === åpen)
    if (r && !usendt) {
      setUtkast(r)
      grunnlag.current = r.endret
    }
  }, [åpen, rapporter, usendt])

  const lagre = useCallback(
    async (r: Kartrapport) => {
      setLagrer(true)
      try {
        const lagret = await lager.lagre(r, grunnlag.current)
        grunnlag.current = lagret.endret
        setRapporter((liste) => [lagret, ...(liste ?? []).filter((x) => x.id !== lagret.id)])
        setUtkast((u) => (u && u.id === lagret.id && u === r ? lagret : u))
        setUsendt((u) => (u && utkastRef.current === r ? false : u))
        setFeil(null)
      } catch (e) {
        if (e instanceof ServerFeil && e.kode === ENDRET_AV_ANDRE) setKonflikt(true)
        else setFeil(e instanceof Error ? e.message : 'Fikk ikke lagret rapporten.')
      } finally {
        setLagrer(false)
      }
    },
    [lager],
  )

  // Lagres av seg selv litt etter siste endring.
  const utkastRef = useRef(utkast)
  utkastRef.current = utkast
  useEffect(() => {
    if (!usendt || !utkast || konflikt || lagrer) return
    const t = window.setTimeout(() => void lagre(utkast), LAGREPAUSE_MS)
    return () => window.clearTimeout(t)
  }, [usendt, utkast, konflikt, lagrer, lagre])

  const endre = (f: (r: Kartrapport) => Kartrapport) => {
    setUtkast((u) => (u ? f(u) : u))
    setUsendt(true)
  }

  const ny = async () => {
    const r = nyKartrapport(`${event.title} – kartendringer`)
    grunnlag.current = undefined
    setUtkast(r)
    setÅpen(r.id)
    await lagre(r)
  }

  const hentPåNytt = async () => {
    setKonflikt(false)
    setUsendt(false)
    await hentAlle()
  }

  const slett = async () => {
    if (!utkast) return
    if (!window.confirm(`Slette rapporten «${utkast.navn}»? Det kan ikke angres.`)) return
    try {
      await lager.slett(utkast.id)
      setRapporter((l) => (l ?? []).filter((x) => x.id !== utkast.id))
      setUsendt(false)
      setÅpen(null)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Fikk ikke slettet rapporten.')
    }
  }

  /** Endringene fra en kartversjon laget i kartredigereren. */
  const leggTilVersjon = (v: MapRevision) => {
    if (!v.endringer) return
    const poster = endringsposter([{ n: v.n, endringer: v.endringer }])
    const basis = kartversjoner.find((r) => r.id === v.endringer!.basis)
    const oppføringer = oppføringerFra(
      poster,
      poster.map((p) =>
        p.slag === 'retting'
          ? `retting:${p.deler!.map((d) => (d.før ?? d.etter)!.nøkkel).join(',')}`
          : `${p.slag}:${(p.før ?? p.etter)!.nøkkel}`,
      ),
      {
        før: { revId: v.endringer.basis, navn: basis ? `v${basis.n} · ${basis.fileName}` : 'Kartet før' },
        etter: { revId: v.id, navn: `v${v.n} · ${v.fileName}` },
      },
    )
    endre((r) => leggTilPoster(r, oppføringer))
  }

  const antallFra = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of utkast?.poster ?? []) {
      if (p.etterKart.revId) m.set(p.etterKart.revId, (m.get(p.etterKart.revId) ?? 0) + 1)
    }
    return m
  }, [utkast])

  const lagFil = async (slag: Filslag) => {
    if (!utkast) return
    setLagerFil(slag)
    setFeil(null)
    try {
      const { lesOcadFil } = await import('../lib/ocadLes')
      const lest = new Map<string, Promise<Lest | null>>()
      const les = (k: Rapportkart | undefined) => {
        if (!k) return Promise.resolve(null)
        const id = kartId(k)
        let l = lest.get(id)
        if (!l) {
          const fil = k.revId
            ? hentKart(k.revId)
            : k.arkivId && hentArkivkart
              ? hentArkivkart(k.arkivId)
              : Promise.resolve(finnOriginal(k))
          l = fil
            .then(async (b): Promise<Lest | null> => {
              if (!b) return null
              return erOmap(b) ? lesOmapFil(b) : await lesOcadFil(b.slice(0))
            })
            .catch(() => null)
          lest.set(id, l)
        }
        return l
      }
      const erOcad = (k: Lest | null): k is Awaited<ReturnType<typeof LesOcadFil>> =>
        Boolean(k && !('objekter' in k))

      // Oversikten og posisjonene regnes i kartet de fleste postene står i.
      const gjeldende: Rapportkart = { revId: gjeldendeRevId, navn: '' }
      let grunn = grunnkart(utkast) ?? gjeldende
      let kart = await les(grunn)
      if (!kart) {
        grunn = gjeldende
        kart = await les(gjeldende)
      }
      if (!kart && slag === 'pdf') {
        throw new Error('Fant ikke kartet rapporten står i. Er arrangementet delt med klubben?')
      }
      const crs = kart ? (erOcad(kart) ? mapCrsFraOcad(kart.getCrs() as OcadCrs) : kart.crs) : null
      const målestokk = Number(crs?.scale) || 10000
      const kartGeoref = grunn.revId === gjeldendeRevId ? georef : crs ? georefFromMap(crs) : null

      const poster = endringsposterIRapport(utkast)
      const før = new Map<number, RapportKart>()
      const etter = new Map<number, RapportKart>()
      const symboler: Parameters<typeof symbolnavnFra>[0] = []
      for (const [i, p] of utkast.poster.entries()) {
        const e = await les(p.etterKart)
        const f = await les(p.førKart)
        for (const k of [e, f]) {
          if (erOcad(k)) symboler.push(...(k.symbols as unknown as Parameters<typeof symbolnavnFra>[0]))
        }
        if (slag !== 'pdf') continue
        // Uten et av kartene tegnes det andre i begge rutene, og uten noen av
        // dem kartet oversikten står på. Merket står der objektet var.
        const reserve = (e ?? f ?? kart)!
        etter.set(i + 1, (e ?? reserve) as unknown as RapportKart)
        før.set(i + 1, (f ?? reserve) as unknown as RapportKart)
      }
      const navn = symbolnavnFra(symboler)
      const filnavn = `${medDato(event.eventDate, fileNameSafe(utkast.navn))}`

      if (slag === 'pdf') {
        const { kartendringsPdf } = await import('../lib/trykk/kartendringsPdf')
        const pdf = await kartendringsPdf({
          tittel: utkast.navn,
          undertittel: [event.title, norskDato(new Date())].join(' · '),
          poster,
          gjeldende: kart as unknown as RapportKart,
          kart: (p, tilstand) => (tilstand === 'før' ? før : etter).get(p.nr)!,
          målestokk,
          navn,
          posisjon: kartGeoref
            ? (x, y) => {
                const { lat, lon } = mmToWgs84(kartGeoref, x, y)
                return `${lat.toFixed(5)}, ${lon.toFixed(5)}`
              }
            : undefined,
          etterRom: (p) => {
            const a = utkast.poster[p.nr - 1]?.etterAffin
            return a
              ? { punkt: (x: number, y: number) => påAffin(a, x, y), skala: Math.hypot(a[0], a[3]) }
              : undefined
          },
          rutenavn: (p) => {
            const o = utkast.poster[p.nr - 1]
            return { før: `Før: ${o?.førKart.navn ?? ''}`, etter: `Etter: ${o?.etterKart.navn ?? ''}` }
          },
        })
        lastNedFil(new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), `${filnavn}.pdf`)
        return
      }
      if (!kartGeoref) throw new Error('Kartet må være georeferert eller kalibrert først.')
      const valg = {
        tittel: utkast.navn,
        målestokk,
        navn,
        tilWgs84: (x: number, y: number) => mmToWgs84(kartGeoref, x, y),
        tid: new Date().toISOString(),
      }
      if (slag === 'gpx') {
        lastNedFil(new Blob([endringerGpx(poster, valg)], { type: 'application/gpx+xml' }), `${filnavn}.gpx`)
      } else {
        lastNedFil(
          new Blob([endringerGeoJson(poster, valg)], { type: 'application/geo+json' }),
          `${filnavn}.geojson`,
        )
      }
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke lage fila.')
    } finally {
      setLagerFil(null)
    }
  }

  // Originalfilene fra disken som ikke er valgt siden appen ble åpnet.
  const [filrunde, setFilrunde] = useState(0)
  const manglende = useMemo(
    () => (utkast ? originaler(utkast).filter((k) => k.fil && !finnOriginal(k)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [utkast, filrunde],
  )
  const velgOriginal = async (k: Rapportkart, fil: File) => {
    if (
      (fil.name !== k.fil!.navn || fil.size !== k.fil!.størrelse) &&
      !window.confirm(
        `Fila «${fil.name}» er ikke den samme som «${k.fil!.navn}» rapporten ble laget av. Bruke den likevel?`,
      )
    ) {
      return
    }
    huskOriginal(k, await fil.arrayBuffer())
    setFilrunde((n) => n + 1)
  }

  const opptatt = lagerFil !== null
  const status = konflikt
    ? null
    : lagrer || usendt
      ? 'Lagrer …'
      : utkast
        ? `Lagret ${new Date(utkast.endret).toLocaleString('nb-NO', { dateStyle: 'short', timeStyle: 'short' })}${utkast.endretAv ? ` av ${utkast.endretAv}` : ''}`
        : null

  return (
    <div className="overlegg" onClick={opptatt ? undefined : onClose}>
      <div
        className="dialog kartrapport"
        role="dialog"
        aria-label="Rapporter til karttegneren"
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={opptatt ? () => {} : onClose} />
        {!utkast ? (
          <>
            <h2>Rapporter til karttegneren</h2>
            <p className="hjelp">
              Rapportene klubben har lagret på serveren. Åpne en for å rette kommentarene, ta ut
              eller legge til endringer, og lage PDF, GPX eller GeoJSON på nytt.
            </p>
            {rapporter === null && <p className="hjelp">Henter rapportene …</p>}
            {rapporter?.length === 0 && (
              <p className="hjelp">
                Ingen rapporter ennå. Lag en her, eller fra «Rapport» i «Sammenlign kart».
              </p>
            )}
            <ul className="kartrapport-rapporter">
              {rapporter?.map((r) => (
                <li key={r.id}>
                  <button className="lenkeknapp" onClick={() => setÅpen(r.id)}>
                    {r.navn}
                  </button>
                  <small>
                    {r.poster.length} {r.poster.length === 1 ? 'endring' : 'endringer'} ·{' '}
                    {norskDato(new Date(r.endret))}
                    {r.endretAv ? ` · ${r.endretAv}` : ''}
                  </small>
                </li>
              ))}
            </ul>
            {feil && <p className="feil">{feil}</p>}
            <div className="knapperad fyll">
              <button className="primar" onClick={() => void ny()} disabled={rapporter === null}>
                Ny rapport
              </button>
              <button onClick={onClose}>Lukk</button>
            </div>
          </>
        ) : (
          <>
            <button
              className="lenkeknapp kartrapport-tilbake"
              onClick={() => {
                if (usendt) void lagre(utkast)
                setUsendt(false)
                setÅpen(null)
              }}
              disabled={opptatt}
            >
              ‹ Alle rapportene
            </button>
            <label className="kartrapport-navn">
              <span>Navn</span>
              <input
                value={utkast.navn}
                disabled={opptatt}
                onChange={(e) => endre((r) => ({ ...r, navn: e.target.value }))}
                onBlur={(e) => {
                  if (!e.target.value.trim()) endre((r) => ({ ...r, navn: 'Rapport til karttegneren' }))
                }}
              />
            </label>
            <p className="hjelp kartrapport-status" aria-live="polite">
              {status}
            </p>
            {konflikt && (
              <p className="feil">
                Noen andre har endret rapporten mens du skrev.{' '}
                <button className="lenkeknapp" onClick={() => void hentPåNytt()}>
                  Hent den nye
                </button>{' '}
                (det du har skrevet siden sist, forsvinner).
              </p>
            )}
            {utkast.poster.length === 0 && (
              <p className="hjelp">
                Rapporten er tom. Legg til forskjeller fra «Sammenlign kart» (krysse av «Med i
                rapporten», så «Rapport» og «Lagre i rapporten»), eller endringene fra
                kartredigereren under.
              </p>
            )}
            <ol className="kartrapport-poster">
              {utkast.poster.map((p, i) => (
                <li key={p.nøkkel}>
                  <div className="kartrapport-topp">
                    <span className={`kartrapport-slag ${p.slag}`} aria-hidden="true" />
                    <span className="kartrapport-hva">
                      {tittelFor(p)}
                      <small>{kildeFor(p)}</small>
                    </span>
                    <button
                      className="ikonknapp"
                      aria-label="Flytt opp"
                      disabled={i === 0 || opptatt}
                      onClick={() => endre((r) => flyttPost(r, p.nøkkel, -1))}
                    >
                      <ArrowUp aria-hidden="true" size={16} />
                    </button>
                    <button
                      className="ikonknapp"
                      aria-label="Flytt ned"
                      disabled={i === utkast.poster.length - 1 || opptatt}
                      onClick={() => endre((r) => flyttPost(r, p.nøkkel, 1))}
                    >
                      <ArrowDown aria-hidden="true" size={16} />
                    </button>
                    <button
                      className="lukk"
                      aria-label={`Ta ut av rapporten: ${tittelFor(p)}`}
                      disabled={opptatt}
                      onClick={() => endre((r) => utenPost(r, p.nøkkel))}
                    >
                      <X aria-hidden="true" size={16} />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Kommentar til karttegneren (valgfritt)"
                    value={p.kommentar ?? ''}
                    disabled={opptatt}
                    onChange={(e) => endre((r) => medKommentar(r, p.nøkkel, e.target.value))}
                  />
                </li>
              ))}
            </ol>

            <details className="kartrapport-legg-til">
              <summary>Legg til endringer</summary>
              {onSammenlign && (
                <p className="hjelp">
                  Forskjeller mellom to kart legges til fra «Sammenlign kart»: kryss av «Med i
                  rapporten», åpne «Rapport» og velg denne rapporten under «Lagre i rapporten».{' '}
                  <button
                    className="lenkeknapp"
                    onClick={() => {
                      if (usendt) void lagre(utkast)
                      onSammenlign(utkast)
                    }}
                  >
                    Sammenlign kart
                  </button>
                </p>
              )}
              {redigerteKart.length > 0 ? (
                [...redigerteKart]
                  .sort((a, b) => a.n - b.n)
                  .map((v) => {
                    const har = antallFra.get(v.id) ?? 0
                    return (
                      <div className="kartrapport-versjon" key={v.id}>
                        <span>
                          Kartversjon v{v.n}
                          <small>
                            {v.endringer!.slettet.length} slettet, {v.endringer!.endret.length}{' '}
                            endret, {v.endringer!.nye.length} nye
                            {har > 0 ? ` · ${har} i rapporten` : ''}
                          </small>
                        </span>
                        <button disabled={opptatt} onClick={() => leggTilVersjon(v)}>
                          {har > 0 ? 'Legg til på nytt' : 'Legg til'}
                        </button>
                      </div>
                    )
                  })
              ) : (
                <p className="hjelp">Ingen kartversjoner er laget i kartredigereren ennå.</p>
              )}
            </details>

            {manglende.length > 0 && (
              <div className="kartrapport-filer">
                <p className="hjelp">
                  Originalen ligger ikke på serveren. Velg fila igjen, så tegnes den i PDF-en;
                  uten den står det andre kartet i begge rutene.
                </p>
                {manglende.map((k) => (
                  <label className="kartrapport-fil" key={kartId(k)}>
                    <span>
                      {k.fil!.navn}
                      <small>{(k.fil!.størrelse / 1e6).toFixed(1)} MB</small>
                    </span>
                    <input
                      type="file"
                      accept=".ocd,.omap,.xmap"
                      onChange={(e) => {
                        const fil = e.target.files?.[0]
                        e.target.value = ''
                        if (fil) void velgOriginal(k, fil)
                      }}
                    />
                  </label>
                ))}
              </div>
            )}
            {!georef && (
              <p className="hjelp">
                GPX og GeoJSON trenger at kartet er georeferert eller kalibrert. PDF-en kan lages
                uten.
              </p>
            )}
            {feil && <p className="feil">{feil}</p>}
            <div className="knapperad fyll">
              <button
                className="primar"
                disabled={opptatt || utkast.poster.length === 0}
                onClick={() => void lagFil('pdf')}
              >
                {lagerFil === 'pdf' ? 'Lager PDF …' : 'PDF'}
              </button>
              <button
                disabled={opptatt || utkast.poster.length === 0}
                onClick={() => void lagFil('gpx')}
              >
                GPX
              </button>
              <button
                disabled={opptatt || utkast.poster.length === 0}
                onClick={() => void lagFil('geojson')}
              >
                GeoJSON
              </button>
            </div>
            <div className="knapperad fyll">
              <button className="fare" onClick={() => void slett()} disabled={opptatt}>
                Slett rapporten
              </button>
              <button
                onClick={() => {
                  if (usendt) void lagre(utkast)
                  onClose()
                }}
                disabled={opptatt}
              >
                Lukk
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
