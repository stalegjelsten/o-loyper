import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { Portal } from './Ark'

/**
 * Nestingsdybde for dialoger som rendres inni en annen dialog.
 * Brukes til å avgjøre hvilken dialog som ligger øverst både visuelt og for
 * tastatur (Escape/Tab), også når forelder og barn monteres samtidig via Portal.
 */
const DybdeContext = createContext(0)

function erØverst(boks: HTMLElement | null): boolean {
  if (!boks) return false
  const alle = [...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')]
  if (alle.length === 0) return true
  let øverst = alle[0]!
  let maksDybde = Number(øverst.dataset.dialogDybde ?? 0)
  for (let i = 1; i < alle.length; i++) {
    const el = alle[i]!
    const d = Number(el.dataset.dialogDybde ?? 0)
    // Større dybde vinner; ved lik dybde vinner den som står sist i DOM-en.
    if (d >= maksDybde) {
      maksDybde = d
      øverst = el
    }
  }
  return øverst === boks
}

const FOKUSERBAR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function fokuserbare(rot: HTMLElement): HTMLElement[] {
  return [...rot.querySelectorAll<HTMLElement>(FOKUSERBAR)].filter(
    (el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true',
  )
}

function erSkrivefelt(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable) return true
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type.toLowerCase()
    return !['checkbox', 'radio', 'button', 'submit', 'reset'].includes(type)
  }
  return false
}

export interface DialogProps {
  /** Tilgjengelig navn på dialogen (`aria-label`). */
  label?: string
  /** Referanse til overskriftselement (`aria-labelledby`). */
  labelledBy?: string
  /** Valgfri DOM-id på `.dialog`-boksen. */
  id?: string
  /** Lukkefunksjon for klikk på bakgrunnen og eventuelt Escape. Utelat når dialogen er låst. */
  onClose?: () => void
  /** Overstyrer hva Escape gjør (standard er `onClose` når `lukkPåEscape` er sann). */
  onEscape?: () => void
  /** Ekstra klassenavn på selve `.dialog`-boksen. */
  className?: string
  /** Ekstra klassenavn på `.overlegg`-bakgrunnen. */
  overleggClassName?: string
  /** Om klikk på bakgrunnen lukker dialogen når `onClose` er satt (standard `true`). */
  lukkPåBakgrunn?: boolean
  /**
   * Om `Escape` lukker dialogen. Følger `lukkPåBakgrunn` som standard, så
   * skjemadialoger som ikke skal lukkes ved et uhell, heller ikke lukkes av Escape.
   */
  lukkPåEscape?: boolean
  /** Om dialogen rendres i `document.body` via `<Portal>` (standard `true`). */
  portal?: boolean
  children: ReactNode
}

/**
 * Felles tilgjengelig modal dialog med:
 * - `role="dialog"` og `aria-modal="true"`
 * - `<Portal>` til `document.body` så fast posisjonering og z-index alltid stemmer
 * - Fokusfelle (`Tab` / `Shift+Tab`) og gjenoppretting av fokus ved lukking
 * - Stabelbevisst `Escape` som bare lukker den øverste åpne dialogen
 */
export function Dialog({
  label,
  labelledBy,
  id,
  onClose,
  onEscape,
  className,
  overleggClassName,
  lukkPåBakgrunn = true,
  lukkPåEscape,
  portal = true,
  children,
}: DialogProps) {
  const dybde = useContext(DybdeContext)
  const boksRef = useRef<HTMLDivElement>(null)
  const kanEscape = lukkPåEscape ?? lukkPåBakgrunn
  const escapeRef = useRef({ onClose, onEscape, kanEscape })
  escapeRef.current = { onClose, onEscape, kanEscape }

  useEffect(() => {
    const forrige = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const boks = boksRef.current
    // Flytt fokus inn i dialogen bare hvis ikke et barn (f.eks. autoFocus-felt) alt har fokus,
    // og bare hvis denne dialogen er øverst (så en forelder ikke stjeler fokus fra en underdialog).
    if (boks && erØverst(boks) && (!forrige || !boks.contains(forrige))) {
      const mål = fokuserbare(boks)[0] ?? boks
      mål.focus({ preventScroll: true })
    }

    const vedTast = (e: KeyboardEvent) => {
      if (!erØverst(boksRef.current)) return
      if (e.key === 'Escape') {
        const { onClose: lukk, onEscape: egenEscape, kanEscape: tillatt } = escapeRef.current
        e.stopPropagation()
        if (egenEscape) {
          e.preventDefault()
          egenEscape()
          return
        }
        if (!tillatt || !lukk) return
        if (erSkrivefelt(document.activeElement)) {
          e.preventDefault()
          document.activeElement.blur()
          return
        }
        e.preventDefault()
        lukk()
        return
      }
      if (e.key !== 'Tab' || !boks) return
      const liste = fokuserbare(boks)
      if (liste.length === 0) {
        e.preventDefault()
        boks.focus({ preventScroll: true })
        return
      }
      const første = liste[0]!
      const siste = liste[liste.length - 1]!
      const aktiv = document.activeElement
      if (e.shiftKey) {
        if (aktiv === første || aktiv === boks || !boks.contains(aktiv)) {
          e.preventDefault()
          siste.focus()
        }
      } else if (aktiv === siste || !boks.contains(aktiv)) {
        e.preventDefault()
        første.focus()
      }
    }

    window.addEventListener('keydown', vedTast, true)
    return () => {
      window.removeEventListener('keydown', vedTast, true)
      if (forrige && forrige.isConnected) {
        forrige.focus({ preventScroll: true })
      }
    }
  }, [])

  const innhold = (
    <div
      className={overleggClassName ? `overlegg ${overleggClassName}` : 'overlegg'}
      style={dybde > 0 ? { zIndex: 1000 + dybde } : undefined}
      onClick={lukkPåBakgrunn && onClose ? onClose : undefined}
    >
      <div
        ref={boksRef}
        id={id}
        className={className ? `dialog ${className}` : 'dialog'}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        data-dialog-dybde={dybde}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <DybdeContext.Provider value={dybde + 1}>{children}</DybdeContext.Provider>
      </div>
    </div>
  )

  return portal ? <Portal>{innhold}</Portal> : innhold
}
