/**
 * Symbolene i kartet slik de skal se ut i utskriften: strekbredde, lengden
 * på taggene, overtrykk, stiplingen, dobbeltlinja, skravuren, mønsteret og
 * størrelsen, per symbol. Se lib/trykk/symboljustering.ts.
 */
import { useState, type ReactNode } from 'react'
import type { Kartfarge } from '../lib/fargejustering'
import {
  type MmMål,
  isom2030Norge,
  rensSymboljustering,
  symbolskala,
  type Kartsymbol,
  type Symbolendring,
  type Symboljustering,
} from '../lib/trykk/symboljustering'
import { Symboltegner } from './Symboltegner'

export interface KartsymbolerProps {
  /** Symbolene i kartet, eller `null` mens de hentes. */
  symboler: Kartsymbol[] | null
  justering: Symboljustering | undefined
  onEndre: (j: Symboljustering | undefined) => void
  disabled?: boolean
  /** Kartets farger, til symboltegneren. */
  farger?: Kartfarge[] | null
}

const mmTekst = (v: number) => v.toLocaleString('nb-NO', { maximumFractionDigits: 3 })

export function Kartsymboler({ symboler, justering, onEndre, disabled, farger }: KartsymbolerProps) {
  const [melding, setMelding] = useState<string | null>(null)
  // Symboler som er valgt i lista, men ikke endret ennå.
  const [åpne, setÅpne] = useState<string[]>([])
  // Symbolet som tegnes på nytt i symboltegneren.
  const [tegnes, setTegnes] = useState<string | null>(null)
  if (!symboler) return <p className="hjelp">Henter symbolene …</p>
  if (symboler.length === 0) return <p className="hjelp">Kartet har ingen symboler som kan endres her.</p>

  // Målene vises i normens millimeter (ved 1:15 000), som forslagene og
  // normen oppgir dem. Et kart med forstørrede symboler (1:10 000) lagrer
  // dem forstørret, som symbolene i fila.
  const skala = symbolskala(symboler)
  const iNorm = (v: number) => v / skala
  const iKartet = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * skala * 1000) / 1000)
  const perNummer = new Map(symboler.map((s) => [s.nummer, s]))
  const vist = [...new Set([...Object.keys(justering ?? {}), ...åpne])]
  const endrede = vist.map((n) => perNummer.get(n)).filter((s): s is Kartsymbol => Boolean(s))
  const andre = symboler.filter((s) => !vist.includes(s.nummer))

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
  const tall = (verdi: string, negativ = false): number | undefined => {
    const v = Number(verdi.replace(',', '.'))
    return verdi.trim() !== '' && Number.isFinite(v) && (negativ || v >= 0) ? v : undefined
  }
  const rund = (v: number) => Math.round(v * 1000) / 1000

  /** Et felt for et mål i millimeter, vist ved normens målestokk. */
  const mm = (s: Kartsymbol, e: Symbolendring, felt: MmMål, navn: string, beskrivelse: string, nå: number) => (
    <label key={felt}>
      <span>{navn}</span>
      <input
        type="number"
        min={0}
        step={0.01}
        value={e[felt] !== undefined ? rund(iNorm(e[felt]!)) : ''}
        placeholder={mmTekst(iNorm(nå))}
        aria-label={`${beskrivelse} for ${`${s.nummer} ${s.navn}`.trim()}, millimeter`}
        onChange={(ev) => sett(s.nummer, { ...e, [felt]: iKartet(tall(ev.target.value)) })}
      />
      <span>mm</span>
    </label>
  )
  const gruppe = (navn: string, innhold: ReactNode) => (
    <div className="kartsymbol-gruppe" role="group" aria-label={navn}>
      <span className="kartsymbol-gruppenavn">{navn}</span>
      {innhold}
    </div>
  )

  return (
    <div className="kartsymboler">
      <p className="hjelp">
        Endre hvordan symbolene trykkes, uten å røre kartfila: strekbredden, lengden på taggene,
        overtrykk, strekene og mellomrommene i stiplede linjer, dobbeltlinjer, skravur og mønster i
        flater, og størrelsen på punktsymboler. Målene er millimeter ved normens målestokk (1:15 000), som i ISOM
        {skala !== 1 ? ` — kartets symboler er forstørret ×${mmTekst(skala)}, og det regnes om` : ''}.
        Taggene måles fra kanten av grunnlinja, og «Tagger etter hovedretningen» lar dem stå
        vinkelrett på retningen stupet har, så de ikke møtes på innsiden av en krapp sving. Overtrykk blander symbolet med det som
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
              setÅpne([])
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
            const e = justering?.[s.nummer] ?? {}
            const navn = `${s.nummer} ${s.navn}`.trim()
            return (
              <li key={s.nummer} className={justering?.[s.nummer] ? 'endret' : undefined}>
                <div className="kartfarge-rad">
                  <span className="kartsymbol-navn" title={navn}>
                    {navn}
                  </span>
                  <button
                    className="liten"
                    disabled={disabled}
                    onClick={() => {
                      setÅpne((l) => l.filter((n) => n !== s.nummer))
                      sett(s.nummer, undefined)
                    }}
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
                  {s.strek !== undefined && mm(s, e, 'strek', 'Strek', 'Strekbredde', s.strek)}
                  {s.tagg !== undefined && mm(s, e, 'tagg', 'Tagger', 'Lengden på taggene', s.tagg)}
                  {s.tagg !== undefined && (
                    <label
                      className="avkryss"
                      title="Der stupet svinger bort fra taggene, står de vinkelrett på retningen stupet har over noen millimeter, ikke på biten av streken de står på, så de ikke møtes på innsiden av svingen. Der det buer mot taggene, som rundt en knaus, stråler de ut fra buen som før."
                    >
                      <input
                        type="checkbox"
                        checked={e.taggerEtterHovedretning === true}
                        onChange={(ev) =>
                          sett(s.nummer, { ...e, taggerEtterHovedretning: ev.target.checked || undefined })
                        }
                      />
                      <span>Tagger etter hovedretningen</span>
                    </label>
                  )}
                  {s.ramme !== undefined && mm(s, e, 'ramme', 'Ramme', 'Rammelinja', s.ramme)}
                  {s.deler && (
                    <button
                      className="liten"
                      onClick={() => setTegnes(s.nummer)}
                      title="Tegn elementene i symbolet på nytt, som i symboleditoren i OCAD"
                    >
                      {e.tegning ? 'Tegnet på nytt …' : 'Tegn på nytt …'}
                    </button>
                  )}
                  {s.type === 1 && (
                    <label>
                      <span>Størrelse</span>
                      <input
                        type="number"
                        min={10}
                        max={500}
                        step={5}
                        value={e.størrelse ?? ''}
                        placeholder="100"
                        aria-label={`Størrelsen på ${navn}, prosent`}
                        onChange={(ev) => sett(s.nummer, { ...e, størrelse: tall(ev.target.value) })}
                      />
                      <span>%</span>
                    </label>
                  )}
                  {s.stipling &&
                    gruppe('Stipling', [
                      mm(s, e, 'hoved', 'Strek', 'Hovedstreken', s.stipling.hoved),
                      mm(s, e, 'mellomrom', 'Mellomrom', 'Mellomrommet', s.stipling.mellomrom),
                      mm(s, e, 'ende', 'Endestrek', 'Endestreken', s.stipling.ende),
                      ...(s.stipling.sekundært > 0 || e.sekundært !== undefined
                        ? [mm(s, e, 'sekundært', 'Midt i streken', 'Mellomrommet midt i streken', s.stipling.sekundært)]
                        : []),
                      ...(s.stipling.endemellomrom > 0 || e.endemellomrom !== undefined
                        ? [mm(s, e, 'endemellomrom', 'Midt i endestreken', 'Mellomrommet midt i endestreken', s.stipling.endemellomrom)]
                        : []),
                    ])}
                  {s.dobbel &&
                    gruppe('Dobbeltlinje', [
                      mm(s, e, 'dobbelBredde', 'Bredde', 'Bredden mellom kantene', s.dobbel.bredde),
                      mm(s, e, 'dobbelKant', 'Kanter', 'Strekbredden på kantene', s.dobbel.kant),
                      ...(s.dobbel.strek !== undefined
                        ? [
                            mm(s, e, 'dobbelStrek', 'Strek', 'Strekene i dobbeltlinja', s.dobbel.strek),
                            mm(s, e, 'dobbelMellomrom', 'Mellomrom', 'Mellomrommene i dobbeltlinja', s.dobbel.mellomrom ?? 0),
                          ]
                        : []),
                    ])}
                  {s.skravur &&
                    gruppe('Skravur', [
                      mm(s, e, 'skravurAvstand', 'Avstand', 'Avstanden mellom skravurstrekene', s.skravur.avstand),
                      mm(s, e, 'skravurStrek', 'Strek', 'Strekbredden på skravuren', s.skravur.strek),
                      <label key="vinkel">
                        <span>Vinkel</span>
                        <input
                          type="number"
                          min={-360}
                          max={360}
                          step={1}
                          value={e.skravurVinkel ?? ''}
                          placeholder={mmTekst(s.skravur.vinkel)}
                          aria-label={`Vinkelen på skravuren for ${navn}, grader`}
                          onChange={(ev) => sett(s.nummer, { ...e, skravurVinkel: tall(ev.target.value, true) })}
                        />
                        <span>°</span>
                      </label>,
                    ])}
                  {s.mønster &&
                    gruppe('Mønster', [
                      mm(s, e, 'mønsterBredde', 'På tvers', 'Avstanden mellom mønstersymbolene', s.mønster.bredde),
                      mm(s, e, 'mønsterHøyde', 'Mellom radene', 'Avstanden mellom radene i mønsteret', s.mønster.høyde),
                    ])}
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
              // Symbolet står i lista med kartfilas mål til noe endres.
              setÅpne((l) => [...l, s.nummer])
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
      {tegnes && perNummer.get(tegnes) && (
        <Symboltegner
          symbol={perNummer.get(tegnes)!}
          tegning={justering?.[tegnes]?.tegning}
          farger={farger ?? null}
          onLukk={() => setTegnes(null)}
          onBruk={(tegning) => {
            const { tegning: _, ...e } = justering?.[tegnes] ?? {}
            sett(tegnes, tegning ? { ...e, tegning } : e)
            setTegnes(null)
          }}
        />
      )}
    </div>
  )
}
