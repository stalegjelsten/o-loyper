import { KONTROLLERER, KONTROLLTRINN } from '../lib/annen'
import {
  FASTE_STEG,
  STATE_FORKLARING,
  STATE_LABEL,
  STEG,
  aktiveSteg,
} from '../lib/status'
import { forTrinn, type Oppgave } from '../lib/oppgaver'
import type { ControlState } from '../lib/types'

export interface StegSeksjonProps {
  /** Trinnene arrangementet bruker nå. */
  steg: ControlState[]
  /** Hvor mange poster som står på hvert trinn, til advarselen under. */
  antall: Record<ControlState, number>
  onEndre: (steg: ControlState[]) => void
  /** Kontrolltrinnene som skal gjøres av en annen, se lib/annen.ts. */
  kontrollAvAnnen: ControlState[]
  onEndreKontrollAvAnnen: (krav: ControlState[]) => void
  /** Sjekkpunktene, så hvert trinn kan si hvor mange det har. */
  oppgaver?: Oppgave[]
  /** Åpner sjekklista for trinnet. Uten: ingen lenke. */
  onSjekkliste?: (trinn: ControlState) => void
  /**
   * Usann for den som ikke kan endre oppsettet: trinnene er lagets, og
   * settes av den som legger løypene. Se lib/trinnoppsett.ts.
   */
  kanEndre?: boolean
}

/**
 * Valget av hvilke trinn arrangementet har.
 *
 * Ikke alle løp har alt arbeidet. Et sprintløp der postene settes ut samme
 * morgen har ingen merking å sette opp, og et løp uten prøveløper har ingen
 * prøveløping — og hvert trinn som ikke skal skje er et trykk til på hver
 * eneste post for dem som er i skogen. Derfor står valget her, per arrangement,
 * framfor som en innstilling for hele appen: det er arrangementet som avgjør
 * hvilket arbeid som finnes.
 *
 * To trinn kan ikke slås av, se `FASTE_STEG` i lib/status.ts. De står med i
 * lista likevel, dempet: en liste som bare viste det man kan velge, ville sagt
 * at stigen har fem trinn.
 */
export function StegSeksjon({
  steg,
  antall,
  onEndre,
  kontrollAvAnnen,
  onEndreKontrollAvAnnen,
  oppgaver = [],
  onSjekkliste,
  kanEndre = true,
}: StegSeksjonProps) {
  const på = (s: ControlState) => FASTE_STEG.includes(s) || steg.includes(s)

  // Hvert trykk lagres. Panelet har ingen Lagre-knapp: det er tre ting å stille
  // på her, og en knapp som må finnes igjen etterpå er en knapp som blir glemt
  // med hansker på.
  const vend = (s: ControlState) => {
    onEndre(
      aktiveSteg(
        steg.includes(s) ? steg.filter((x) => x !== s) : [...steg, s],
      ),
    )
    // Et trinn som slås av, kan ikke kreve noe av noen. Kravet blir liggende
    // igjen som en regel om et trinn som ikke finnes, og dukker opp igjen den
    // dagen trinnet slås på — uten at noen har bedt om det.
    if (steg.includes(s) && kontrollAvAnnen.includes(s)) {
      onEndreKontrollAvAnnen(kontrollAvAnnen.filter((x) => x !== s))
    }
  }

  const vendKrav = (s: ControlState) => {
    onEndreKontrollAvAnnen(
      kontrollAvAnnen.includes(s)
        ? kontrollAvAnnen.filter((x) => x !== s)
        : [...KONTROLLTRINN.filter((t) => kontrollAvAnnen.includes(t)), s].sort(
            (a, b) => KONTROLLTRINN.indexOf(a) - KONTROLLTRINN.indexOf(b),
          ),
    )
  }

  return (
    <>
      <p className="hjelp">
        Slå av trinnene dette arrangementet ikke har. Stigen går da rett fra
        trinnet før til trinnet etter, og de som er i skogen slipper å trykke
        seg forbi arbeid som aldri skal gjøres.
      </p>

      <ul className="stegvalg">
        {STEG.map((s) => {
          const fast = FASTE_STEG.includes(s)
          // Poster som alt står på trinnet blir ikke borte av at det slås av,
          // men de blir stående på et trinn ingen andre kan sette. Det er
          // greit — og det er verdt å si fra om før man trykker.
          const står = antall[s]
          return (
            <li key={s} className={på(s) ? '' : 'av'}>
              <label>
                <input
                  type="checkbox"
                  checked={på(s)}
                  disabled={fast || !kanEndre}
                  onChange={() => vend(s)}
                />
                <span>
                  <strong>{STATE_LABEL[s]}</strong>
                  <small>{STATE_FORKLARING[s]}</small>
                  {fast && <small className="fast">Kan ikke slås av.</small>}
                  {!fast && !på(s) && står > 0 && (
                    <small className="fast">
                      {står === 1
                        ? '1 post står på dette trinnet, og blir stående.'
                        : `${står} poster står på dette trinnet, og blir stående.`}
                    </small>
                  )}
                </span>
              </label>

              {/* Kravet om to par øyne står under trinnet det gjelder, ikke som
                  en egen bryter et annet sted: det er det samme spørsmålet ett
                  hakk videre — har løpet dette arbeidet, og krever det to
                  personer? Se lib/annen.ts. */}
              {KONTROLLTRINN.includes(s) && på(s) && (
                <label className="kravvalg">
                  <input
                    type="checkbox"
                    checked={kontrollAvAnnen.includes(s)}
                    disabled={!kanEndre}
                    onChange={() => vendKrav(s)}
                  />
                  <span>
                    Må gjøres av en annen enn den som{' '}
                    {KONTROLLERER[s] === 'merket' ? 'merket' : 'satte ut'}
                    <small>
                      Appen minner om det, men slipper deg gjennom. På et løp
                      der én person gjør alt, er dette bare i veien.
                    </small>
                  </span>
                </label>
              )}

              {/* Sjekklista hører til trinnet, og nås herfra: den som slår
                  på «Post kontrollert», tenker i samme stund på hva
                  kontrolløren skal se etter. */}
              {onSjekkliste && s !== 'planlagt' && på(s) && (
                <button className="lenkeknapp sjekklistelenke" onClick={() => onSjekkliste(s)}>
                  {sjekkpunkttekst(forTrinn(oppgaver, s).length)}
                </button>
              )}
            </li>
          )
        })}
      </ul>

      <div className="knapperad">
        <button
          onClick={() => onEndre(STEG)}
          disabled={steg.length === STEG.length || !kanEndre}
        >
          Slå på alle trinn
        </button>
      </div>

      <p className="hjelp">
        {kanEndre
          ? 'Trinnene og kravene gjelder hele klubben, og deles sammen med sjekklistene. Den siste som endrer dem, bestemmer.'
          : 'Trinnene gjelder hele klubben, og settes av den som legger løypene.'}
      </p>
    </>
  )
}

function sjekkpunkttekst(antall: number): string {
  if (antall === 0) return 'Legg til sjekkpunkter'
  return antall === 1 ? '1 sjekkpunkt' : `${antall} sjekkpunkter`
}
