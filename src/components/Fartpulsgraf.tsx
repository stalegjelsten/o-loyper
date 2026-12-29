import { type CSSProperties, memo, type PointerEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Avspillingsklokke, type Avspillingsspor, posisjonVedTid, varighet } from '../lib/avspilling'
import type { Tidslinjestrekk } from '../lib/avspillingstid'
import { type Fartpuls, fartpuls, type Grafverdi, stegVed, tempotekst } from '../lib/fartpuls'
import type { Sporkartlag } from '../lib/sporkartlag'

export interface FartpulsgrafProps {
  klokke: Avspillingsklokke
  /** Løperne det kan velges mellom: dem som spilles, slik de er kuttet nå. */
  spor: readonly Avspillingsspor[]
  /** Lappen til hver løper i kartet: den skiller to med samme navn i velgeren. */
  korte: ReadonlyMap<string, string>
  /** Løperen grafen viser. */
  løper: Avspillingsspor
  onLøper: (id: string) => void
  /** Alle starter samtidig, og tiden i sporet er `punkter[0].t + t`. */
  felles: boolean
  /** Strekkene til løperen på tidslinja: postene blir loddrette streker. */
  strekk: readonly Tidslinjestrekk[]
  /** Brukeren dro i grafen: avspillingen følger ikke løpet i sanntid lenger. */
  onSøk?: () => void
  /** Prikken i kartet der grafen pekes på. */
  kartlag?: Sporkartlag
}

/** Farten blå og pulsen rød: de skilles også av den som er fargesvak. Verdiene står i styles.css. */
const VENSTRE = 30
const HØYRE = 8
const TOPP = 4
/** Plassen til nummeret på postene under grafene. */
const BUNN = 14
const FARTSHØYDE = 52
const PULSHØYDE = 44
const MELLOM = 9

interface Mål {
  bredde: number
  høyde: number
  px: (t: number) => number
  fart: (v: number) => number
  puls: (v: number) => number
  bunn: number
}

/** Linja gjennom stegene som har en verdi, brutt der det er et hull. */
function linje(verdier: readonly Grafverdi[], x: (k: number) => number, y: (v: number) => number): string {
  let d = ''
  let på = false
  verdier.forEach((v, k) => {
    if (v === null) {
      på = false
      return
    }
    d += `${på ? 'L' : 'M'}${x(k).toFixed(1)} ${y(v).toFixed(1)}`
    på = true
  })
  return d
}

/** Flaten under linja, ett stykke per sammenhengende bit. */
function flate(verdier: readonly Grafverdi[], x: (k: number) => number, y: (v: number) => number, bunn: number): string {
  let d = ''
  let fra: number | null = null
  verdier.forEach((v, k) => {
    if (v !== null) {
      if (fra === null) {
        fra = k
        d += `M${x(k).toFixed(1)} ${bunn}`
      }
      d += `L${x(k).toFixed(1)} ${y(v).toFixed(1)}`
    }
    if (fra !== null && (v === null || k === verdier.length - 1)) {
      d += `L${x(v === null ? k - 1 : k).toFixed(1)} ${bunn}Z`
      fra = null
    }
  })
  return d
}

/**
 * Kurvene, aksene og postene. For seg selv, og bare tegnet på nytt når løperen
 * eller bredden er en annen: linja nederst i avspillingen tegnes for hvert
 * tikk av klokka.
 */
const Kurver = memo(function Kurver({ g, mål, strekk }: { g: Fartpuls; mål: Mål; strekk: readonly Tidslinjestrekk[] }) {
  const n = g.fart.length
  const x = (k: number) => mål.px(g.fra + ((k + 0.5) / n) * (g.til - g.fra))
  const høyre = mål.bredde - HØYRE
  const fartsbunn = mål.fart(0)
  let sist = -Infinity
  return (
    <>
      {strekk.map((s, i) => {
        if (s.til <= g.fra || s.til >= g.til + 1) return null
        const der = mål.px(s.til)
        const navn = i === strekk.length - 1 ? 'M' : String(s.i + 1)
        const plass = der - sist > 8 + navn.length * 5
        if (plass) sist = der
        return (
          <g key={s.i} className="fartpuls-post">
            <line x1={der} x2={der} y1={TOPP} y2={mål.bunn} />
            {plass && (
              <text x={Math.min(der, mål.bredde - 5)} y={mål.høyde - 3} textAnchor="middle">
                {navn}
              </text>
            )}
          </g>
        )
      })}
      {[0, g.fartsmaks / 2, g.fartsmaks].map((v) => (
        <g key={v} className={v === 0 ? 'fartpuls-akse null' : 'fartpuls-akse'}>
          <line x1={VENSTRE} x2={høyre} y1={mål.fart(v)} y2={mål.fart(v)} />
          <text x={VENSTRE - 5} y={mål.fart(v) + (v === g.fartsmaks ? 7 : v === 0 ? 1 : 3.5)} textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      <path d={flate(g.fart, x, mål.fart, fartsbunn)} className="fartpuls-flate" />
      <path d={linje(g.fart, x, mål.fart)} className="fartpuls-linje fart" />
      {g.puls && (
        <>
          {[g.pulsmin, g.pulsmaks].map((v) => (
            <g key={v} className={v === g.pulsmin ? 'fartpuls-akse null' : 'fartpuls-akse'}>
              <line x1={VENSTRE} x2={høyre} y1={mål.puls(v)} y2={mål.puls(v)} />
              <text x={VENSTRE - 5} y={mål.puls(v) + (v === g.pulsmaks ? 7 : 1)} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          <path d={linje(g.puls, x, mål.puls)} className="fartpuls-linje puls" />
        </>
      )}
    </>
  )
})

/** Streken ved en tid, med en prikk på hver kurve. */
function Strek({ g, mål, t, slag }: { g: Fartpuls; mål: Mål; t: number; slag: 'nå' | 'pek' }) {
  const k = stegVed(g, t)
  if (k === null) return null
  const x = mål.px(t)
  const fart = g.fart[k]
  const puls = g.puls?.[k] ?? null
  return (
    <g className={`fartpuls-strek ${slag}`}>
      <line x1={x} x2={x} y1={TOPP} y2={mål.bunn} />
      {fart !== null && <circle cx={x} cy={mål.fart(fart)} r={4} className="fart" />}
      {puls !== null && <circle cx={x} cy={mål.puls(puls)} r={4} className="puls" />}
    </g>
  )
}

/**
 * Grafen med fart og puls for én løper, under tidslinja i avspillingen. Den er
 * en tidslinje til: et trykk eller et drag flytter avspillingen dit, og en
 * strek følger tiden. Pekes det på den, står tempoet og pulsen der, og kartet
 * viser hvor løperen var.
 *
 * Farten og pulsen har hver sin graf over den samme tiden, framfor hver sin
 * akse i den samme: der kurvene krysser hverandre, sier det ikke noe.
 */
export function Fartpulsgraf({ klokke, spor, korte, løper, onLøper, felles, strekk, onSøk, kartlag }: FartpulsgrafProps) {
  const rammeRef = useRef<HTMLDivElement | null>(null)
  const [bredde, setBredde] = useState(320)
  useLayoutEffect(() => {
    const el = rammeRef.current
    if (!el) return
    const mål = () => el.clientWidth > 0 && setBredde(el.clientWidth)
    mål()
    if (typeof ResizeObserver === 'undefined') return
    const vakt = new ResizeObserver(mål)
    vakt.observe(el)
    return () => vakt.disconnect()
  }, [])
  const g = useMemo(() => fartpuls(løper, felles), [løper, felles])
  const [pek, setPek] = useState<number | null>(null)
  const drar = useRef(false)

  const mål = useMemo((): Mål | null => {
    if (!g) return null
    const fartsbunn = TOPP + FARTSHØYDE
    const pulsbunn = fartsbunn + MELLOM + PULSHØYDE
    const bunn = g.puls ? pulsbunn : fartsbunn
    const andel = (v: number, lo: number, hi: number) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
    return {
      bredde,
      bunn,
      høyde: bunn + BUNN,
      px: (t) => VENSTRE + ((t - g.fra) / (g.til - g.fra)) * (bredde - VENSTRE - HØYRE),
      fart: (v) => fartsbunn - andel(v, 0, g.fartsmaks) * FARTSHØYDE,
      puls: (v) => pulsbunn - andel(v, g.pulsmin, g.pulsmaks) * PULSHØYDE,
    }
  }, [g, bredde])

  const visIKartet = (t: number | null) => {
    if (t === null) kartlag?.settPek([])
    else {
      const p = posisjonVedTid(løper.punkter, (felles ? løper.punkter[0].t : 0) + t)
      kartlag?.settPek([{ x: p.x, y: p.y, farge: løper.farge }])
    }
  }
  const tidVed = (e: PointerEvent<SVGSVGElement>): number => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / Math.max(1, r.width)) * bredde
    const andel = Math.min(1, Math.max(0, (x - VENSTRE) / (bredde - VENSTRE - HØYRE)))
    return g!.fra + andel * (g!.til - g!.fra)
  }
  const søk = (t: number) => {
    onSøk?.()
    klokke.sett(t)
  }
  const slutt = () => {
    drar.current = false
    setPek(null)
    visIKartet(null)
  }

  const vises = pek ?? klokke.t
  const k = g ? stegVed(g, vises) : null
  const tempo = g && k !== null ? tempotekst(g.fart[k]) : null
  const pulsNå = g && k !== null ? (g.puls?.[k] ?? null) : null
  const snittempo = g ? tempotekst(g.snitt.fart) : null

  return (
    <div className="fartpuls" role="group" aria-label={`Fart og puls for ${løper.navn}`} data-omvisning="fartpuls">
      <div className="fartpuls-hode">
        <span className="fartpuls-hvem">
          <span className="sporfarge" style={{ background: løper.farge } as CSSProperties} aria-hidden="true" />
          {spor.length > 1 ? (
            <select value={løper.id} onChange={(e) => onLøper(e.target.value)} aria-label="Løperen i grafen">
              {spor.map((s) => (
                <option key={s.id} value={s.id}>
                  {spor.some((a) => a !== s && a.navn === s.navn) ? `${s.navn} (${korte.get(s.id)})` : s.navn}
                </option>
              ))}
            </select>
          ) : (
            <strong>{løper.navn}</strong>
          )}
        </span>
        {g && (
          <>
            {/* Tallene der det pekes, ellers der avspillingen står. Tida står bare når den er en annen enn klokkas. */}
            <span className="fartpuls-verdier">
              {pek !== null && <span className="fartpuls-tid">{varighet(pek - (felles ? 0 : g.fra))}</span>}
              <span>
                <i className="fart" aria-hidden="true" /> <b>{tempo ?? '–'}</b> /km
              </span>
              {g.puls && (
                <span>
                  <i className="puls" aria-hidden="true" /> <b>{pulsNå === null ? '–' : Math.round(pulsNå)}</b> slag/min
                </span>
              )}
            </span>
            <span className="fartpuls-snitt">
              Snitt {snittempo ?? '–'} /km
              {g.snitt.puls !== null && ` · ${Math.round(g.snitt.puls)} slag/min`}
              {g.snitt.høyest !== null && ` (høyest ${g.snitt.høyest})`}
            </span>
          </>
        )}
      </div>
      <div className="fartpuls-ramme" ref={rammeRef}>
        {g && mål ? (
          <>
            <svg
              viewBox={`0 0 ${bredde} ${mål.høyde}`}
              width={bredde}
              height={mål.høyde}
              role="img"
              aria-label={`Farten${g.puls ? ' og pulsen' : ''} til ${løper.navn} gjennom løpet: snitt ${snittempo ?? 'ukjent'} per kilometer${
                g.snitt.puls !== null ? `, puls ${Math.round(g.snitt.puls)} i snitt og ${g.snitt.høyest} på det høyeste` : ''
              }.`}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                drar.current = true
                e.currentTarget.setPointerCapture?.(e.pointerId)
                const t = tidVed(e)
                setPek(null)
                visIKartet(null)
                søk(t)
              }}
              onPointerMove={(e) => {
                const t = tidVed(e)
                if (drar.current) søk(t)
                else if (e.pointerType !== 'touch') {
                  setPek(t)
                  visIKartet(t)
                }
              }}
              onPointerUp={() => (drar.current = false)}
              onPointerLeave={() => !drar.current && slutt()}
              onPointerCancel={slutt}
            >
              <Kurver g={g} mål={mål} strekk={strekk} />
              <Strek g={g} mål={mål} t={klokke.t} slag="nå" />
              {pek !== null && <Strek g={g} mål={mål} t={pek} slag="pek" />}
            </svg>
            {/* Nederst til høyre i hver graf: der går kurvene sjelden. */}
            <span className="fartpuls-enhet" style={{ top: TOPP + FARTSHØYDE - 14 }} aria-hidden="true">
              Fart, km/t
            </span>
            {g.puls && (
              <span className="fartpuls-enhet" style={{ top: TOPP + FARTSHØYDE + MELLOM + PULSHØYDE - 14 }} aria-hidden="true">
                Puls, slag/min
              </span>
            )}
          </>
        ) : (
          <p className="avspilling-tom">Sporet til {løper.navn} har ikke nok punkter til en graf her.</p>
        )}
      </div>
    </div>
  )
}
