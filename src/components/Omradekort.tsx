import { ChevronUp, Map as MapIcon, Save, Undo2 } from 'lucide-react'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type SVGProps,
} from 'react'
import { Portal } from './Ark'
import { iBolker } from './VerktoyMeny'

/**
 * Kortet som spretter opp over en fane på telefon.
 *
 * På en telefon er det ingen toppbar: områdene nederst er den ene linja, og
 * det som hører til området, ligger bak fanen man står i — som på bred skjerm,
 * der den valgte fanen vokser nedover til en meny. Kortet står rett over
 * fanene, der tommelen er, og fanene kan trykkes på mens det er framme.
 *
 * Det som står her, er valg og sjeldnere grep. Det man gjør igjen og igjen
 * mens man ser på kartet (angre, verktøyet, lista), står i kartet.
 */
export function Områdekort({
  tittel,
  ved,
  onLukk,
  children,
}: {
  tittel: string
  /** Noe til høyre for tittelen, som hvem andre som er inne. */
  ved?: ReactNode
  onLukk: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const før = document.activeElement
    ref.current?.focus({ preventScroll: true })
    const tast = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onLukk()
    }
    window.addEventListener('keydown', tast, true)
    return () => {
      window.removeEventListener('keydown', tast, true)
      if (før instanceof HTMLElement && før.isConnected) før.focus({ preventScroll: true })
    }
    // Bare når kortet åpnes og lukkes: ellers ville fokus hoppet ved hvert trykk.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Portal>
      <div className="kortlag" onClick={onLukk}>
        <div
          ref={ref}
          className="områdekort"
          role="dialog"
          aria-label={tittel}
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="områdekort-topp">
            <h2>{tittel}</h2>
            {ved}
          </div>
          {children}
        </div>
      </div>
    </Portal>
  )
}

/** Koblingen mellom fanen i App og kortet redigereren tegner over den. */
export interface Kortkobling {
  åpent: boolean
  onLukk: () => void
  onÅpne: () => void
  /** Redigereren har noe å lagre, så fanen får en prikk. */
  onUlagret: (ulagret: boolean) => void
}

/** Sier fra til fanen om det er noe å lagre, og tar det tilbake når redigereren forlates. */
export function useUlagretPrikk(kort: Kortkobling | undefined, ulagret: boolean): void {
  const meld = kort?.onUlagret
  useEffect(() => {
    if (!meld) return
    meld(ulagret)
    return () => meld(false)
  }, [meld, ulagret])
}

/**
 * Nederst til venstre i kartet på en telefon: angreknappen, når det er noe å
 * angre, og navnet på løypa som vises. «Alle poster» er det vanlige og står
 * ikke; en løype er et utvalg, og da skal det stå hvilket. Navnet åpner
 * kortet, der løypa byttes.
 */
export function Kartvenstre({
  onAngre,
  løype,
  onLøype,
}: {
  onAngre?: () => void
  løype?: string | null
  onLøype?: () => void
}) {
  if (!onAngre && !løype) return null
  return (
    <div className="kart-venstre">
      {onAngre && (
        <button className="kart-angre" onClick={onAngre} aria-label="Angre">
          <Undo2 aria-hidden="true" />
        </button>
      )}
      {løype && (
        <button className="kart-løype" onClick={onLøype} aria-label={`${løype} — bytt løype`}>
          <span>{løype}</span>
        </button>
      )}
    </div>
  )
}

/** Tilbake til kartet fra en liste, på samme sted som knappen man kom med. */
export function Kartpille({ onKart }: { onKart: () => void }) {
  return (
    <button className="kartpille" onClick={onKart}>
      <MapIcon aria-hidden="true" /> Kart
    </button>
  )
}

/**
 * Øverst i kortet når det er noe å lagre: den store knappen lager en versjon,
 * og den lille ved siden av går tilbake til den forrige. `onForkast` spør selv
 * før den gjør noe.
 */
export function Kortlagring({
  lagre,
  av = false,
  onLagre,
  onForkast,
  onLukk,
}: {
  /** Teksten på knappen: «Lagre som versjon 3». */
  lagre: string
  av?: boolean
  onLagre: () => void
  onForkast: () => void
  onLukk: () => void
}) {
  return (
    <div className="kortlagring">
      <button
        className="primar"
        disabled={av}
        onClick={() => {
          onLukk()
          onLagre()
        }}
      >
        <Save aria-hidden="true" /> {lagre}
      </button>
      <button
        className="fare"
        disabled={av}
        aria-label="Forkast endringene"
        onClick={() => {
          onLukk()
          onForkast()
        }}
      >
        Forkast
      </button>
    </div>
  )
}

/** Måtene å se området på: kartet, lista, forhåndsvisningen. Med ord, for her er det plass. */
export function Kortvisninger({
  visninger,
  onLukk,
}: {
  visninger: {
    navn: string
    ikon: ComponentType<SVGProps<SVGSVGElement>>
    valgt: boolean
    /** Tallet bak navnet, som postene som gjenstår. */
    merke?: number
    onVelg: () => void
  }[]
  onLukk: () => void
}) {
  return (
    <div className="kortvisninger" role="tablist" aria-label="Visning">
      {visninger.map((v) => (
        <button
          key={v.navn}
          role="tab"
          aria-selected={v.valgt}
          onClick={() => {
            v.onVelg()
            onLukk()
          }}
        >
          <v.ikon aria-hidden="true" />
          <span>{v.navn}</span>
          {v.merke ? <span className="merke">{v.merke}</span> : null}
        </button>
      ))}
    </div>
  )
}

export interface Kortflis {
  id: string
  navn: string
  /** Overskriften flisa står under, se `bolk` i components/VerktoyMeny.tsx. */
  bolk?: string
  ikon: ComponentType<SVGProps<SVGSVGElement>>
  /** Tilstanden under navnet: «v7», «1 venter». */
  merkelapp?: string
  /** Hele forklaringen, til skjermlesere og et langt trykk. */
  hjelp?: string
  varsel?: boolean
  valgt?: boolean
  av?: boolean
  omvisning?: string
  onClick: () => void
}

/**
 * Det som hører til området, som fliser med tegn og navn, delt i bolker når
 * flisene har det. Fire i bredden på en iPhone 13 mini: tolv av dem tar mindre
 * plass enn fire rader med forklaring.
 */
export function Kortfliser({ fliser, onLukk }: { fliser: Kortflis[]; onLukk: () => void }) {
  if (fliser.length === 0) return null
  return (
    <div className="kortbolker">
      {iBolker(fliser).map((bolk) => (
        <section
          key={bolk.navn ?? ''}
          aria-label={bolk.navn}
          className={!bolk.navn || bolk.rader.length > 2 ? 'bred' : undefined}
        >
          {bolk.navn && <h3>{bolk.navn}</h3>}
          <div className="kortfliser">
            {bolk.rader.map((f) => (
              <button
                key={f.id}
                aria-label={[f.navn, f.merkelapp].filter(Boolean).join(', ')}
                aria-description={f.hjelp}
                aria-current={f.valgt || undefined}
                title={f.hjelp}
                disabled={f.av}
                data-omvisning={f.omvisning}
                onClick={() => {
                  onLukk()
                  f.onClick()
                }}
              >
                <f.ikon aria-hidden="true" />
                <span className="kortflis-navn">{f.navn}</span>
                {f.merkelapp && (
                  <small className={f.varsel ? 'varsel' : undefined}>{f.merkelapp}</small>
                )}
                {f.varsel && <span className="varselprikk" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** Hvor lenge en fane holdes før kortet kommer. */
const HOLD_MS = 420
/** Hvor langt fingeren går rett opp fra fanen den ble satt på. */
const OPP_PX = 26
/** Hvor langt den går sidelengs før den glir langs linja, og ikke bare skjelver. */
const LANGS_PX = 10
/**
 * Hvor langt over linja fingeren må når den alt glir langs den. Lenger enn
 * `OPP_PX`: tommelen går i en bue, og et drag bortover skal ikke åpne noe.
 */
const OVER_PX = 20

export interface Fane {
  id: string
  navn: string
  /** Fanen har et kort som kan dras opp. */
  harKort: boolean
}

/**
 * Linja med områdene nederst på en telefon, som kan trykkes på eller dras i.
 *
 * - Fingeren glir langs linja: fanen under den løftes fram, og den man slipper
 *   på, velges. Området byttes ikke underveis, siden hvert av dem har et kart
 *   som skal opp.
 * - Fingeren går opp, rett fra en fane eller etter å ha glidd dit: kortet for
 *   den fanen åpnes, også når man står i et annet område.
 * - Fingeren holdes i ro: det samme som å dra opp.
 *
 * Alt dette er snarveier. Et trykk velger fanen, og et trykk på den man står i,
 * åpner kortet; knappene selv tar seg av det. Knappene må ha `data-fane`.
 */
export function Fanelinje({
  faner,
  onVelg,
  onÅpne,
  children,
}: {
  faner: Fane[]
  /** Fingeren glir langs linja og slippes på denne. */
  onVelg: (id: string) => void
  /** Fanen dras opp eller holdes. */
  onÅpne: (id: string) => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [under, setUnder] = useState<{ id: string; left: number } | null>(null)
  const avslutt = useRef<(() => void) | null>(null)
  /** Fingeren som slippes etter et drag, kan også gi et klikk. Det skal ikke telle. */
  const svelgKlikk = useRef(false)
  const valg = useRef({ onVelg, onÅpne })
  valg.current = { onVelg, onÅpne }

  // Linja flytter seg til den nye redigereren når området byttes.
  useEffect(() => () => avslutt.current?.(), [])

  useLayoutEffect(() => {
    for (const el of ref.current?.querySelectorAll('[data-fane]') ?? []) {
      el.toggleAttribute('data-under', el.getAttribute('data-fane') === under?.id)
    }
  }, [under])

  const begynn = (e: ReactPointerEvent) => {
    // En finger til, eller høyre museknapp, er ikke et nytt drag.
    if (avslutt.current || e.button !== 0) return
    const linje = ref.current
    if (!linje) return
    const { pointerId, clientX: x0, clientY: y0 } = e
    /** Fanen nærmest fingeren, uansett hvor høyt den er: tommelen går i en bue. */
    const faneVed = (x: number) => {
      let best: { id: string; left: number; avstand: number } | null = null
      const l = linje.getBoundingClientRect()
      for (const el of linje.querySelectorAll('[data-fane]')) {
        const r = el.getBoundingClientRect()
        const midt = r.left + r.width / 2
        const avstand = Math.abs(midt - x)
        if (!best || avstand < best.avstand) {
          best = { id: el.getAttribute('data-fane')!, left: midt - l.left, avstand }
        }
      }
      return best
    }
    const fra = faneVed(x0)
    if (!fra) return
    svelgKlikk.current = false
    let langs = false

    const ferdig = () => {
      window.clearTimeout(ur)
      window.removeEventListener('pointermove', flytt)
      window.removeEventListener('pointerup', slipp)
      window.removeEventListener('pointercancel', ferdig)
      avslutt.current = null
      setUnder(null)
      // Klikket kommer rett etter at fingeren slippes, eller ikke i det hele tatt.
      if (svelgKlikk.current) window.setTimeout(() => (svelgKlikk.current = false), 350)
    }
    const åpne = (id: string) => {
      svelgKlikk.current = true
      ferdig()
      valg.current.onÅpne(id)
    }
    const flytt = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      const opp = y0 - ev.clientY
      const bort = Math.abs(ev.clientX - x0)
      if (!langs) {
        if (opp > OPP_PX && opp > bort) return åpne(fra.id)
        if (bort <= LANGS_PX || bort < opp) return
        langs = true
        window.clearTimeout(ur)
      }
      const her = faneVed(ev.clientX)
      if (!her) return
      if (linje.getBoundingClientRect().top - ev.clientY > OVER_PX) return åpne(her.id)
      setUnder((før) => (før?.id === her.id ? før : { id: her.id, left: her.left }))
    }
    const slipp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      const her = langs ? faneVed(ev.clientX) : null
      if (her) svelgKlikk.current = true
      ferdig()
      if (her) valg.current.onVelg(her.id)
    }
    const ur = window.setTimeout(() => åpne(fra.id), HOLD_MS)
    avslutt.current = ferdig
    window.addEventListener('pointermove', flytt)
    window.addEventListener('pointerup', slipp)
    window.addEventListener('pointercancel', ferdig)
  }

  const vist = under && faner.find((f) => f.id === under.id)
  return (
    <div
      ref={ref}
      className="faner områder"
      role="tablist"
      aria-label="Område"
      data-omvisning="områder"
      onPointerDown={begynn}
      onContextMenu={(e) => e.preventDefault()}
      onClickCapture={(e) => {
        if (!svelgKlikk.current) return
        svelgKlikk.current = false
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      {children}
      {/* Fingeren dekker fanen, så navnet står over den. */}
      {vist && (
        <span
          className="fanelapp"
          aria-hidden="true"
          style={{ left: `clamp(3.4rem, ${Math.round(under.left)}px, calc(100% - 3.4rem))` }}
        >
          {vist.navn}
          {vist.harKort && <ChevronUp aria-hidden="true" />}
        </span>
      )}
    </div>
  )
}
