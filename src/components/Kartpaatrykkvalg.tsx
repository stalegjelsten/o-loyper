import { useState } from 'react'
import { PaatrykkSeksjon } from './PaatrykkSeksjon'
import {
  forLøype,
  harEgetPaatrykk,
  målestokkTekst,
  type Kartnorm,
  type Paatrykk,
  type PaatrykkLøype,
  type PaatrykkModus,
  type Symbolstørrelser,
} from '../lib/kartnorm'

/** Det `Kartpaatrykkvalg` trenger, uten løypa det åpnes på: App gir det videre der påtrykket vises. */
export interface KartpaatrykkKilde {
  paatrykk: Paatrykk
  /** Utskriftsmålestokken løypefila oppgir, når den gjør det. */
  paatrykkFraFil?: number
  /** Hvordan løypefila vil ha symbolene målt opp, når den sier det. */
  symbolstørrelseFraFil?: PaatrykkModus
  /** Kartnormen løypefila er satt opp etter, når den sier det. */
  kartnormFraFil?: Kartnorm
  /** Egne størrelser løypefila har, når den har det. */
  størrelserFraFil?: Symbolstørrelser
  /** Navnet på løypefila, slik brukeren kjenner den igjen. */
  løypefilnavn?: string
  onEndrePaatrykk: (neste: {
    utskriftsmålestokk?: number
    modus?: PaatrykkModus
    norm?: Kartnorm
    størrelser?: Symbolstørrelser
    strekluft?: number
    nummeromriss?: number
  }) => void
  onNullstillPaatrykk: () => void
  /**
   * Løypene påtrykket kan stilles inn for hver for seg, med målestokken de
   * har i løypeskjemaet. Uten dem gjelder innstillingene bare alle løypene.
   */
  løyper?: { id: string; navn: string; målestokk?: number }[]
  /** Lagrer det én løype har for seg selv; `undefined` slipper det. */
  onEndrePaatrykkLøype?: (løypeId: string, neste: PaatrykkLøype | undefined) => void
}

export interface KartpaatrykkvalgProps extends KartpaatrykkKilde {
  /** Løypa som velges i «Gjelder» når valgene vises; ellers alle løypene. */
  startløype?: string | null
}

/**
 * Kartpåtrykket: målestokk, norm, symbolstørrelse, strekbredde og ringer, for
 * alle løypene eller én om gangen.
 *
 * Står i venstre rute i Utskrift, ved siden av trykket og symbolene, og i
 * dialogen «Kartpåtrykk» der den ruta ikke finnes (telefon, oversikten).
 */
export function Kartpaatrykkvalg({
  paatrykk,
  paatrykkFraFil,
  symbolstørrelseFraFil,
  kartnormFraFil,
  størrelserFraFil,
  løypefilnavn,
  onEndrePaatrykk,
  onNullstillPaatrykk,
  løyper = [],
  startløype = null,
  onEndrePaatrykkLøype,
}: KartpaatrykkvalgProps) {
  /** Løypa påtrykket stilles inn for, eller `null` for alle løypene. */
  const [påtrykkLøype, settPåtrykkLøype] = useState<string | null>(
    startløype && løyper.some((l) => l.id === startløype) ? startløype : null,
  )
  const valgtLøype = påtrykkLøype ? løyper.find((l) => l.id === påtrykkLøype) : undefined
  const medEgne = løyper.filter((l) => harEgetPaatrykk(paatrykk, l.id))

  return (
    <>
      {onEndrePaatrykkLøype && løyper.length > 0 && (
        <div className="felt">
          <label htmlFor="paatrykk-gjelder">Gjelder</label>
          <select
            id="paatrykk-gjelder"
            value={påtrykkLøype ?? ''}
            onChange={(e) => settPåtrykkLøype(e.target.value || null)}
          >
            <option value="">Alle løyper</option>
            {løyper.map((l) => (
              <option key={l.id} value={l.id}>
                {l.navn}
                {l.målestokk ? ` (${målestokkTekst(l.målestokk)})` : ''}
                {harEgetPaatrykk(paatrykk, l.id) ? ' — egne innstillinger' : ''}
              </option>
            ))}
          </select>
        </div>
      )}
      {valgtLøype && onEndrePaatrykkLøype ? (
        (() => {
          const felles: Paatrykk = {
            ...paatrykk,
            utskriftsmålestokk: valgtLøype.målestokk ?? paatrykk.utskriftsmålestokk,
          }
          return (
            <PaatrykkSeksjon
              key={valgtLøype.id}
              paatrykk={forLøype(felles, valgtLøype.id)}
              størrelserFraFil={felles.størrelser}
              løype={{
                navn: valgtLøype.navn,
                felles,
                egenMålestokk: valgtLøype.målestokk !== undefined,
              }}
              onEndre={(neste) => {
                const { utskriftsmålestokk: _, ...egen } = neste
                onEndrePaatrykkLøype(valgtLøype.id, Object.keys(egen).length > 0 ? egen : undefined)
              }}
              onReset={() => onEndrePaatrykkLøype(valgtLøype.id, undefined)}
            />
          )
        })()
      ) : (
        <>
          <PaatrykkSeksjon
            key="alle"
            paatrykk={paatrykk}
            fraFil={paatrykkFraFil}
            modusFraFil={symbolstørrelseFraFil}
            normFraFil={kartnormFraFil}
            størrelserFraFil={størrelserFraFil}
            filnavn={løypefilnavn}
            onEndre={onEndrePaatrykk}
            onReset={onNullstillPaatrykk}
          />
          {onEndrePaatrykkLøype && medEgne.length > 0 && (
            <div className="hjelp">
              <p>
                {medEgne.length === 1 ? 'Én løype har' : `${medEgne.length} løyper har`} egne
                innstillinger, som går foran dette: {medEgne.map((l) => l.navn).join(', ')}.
              </p>
              <div className="knapperad">
                <button
                  onClick={() => {
                    for (const l of medEgne) onEndrePaatrykkLøype(l.id, undefined)
                  }}
                >
                  Bruk dette i alle løypene
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  )
}
