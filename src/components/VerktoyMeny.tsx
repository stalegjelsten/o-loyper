import { type ReactNode, useId } from 'react'
import { ChevronRight, Download, type LucideIcon } from 'lucide-react'
import type { Kortflis } from './Omradekort'
/**
 * Radene med verktøy: i områdene i appen, i kartmenyen og i Oppsett.
 *
 * Hver rad bærer tilstanden sin — versjonsnummeret, om synkingen henger etter,
 * hvilken målestokk påtrykket står i — så den er å lese uten å åpne noe, og et
 * gult merke på en rad arves av fanen den ligger bak.
 *
 * Er det mer enn en håndfull rader, deles de i bolker (`bolk`): en lang liste
 * uten overskrifter må leses fra toppen hver gang.
 */

export interface Verktoy {
  id: string
  /** Hva raden heter i menyen. */
  navn: string
  /**
   * Overskriften raden står under. Rader med samme bolk må stå etter hverandre;
   * rader uten står øverst, uten overskrift.
   */
  bolk?: string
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
  /**
   * Tegnet ytterst på raden, der radene i en liste gjør ulike ting: «last-ned»
   * gir fila med ett trykk, «videre» åpner noe med valg.
   */
  ende?: 'last-ned' | 'videre'
  /** Det som hører til raden, men ikke er en del av knappen: et valg, et varsel eller svaret. */
  under?: ReactNode
}

/** Radene som fliser, slik kortet over fanen på en telefon viser dem. */
export function somFliser(verktoy: Verktoy[]): Kortflis[] {
  return verktoy.map((v) => ({
    id: v.id,
    navn: v.kort ?? v.navn,
    bolk: v.bolk,
    ikon: v.ikon,
    merkelapp: v.merkelapp,
    hjelp: v.hjelp,
    varsel: v.varsel,
    av: v.av,
    onClick: v.onClick,
  }))
}

/** Det som står etter hverandre med samme `bolk`, samlet, i samme rekkefølge. */
export function iBolker<T extends { bolk?: string }>(rader: readonly T[]): { navn?: string; rader: T[] }[] {
  const bolker: { navn?: string; rader: T[] }[] = []
  for (const rad of rader) {
    const siste = bolker.at(-1)
    if (siste && siste.navn === rad.bolk) siste.rader.push(rad)
    else bolker.push({ navn: rad.bolk, rader: [rad] })
  }
  return bolker
}

/**
 * Radene, bolk for bolk. Områdene i appen viser sine egne verktøy som en slik
 * liste rett i sidespalta, og kartmenyen bruker den samme — så en rad ser lik
 * ut og leses likt uansett hvor den står.
 */
export function Verktoyliste({
  verktoy,
  onValgt,
}: {
  verktoy: Verktoy[]
  /** Kalles før radens egen handling, til å lukke menyen den står i. */
  onValgt?: () => void
}) {
  const id = useId()
  return (
    <>
      {iBolker(verktoy).map((bolk, i) => (
        <section
          key={bolk.navn ?? ''}
          className="verktoybolk"
          role={bolk.navn ? 'group' : undefined}
          aria-labelledby={bolk.navn ? `${id}-${i}` : undefined}
        >
          {bolk.navn && (
            <h3 id={`${id}-${i}`} className="verktoybolk-tittel">
              {bolk.navn}
            </h3>
          )}
          <ul className="verktoyliste">
            {bolk.rader.map((v) => (
              <li key={v.id}>
                <button
                  data-verktoy={v.id}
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
                  {v.ende === 'last-ned' && <Download className="verktoy-ende" aria-hidden="true" />}
                  {v.ende === 'videre' && <ChevronRight className="verktoy-ende" aria-hidden="true" />}
                </button>
                {v.under && <div className="verktoy-under">{v.under}</div>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
