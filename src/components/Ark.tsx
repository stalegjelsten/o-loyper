import { useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Legger et overlegg rett i `<body>`, utenfor panelet det åpnes fra.
 *
 * Et `position: fixed`-overlegg inne i postpanelet ser riktig ut, men panelet
 * ruller selv, og på iOS går rullebevegelsen da til panelet bak framfor til
 * arket man har fingeren på. Symbolvelgeren, med sine mange symboler, lot seg
 * derfor ikke rulle i det hele tatt. Utenfor panelet har arket ingen rullende
 * forelder å tape fingeren til.
 *
 * Hendelsene følger fortsatt React-treet, så et klikk bobler som før.
 */
export function Portal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return <>{children}</>
  return createPortal(children, document.body)
}

/** Hvor langt arket må dras ned før det slipper taket og lukkes, i px. */
const TERSKEL_PX = 90
/** Et raskt flikk lukker selv om det er kort, i px per millisekund. */
const FLIKK_FART = 0.6

/**
 * Stripa øverst på et ark som kommer nedenfra, til å flikke det bort.
 *
 * På en telefon er krysset i hjørnet langt unna tommelen, og et ark som ser ut
 * som et ark, forventes å kunne dras ned. Stripa flytter arket med fingeren og
 * lukker det når det er dratt langt nok eller flikket raskt nok; ellers glir
 * det tilbake. Bare stripa tar dragningen — resten av arket ruller som før.
 *
 * Arket er forelderen til stripa: den legges som første barn, og flytter det
 * den ligger i. Den vises bare der arkene faktisk kommer nedenfra, se CSS.
 */
export function ArkHank({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; t: number; dy: number; id: number } | null>(
    null,
  )

  const ark = () => ref.current?.parentElement ?? null

  const sett = (dy: number, glid: boolean) => {
    const el = ark()
    if (!el) return
    el.style.transition = glid ? 'transform 0.18s ease-out' : 'none'
    el.style.transform = dy > 0 ? `translateY(${dy}px)` : ''
  }

  return (
    <div
      ref={ref}
      className="ark-hank"
      aria-hidden="true"
      onPointerDown={(e) => {
        drag.current = { y: e.clientY, t: e.timeStamp, dy: 0, id: e.pointerId }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || d.id !== e.pointerId) return
        // Bare nedover: et ark som kan dras opp over seg selv, er et ark som
        // ser løst ut.
        d.dy = Math.max(0, e.clientY - d.y)
        sett(d.dy, false)
      }}
      onPointerUp={(e) => {
        const d = drag.current
        drag.current = null
        if (!d) return
        const fart = d.dy / Math.max(1, e.timeStamp - d.t)
        if (d.dy > TERSKEL_PX || (d.dy > 20 && fart > FLIKK_FART)) {
          const el = ark()
          if (el) sett(el.getBoundingClientRect().height, true)
          window.setTimeout(() => {
            onClose()
            // Står arket der fortsatt — forelderen valgte å beholde det — skal
            // det ikke bli hengende utenfor skjermen.
            sett(0, false)
          }, 160)
        } else {
          sett(0, true)
        }
      }}
      onPointerCancel={() => {
        drag.current = null
        sett(0, true)
      }}
      // Et klikk på stripa skal ikke boble ut til overlegget og lukke arket
      // uten at noen dro i det.
      onClick={(e) => e.stopPropagation()}
    >
      <span />
    </div>
  )
}
