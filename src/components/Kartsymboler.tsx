/**
 * Symbolene i kartet slik de skal se ut i utskriften: strekbredde, lengden
 * på taggene og overtrykk, per symbol. Se lib/trykk/symboljustering.ts.
 */
import { useState } from 'react'
import {
  isom2030Norge,
  rensSymboljustering,
  symbolskala,
  type Kartsymbol,
  type Symbolendring,
  type Symboljustering,
} from '../lib/trykk/symboljustering'

export interface KartsymbolerProps {
  /** Symbolene i kartet, eller `null` mens de hentes. */
  symboler: Kartsymbol[] | null
  justering: Symboljustering | undefined
  onEndre: (j: Symboljustering | undefined) => void
  disabled?: boolean
}

const mmTekst = (v: number) => v.toLocaleString('nb-NO', { maximumFractionDigits: 3 })

export function Kartsymboler({ symboler, justering, onEndre, disabled }: KartsymbolerProps) {
  const [melding, setMelding] = useState<string | null>(null)
  if (!symboler) return <p className="hjelp">Henter symbolene …</p>
  if (symboler.length === 0) return <p className="hjelp">Kartet har ingen symboler som kan endres her.</p>

  // Målene vises i normens millimeter (ved 1:15 000), som forslagene og
  // normen oppgir dem. Et kart med forstørrede symboler (1:10 000) lagrer
  // dem forstørret, som symbolene i fila.
  const skala = symbolskala(symboler)
  const iNorm = (v: number) => v / skala
  const iKartet = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * skala * 1000) / 1000)
  const perNummer = new Map(symboler.map((s) => [s.nummer, s]))
  const endrede = Object.keys(justering ?? {})
    .map((n) => perNummer.get(n))
    .filter((s): s is Kartsymbol => Boolean(s))
  const andre = symboler.filter((s) => !justering?.[s.nummer])

  const sett = (nummer: string, e: Symbolendring | undefined) => {
    const { [nummer]: _, ...rest } = justering ?? {}
    onEndre(rensSymboljustering(e ? { ...rest, [nummer]: e } : rest))
  }
  const forslag = () => {
    const ny = isom2030Norge(symboler, skala)
    const antall = Object.keys(ny).length
    onEndre(rensSymboljustering({ ...justering, ...ny }))
    setMelding(
      antall === 0
        ? 'Fant ingen høydekurver, myrer, stup eller skrenter å endre.'
        : `${antall} symboler endret.`,
    )
  }
  const tall = (verdi: string): number | undefined => {
    const v = Number(verdi.replace(',', '.'))
    return verdi.trim() !== '' && Number.isFinite(v) && v >= 0 ? v : undefined
  }

  return (
    <div className="kartsymboler">
      <p className="hjelp">
        Endre hvordan symbolene trykkes, uten å røre kartfila: strekbredden, lengden på taggene og
        overtrykk. Målene er millimeter ved normens målestokk (1:15 000), som i ISOM
        {skala !== 1 ? ` — kartets symboler er forstørret ×${mmTekst(skala)}, og det regnes om` : ''}.
        Taggene måles fra kanten av grunnlinja. Overtrykk blander symbolet med det som
        ligger under (multiply i PDF-en), så kurver og myr ikke dekker over annet.
      </p>
      <div className="knapperad">
        <button
          disabled={disabled}
          onClick={forslag}
          title="Overtrykk på høydekurver og myr, tagger på stup og skrenter kortet til 0,33 mm, og 0,18 mm grunnlinje på skrent med tagger"
        >
          Norges forslag til ISOM 2030
        </button>
        {justering && (
          <button
            disabled={disabled}
            onClick={() => {
              onEndre(undefined)
              setMelding(null)
            }}
          >
            Kartfilas symboler
          </button>
        )}
      </div>
      {melding && (
        <p className="hjelp" role="status">
          {melding}
        </p>
      )}
      {endrede.length > 0 && (
        <ul className="kartfarger-liste kartsymboler-liste">
          {endrede.map((s) => {
            const e = justering![s.nummer]!
            const navn = `${s.nummer} ${s.navn}`.trim()
            return (
              <li key={s.nummer} className="endret">
                <div className="kartfarge-rad">
                  <span className="kartsymbol-navn" title={navn}>
                    {navn}
                  </span>
                  <button
                    className="liten"
                    disabled={disabled}
                    onClick={() => sett(s.nummer, undefined)}
                    aria-label={`Tilbake til kartfila for ${navn}`}
                    title="Tilbake til kartfila"
                  >
                    ×
                  </button>
                </div>
                <fieldset className="kartsymbol-valg" disabled={disabled}>
                  <label className="avkryss">
                    <input
                      type="checkbox"
                      checked={e.overtrykk === true}
                      onChange={(ev) => sett(s.nummer, { ...e, overtrykk: ev.target.checked || undefined })}
                    />
                    <span>Overtrykk</span>
                  </label>
                  {s.strek !== undefined && (
                    <label>
                      <span>Strek</span>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={e.strek !== undefined ? Math.round(iNorm(e.strek) * 1000) / 1000 : ''}
                        placeholder={mmTekst(iNorm(s.strek))}
                        aria-label={`Strekbredde for ${navn}, millimeter`}
                        onChange={(ev) => sett(s.nummer, { ...e, strek: iKartet(tall(ev.target.value)) })}
                      />
                      <span>mm</span>
                    </label>
                  )}
                  {s.tagg !== undefined && (
                    <label>
                      <span>Tagger</span>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={e.tagg !== undefined ? Math.round(iNorm(e.tagg) * 1000) / 1000 : ''}
                        placeholder={mmTekst(iNorm(s.tagg))}
                        aria-label={`Lengden på taggene for ${navn}, millimeter`}
                        onChange={(ev) => sett(s.nummer, { ...e, tagg: iKartet(tall(ev.target.value)) })}
                      />
                      <span>mm</span>
                    </label>
                  )}
                </fieldset>
              </li>
            )
          })}
        </ul>
      )}
      {andre.length > 0 && (
        <label className="kartfarger-valg">
          <span>Endre</span>
          <select
            value=""
            disabled={disabled}
            aria-label="Velg et symbol å endre"
            onChange={(ev) => {
              const s = perNummer.get(ev.target.value)
              if (!s) return
              // Et nytt symbol i lista får overtrykk som utgangspunkt; strek og
              // tagger fylles inn når de skrives.
              sett(s.nummer, { overtrykk: true })
            }}
          >
            <option value="">Velg et symbol …</option>
            {andre.map((s) => (
              <option key={s.nummer} value={s.nummer}>
                {`${s.nummer} ${s.navn}`.trim()}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
