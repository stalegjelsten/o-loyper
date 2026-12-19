import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeftRight, X } from 'lucide-react'
import { Dialog } from './Dialog'
import { summarize } from '../lib/revisions'
import {
  endredePoster,
  løypetekst,
  løypevalg,
  POSTARTNAVN,
  sammenlignLøyper,
  type Postart,
  type Punkt,
  type Sammenligningspost,
  type Strekkart,
} from '../lib/loypesammenligning'
import type { EventData } from '../lib/types'
import './Loypesammenligning.css'

/** En versjon av løypene som kan stå på den ene sida: en løypeversjon, eller utkastet. */
export interface Løypekilde {
  id: string
  /** «Versjon 3», «Utkastet i løypeleggeren» */
  navn: string
  /** «I bruk», «12. des.» */
  merknad?: string
  event: EventData
}

/** Hele kartet som ett bilde, og hvor det ligger i kartets millimeter. */
export interface Kartbilde {
  png: Uint8Array
  område: { minX: number; minY: number; maxX: number; maxY: number }
}

export interface LoypesammenligningProps {
  kilder: Løypekilde[]
  /** Id-ene som står valgt når den åpnes. */
  fra: string
  til: string
  /** Tegner bakgrunnskartet. Uten den, eller om det feiler, står løypene på hvitt. */
  tegnKart?: () => Promise<Kartbilde>
  onClose: () => void
}

/** Fargene i kartet. Lilla er løypa slik den er nå, som på et o-kart. */
const FARGE = {
  før: '#7a7a7a',
  lilla: '#b0189a',
  ny: '#00a33a',
  borte: '#e5002b',
  flytt: '#ff8a00',
  merket: '#0a6cff',
}

/** Ringen og strekene i kartets millimeter (som på et kart i 1:15 000). */
const RING_MM = 3
const STREK_MM = 0.35

type Utsnitt = { x: number; y: number; w: number; h: number }

/**
 * To versjoner av løypene i samme kart (`lib/loypesammenligning.ts`): den
 * første grå og stiplet, den andre lilla, med piler der postene er flyttet,
 * og grønt og rødt for det som er kommet til og tatt bort. Velg én løype for
 * å se strekkene. Lista til høyre er de samme endringene som i «Vis
 * endringer» i Versjoner, og et trykk på en post zoomer kartet dit.
 */
export function Loypesammenligning({ kilder, fra: fraStart, til: tilStart, tegnKart, onClose }: LoypesammenligningProps) {
  const [fraId, setFraId] = useState(fraStart)
  const [tilId, setTilId] = useState(tilStart)
  const [løypeNøkkel, setLøypeNøkkel] = useState<string>('')
  const [valgt, setValgt] = useState<string | null>(null)
  const [visUendret, setVisUendret] = useState(true)
  const [visKart, setVisKart] = useState(true)
  const [kart, setKart] = useState<{ url: string; område: Kartbilde['område'] } | null>(null)
  const [kartFeil, setKartFeil] = useState<string | null>(null)

  const fra = kilder.find((k) => k.id === fraId) ?? kilder[0]!
  const til = kilder.find((k) => k.id === tilId) ?? kilder[0]!

  const valg = useMemo(() => løypevalg(fra.event, til.event), [fra, til])
  const løype = valg.find((v) => v.nøkkel === løypeNøkkel) ?? null
  // En løype som ikke finnes i de nye versjonene, kjennes igjen på navnet.
  useEffect(() => {
    if (!løypeNøkkel || løype) return
    setLøypeNøkkel('')
  }, [løypeNøkkel, løype])

  const s = useMemo(() => sammenlignLøyper(fra.event, til.event, løype), [fra, til, løype])
  const endret = useMemo(() => endredePoster(s), [s])

  // Kartet tegnes én gang, i utskriftsarbeideren.
  const tegnRef = useRef(tegnKart)
  useEffect(() => {
    const tegn = tegnRef.current
    if (!tegn) return
    let avbrutt = false
    let lagd: string | null = null
    tegn()
      .then(({ png, område }) => {
        if (avbrutt) return
        lagd = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }))
        setKart({ url: lagd, område })
      })
      .catch((err: unknown) => {
        if (!avbrutt) setKartFeil(err instanceof Error ? err.message : String(err))
      })
    return () => {
      avbrutt = true
      if (lagd) URL.revokeObjectURL(lagd)
    }
  }, [])

  // --- Utsnittet: svg-koordinater er kartets millimeter med y snudd. ---
  const flate = useRef<HTMLDivElement>(null)
  const [størrelse, setStørrelse] = useState({ b: 800, h: 600 })
  useEffect(() => {
    const f = flate.current
    if (!f) return
    const mål = () => setStørrelse({ b: f.clientWidth || 800, h: f.clientHeight || 600 })
    mål()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(mål)
    ro.observe(f)
    return () => ro.disconnect()
  }, [])

  const [utsnitt, setUtsnitt] = useState<Utsnitt | null>(null)
  const tilpass = (boks: { minX: number; minY: number; maxX: number; maxY: number } | null, luft = 15) => {
    if (!boks) return
    const w = Math.max(boks.maxX - boks.minX + 2 * luft, 40)
    const h = Math.max(boks.maxY - boks.minY + 2 * luft, 40)
    const cx = (boks.minX + boks.maxX) / 2
    const cy = -(boks.minY + boks.maxY) / 2
    setUtsnitt({ x: cx - w / 2, y: cy - h / 2, w, h })
  }
  // Hele løypa når valget endres.
  const boks = s.boks
  const boksNøkkel = boks ? `${boks.minX},${boks.minY},${boks.maxX},${boks.maxY}` : ''
  useEffect(() => {
    tilpass(boks)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boksNøkkel])

  /** Utsnittet slik det faktisk vises: utvidet til flatens sideforhold. */
  const vist = useMemo(() => {
    const u = utsnitt ?? { x: -100, y: -100, w: 200, h: 200 }
    const forhold = størrelse.b / størrelse.h
    if (u.w / u.h > forhold) {
      const h = u.w / forhold
      return { x: u.x, y: u.y - (h - u.h) / 2, w: u.w, h }
    }
    const w = u.h * forhold
    return { x: u.x - (w - u.w) / 2, y: u.y, w, h: u.h }
  }, [utsnitt, størrelse])
  const pxPerMm = størrelse.b / vist.w
  // Langt ute blir ringene små; da tegnes alt større, så det fortsatt synes.
  const f = Math.max(1, 2.2 / pxPerMm)

  const zoom = (faktor: number, px: number, py: number) => {
    const mx = vist.x + (px / størrelse.b) * vist.w
    const my = vist.y + (py / størrelse.h) * vist.h
    const w = Math.min(Math.max(vist.w / faktor, 10), 5000)
    const h = (w * vist.h) / vist.w
    setUtsnitt({ x: mx - ((mx - vist.x) * w) / vist.w, y: my - ((my - vist.y) * h) / vist.h, w, h })
  }
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  useEffect(() => {
    const el = flate.current
    if (!el) return
    const påHjul = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomRef.current(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', påHjul, { passive: false })
    return () => el.removeEventListener('wheel', påHjul)
  }, [])

  const drag = useRef<{ id: number; x: number; y: number; flyttet: boolean } | null>(null)
  /** Om siste trykk ble et drag, så det ikke også velger en post. */
  const dratt = useRef(false)

  const velg = (p: Sammenligningspost) => {
    setValgt(p.nøkkel)
    const punkter = [p.før, p.etter].filter((q): q is Punkt => Boolean(q))
    const xs = punkter.map((q) => q.x)
    const ys = punkter.map((q) => q.y)
    tilpass({ minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }, 25)
  }

  const postene = s.poster.filter((p) => visUendret || p.art !== 'lik' || p.nøkkel === valgt)

  const valgtPost = s.poster.find((p) => p.nøkkel === valgt) ?? null

  return (
    <Dialog label="Sammenlign løypeversjoner" onClose={onClose} className="loypesammenligning" lukkPåBakgrunn={false}>
      <div className="ls-topp">
        <h2>Sammenlign løypeversjoner</h2>
        <button type="button" className="ikonknapp" aria-label="Lukk" onClick={onClose}>
          <X size={20} />
        </button>
      </div>

      <div className="ls-valg">
        <Versjonsvelger etikett="Fra" verdi={fra.id} kilder={kilder} onEndre={setFraId} farge={FARGE.før} />
        <button
          type="button"
          className="ikonknapp"
          title="Bytt om"
          aria-label="Bytt om på versjonene"
          onClick={() => {
            setFraId(til.id)
            setTilId(fra.id)
          }}
        >
          <ArrowLeftRight size={18} />
        </button>
        <Versjonsvelger etikett="Til" verdi={til.id} kilder={kilder} onEndre={setTilId} farge={FARGE.lilla} />
        <label className="ls-felt">
          <span>Løype</span>
          <select value={løypeNøkkel} onChange={(e) => setLøypeNøkkel(e.target.value)}>
            <option value="">Alle poster</option>
            {valg.map((v) => (
              <option key={v.nøkkel} value={v.nøkkel}>
                {v.navn}
                {!v.før ? ' (ny)' : !v.etter ? ' (borte)' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="ls-kropp">
        <div
          ref={flate}
          className="ls-kart"
          onPointerDown={(e) => {
            dratt.current = false
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, flyttet: false }
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (!d || d.id !== e.pointerId) return
            const dx = e.clientX - d.x
            const dy = e.clientY - d.y
            if (!d.flyttet) {
              if (Math.abs(dx) + Math.abs(dy) <= 3) return
              // Pekeren fanges først når det er et drag, så et trykk på en
              // post fortsatt når posten.
              d.flyttet = true
              dratt.current = true
              try {
                e.currentTarget.setPointerCapture(e.pointerId)
              } catch {
                // Pekeren er ikke lenger aktiv.
              }
            }
            d.x = e.clientX
            d.y = e.clientY
            setUtsnitt({ ...vist, x: vist.x - dx / pxPerMm, y: vist.y - dy / pxPerMm })
          }}
          onPointerUp={() => {
            drag.current = null
          }}
          onPointerCancel={() => {
            drag.current = null
          }}
          onDoubleClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            zoom(2, e.clientX - r.left, e.clientY - r.top)
          }}
        >
          <svg
            viewBox={`${vist.x} ${vist.y} ${vist.w} ${vist.h}`}
            width="100%"
            height="100%"
            role="img"
            aria-label={`Løypene i ${fra.navn} og ${til.navn}`}
          >
            {kart && visKart && (
              <image
                href={kart.url}
                x={kart.område.minX}
                y={-kart.område.maxY}
                width={kart.område.maxX - kart.område.minX}
                height={kart.område.maxY - kart.område.minY}
                preserveAspectRatio="none"
                opacity={0.55}
              />
            )}
            {s.strekk.map((k) => (
              <Strekk key={k.nøkkel} fra={k.fra} til={k.til} art={k.art} f={f} />
            ))}
            {postene.map((p) => (
              <Post
                key={p.nøkkel}
                p={p}
                f={f}
                valgt={p.nøkkel === valgt}
                onVelg={() => {
                  if (!dratt.current) setValgt(p.nøkkel)
                }}
              />
            ))}
          </svg>
          <div className="ls-kartknapper">
            <button type="button" aria-label="Zoom inn" onClick={() => zoom(1.5, størrelse.b / 2, størrelse.h / 2)}>
              +
            </button>
            <button type="button" aria-label="Zoom ut" onClick={() => zoom(1 / 1.5, størrelse.b / 2, størrelse.h / 2)}>
              −
            </button>
            <button type="button" onClick={() => tilpass(s.boks)}>
              {løype ? 'Hele løypa' : 'Alle postene'}
            </button>
          </div>
          {!kart && tegnKart && (
            <p className="ls-kartstatus">{kartFeil ? `Uten kart: ${kartFeil}` : 'Tegner kartet …'}</p>
          )}
        </div>

        <aside className="ls-panel">
          <p className="ls-oppsummering">
            <strong>
              {fra.navn} → {til.navn}
            </strong>
            <br />
            {summarize(s.diff)}
          </p>

          {s.diff.scaleChange && (
            <p className="varsel">
              Målestokken er endret fra 1:{s.diff.scaleChange.from} til 1:{s.diff.scaleChange.to}. Da ligger
              postene et annet sted i terrenget enn før.
            </p>
          )}

          {løype && (
            <div className="ls-løype">
              <div>
                <span className="ls-strek" style={{ background: FARGE.før }} /> {fra.navn}:{' '}
                {løypetekst(løype.før, fra.event)}
              </div>
              <div>
                <span className="ls-strek" style={{ background: FARGE.lilla }} /> {til.navn}:{' '}
                {løypetekst(løype.etter, til.event)}
              </div>
              {s.løypeendring?.summary && <small>{s.løypeendring.summary}</small>}
              {!s.løypeendring && løype.før && løype.etter && <small>Samme poster i samme rekkefølge.</small>}
            </div>
          )}

          <div className="ls-brytere">
            <label>
              <input type="checkbox" checked={visUendret} onChange={(e) => setVisUendret(e.target.checked)} /> Vis
              uendrede poster
            </label>
            {kart && (
              <label>
                <input type="checkbox" checked={visKart} onChange={(e) => setVisKart(e.target.checked)} /> Vis
                kartet
              </label>
            )}
          </div>

          <Tegnforklaring medStrekk={Boolean(løype)} />

          {endret.length === 0 ? (
            <p className="hjelp">Ingen poster er endret{løype ? ' i løypa' : ''}.</p>
          ) : (
            <ul className="diff ls-liste">
              {endret.map((p) => (
                <li key={p.nøkkel}>
                  <button
                    type="button"
                    className={p.nøkkel === valgt ? 'valgt' : ''}
                    onClick={() => velg(p)}
                  >
                    <span className={`diff-art ${cssArt(p.art)}`}>{POSTARTNAVN[p.art]}</span>
                    <span className="diff-tekst">
                      <strong>{p.navn}</strong>
                      <Detaljer p={p} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {valgtPost && valgtPost.art === 'lik' && (
            <p className="hjelp">
              {valgtPost.navn} er lik i begge versjonene.
            </p>
          )}
        </aside>
      </div>
    </Dialog>
  )
}

function Versjonsvelger({
  etikett,
  verdi,
  kilder,
  onEndre,
  farge,
}: {
  etikett: string
  verdi: string
  kilder: Løypekilde[]
  onEndre: (id: string) => void
  farge: string
}) {
  return (
    <label className="ls-felt">
      <span>
        <span className="ls-strek" style={{ background: farge }} /> {etikett}
      </span>
      <select value={verdi} onChange={(e) => onEndre(e.target.value)}>
        {kilder.map((k) => (
          <option key={k.id} value={k.id}>
            {k.navn}
            {k.merknad ? ` · ${k.merknad}` : ''}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Klassen i den felles endringslista (`.diff-art`) som gir fargen. */
function cssArt(art: Postart): string {
  if (art === 'ut') return 'fjernet'
  if (art === 'inn') return 'ny'
  return art
}

function Detaljer({ p }: { p: Sammenligningspost }) {
  const deler: string[] = []
  if (p.flyttetM !== undefined) deler.push(`${Math.round(p.flyttetM)} m`)
  for (const d of p.endring?.descriptions ?? []) deler.push(`${d.box}: ${d.from ?? '–'} → ${d.to ?? '–'}`)
  if (p.art === 'ut') deler.push('står fortsatt i andre løyper')
  if (p.art === 'inn') deler.push('fantes fra før i andre løyper')
  return deler.length ? <small>{deler.join(' · ')}</small> : null
}

/** Et punkt i svg-en: y snudd, siden kartets millimeter går oppover. */
const sv = (p: Punkt) => ({ x: p.x, y: -p.y })

/** Linja fra `a` til `b`, kortet inn med `r` i hver ende, eller null om den blir borte. */
function innkortet(a: Punkt, b: Punkt, r: number): [Punkt, Punkt] | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l = Math.hypot(dx, dy)
  if (l <= 2 * r) return null
  const ux = dx / l
  const uy = dy / l
  return [
    { x: a.x + ux * r, y: a.y + uy * r },
    { x: b.x - ux * r, y: b.y - uy * r },
  ]
}

const STREKKFARGE: Record<Strekkart, string> = { lik: FARGE.lilla, ny: FARGE.ny, borte: FARGE.borte }

function Strekk({ fra, til, art, f }: { fra: Punkt; til: Punkt; art: Strekkart; f: number }) {
  const linje = innkortet(sv(fra), sv(til), RING_MM * f)
  if (!linje) return null
  const [a, b] = linje
  return (
    <line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={STREKKFARGE[art]}
      strokeWidth={STREK_MM * f * (art === 'lik' ? 1 : 1.6)}
      strokeDasharray={art === 'borte' ? `${1.6 * f} ${1 * f}` : undefined}
      strokeLinecap="round"
    />
  )
}

/** Ringen (eller trekanten, eller dobbeltringen) for en post. */
function Symbol({
  p,
  kind,
  farge,
  f,
  stiplet,
  tykk,
}: {
  p: Punkt
  kind: Sammenligningspost['kind']
  farge: string
  f: number
  stiplet?: boolean
  tykk?: boolean
}) {
  const q = sv(p)
  const r = RING_MM * f
  const felles = {
    fill: 'none',
    stroke: farge,
    strokeWidth: STREK_MM * f * (tykk ? 2 : 1),
    strokeDasharray: stiplet ? `${1.2 * f} ${0.8 * f}` : undefined,
  }
  if (kind === 'start') {
    const h = r * 1.15
    const punkter = [0, 120, 240]
      .map((v) => (v - 90) * (Math.PI / 180))
      .map((v) => `${q.x + h * Math.cos(v)},${q.y + h * Math.sin(v)}`)
      .join(' ')
    return <polygon points={punkter} {...felles} />
  }
  if (kind === 'finish') {
    return (
      <>
        <circle cx={q.x} cy={q.y} r={r * 0.75} {...felles} />
        <circle cx={q.x} cy={q.y} r={r * 1.05} {...felles} />
      </>
    )
  }
  return <circle cx={q.x} cy={q.y} r={r} {...felles} />
}

function Post({
  p,
  f,
  valgt,
  onVelg,
}: {
  p: Sammenligningspost
  f: number
  valgt: boolean
  onVelg: () => void
}) {
  const deler: ReactNode[] = []
  const r = RING_MM * f
  const hoved = p.etter ?? p.før!

  if (valgt) {
    const q = sv(hoved)
    deler.push(<circle key="merke" cx={q.x} cy={q.y} r={r * 1.9} fill={FARGE.merket} opacity={0.18} />)
  }

  switch (p.art) {
    case 'fjernet':
    case 'ut':
      deler.push(<Symbol key="før" p={p.før!} kind={p.kind} farge={FARGE.borte} f={f} stiplet tykk />)
      break
    case 'ny':
    case 'inn':
      deler.push(<Symbol key="etter" p={p.etter!} kind={p.kind} farge={FARGE.ny} f={f} tykk />)
      break
    default: {
      if (p.art === 'flyttet' && p.før && p.etter) {
        deler.push(<Symbol key="før" p={p.før} kind={p.kind} farge={FARGE.før} f={f} stiplet />)
        const pil = innkortet(sv(p.før), sv(p.etter), r)
        if (pil) {
          const [a, b] = pil
          const v = Math.atan2(b.y - a.y, b.x - a.x)
          const s = 1.4 * f
          deler.push(
            <g key="pil" stroke={FARGE.flytt} strokeWidth={STREK_MM * f * 1.4} fill="none" strokeLinecap="round">
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              <polyline
                points={`${b.x - s * Math.cos(v - 0.5)},${b.y - s * Math.sin(v - 0.5)} ${b.x},${b.y} ${b.x - s * Math.cos(v + 0.5)},${b.y - s * Math.sin(v + 0.5)}`}
              />
            </g>,
          )
        }
      }
      const endret = p.art !== 'lik'
      deler.push(
        <Symbol
          key="etter"
          p={p.etter!}
          kind={p.kind}
          farge={p.art === 'flyttet' ? FARGE.flytt : endret ? FARGE.merket : FARGE.lilla}
          f={f}
          tykk={endret}
        />,
      )
    }
  }

  const q = sv(hoved)
  const tekstfarge =
    p.art === 'fjernet' || p.art === 'ut'
      ? FARGE.borte
      : p.art === 'ny' || p.art === 'inn'
        ? FARGE.ny
        : p.art === 'lik'
          ? FARGE.lilla
          : p.art === 'flyttet'
            ? FARGE.flytt
            : FARGE.merket
  const visNavn = p.kind === 'normal' || p.kind === undefined
  return (
    <g
      className="ls-post"
      onClick={(e) => {
        e.stopPropagation()
        onVelg()
      }}
    >
      {/* Et usynlig treffområde, så ringen kan trykkes på også i midten. */}
      <circle cx={q.x} cy={q.y} r={r * 1.3} fill="transparent" />
      {deler}
      {visNavn && (
        <text
          x={q.x + r * 1.15}
          y={q.y - r * 0.9}
          fontSize={4 * f}
          fill={tekstfarge}
          stroke="#fff"
          strokeWidth={0.6 * f}
          paintOrder="stroke"
          fontWeight={700}
        >
          {p.navn}
        </text>
      )}
    </g>
  )
}

function Tegnforklaring({ medStrekk }: { medStrekk: boolean }) {
  const rad = (farge: string, tekst: string, stiplet = false) => (
    <li>
      <svg width="22" height="14" aria-hidden="true">
        <circle cx="11" cy="7" r="5" fill="none" stroke={farge} strokeWidth="2" strokeDasharray={stiplet ? '3 2' : undefined} />
      </svg>
      {tekst}
    </li>
  )
  return (
    <ul className="ls-forklaring">
      {rad(FARGE.lilla, 'Uendret')}
      {rad(FARGE.flytt, 'Flyttet (pil fra der den sto)')}
      {rad(FARGE.ny, 'Ny, eller lagt inn i løypa')}
      {rad(FARGE.borte, 'Fjernet, eller tatt ut av løypa', true)}
      {rad(FARGE.merket, 'Ny kode eller beskrivelse')}
      {medStrekk && (
        <li>
          <svg width="22" height="14" aria-hidden="true">
            <line x1="2" y1="4" x2="20" y2="4" stroke={FARGE.ny} strokeWidth="2" />
            <line x1="2" y1="10" x2="20" y2="10" stroke={FARGE.borte} strokeWidth="2" strokeDasharray="3 2" />
          </svg>
          Nytt strekk / strekk som er borte
        </li>
      )}
    </ul>
  )
}
