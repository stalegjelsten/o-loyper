// Endelsene står med vilje: serveren leser denne fila rett av Node, se
// `server/tsconfig.json`.
import {
  BRIKKESYSTEMNAVN,
  førsteLedige,
  kodeområder,
  sjekkMotRegister,
  type Postregister,
} from './postregister.ts'

/**
 * Utkastet til løypefil: tomme løyper med riktige navn og klasser.
 *
 * Et arrangement opprettet i arrangørsystemet kommer hit før løypeleggeren har
 * tegnet noe. Der er klassene og løypene alt bestemt — hvilke klasser løpet
 * har, og hvilke som går samme løype — og det er den planen innbydelsen og
 * Eventor bygger på. Skriver løypeleggeren løypene inn på nytt for hånd, blir
 * «Løype 3» til «3» og «H 17-20» til «H17-20», og da er det ingen som lenger
 * ser at det er samme løype og samme klasse. Utkastet er planen skrevet ned i
 * formatet løypeleggeren skal jobbe i, så navnene er like fra første stund.
 *
 * Tre former:
 *
 *  - **Purple Pen** (`.ppen`): løypene i rekkefølge, med klassene i
 *    undertittelen — der løypeleggerne i klubben uansett skriver dem, og der
 *    `parsePpen` leser dem. Løypene har ingen poster, og kartet er et navn
 *    Purple Pen ikke finner: programmet spør da etter kartfila.
 *  - **Liste** (`.txt`, og `.csv` for den som vil ha den i et regneark): løypene
 *    med klassene, til OCAD og andre programmer. En OCAD-fil kan ikke bygges
 *    fra bunnen (se `ocadSkriv.ts`), og IOF XML krever minst én post i hver
 *    løype, så der må løypene opprettes i programmet, med lista ved siden av.
 *    Tekstfila er den vanlige: den åpnes av hvem som helst, uten et regneark.
 */

/** Én løype i planen, med klassene som går den. */
export interface Planløype {
  name: string
  classes: string[]
  /** Vanskegraden: N1, N2, N, C, B eller A. */
  level?: string | null
  /** Påmeldte eller estimerte deltakere/lag fra arrangørsystemet, når kjent. */
  deltakere?: number
}

/** Klassene og løypene slik arrangøren har bestemt dem. */
export interface Klasseplan {
  courses: Planløype[]
  /** Sprint: kartet er i sprintnormen, og målestokken 1:4000. */
  sprint?: boolean
}

const MAKS_LØYPER = 100
const MAKS_KLASSER = 100
const MAKS_TEGN = 60

/**
 * Planen slik den kom over nettet, sjekket og ryddet.
 *
 * Kaster med en tekst som kan vises når formen er feil. Tomme navn og
 * duplikater ryddes bort framfor å avvises: planen kommer fra et annet
 * program, og en løype skrevet to ganger der skal ikke stanse opprettingen.
 */
export function lesPlan(verdi: unknown): Klasseplan {
  const feil = () => new Error('Klasseplanen har feil form.')
  if (!verdi || typeof verdi !== 'object') throw feil()
  const { courses, sprint } = verdi as Record<string, unknown>
  if (!Array.isArray(courses) || courses.length > MAKS_LØYPER) throw feil()

  const tekst = (v: unknown): string => {
    if (typeof v !== 'string' || v.length > MAKS_TEGN) throw feil()
    return v.trim()
  }
  const sett = new Set<string>()
  const løyper: Planløype[] = []
  for (const c of courses as unknown[]) {
    if (!c || typeof c !== 'object') throw feil()
    const { name, classes, level, deltakere } = c as Record<string, unknown>
    const navn = tekst(name)
    if (!Array.isArray(classes) || classes.length > MAKS_KLASSER) throw feil()
    if (deltakere != null && (typeof deltakere !== 'number' || !Number.isInteger(deltakere) || deltakere < 0 || deltakere > 100_000)) throw feil()
    if (!navn || sett.has(navn.toLowerCase())) continue
    sett.add(navn.toLowerCase())
    løyper.push({
      name: navn,
      classes: [...new Set((classes as unknown[]).map(tekst).filter(Boolean))],
      level: level == null ? null : tekst(level) || null,
      ...(typeof deltakere === 'number' && deltakere > 0 ? { deltakere } : {}),
    })
  }
  return { courses: løyper, sprint: sprint === true }
}

/** Målestokken utkastet settes opp med. Løypeleggeren retter den i programmet. */
export const utkastMålestokk = (plan: Klasseplan) => (plan.sprint ? 4000 : 10000)

/** Kartfila utkastet viser til. Finnes ikke, så Purple Pen spør etter den rette. */
export const UTKAST_KARTFIL = 'Velg kartfila.ocd'

/**
 * Planen som Purple Pen-fil.
 *
 * Bare det Purple Pen selv skriver i en ny fil er med: arrangementet, og én
 * `<course>` per løype uten `<first>` — en løype uten poster. Id-ene er
 * rekkefølgen i planen, som er den appen sorterer løypene etter
 * (lib/loypeorden.ts).
 */
export function byggUtkastPpen(
  tittel: string,
  plan: Klasseplan,
  register?: Postregister | null,
  /**
   * Kartfila, når den er kjent. Uten den står et navn Purple Pen ikke finner,
   * og programmet spør etter kartet når fila åpnes.
   */
  kartfil: string = UTKAST_KARTFIL,
  /**
   * Når kartet er et bilde: målestokken brukeren oppga, og oppløsningen
   * georefereringen ga. Purple Pen trenger begge for å åpne et bildekart.
   */
  bilde?: { målestokk: number; dpi: number },
): string {
  const målestokk = bilde?.målestokk ?? utkastMålestokk(plan)
  const kart = bilde
    ? `<map kind="bitmap" scale="${målestokk}" dpi="${Math.round(bilde.dpi * 100) / 100}" ignore-missing-fonts="false">${xml(kartfil)}</map>`
    : `<map kind="OCAD" scale="${målestokk}" ignore-missing-fonts="false">${xml(kartfil)}</map>`
  // Purple Pen gir nye poster koder fra dette tallet og oppover. Med
  // postregisteret begynner det på den laveste koden klubben har en ledig
  // enhet til, så de første postene får koder som finnes.
  const førsteKode = Math.max(31, (register && førsteLedige(register)) || 31)
  const linjer = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<course-scribe-event>',
    '  <event id="1">',
    `    <title>${xml(tittel)}</title>`,
    `    ${kart}`,
    `    <standards map="${plan.sprint ? 'Spr2019' : '2017'}" description="2018" />`,
    `    <all-controls print-scale="${målestokk}" description-kind="symbols" />`,
    `    <numbering start="${førsteKode}" disallow-invertible="false" />`,
    '    <punch-card rows="3" columns="8" left-to-right="true" top-to-bottom="false" />',
    '    <course-appearance auto-leg-gap-size="3.5" blend-purple="true" />',
    '    <descriptions lang="nb-NO" color="black" />',
    '  </event>',
  ]
  plan.courses.forEach((løype, i) => {
    linjer.push(
      `  <course id="${i + 1}" kind="normal" order="${i + 1}">`,
      `    <name>${xml(løype.name)}</name>`,
    )
    if (løype.classes.length > 0) {
      linjer.push(
        `    <secondary-title>${xml(løype.classes.join(', '))}</secondary-title>`,
      )
    }
    linjer.push(
      '    <labels label-kind="sequence" />',
      `    <options print-scale="${målestokk}" description-kind="symbols" />`,
      '  </course>',
    )
  })
  linjer.push('</course-scribe-event>', '')
  return linjer.join('\n')
}

/**
 * Planen som en tekstfil til å lese.
 *
 * Dette er lista de fleste skal ha: den åpnes med et dobbeltklikk på enhver
 * maskin, og kan ligge ved siden av OCAD mens løypene lages. Linjeskift som i
 * Windows, for det er der løypeleggerprogrammene kjører, og en eldre Notisblokk
 * viser ellers hele fila på én linje.
 */
export function byggUtkastTekst(
  tittel: string,
  plan: Klasseplan,
  register?: Postregister | null,
): string {
  const linjer = [tittel, 'Løyper og klasser fra klasseplanen i arrangørsystemet', '']
  for (const løype of plan.courses) {
    linjer.push(
      løype.level ? `${løype.name} (${løype.level})` : løype.name,
      `  ${løype.classes.length > 0 ? løype.classes.join(', ') : 'Ingen klasser'}`,
      '',
    )
  }
  if (register) linjer.push(...postkodeLinjer(register), '')
  return linjer.join('\r\n')
}

/**
 * Kodene løypeleggeren kan bruke, til lista som ligger ved siden av OCAD.
 *
 * Det er her de trengs: kodene skrives inn i løypeprogrammet, ikke i appen.
 */
export function postkodeLinjer(register: Postregister): string[] {
  const ledige = sjekkMotRegister(register, []).ledige
  return [
    `Postkoder (${BRIKKESYSTEMNAVN[register.system]})`,
    ledige.length > 0
      ? `  Ledige postenheter: ${kodeområder(ledige)}`
      : '  Ingen ledige postenheter i klubbens register.',
  ]
}

/**
 * Planen som regneark (CSV), én linje per løype.
 *
 * Semikolon mellom kolonnene, som i postoversikten (lib/eksport.ts): Excel med
 * norsk oppsett leser komma som desimaltegn. Klassene står med komma seg
 * imellom, slik de skrives i klassefeltet i OCAD.
 */
export function byggUtkastCsv(plan: Klasseplan): string {
  const celle = (t: string) => (/[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t)
  return [
    ['Løype', 'Nivå', 'Klasser'],
    ...plan.courses.map((l) => [l.name, l.level ?? '', l.classes.join(', ')]),
  ]
    .map((rad) => rad.map(celle).join(';'))
    .join('\r\n')
    .concat('\r\n')
}

/** Tegn som ikke kan stå fritt i XML-innhold eller i en attributt. */
function xml(tekst: string): string {
  return tekst
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
