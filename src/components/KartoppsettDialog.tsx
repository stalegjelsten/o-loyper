import { useKlubbprofil } from '../lib/klubbprofil'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFilslipp } from '../lib/filslipp'
import { bildetype } from '../lib/svgVektor'
import { ArkHank, Portal } from './Ark'
import {
  KI_INSTRUKS,
  arknavn,
  arkstørrelse,
  fraKartobjekter,
  lesKartoppsett,
  oppsettFraArrangement,
  påArket,
  skrivKartoppsett,
  type Arkramme,
  type Kartoppsett,
} from '../lib/kartoppsett'
import {
  standardoppsett,
  lagreMittOppsett,
  mineOppsett,
  slettMittOppsett,
} from '../lib/kartoppsettBibliotek'
import { objektfarge } from '../lib/layoutverktoy'
import { tekstoppsett } from '../lib/tekstoppsett'
import { skriftSvg } from '../lib/trykk/skrifter'
import { lastNedFil } from '../lib/eksport'
import { parsePpen } from '../lib/ppen'
import type { EventData, Kartobjekt } from '../lib/types'

export interface KartoppsettDialogProps {
  /** Løypa som er framme, eller `null` for «Alle poster». */
  løypenavn: string | null
  /** Arket layouten plasseres på, i kartet. `null` når det ikke finnes noe ark ennå. */
  ramme: Arkramme | null
  /** Layouten som vises nå — det som lagres når oppsettet eksporteres. */
  objekter: Kartobjekt[]
  /** Legger oppsettet på kartet. */
  onBruk: (oppsett: Kartoppsett, valg: { alle: boolean; erstatt: boolean }) => void
  onLukk: () => void
}

/**
 * Kartoppsett: hent en ferdig layout fra biblioteket, en fil eller en annen
 * løypefil, eller lagre den som står nå for å bruke den igjen.
 */
export function KartoppsettDialog({ løypenavn, ramme, objekter, onBruk, onLukk }: KartoppsettDialogProps) {
  const [mine, setMine] = useState(() => mineOppsett())
  const profil = useKlubbprofil()
  const ferdige = useMemo(() => standardoppsett(profil), [profil])
  const [valgt, setValgt] = useState<Kartoppsett | null>(null)
  const [alle, setAlle] = useState(løypenavn === null)
  const [erstatt, setErstatt] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const [melding, setMelding] = useState<string | null>(null)
  const [limt, setLimt] = useState('')
  const [ppen, setPpen] = useState<{ event: EventData; navn: string } | null>(null)
  const [navn, setNavn] = useState('')
  const filvelger = useRef<HTMLInputElement>(null)
  // Det valgte oppsettet og «Legg på kartet» står under biblioteket — på en
  // telefon langt under. Uten å rulle dit ser det ut som valget ikke tok.
  const valgtRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (valgt) valgtRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [valgt])

  const nåværende = useMemo(
    () => (ramme && objekter.length > 0 ? fraKartobjekter(objekter, ramme, navn.trim() || 'Min arkmal') : null),
    [ramme, objekter, navn],
  )

  const slipp = useFilslipp((f) => void lesFil(f[0]))
  const lesFil = async (fil: File) => {
    setFeil(null)
    setPpen(null)
    try {
      const tekst = await fil.text()
      const grunnnavn = fil.name.replace(/\.[^.]+$/, '')
      if (/\.ppen$/i.test(fil.name) || tekst.trimStart().startsWith('<')) {
        const event = parsePpen(tekst)
        if (!(event.objekter ?? []).length) throw new Error('Løypefila har ingen layout å hente.')
        setPpen({ event, navn: grunnnavn })
        setValgt(oppsettFraArrangement(event, førsteLøypeMedLayout(event), grunnnavn))
      } else {
        setValgt(lesKartoppsett(tekst, grunnnavn))
      }
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
    }
  }

  const kopierInstruks = async () => {
    try {
      await navigator.clipboard.writeText(KI_INSTRUKS)
      setMelding('Instruksen er kopiert. Lim den inn hos en KI, og lim svaret inn her.')
    } catch {
      setMelding('Fikk ikke kopiert — marker teksten under og kopier den selv.')
    }
  }

  return (
    <Portal>
      <div className="overlegg" onClick={onLukk}>
        <div
          className="dialog kartoppsett"
          role="dialog"
          aria-label="Arkmal"
          onClick={(e) => e.stopPropagation()}
        >
          <ArkHank onClose={onLukk} />
          <h2>Arkmal</h2>
          <p className="hjelp">
            Rammer, tekst, hvite felt og postbeskrivelse, plassert på arket
            {løypenavn ? ` til ${løypenavn}` : ' for alle poster'}. En arkmal
            måles i millimeter på arket, så den passer på alle kart.
          </p>
          {!ramme && (
            <p className="feil" role="alert">
              Det er ikke noe ark å plassere layouten på ennå — sett ut poster eller et utsnitt først.
            </p>
          )}

          <h3>Bibliotek</h3>
          <div className="oppsettliste">
            {[...ferdige, ...mine].map((o, i) => {
              const egen = i >= ferdige.length
              return (
                <div key={`${egen ? 'mine' : 'std'}-${o.navn}`} className="oppsettkort">
                  <button
                    className="oppsettvalg"
                    aria-pressed={valgt === o}
                    onClick={() => {
                      setValgt(o)
                      setPpen(null)
                    }}
                    title={o.beskrivelse}
                  >
                    <Forhåndsvisning oppsett={o} ramme={ramme} />
                    <span>{o.navn}</span>
                  </button>
                  {egen && (
                    <button
                      className="liten fare"
                      onClick={() => {
                        if (!window.confirm(`Slette «${o.navn}» fra mine arkmaler?`)) return
                        setMine(slettMittOppsett(o.navn))
                        if (valgt === o) setValgt(null)
                      }}
                    >
                      Slett
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          <div
            className={`knapperad filslipp ${slipp.over ? 'over' : ''}`}
            {...slipp.props}
          >
            <button onClick={() => filvelger.current?.click()}>Last opp .json eller .ppen…</button>
            <button onClick={() => void kopierInstruks()}>Kopier instruks til KI</button>
          </div>
          <input
            ref={filvelger}
            type="file"
            accept=".json,.ppen,application/json,application/xml,text/xml"
            hidden
            onChange={(e) => {
              const fil = e.target.files?.[0]
              e.target.value = ''
              if (fil) void lesFil(fil)
            }}
          />
          {melding && <p className="hjelp">{melding}</p>}
          <details>
            <summary>Lim inn JSON (f.eks. fra en KI)</summary>
            <textarea
              rows={5}
              value={limt}
              placeholder='{"format": "o-loyper-kartoppsett", "objekter": [ … ]}'
              onChange={(e) => setLimt(e.target.value)}
              aria-label="Arkmal som JSON"
            />
            <div className="knapperad">
              <button
                disabled={!limt.trim()}
                onClick={() => {
                  setFeil(null)
                  try {
                    setValgt(lesKartoppsett(limt, 'Limt inn'))
                    setPpen(null)
                  } catch (err) {
                    setFeil(err instanceof Error ? err.message : String(err))
                  }
                }}
              >
                Les inn
              </button>
            </div>
            <pre className="ki-instruks">{KI_INSTRUKS}</pre>
          </details>

          {ppen && ppen.event.courses.length > 0 && (
            <div className="felt">
              <label htmlFor="ppenloype">Hent layouten fra</label>
              <select
                id="ppenloype"
                defaultValue={førsteLøypeMedLayout(ppen.event) ?? ''}
                onChange={(e) => {
                  try {
                    setValgt(oppsettFraArrangement(ppen.event, e.target.value || null, ppen.navn))
                    setFeil(null)
                  } catch (err) {
                    setFeil(err instanceof Error ? err.message : String(err))
                  }
                }}
              >
                <option value="">Alle poster</option>
                {ppen.event.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {feil && (
            <p className="feil" role="alert">
              {feil}
            </p>
          )}

          {valgt && (
            <section className="oppsettvalgt" aria-label="Valgt oppsett" ref={valgtRef}>
              <h3>{valgt.navn}</h3>
              {valgt.beskrivelse && <p className="hjelp">{valgt.beskrivelse}</p>}
              <p className="hjelp">
                {valgt.objekter.length} {valgt.objekter.length === 1 ? 'objekt' : 'objekter'}
                {valgt.ark && ` · laget for ${arknavn(valgt.ark)}`}
              </p>
              {valgt.ark && ramme && arknavn(valgt.ark) !== arknavn(arkstørrelse(ramme)) && (
                <p className="hjelp" role="status">
                  Arket i kartet er {arknavn(arkstørrelse(ramme))}. Malen følger hjørnene,
                  men kan bli for tett eller luftig — bytt ark i utskriften, eller velg en
                  mal for {arknavn(arkstørrelse(ramme))}.
                </p>
              )}
              {valgt.vinduer?.length ? (
                <p className="hjelp" role="status">
                  Dette er en mal for et helt ark med {valgt.vinduer.length} kartvinduer, og
                  legges ikke på én løype. Velg det i utskriften under «Løyper per ark».
                </p>
              ) : null}
              {!valgt.vinduer?.length && løypenavn !== null && (
                <label className="løypelegger-kryss">
                  <input type="checkbox" checked={alle} onChange={(e) => setAlle(e.target.checked)} />
                  I alle løyper, ikke bare {løypenavn}
                </label>
              )}
              {!valgt.vinduer?.length && (
                <label className="løypelegger-kryss">
                  <input type="checkbox" checked={erstatt} onChange={(e) => setErstatt(e.target.checked)} />
                  Erstatt layouten som står der fra før
                </label>
              )}
              <div className="knapperad">
                <button
                  className="primar"
                  disabled={!ramme || !!valgt.vinduer?.length}
                  onClick={() => {
                    onBruk(valgt, { alle, erstatt })
                    onLukk()
                  }}
                >
                  Legg på kartet
                </button>
                <button onClick={() => lastNed(valgt)}>Last ned</button>
              </div>
            </section>
          )}

          <h3>Lagre layouten som står nå</h3>
          {nåværende ? (
            <>
              <div className="felt">
                <label htmlFor="oppsettnavn">Navn</label>
                <input
                  id="oppsettnavn"
                  type="text"
                  value={navn}
                  placeholder="Min arkmal"
                  onChange={(e) => setNavn(e.target.value)}
                />
              </div>
              <div className="knapperad">
                <button
                  onClick={() => {
                    setMine(lagreMittOppsett(nåværende))
                    setMelding(`«${nåværende.navn}» er lagret i biblioteket på denne enheten.`)
                  }}
                >
                  Lagre i biblioteket
                </button>
                <button onClick={() => lastNed(nåværende)}>Last ned som fil</button>
              </div>
            </>
          ) : (
            <p className="hjelp">Det er ingen layout på arket ennå.</p>
          )}

          <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
            <button onClick={onLukk}>Lukk</button>
          </div>
        </div>
      </div>
    </Portal>
  )
}

function lastNed(oppsett: Kartoppsett): void {
  const filnavn = `${oppsett.navn.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'kartoppsett'}.kartoppsett.json`
  lastNedFil(new Blob([skrivKartoppsett(oppsett)], { type: 'application/json' }), filnavn)
}

/** Den første løypa i en løypefil som har layout bare for seg, ellers ingen. */
function førsteLøypeMedLayout(event: EventData): string | null {
  const felles = (event.objekter ?? []).some((o) => !o.løyper || o.løyper.length === 0)
  if (felles) return null
  return event.courses.find((c) => (event.objekter ?? []).some((o) => o.løyper?.includes(c.id)))?.id ?? null
}

const A4: Arkramme = { ark: { minX: 0, minY: 0, maxX: 210, maxY: 297 }, tilKartMm: 1 }
const A4_LIGGENDE: Arkramme = { ark: { minX: 0, minY: 0, maxX: 297, maxY: 210 }, tilKartMm: 1 }

/** Eksempeltekst for plassholderne i forhåndsvisningen. */
function eksempel(tekst: string): string {
  return tekst
    .replace(/\$\(CourseName\)/g, 'Lang')
    .replace(/\$\(CourseLength\)/g, '5,2')
    .replace(/\$\(CutLength(?::[^()]*)?\)/g, '3,8')
    .replace(/\$\(CourseClimb\)/g, '180')
    .replace(/\$\(PrintScale\)/g, '1:10 000')
    .replace(/\$\(EventTitle\)/g, 'Klubbmesterskap')
    .replace(/\$\(EventDate\)/g, '12. september 2026')
    .replace(/\$\(ClassList\)/g, 'H21, D21')
    .replace(/\$\(MapInfo\)/g, 'Kartnavn · Utgitt 2019, revidert 2024 · Ekvidistanse 5 m · Karteier: Klubben')
    .replace(
      /\$\(MapBlock\)/g,
      'Kartnavn\nMålestokk 1:10 000 · Ekvidistanse 5 m\nUtgitt 2019 av Klubben, revidert 2024',
    )
    .replace(/\$\(MapScale\)/g, '1:10 000 · Ekv. 5 m')
    .replace(/\$\(MapFooter\)/g, 'Utgitt 2019 av Klubben, revidert 2024')
    .replace(/\$\(MapName\)/g, 'Kartnavn')
    .replace(/\$\(MapPublished\)/g, '2019')
    .replace(/\$\(MapRevised\)/g, '2024')
    .replace(/\$\(MapContourInterval\)/g, '5 m')
    .replace(/\$\(MapOwner\)/g, 'Klubben')
    .replace(/\$\(MapCredits\)/g, 'Synfaring: Ola Nordmann (2019)\nRentegning: Kari Hansen (2019)')
}

/** Oppsettet tegnet på arket, i millimeter. */
function Forhåndsvisning({ oppsett, ramme }: { oppsett: Kartoppsett; ramme: Arkramme | null }) {
  // Oppsettet vises på arket det er laget for; ellers på arket som står i kartet.
  // Et oppsett med kartvinduer er for et helt ark, og vises på A4 liggende.
  const r: Arkramme = oppsett.ark
    ? { ark: { minX: 0, minY: 0, maxX: oppsett.ark.bredde, maxY: oppsett.ark.høyde }, tilKartMm: 1 }
    : oppsett.vinduer?.length
      ? A4_LIGGENDE
      : (ramme ?? A4)
  const { bredde, høyde } = arkstørrelse(r)
  return (
    <svg
      className="oppsettforhånd"
      viewBox={`0 0 ${bredde} ${høyde}`}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      <rect
        x={0}
        y={0}
        width={bredde}
        height={høyde}
        fill={oppsett.vinduer?.length ? '#fff' : '#e8efe0'}
        stroke="#999"
        strokeWidth={1}
      />
      {(oppsett.vinduer ?? []).map((v, i) => {
        const [a, b] = v.punkter.map((q) => påArket(q, v.anker, r))
        return (
          <rect
            key={`vindu-${i}`}
            x={Math.min(a!.x, b!.x)}
            y={Math.min(a!.y, b!.y)}
            width={Math.abs(b!.x - a!.x)}
            height={Math.abs(b!.y - a!.y)}
            fill="#e8efe0"
          />
        )
      })}
      {oppsett.objekter.map((o, i) => {
        const p = o.punkter.map((q) => påArket(q, o.anker, r))
        const farge = objektfarge(o.farge)
        const strek = Math.max(0.6, o.linje?.bredde ?? 0.35)
        const [a, b] = p
        const boks = a && b
          ? { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
          : null
        switch (o.art) {
          case 'whiteout': {
            const ring = p.map((q) => `${q.x},${q.y}`).join(' ')
            if (o.dekkUtenfor) {
              const ytre = `M0,0 H${bredde} V${høyde} H0 Z`
              const indre = `M${p.map((q) => `${q.x},${q.y}`).join(' L')} Z`
              return <path key={i} d={`${ytre} ${indre}`} fill="#fff" fillRule="evenodd" />
            }
            return <polygon key={i} points={ring} fill="#fff" />
          }
          case 'ramme':
            return boks && <rect key={i} x={boks.x} y={boks.y} width={boks.w} height={boks.h} fill="none" stroke={farge} strokeWidth={strek} />
          case 'ellipse':
            return boks && (
              <ellipse key={i} cx={boks.x + boks.w / 2} cy={boks.y + boks.h / 2} rx={boks.w / 2} ry={boks.h / 2} fill="none" stroke={farge} strokeWidth={strek} />
            )
          case 'linje':
            return <polyline key={i} points={p.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke={farge} strokeWidth={strek} />
          case 'bilde':
            return (
              boks &&
              (o.bilde ? (
                <image
                  key={i}
                  href={`data:${bildetype(o.bilde.format)};base64,${o.bilde.data}`}
                  x={boks.x}
                  y={boks.y}
                  width={boks.w}
                  height={boks.h}
                  preserveAspectRatio="none"
                />
              ) : (
                <rect key={i} x={boks.x} y={boks.y} width={boks.w} height={boks.h} fill="#bbb" />
              ))
            )
          case 'tekst': {
            if (!boks) return null
            const linjer = eksempel(o.tekst ?? '').split('\n')
            const oppsett = tekstoppsett(o, { bredde: boks.w, høyde: boks.h }, 1, linjer)
            const { størrelse } = oppsett
            const synlige = oppsett.linjer.filter((l) => l.bredde > 0)
            const venstre = Math.min(...synlige.map((l) => l.x))
            return (
              <g key={i}>
                {o.hvitBunn && synlige.length > 0 && (
                  <rect
                    x={boks.x + venstre - 0.8}
                    y={boks.y + oppsett.grunnlinje - størrelse * 0.8 - 0.8}
                    width={Math.max(...synlige.map((l) => l.x + l.bredde)) - venstre + 1.6}
                    height={størrelse * ((linjer.length - 1) * 1.2 + 1.05) + 1.6}
                    fill="#fff"
                  />
                )}
                {oppsett.linjer.map((l, j) => {
                  const plass = { x: boks.x + l.x, y: boks.y + oppsett.grunnlinje + j * oppsett.linjeavstand }
                  const d = skriftSvg(l.tekst, o.skrift, { ...plass, størrelse })
                  return d !== null ? (
                    <path key={j} d={d} fill={farge} />
                  ) : (
                    <text
                      key={j}
                      {...plass}
                      fontSize={størrelse}
                      fill={farge}
                      fontWeight={o.skrift?.fet ? 'bold' : 'normal'}
                      fontFamily="Helvetica, Arial, sans-serif"
                    >
                      {l.tekst}
                    </text>
                  )
                })}
              </g>
            )
          }
          case 'flate':
            return <polygon key={i} points={p.map((q) => `${q.x},${q.y}`).join(' ')} fill={farge} />
          case 'beskrivelse': {
            if (!a) return null
            const rute = o.rute ?? 6
            return (
              <g key={i}>
                <rect x={a.x} y={a.y} width={rute * 8} height={rute * 9} fill="#fff" stroke="#000" strokeWidth={0.6} />
                {Array.from({ length: 8 }, (_, k) => (
                  <line key={k} x1={a.x} x2={a.x + rute * 8} y1={a.y + rute * (k + 1)} y2={a.y + rute * (k + 1)} stroke="#000" strokeWidth={0.3} />
                ))}
              </g>
            )
          }
        }
      })}
    </svg>
  )
}
