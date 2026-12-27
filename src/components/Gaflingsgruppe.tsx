import { ChevronDown, ChevronRight, TriangleExclamationPoint, UsersRound } from 'lucide-react'
import { memo, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { antallForAlleGreinene, greinerIBruk, jevntUtvalg, medGrein, type Greinsted } from '../lib/gaflingsvalg'
import { lengsteKode, type Variant } from '../lib/gafling'

/** Et kart hver variant kan skrives ut med: hele løypa, en del, et drag eller en utgave. */
export interface Variantkart {
  id: string
  navn: string
  tekst: string
  passer: boolean
  /** Om det er krysset av for alle variantene som er med, noen av dem, eller ingen. */
  valgt: 'alle' | 'noen' | 'ingen'
  aktiv: boolean
}

export interface GaflingsgruppeProps {
  løypeId: string
  navn: string
  varianter: readonly Variant[]
  steder: readonly Greinsted[]
  /** Koden på posten, eller «start», til «Etter 31». */
  kodeFor: (postId: string) => string
  /** Kodene til variantene som er med i utskriften. */
  valgte: ReadonlySet<string>
  /** Varianten som vises, når det er en av denne løypas. */
  aktivVariant: string | null
  /** Løypa er den som vises, i en variant eller som oversikt. */
  aktiv: boolean
  /** Så mange av kartene som er krysset av, får ikke løypa på arket. */
  ikkePasser: number
  statusFor: (kode: string) => { tekst: string; passer: boolean }
  /** Mer enn ett når løypa har deler, drag for seg eller utgaver. */
  kart: Variantkart[]
  låst: boolean
  onVarianter: (løypeId: string, koder: ReadonlySet<string>) => void
  /** Faste funksjoner: en variant tegnes bare på nytt når noe i den er endret. */
  onVeksle: (løypeId: string, kode: string, på: boolean) => void
  onVelg: (løypeId: string, kode: string | null) => void
  onKart: (løypeId: string, id: string, på: boolean) => void
  onVelgKart: (løypeId: string, id: string) => void
  /** Raden for kartet med alle gaflingene, og utgavene av det. */
  oversikt: ReactNode
  /** Løperlista: hvem som løper hvilken variant. */
  løpere?: ReactNode
}

/** Løperlista til løypa, i raden for den i Utskrift: hvor mange, og veien dit. */
export function Gaflingsløpere({
  antall,
  medKart,
  navnetStår,
  onÅpne,
}: {
  antall: number
  /** Så mange av dem har en gafling, og får et kart. */
  medKart: number
  /** En tekst på arket skriver navnet eller nummeret til løperen. */
  navnetStår: boolean
  onÅpne: () => void
}) {
  return (
    <div className="gaflingsløpere">
      <button onClick={onÅpne}>
        <UsersRound aria-hidden="true" />{' '}
        {antall === 0 ? 'Legg inn løpere …' : antall === 1 ? '1 løper …' : `${antall} løpere …`}
      </button>
      <p className="hjelp">
        {medKart === 0
          ? 'Skriv eller lim inn løperne, så får hver sin variant og sitt eget kart.'
          : '«Lag PDF til løperne» nederst gir ett kart til hver.'}
        {medKart > 0 &&
          !navnetStår &&
          ' Navnet står ikke på arket ennå: sett det ut med «Løper på arket …» under «Innhold på arket».'}
      </p>
    </div>
  )
}

/** En avkrysning som kan stå midt imellom, når bare noe av det den gjelder, er med. */
function Trestegskryss({
  valgt,
  navn,
  låst,
  title,
  onChange,
}: {
  valgt: 'alle' | 'noen' | 'ingen'
  navn: string
  låst: boolean
  title?: string
  onChange: (på: boolean) => void
}) {
  return (
    <input
      type="checkbox"
      ref={(el) => {
        if (el) el.indeterminate = valgt === 'noen'
      }}
      checked={valgt === 'alle'}
      disabled={låst}
      title={title}
      aria-label={navn}
      onChange={() => onChange(valgt !== 'alle')}
    />
  )
}

const Variantcelle = memo(function Variantcelle({
  løypeId,
  kode,
  navn,
  tekst,
  passer,
  valgt,
  aktiv,
  låst,
  onVeksle,
  onVelg,
}: {
  løypeId: string
  kode: string
  navn: string
  tekst: string
  passer: boolean
  valgt: boolean
  aktiv: boolean
  låst: boolean
  onVeksle: GaflingsgruppeProps['onVeksle']
  onVelg: GaflingsgruppeProps['onVelg']
}) {
  return (
    <li aria-current={aktiv ? 'true' : undefined}>
      <input
        type="checkbox"
        checked={valgt}
        disabled={låst}
        onChange={(e) => onVeksle(løypeId, kode, e.target.checked)}
        aria-label={`Ta med ${navn}`}
      />
      <button onClick={() => onVelg(løypeId, kode)} title={`Vis og endre ${navn} · ${tekst}`}>
        {kode}
        {!passer && <TriangleExclamationPoint className="i-tekst advarseltekst" aria-label="Får ikke plass på arket" />}
      </button>
    </li>
  )
})

/**
 * En gaflet løype i lista over det som skal skrives ut: én rad som sier hvor
 * mange av variantene som er med, og under den veiene til å velge dem — alle,
 * et jevnt utvalg, etter greinene de løper, eller én og én.
 */
export function Gaflingsgruppe({
  løypeId,
  navn,
  varianter,
  steder,
  kodeFor,
  valgte,
  aktivVariant,
  aktiv,
  ikkePasser,
  statusFor,
  kart,
  låst,
  onVarianter,
  onVeksle,
  onVelg,
  onKart,
  onVelgKart,
  oversikt,
  løpere,
}: GaflingsgruppeProps) {
  // Åpen for løypa som vises, til brukeren folder den selv.
  const [foldet, setFoldet] = useState<boolean | null>(null)
  const åpen = foldet ?? aktiv
  const id = useId()
  const antall = varianter.length
  const alle = () => onVarianter(løypeId, new Set(varianter.map((v) => v.kode)))
  return (
    <li className="gaflingsgruppe" data-omvisning="gaflingsvalg">
      <div className="gaflingsgruppe-hode" aria-current={aktiv && !åpen ? 'true' : undefined}>
        <Trestegskryss
          navn={`Ta med alle variantene av ${navn}`}
          valgt={valgte.size === 0 ? 'ingen' : valgte.size === antall ? 'alle' : 'noen'}
          låst={låst}
          onChange={(på) => (på ? alle() : onVarianter(løypeId, new Set()))}
        />
        <button
          className="utskrift-løype"
          aria-expanded={åpen}
          aria-controls={id}
          onClick={() => setFoldet(åpen ? false : true)}
          title={åpen ? 'Skjul variantene' : 'Velg hvilke varianter som skal skrives ut'}
        >
          <span className="navn">{navn}</span>
          <small className={ikkePasser > 0 ? 'advarseltekst' : undefined}>
            {ikkePasser > 0 && (
              <>
                <TriangleExclamationPoint className="i-tekst" aria-label="Advarsel:" />{' '}
              </>
            )}
            {valgte.size === antall ? `Alle ${antall} varianter` : `${valgte.size} av ${antall} varianter`}
            {ikkePasser > 0 && ` · ${ikkePasser} får ikke plass`}
          </small>
          {åpen ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
        </button>
      </div>
      {åpen && (
        <div className="gaflingsgruppe-innhold" id={id}>
          {løpere}
          <Variantvelger
            løypeId={løypeId}
            navn={navn}
            varianter={varianter}
            steder={steder}
            kodeFor={kodeFor}
            valgte={valgte}
            aktivVariant={aktivVariant}
            statusFor={statusFor}
            låst={låst}
            onVarianter={onVarianter}
            onVeksle={onVeksle}
            onVelg={onVelg}
          />
          {kart.length > 1 && (
            <div className="gaflingskart" role="group" aria-label={`Kart av hver variant av ${navn}`}>
              <span className="gaflingsvalg-navn">Kart av hver variant</span>
              <ul>
                {kart.map((k) => {
                  // Det siste krysset står: ellers ville variantene som er valgt, bli borte.
                  const sist = k.valgt !== 'ingen' && kart.every((x) => x === k || x.valgt === 'ingen')
                  return (
                    <li key={k.id} aria-current={k.aktiv ? 'true' : undefined}>
                      <Trestegskryss
                        navn={`Ta med ${k.navn} av variantene som er valgt`}
                        valgt={k.valgt}
                        låst={låst || (sist && k.valgt === 'alle')}
                        title={sist ? 'Variantene må ha minst ett kart' : undefined}
                        onChange={(på) => onKart(løypeId, k.id, på)}
                      />
                      <button className="utskrift-løype" onClick={() => onVelgKart(løypeId, k.id)} title={`Vis og endre ${k.navn}`}>
                        <span className="navn">{k.navn}</span>
                        <small className={k.passer ? undefined : 'advarseltekst'}>{k.tekst}</small>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          {oversikt}
        </div>
      )}
    </li>
  )
}

/** Fra så mange varianter lønner det seg å velge dem på andre måter enn én og én. */
const MANGE = 5

function Variantvelger({
  løypeId,
  navn,
  varianter,
  steder,
  kodeFor,
  valgte,
  aktivVariant,
  statusFor,
  låst,
  onVarianter,
  onVeksle,
  onVelg,
}: Pick<
  GaflingsgruppeProps,
  | 'løypeId'
  | 'navn'
  | 'varianter'
  | 'steder'
  | 'kodeFor'
  | 'valgte'
  | 'aktivVariant'
  | 'statusFor'
  | 'låst'
  | 'onVarianter'
  | 'onVeksle'
  | 'onVelg'
>) {
  const antall = varianter.length
  const [nok] = useState(() => antallForAlleGreinene(varianter, steder))
  const [tekst, setTekst] = useState(String(nok))
  const ønsket = Number(tekst)
  const gyldig = Number.isInteger(ønsket) && ønsket >= 1 && ønsket <= antall
  const id = useId()
  // Én gafling alene er variantene selv: da er knappene det samme som kryssene under.
  const greinantall = steder.reduce((sum, s) => sum + s.greiner.length, 0)
  const iBruk = greinerIBruk(varianter, steder, valgte)
  // Noen få blant hundrevis er ellers vanskelige å finne igjen i rutenettet.
  const [bareValgte, setBareValgte] = useState(false)
  const kanSile = antall >= MANGE && valgte.size > 0 && valgte.size < antall
  const vist = bareValgte && kanSile ? varianter.filter((v) => valgte.has(v.kode)) : varianter

  // Varianten som velges i kartet ved siden av, skal synes i lista.
  const listeRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const liste = listeRef.current
    const celle = liste?.querySelector<HTMLElement>('[aria-current]')
    if (!liste || !celle) return
    // Lista er plassert, så avstanden er fra toppen av det som ruller.
    const topp = celle.offsetTop
    if (topp < liste.scrollTop || topp + celle.offsetHeight > liste.scrollTop + liste.clientHeight) {
      liste.scrollTop = topp - (liste.clientHeight - celle.offsetHeight) / 2
    }
  }, [aktivVariant, bareValgte])

  return (
    <>
      {antall >= MANGE && (
        <div className="gaflingsutvalg">
          <button
            className="liten"
            disabled={låst || valgte.size === antall}
            onClick={() => onVarianter(løypeId, new Set(varianter.map((v) => v.kode)))}
          >
            Alle {antall}
          </button>
          <button
            className="liten"
            aria-label="Ingen varianter"
            disabled={låst || valgte.size === 0}
            onClick={() => onVarianter(løypeId, new Set())}
          >
            Ingen
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (gyldig && !låst) onVarianter(løypeId, jevntUtvalg(varianter, steder, ønsket))
            }}
            title={`Velger variantene så greinene kommer med like ofte. ${nok === 1 ? 'Én er nok' : `${nok} er nok`} til at alle greinene er med.`}
          >
            <label htmlFor={`${id}-antall`}>Jevnt utvalg på</label>
            <input
              id={`${id}-antall`}
              type="number"
              inputMode="numeric"
              min={1}
              max={antall}
              value={tekst}
              disabled={låst}
              aria-invalid={!gyldig}
              onChange={(e) => setTekst(e.target.value)}
            />
            <button type="submit" className="liten" disabled={låst || !gyldig}>
              Velg
            </button>
          </form>
        </div>
      )}
      {antall > greinantall && (
        <div className="greinvalg" role="group" aria-label={`Greinene som er med i ${navn}`}>
          {steder.map((s) => (
            <div key={s.ledd} className="greinvalg-sted">
              <span className="gaflingsvalg-navn">
                {s.slag === 'sløyfe' ? `Først fra ${kodeFor(s.postId)}` : `Etter ${kodeFor(s.postId)}`}
                {s.inni && <small> i grein {s.inni}</small>}
              </span>
              {s.greiner.map((bokstav, i) => {
                const på = iBruk.get(s.ledd)!.has(bokstav)
                const hva = s.slag === 'sløyfe' ? `begynner med sløyfe ${bokstav}` : `løper grein ${bokstav}`
                return (
                  <button
                    key={bokstav}
                    className={`greinknapp grein-${i % 4}`}
                    aria-pressed={på}
                    aria-label={`${s.slag === 'sløyfe' ? 'Sløyfe' : 'Grein'} ${bokstav} fra ${kodeFor(s.postId)}`}
                    title={på ? `Ta bort variantene som ${hva}` : `Ta med variantene som ${hva}`}
                    disabled={låst}
                    onClick={() => onVarianter(løypeId, medGrein(varianter, steder, valgte, s, bokstav, !på))}
                  >
                    {bokstav}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}
      {kanSile && (
        <label className="avkryss gaflingssil">
          <input type="checkbox" checked={bareValgte} onChange={(e) => setBareValgte(e.target.checked)} />
          <span>{valgte.size === 1 ? 'Vis bare den ene som er valgt' : `Vis bare de ${valgte.size} som er valgt`}</span>
        </label>
      )}
      <ul
        className="variantrutenett"
        ref={listeRef}
        aria-label={`Variantene av ${navn}`}
        // Rutene er så brede som den lengste koden: «ACEG…» sier ikke hvilken det er.
        style={{ '--kodelengde': lengsteKode(varianter.map((v) => v.kode)) } as CSSProperties}
      >
        {vist.map((v) => {
          const s = statusFor(v.kode)
          return (
            <Variantcelle
              key={v.kode}
              løypeId={løypeId}
              kode={v.kode}
              navn={`${navn} ${v.kode}`}
              tekst={`${(v.lengdeM / 1000).toFixed(2).replace('.', ',')} km · ${s.tekst}`}
              passer={s.passer}
              valgt={valgte.has(v.kode)}
              aktiv={v.kode === aktivVariant}
              låst={låst}
              onVeksle={onVeksle}
              onVelg={onVelg}
            />
          )
        })}
      </ul>
    </>
  )
}
