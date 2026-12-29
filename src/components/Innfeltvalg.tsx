import { INNFELT_MÅLESTOKKER, medMålestokk, medRammeform, rammeform, type Innfeltramme, type Rammeform } from '../lib/innfelt'
import { Valgknapper } from './Valgknapper'
import { useState } from 'react'
import { rensSkjul } from '../lib/filteromrade'
import { målestokkTekst } from '../lib/kartnorm'
import { FILTERGRUPPER, FORHÅNDSVALG, forhåndsvalgFor, type Kartfilter } from '../lib/trykk/kartfilter'
import type { Kartobjekt } from '../lib/types'

/** Valgene for et innfelt kart: målestokken, kartinnholdet, hvor postene står, og målestokken over ramma. */
export function Innfeltvalg({
  objekt,
  utskriftsmålestokk,
  bildekart = false,
  endre,
}: {
  objekt: Innfeltramme
  /** Målestokken resten av arket skrives ut i. */
  utskriftsmålestokk: number
  /** Kartet er et bilde: det har ingen symboler å ta bort, bare gråtoner. */
  bildekart?: boolean
  endre: (felt: Partial<Kartobjekt>) => void
}) {
  const { målestokk, allePoster, utenMålestokk, filter } = objekt.innfelt
  const valg = [...new Set([...INNFELT_MÅLESTOKKER.filter((m) => m < utskriftsmålestokk), målestokk])].sort((a, b) => a - b)
  return (
    <>
      <div className="felt">
        <label htmlFor="innfeltmålestokk">Målestokk</label>
        <select
          id="innfeltmålestokk"
          value={målestokk}
          onChange={(e) => {
            const { punkter, innfelt } = medMålestokk(objekt, Number(e.target.value))
            endre({ punkter, innfelt })
          }}
        >
          {valg.map((m) => (
            <option key={m} value={m}>
              {målestokkTekst(m)}
            </option>
          ))}
        </select>
      </div>
      <Innholdsvalg
        key={objekt.id}
        filter={filter}
        bildekart={bildekart}
        onChange={(nytt) => endre({ innfelt: { ...objekt.innfelt, filter: nytt } })}
      />
      <p className="hjelp">
        Dra i «område» i kartet for å velge stedet det viser, og i hjørnene på ramma for å vise mer eller mindre.
        «Flytt» flytter ramma på arket.
      </p>
      <label className="løypelegger-kryss">
        <input
          type="checkbox"
          checked={!allePoster}
          onChange={(e) =>
            endre({ innfelt: { ...objekt.innfelt, allePoster: e.target.checked ? undefined : true } })
          }
        />
        Mikropostene står bare i det innfelte kartet
      </label>
      <p className="hjelp">
        Mikropostene er dem løypa både kommer til og går fra inne i området. Posten løperen kommer inn på, og den hen
        går ut fra, står begge steder.
      </p>
      <label className="løypelegger-kryss">
        <input
          type="checkbox"
          checked={!utenMålestokk}
          onChange={(e) =>
            endre({ innfelt: { ...objekt.innfelt, utenMålestokk: e.target.checked ? undefined : true } })
          }
        />
        Målestokken over ramma
      </label>
      <Valgknapper<Rammeform>
        navn="Formen på ramma"
        verdi={rammeform(objekt)}
        valg={[
          ['firkant', 'Firkant'],
          ['oval', 'Oval'],
          ['egen', 'Egen form'],
        ]}
        onChange={(form) => endre(medRammeform(objekt, form))}
      />
      {rammeform(objekt) === 'egen' && (
        <Valgknapper<'størrelse' | 'punkter'>
          navn="Dra i"
          verdi={objekt.kartform ? 'størrelse' : 'punkter'}
          valg={[
            ['punkter', 'Punktene'],
            ['størrelse', 'Størrelsen'],
          ]}
          onChange={(v) => endre({ kartform: v === 'størrelse' ? true : undefined })}
        />
      )}
    </>
  )
}

/** Kartinnholdet i det innfelte kartet: som kartet rundt, et ferdig kart, eller et eget utvalg av symbolgrupper. */
function Innholdsvalg({
  filter,
  bildekart,
  onChange,
}: {
  filter: Kartfilter | undefined
  bildekart: boolean
  onChange: (filter: Kartfilter | undefined) => void
}) {
  const [eget, setEget] = useState(false)
  const ferdig = filter ? forhåndsvalgFor(filter) : 'rundt'
  const valgt = !filter ? 'rundt' : eget || ferdig === null ? 'eget' : ferdig
  const valg = FORHÅNDSVALG.filter((f) => !bildekart || f.filter.skjul.length === 0)
  const hjelp = valg.find((f) => f.id === valgt)?.hjelp
  return (
    <>
      <div className="felt">
        <label htmlFor="innfeltinnhold">Kartinnhold</label>
        <select
          id="innfeltinnhold"
          value={valgt}
          onChange={(e) => {
            const id = e.target.value
            setEget(id === 'eget')
            if (id === 'rundt') onChange(undefined)
            else if (id === 'eget') onChange(filter ?? { skjul: [] })
            else onChange(FORHÅNDSVALG.find((f) => f.id === id)!.filter)
          }}
        >
          <option value="rundt">Som kartet rundt</option>
          {valg.map((f) => (
            <option key={f.id} value={f.id}>
              {f.navn}
            </option>
          ))}
          {(!bildekart || valgt === 'eget') && <option value="eget">Eget utvalg …</option>}
        </select>
      </div>
      {hjelp && <p className="hjelp">{hjelp}</p>}
      {filter && valgt === 'eget' && (
        <div className="avkryssliste" role="group" aria-label="Med i det innfelte kartet">
          {FILTERGRUPPER.map((g) => (
            <label key={g.gruppe} className="avkryss">
              <input
                type="checkbox"
                checked={!filter.skjul.includes(g.gruppe)}
                onChange={(e) =>
                  onChange({
                    ...filter,
                    skjul: rensSkjul(
                      e.target.checked ? filter.skjul.filter((s) => s !== g.gruppe) : [...filter.skjul, g.gruppe],
                    ),
                  })
                }
              />
              <span>{g.navn}</span>
            </label>
          ))}
          <label className="avkryss">
            <input
              type="checkbox"
              checked={filter.gråtoner ?? false}
              onChange={(e) => onChange({ skjul: filter.skjul, ...(e.target.checked ? { gråtoner: true } : {}) })}
            />
            <span>Gråtoner</span>
          </label>
        </div>
      )}
    </>
  )
}
