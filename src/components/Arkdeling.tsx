import type { Kartoppsett } from '../lib/kartoppsett'
import { rutenett, samlenavn, type Samleark, type Samlevalg } from '../lib/trykk/utskriftsvalg'
import { Valgknapper } from './LoypeleggerLayoutPaneler'
import { mm, RUTEANTALL } from './UtskriftsmodusHjelpere'

/** Rutene på arket, tegnet i liten størrelse, så retningen og antallet synes før de velges. */
function Rutetegn({ antall, felt }: Pick<Samlevalg, 'antall' | 'felt'>) {
  const { kolonner, rader, stående } = rutenett({ antall, felt })
  const [b, h] = stående ? [17, 24] : [24, 17]
  const linjer = [
    ...Array.from({ length: kolonner - 1 }, (_, i) => `M${((i + 1) * b) / kolonner} 0V${h}`),
    ...Array.from({ length: rader - 1 }, (_, i) => `M0 ${((i + 1) * h) / rader}H${b}`),
  ]
  return (
    <svg width={b + 2} height={h + 2} viewBox={`-1 -1 ${b + 2} ${h + 2}`} aria-hidden="true">
      <path d={`M0 0H${b}V${h}H0Z${linjer.join('')}`} fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  )
}

/**
 * «Løyper per ark»: om hver løype får et ark for seg, om flere deler arket i
 * ruter, eller om de står i kartvinduene til en arkmal med felles ramme.
 */
export function Arkdeling({
  samle,
  onSamle,
  retningFor,
  oppsett,
  vindusoppsett,
  fellesArk,
  felt,
  løyper,
  navnPå,
  harEgetArk,
  onEgetArk,
  kanFlere,
  onAlle,
  låst,
}: {
  samle: Samlevalg | null
  onSamle: (neste: Samlevalg | null) => void
  /** Retningen på rutene som gir plass til flest av løypene. */
  retningFor: (valg: Samlevalg) => Samlevalg['felt']
  oppsett: Kartoppsett[]
  vindusoppsett: Kartoppsett | null
  fellesArk: Samleark | null
  felt: { bredde: number; høyde: number } | null
  /** Løypene som er krysset av, i rekkefølgen de fyller rutene. */
  løyper: string[]
  navnPå: (n: string) => string
  harEgetArk: (n: string) => boolean
  onEgetArk: (n: string, eget: boolean) => void
  /** Det finnes løyper som ikke er krysset av. */
  kanFlere: boolean
  onAlle: () => void
  låst: boolean
}) {
  const slag = !samle ? 'en' : samle.oppsett ? 'vinduer' : 'ruter'
  const ruter = (del: Partial<Pick<Samlevalg, 'ark' | 'antall'>>) => {
    const neste: Samlevalg = {
      ark: del.ark ?? samle?.ark ?? 'a4',
      antall: del.antall ?? samle?.antall ?? 2,
      felt: samle?.felt ?? 'stående',
    }
    onSamle({ ...neste, felt: retningFor(neste) })
  }
  const vinduer = (ark: Samlevalg['ark'], navn: string) =>
    onSamle({ ark, antall: samle?.antall ?? 2, felt: samle?.felt ?? 'stående', oppsett: navn })
  return (
    <div className="arkdeling">
      <Valgknapper<'en' | 'ruter' | 'vinduer'>
        navn="På hvert ark"
        verdi={slag}
        valg={[
          ['en', 'Én løype'],
          ['ruter', 'Flere, i ruter'],
          ...(oppsett.length > 0 || slag === 'vinduer' ? [['vinduer', 'Kartvinduer'] as ['vinduer', string]] : []),
        ]}
        onChange={(v) => {
          if (låst || v === slag) return
          if (v === 'en') onSamle(null)
          else if (v === 'ruter') ruter({})
          else if (oppsett[0]) vinduer(samle?.ark ?? 'a4', oppsett[0].navn)
        }}
      />
      {samle && (
        <Valgknapper<Samlevalg['ark']>
          navn="Arket"
          verdi={samle.ark}
          valg={[
            ['a4', 'A4'],
            ['a3', 'A3'],
          ]}
          onChange={(ark) => (samle.oppsett ? vinduer(ark, samle.oppsett) : ruter({ ark }))}
        />
      )}
      {samle && slag === 'ruter' && fellesArk && felt && (
        <>
          <div className="valgknapper" role="radiogroup" aria-label="Ruter på arket">
            <span className="valgknapper-navn">Ruter på arket</span>
            {RUTEANTALL.map((antall) => (
              <button
                key={antall}
                type="button"
                role="radio"
                aria-checked={samle.antall === antall}
                aria-label={`${antall} ruter`}
                className="rutevalg"
                title={samlenavn({ ark: samle.ark, antall })}
                disabled={låst}
                onClick={() => ruter({ antall })}
              >
                <Rutetegn antall={antall} felt={samle.felt} />
                {antall}
              </button>
            ))}
          </div>
          <Valgknapper<Samlevalg['felt']>
            navn="Rutene står"
            verdi={samle.felt}
            valg={[
              ['stående', 'Stående'],
              ['liggende', 'Liggende'],
            ]}
            onChange={(v) => onSamle({ ...samle, felt: v })}
          />
          <p className="hjelp">
            Hver avkryssede løype får en rute på {mm(felt.bredde)} × {mm(felt.høyde)} mm, i rekkefølgen
            i lista. Trykk på en rute i forhåndsvisningen for å åpne løypa der.
          </p>
        </>
      )}
      {slag === 'vinduer' && samle && (
        <>
          <div className="felt">
            <label htmlFor="utskrift-vindusmal">Arkmal med kartvinduer</label>
            <select
              id="utskrift-vindusmal"
              value={samle.oppsett}
              disabled={låst}
              onChange={(e) => vinduer(samle.ark, e.target.value)}
            >
              {oppsett.map((o) => (
                <option key={o.navn} value={o.navn}>
                  {o.navn}
                </option>
              ))}
              {!vindusoppsett && (
                <option value={samle.oppsett} disabled>
                  {samle.oppsett} (finnes ikke lenger)
                </option>
              )}
            </select>
          </div>
          {vindusoppsett && felt ? (
            <p className="hjelp">
              Hver avkryssede løype eller del får et kartvindu på {mm(felt.bredde)} × {mm(felt.høyde)} mm,
              i rekkefølgen i lista — delene ved et kartbytte havner dermed side om side. Ramma, merket
              og opplysningene i «{vindusoppsett.navn}» står én gang på arket, og hvert vindu får sin
              egen postbeskrivelse. Løypenes egen layout er ikke med.
            </p>
          ) : (
            <p className="advarsel" role="status">
              Arkmalen «{samle.oppsett}» finnes ikke på denne enheten. Velg en annen.
            </p>
          )}
        </>
      )}
      {fellesArk && løyper.length < 2 && kanFlere && (
        <div className="knapperad">
          <button type="button" className="liten" disabled={låst} onClick={onAlle}>
            Kryss av alle løypene
          </button>
        </div>
      )}
      {fellesArk && løyper.length > 1 && (
        <details className="arkdeling-eget" open={løyper.some(harEgetArk) || undefined} data-omvisning="eget-ark">
          <summary>Gi noen av løypene et eget ark</summary>
          <p className="hjelp">
            For en lang løype når de korte deler ark. Den får arket du velger for den under «Ark og
            målestokk».
          </p>
          <div className="avkryssliste">
            {løyper.map((n) => (
              <label key={n} className="avkryss">
                <input
                  type="checkbox"
                  checked={harEgetArk(n)}
                  disabled={låst}
                  onChange={(e) => onEgetArk(n, e.target.checked)}
                />
                <span>{navnPå(n)}</span>
              </label>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}
