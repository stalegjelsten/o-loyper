import { useEffect } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ArkHank } from './Ark'
import type { Kortflis } from './Omradekort'
/**
 * Radene med verktøy: i områdene i appen, og i menyen bak tittelen.
 *
 * Historikken under forklarer hvorfor radene bærer tilstanden sin. Toppbaren
 * har siden gått fra enkeltverktøy til fire områder, se CLAUDE.md.
 *
 * Toppbaren hadde sju ting på én rad, og på en telefon var det for mange: de
 * fem faste knappene og kart/liste-vekslingen tok all plassen, og løypevelgeren
 * — det ene man bytter på hele tiden — ble presset ned til en strimmel på
 * 24 px, altså bare pila. Under 340 px rant raden i tillegg utenfor skjermen.
 *
 * Fire av de sju er ting man gjør, ikke ting man styrer med: versjonene,
 * delinga, eksporten og innstillingene. De hører hjemme bak én knapp. Det som
 * gikk tapt ved å skjule dem, var tilstanden de bar — versjonsnummeret, om
 * synkingen henger etter, hvilken målestokk påtrykket står i. Den står derfor
 * på hver rad i menyen framfor å forsvinne, og «⋯» arver varselet fra radene
 * under seg, slik at et gult merke fortsatt er synlig uten å åpne noe.
 */

export interface Verktoy {
  id: string
  /** Hva raden heter i menyen. */
  navn: string
  /** Kortere navn på flisa på en telefon, der det trengs. */
  kort?: string
  /** Ikonet foran navnet: det man skal kjenne raden igjen på uten å lese. */
  ikon: LucideIcon
  /**
   * Tilstanden som merkelapp i menyen: «v3», «2 venter», «1:10 000».
   *
   * Settes bare når den sier noe navnet og forklaringen ikke allerede sier.
   * Raden har full plass til ord, så et «⇄» til høyre for «Del med klubben»
   * ville bare vært det samme tegnet en gang til.
   */
  merkelapp?: string
  /** Én linje om hva raden gjør, under navnet. */
  hjelp: string
  /** Gult merke: noe her trenger et blikk. */
  varsel?: boolean
  /** Raden kan ikke brukes nå, som «Lagre» når ingenting er endret. */
  av?: boolean
  ariaLabel: string
  onClick: () => void
}

/** Radene som fliser, slik kortet over fanen på en telefon viser dem. */
export function somFliser(verktoy: Verktoy[]): Kortflis[] {
  return verktoy.map((v) => ({
    id: v.id,
    navn: v.kort ?? v.navn,
    ikon: v.ikon,
    merkelapp: v.merkelapp,
    hjelp: v.hjelp,
    varsel: v.varsel,
    av: v.av,
    onClick: v.onClick,
  }))
}

/**
 * Radene alene, uten ark rundt. Områdene i appen viser sine egne verktøy som
 * en slik liste rett i sidespalta, og menyen bak tittelen bruker den samme —
 * så en rad ser lik ut og leses likt uansett hvor den står.
 */
export function Verktoyliste({
  verktoy,
  onValgt,
}: {
  verktoy: Verktoy[]
  /** Kalles før radens egen handling, til å lukke menyen den står i. */
  onValgt?: () => void
}) {
  return (
    <ul className="verktoyliste">
      {verktoy.map((v) => (
        <li key={v.id}>
          <button
            role={onValgt ? 'menuitem' : undefined}
            aria-label={v.ariaLabel}
            disabled={v.av}
            onClick={() => {
              onValgt?.()
              v.onClick()
            }}
          >
            <v.ikon className="verktoy-ikon" aria-hidden="true" />
            <span className="verktoy-tekst">
              <strong>{v.navn}</strong>
              <small>{v.hjelp}</small>
            </span>
            {v.merkelapp && (
              <span
                className={`verktoy-status${v.varsel ? ' varsel' : ''}`}
                aria-hidden="true"
              >
                {v.merkelapp}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function VerktoyMeny({
  tittel = 'Verktøy',
  verktoy,
  onClose,
}: {
  tittel?: string
  verktoy: Verktoy[]
  onClose: () => void
}) {
  // Escape lukker menyen, som de andre dialogene.
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', tast, true)
    return () => window.removeEventListener('keydown', tast, true)
  }, [onClose])

  return (
    <div className="overlegg" onClick={onClose}>
      <div
        className="dialog verktoymeny"
        role="menu"
        aria-label={tittel}
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={onClose} />
        <h2>{tittel}</h2>

        <Verktoyliste verktoy={verktoy} onValgt={onClose} />

        <div className="knapperad fyll">
          <button onClick={onClose}>Lukk</button>
        </div>
      </div>
    </div>
  )
}
