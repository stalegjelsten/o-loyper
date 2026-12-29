import { type PointerEvent, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'

/** En løper i grafen, med verdien i hvert steg langs løypa. */
export interface Grafserie {
  id: string
  navn: string
  /** Lappen ved enden av linja (`kortnavnene`). */
  kort: string
  farge: string
  verdier: readonly number[]
}

export interface LøypegrafProps {
  tittel: string
  serier: readonly Grafserie[]
  /** 0–1 langs løypa, for hvert steg. */
  x: readonly number[]
  /** Postene på den samme skalaen, med det som skal stå ved dem (tomt er bare en strek). */
  poster: readonly { x: number; navn: string }[]
  format: (v: number) => string
  /** Verdiene vokser nedover: den som ligger bak, står under. */
  nedover?: boolean
  /** Null er alltid med, og er grunnlinja. */
  fraNull?: boolean
  /** Farger over og under null, når grafen er ledelsen mellom to (én serie). */
  flate?: { over: string; under: string; navnOver: string; navnUnder: string }
  /** Teksten i stedet for verdiene, for steget det pekes på. */
  tekst?: (steg: number) => string
  /** Steget det pekes på, eller `null` når pekeren er ute. */
  onPek?: (steg: number | null) => void
}

const HØYDE = 150
const TOPP = 16
const BUNN = 6
const VENSTRE = 38

/** Fine steg på aksen: 1, 2, 5 … for meter og fart, og 5, 10, 15, 30 … for sekunder. */
const STEG = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600]

/** Verdiene det står en strek ved, høyst fem. */
function akse(min: number, maks: number): number[] {
  const steg = STEG.find((s) => (maks - min) / s <= 4) ?? Math.ceil((maks - min) / 4)
  const ut: number[] = []
  for (let v = Math.ceil(min / steg - 1e-9) * steg; v <= maks + 1e-9; v += steg) ut.push(Math.abs(v) < 1e-9 ? 0 : v)
  return ut
}

/**
 * En graf langs løypa: én linje per løper, med postene som loddrette streker.
 * Peker man på den, står verdiene til alle ved siden av, og kartet viser hvor
 * de var (`onPek`). Tallene står også i tabellene.
 */
export function Løypegraf({ tittel, serier, x, poster, format, nedover, fraNull, flate, tekst, onPek }: LøypegrafProps) {
  const id = useId()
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
  const [steg, setSteg] = useState<number | null>(null)
  const høyre = flate ? 8 : 40
  const B = bredde - VENSTRE - høyre
  const H = HØYDE - TOPP - BUNN

  const { min, maks } = useMemo(() => {
    let [lo, hi] = [Infinity, -Infinity]
    for (const s of serier) {
      for (const v of s.verdier) {
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
      }
    }
    if (!Number.isFinite(lo)) return { min: 0, maks: 1 }
    if (fraNull || flate) {
      lo = Math.min(0, lo)
      hi = Math.max(0, hi)
    }
    if (hi - lo < 1e-6) hi = lo + 1
    const luft = (hi - lo) * 0.05
    return { min: fraNull && lo === 0 ? 0 : lo - luft, maks: hi + luft }
  }, [serier, fraNull, flate])
  const px = (v: number) => VENSTRE + v * B
  const py = (v: number) => {
    const andel = (v - min) / (maks - min)
    return TOPP + (nedover ? andel : 1 - andel) * H
  }
  const linje = (verdier: readonly number[]) =>
    verdier.map((v, i) => `${i ? 'L' : 'M'}${px(x[i]).toFixed(1)} ${py(v).toFixed(1)}`).join('')

  // Navnene ved endene, skjøvet fra hverandre så alle kan leses.
  const ender = useMemo(() => {
    const e = serier
      .map((s) => ({ s, y: py(s.verdier[s.verdier.length - 1] ?? 0) }))
      .sort((a, b) => a.y - b.y)
      .map((q) => ({ ...q, ny: q.y }))
    for (let i = 1; i < e.length; i++) e[i].ny = Math.max(e[i].ny, e[i - 1].ny + 12)
    const over = (e[e.length - 1]?.ny ?? 0) - (HØYDE - 4)
    if (over > 0) {
      e[e.length - 1].ny -= over
      for (let i = e.length - 2; i >= 0; i--) e[i].ny = Math.min(e[i].ny, e[i + 1].ny - 12)
    }
    return e
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serier, min, maks, nedover])

  const pek = (nytt: number | null) => {
    if (nytt === steg) return
    setSteg(nytt)
    onPek?.(nytt)
  }
  const vedPeker = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const v = Math.min(1, Math.max(0, (((e.clientX - r.left) / Math.max(1, r.width)) * bredde - VENSTRE) / B))
    let [lo, hi] = [0, x.length - 1]
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1
      if (x[m] <= v) lo = m
      else hi = m
    }
    pek(v - x[lo] < x[hi] - v ? lo : hi)
  }
  const grunnlinje = py(0)
  // Numrene på postene, der det er plass til dem.
  let sistNavn = -Infinity
  return (
    <div className="lopegraf" ref={rammeRef}>
      <svg
        viewBox={`0 0 ${bredde} ${HØYDE}`}
        width={bredde}
        height={HØYDE}
        role="img"
        aria-label={tittel}
        onPointerMove={vedPeker}
        onPointerDown={vedPeker}
        onPointerLeave={() => pek(null)}
        onPointerCancel={() => pek(null)}
      >
        {poster.map((p, i) => {
          const der = px(p.x)
          const plass = p.navn !== '' && der - sistNavn > 9 + p.navn.length * 5
          if (plass) sistNavn = der
          return (
            <g key={i} className="lopegraf-post">
              <line x1={der} x2={der} y1={TOPP} y2={TOPP + H} />
              {plass && (
                <text x={der} y={TOPP - 5} textAnchor="middle">
                  {p.navn}
                </text>
              )}
            </g>
          )
        })}
        {akse(min, maks).map((v) => (
          <g key={v} className={v === 0 ? 'lopegraf-akse null' : 'lopegraf-akse'}>
            <line x1={VENSTRE} x2={VENSTRE + B} y1={py(v)} y2={py(v)} />
            <text x={VENSTRE - 5} y={py(v) + 3.5} textAnchor="end">
              {format(v)}
            </text>
          </g>
        ))}
        {flate && (
          <defs>
            <clipPath id={`${id}-over`}>
              <rect x={0} y={0} width={bredde} height={Math.max(0, grunnlinje)} />
            </clipPath>
            <clipPath id={`${id}-under`}>
              <rect x={0} y={grunnlinje} width={bredde} height={Math.max(0, HØYDE - grunnlinje)} />
            </clipPath>
          </defs>
        )}
        {serier.map((s) =>
          flate ? (
            (['over', 'under'] as const).map((side) => (
              <g key={side} clipPath={`url(#${id}-${side})`}>
                <path
                  d={`${linje(s.verdier)}L${px(1)} ${grunnlinje}L${px(0)} ${grunnlinje}Z`}
                  fill={flate[side]}
                  fillOpacity={0.14}
                />
                <path d={linje(s.verdier)} className="lopegraf-linje" stroke={flate[side]} />
              </g>
            ))
          ) : (
            <path key={s.id} d={linje(s.verdier)} className="lopegraf-linje" stroke={s.farge} />
          ),
        )}
        {/* Hvem som er foran på hver side av grunnlinja, der det er plass. */}
        {flate &&
          ([
            ['over', grunnlinje - 6, grunnlinje - TOPP],
            ['under', grunnlinje + 13, TOPP + H - grunnlinje],
          ] as const).map(
            ([side, y, plass]) =>
              plass > 22 && (
                <text key={side} x={VENSTRE + 5} y={y} className="lopegraf-side">
                  {side === 'over' ? flate.navnOver : flate.navnUnder}
                </text>
              ),
          )}
        {!flate &&
          ender.map(({ s, y, ny }) => (
            <g key={s.id}>
              <circle cx={px(1)} cy={y} r={4} fill={s.farge} className="lopegraf-prikk" />
              <text x={px(1) + 8} y={ny + 3.5} className="lopegraf-navn">
                {s.kort}
              </text>
            </g>
          ))}
        {steg !== null && (
          <g className="lopegraf-pek">
            <line x1={px(x[steg])} x2={px(x[steg])} y1={TOPP} y2={TOPP + H} />
            {serier.map((s) => (
              <circle
                key={s.id}
                cx={px(x[steg])}
                cy={py(s.verdier[steg])}
                r={4.5}
                fill={flate ? (s.verdier[steg] >= 0 ? flate.over : flate.under) : s.farge}
                className="lopegraf-prikk"
              />
            ))}
          </g>
        )}
      </svg>
      {steg !== null && (
        <div
          className="lopegraf-tips"
          role="status"
          style={x[steg] < 0.5 ? { left: `calc(${px(x[steg])}px + 10px)` } : { right: `calc(${bredde - px(x[steg])}px + 10px)` }}
        >
          {tekst ? (
            <span>{tekst(steg)}</span>
          ) : (
            [...serier]
              .sort((a, b) => (nedover ? 1 : -1) * (a.verdier[steg] - b.verdier[steg]))
              .map((s) => (
                <span key={s.id}>
                  <i style={{ background: s.farge }} aria-hidden="true" />
                  {s.navn} <b>{format(s.verdier[steg])}</b>
                </span>
              ))
          )}
        </div>
      )}
    </div>
  )
}
