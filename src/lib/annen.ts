import { STEG } from './status.ts'
import type { ControlState, ControlStatus, Utført } from './types'

/**
 * Kontrollen skal gjøres av en annen enn den som gjorde arbeidet.
 *
 * Hele poenget med en kontrollrunde er at det er noen andre som ser. Den som
 * hengte opp enheten har allerede sett det hen forventet å se, og går forbi
 * det samme igjen — det er ikke vrangvilje, det er slik øyne virker. To par
 * øyne er den ene grunnen til at trinnet finnes i det hele tatt.
 *
 * Appen kan se det, fordi den vet hvem som tok posten til hvert trinn, se
 * `ControlStatus.utført`. Men den skal ikke stenge noen ute: et lite løp har
 * gjerne én person som gjør alt, og en app som nekter å skrive ned det som
 * faktisk er gjort, er verre enn ingen app. Derfor er dette en påminnelse med
 * en vei forbi, aldri en sperre — se `ControlSheet`, som demper knappen og
 * spør én gang.
 *
 * Kravet velges per arrangement, per trinn, under **Trinn og sjekklister**. Det er
 * samme sted man svarer på hvilket arbeid løpet har i det hele tatt, og det er
 * det samme spørsmålet ett hakk videre: har løpet dette arbeidet, og krever det
 * to personer?
 */

/**
 * Trinnene som er en kontroll av noe en annen har gjort, og hva de kontrollerer.
 *
 * Bare disse to har en forutgående handling det gir mening å eie. `sjekket`,
 * `merket` og `utsatt` er arbeid, ikke kontroll av arbeid. `prøveløpt` er en
 * kontroll, men av noe annet: at posten lar seg finne fra løypa. En prøveløper
 * som fant fram har bevist det som er å bevise, uansett hvem hen er — og på et
 * lite løp er prøveløperen ofte løypeleggeren selv, som er helt i orden.
 */
export const KONTROLLERER: Partial<Record<ControlState, ControlState>> = {
  'merke-kontrollert': 'merket',
  kontrollert: 'utsatt',
}

/** Trinnene som kan kreve en annen person, i stigens egen rekkefølge. */
export const KONTROLLTRINN: ControlState[] = STEG.filter((s) => s in KONTROLLERER)

/**
 * Kravet et arrangement får når det deles med laget første gang.
 *
 * Standarden er *av* fram til delingen. Et arrangement som aldri er delt har
 * per definisjon én enhet og én person, og den personen skal ikke bli spurt om
 * noe hen umulig kan svare ja på. I det øyeblikket det finnes et lag, snur
 * det: da er kontrollen noe en annen kan ta, og da er den verdt å be om.
 *
 * Valget lagres når delingen skjer, framfor å leses ut av `shareCode` hver
 * gang. En sikring som slår seg på av seg selv midt i et løp, er en app som
 * oppfører seg annerledes enn den gjorde for ti minutter siden — og det er ute
 * i skogen den minst av alt bør gjøre.
 */
export const KRAV_VED_DELING: ControlState[] = KONTROLLTRINN

/** Kravet slik det gjelder nå. Uten et valg er det ikke stilt. */
export function aktivtKrav(krav: ControlState[] | undefined): ControlState[] {
  return krav ?? []
}

/**
 * Den som gjorde trinnet dette trinnet kontrollerer, hvis det er kjent.
 *
 * `undefined` når trinnet ikke er en kontroll, når det forutgående trinnet
 * ikke er krysset av på denne posten, eller når det ble krysset av av en utgave
 * av appen som ikke skrev `utført`. Det siste er verdt å merke seg: en post fra
 * før dette fantes har ingen oppføring, og da sier appen ingenting framfor å
 * gjette.
 */
export function gjortAv(
  mål: ControlState,
  status: ControlStatus | undefined,
): Utført | undefined {
  const forut = KONTROLLERER[mål]
  if (!forut) return undefined
  return status?.utført?.[forut]
}

/**
 * Hva du selv gjorde, sett fra kontrolltrinnet som nå skal krysses av.
 *
 * Skrevet ut framfor utledet av `STATE_LABEL`: påminnelsen skal si det som
 * skjedde — «du satte ut denne posten» — ikke navnet på et trinn i en stige.
 * Den som står ved posten skal kjenne seg igjen i setningen med én gang.
 */
const GJORDE: Partial<Record<ControlState, string>> = {
  'merke-kontrollert': 'Du merket dette strekket',
  kontrollert: 'Du satte ut denne posten',
}

/** Kontrollen ved sitt eget navn, til andre halvdel av setningen. */
const KONTROLLEN: Partial<Record<ControlState, string>> = {
  'merke-kontrollert': 'Merkekontrollen',
  kontrollert: 'Kontrollen',
}

/**
 * Setningen som møter den som skal kontrollere sitt eget arbeid.
 *
 * To setninger, i den rekkefølgen: først hva du gjorde og når, så hva som er
 * meningen. Tidspunktet er det som gjør den til en opplysning framfor en
 * irettesettelse — «du satte ut denne posten 14:20» er noe man kan ha glemt,
 * og da er beskjeden en hjelp. `når` kommer ferdig formatert, så formen på
 * klokkeslettet ligger ett sted i appen.
 */
export function påminnelse(mål: ControlState, når: string): string {
  const gjorde = GJORDE[mål] ?? 'Du gjorde dette arbeidet'
  const kontrollen = KONTROLLEN[mål] ?? 'Kontrollen'
  return `${gjorde} ${når}. ${kontrollen} skal gjøres av en annen.`
}

/** Arbeidet og kontrollen sett under ett, til oppsummeringen i oversikten. */
const SAMME: Partial<Record<ControlState, string>> = {
  'merke-kontrollert': 'merket og merkekontrollert',
  kontrollert: 'satt ut og kontrollert',
}

/**
 * Linja som sier hvor mange poster som ikke har hatt to par øyne på seg.
 *
 * Står i postoversikten, som er lista man ser på når man ikke er i skogen —
 * kvelden før løpet, når det ennå er tid til å sende noen ut. I postpanelet
 * ville den kommet for sent og til feil person: den som står ved posten kan
 * ikke gjøre noe med at det var hen selv som satte den ut.
 */
export function sammePersonTekst(trinn: ControlState, antall: number): string {
  const hva = SAMME[trinn] ?? 'gjort og kontrollert'
  const poster = antall === 1 ? '1 post er' : `${antall} poster er`
  return `${poster} ${hva} av samme person.`
}

/**
 * Om avkryssingen bør stoppes med en påminnelse først.
 *
 * Svaret er den oppføringen som kolliderer — hvem som gjorde arbeidet, og når —
 * slik at påminnelsen kan si det med tall og navn framfor som en regel. `null`
 * betyr at det er fritt fram.
 *
 * Sammenlikningen går på signaturen, som er det samme navnet appen kjenner
 * folk på overalt ellers. To i samme lag som begge blir «Ståle G.» ville ikke
 * blitt skilt her — men de ville ikke blitt skilt noe annet sted i appen
 * heller, og et lag som har det problemet vet om det.
 */
export function kreverAnnen(
  mål: ControlState,
  status: ControlStatus | undefined,
  signatur: string | undefined,
  krav: ControlState[] | undefined,
): Utført | null {
  if (!signatur) return null
  if (!aktivtKrav(krav).includes(mål)) return null
  const arbeidet = gjortAv(mål, status)
  return arbeidet && arbeidet.by === signatur ? arbeidet : null
}

/**
 * Kontrolltrinnene på denne posten som ble gjort av den som gjorde arbeidet.
 *
 * Dette er et faktum om posten, ikke en regel: det regnes ut uansett hva
 * arrangementet har valgt å kreve. Det er oppsummeringen i postoversikten som
 * avgjør om det er verdt å si noe om — se `oppsummer` i lib/postoversikt.ts.
 * En regel som gjemte fakta, ville gjort det umulig å slå kravet på i ettertid
 * og se hva man faktisk hadde.
 */
export function sammePerson(status: ControlStatus | undefined): ControlState[] {
  return KONTROLLTRINN.filter((mål) => {
    const kontroll = status?.utført?.[mål]
    const arbeidet = gjortAv(mål, status)
    return Boolean(kontroll && arbeidet && kontroll.by === arbeidet.by)
  })
}

/**
 * `utført` etter at posten er satt til et nytt trinn.
 *
 * To ting skjer, og begge følger av hva feltet betyr — hvem som har gjort hva,
 * slik det står nå.
 *
 * **Framover fylles trinnene som passeres.** Stigen lar den som har gjort både
 * sjekk og merking i samme slengen si det med ett trykk, og da har hen gjort
 * begge deler. Å bare føre det øverste ville latt det se ut som om ingen hadde
 * sjekket postplassen — og nettopp den luken er det kontrollen skal fange.
 *
 * **Bakover ryddes trinnene som forlates.** Et trinn som er angret, er ikke
 * gjort lenger, og en oppføring som ble stående ville sagt at det var det.
 *
 * `problem` ligger utenfor stigen og rører ingenting: en post kan ha et problem
 * uten at arbeidet som er gjort blir ugjort.
 */
export function førUtført(
  status: ControlStatus | undefined,
  mål: ControlState,
  steg: ControlState[],
  signatur: string | undefined,
  nå: string,
): Partial<Record<ControlState, Utført>> | undefined {
  const fra = status?.utført
  if (mål === 'problem') return fra

  const til = STEG.indexOf(mål)
  if (til < 0) return fra

  const neste: Partial<Record<ControlState, Utført>> = {}
  for (const s of STEG) {
    // `planlagt` er der posten står før noen har rørt den, ikke en handling
    // noen kan eie.
    if (s === 'planlagt') continue
    // Over det nye trinnet: forlatt, og skal ikke stå igjen som gjort.
    if (STEG.indexOf(s) > til) continue

    // Det som alt står, blir stående — også for et trinn arrangementet siden
    // har slått av. Oppføringen er historikk om hva som faktisk ble gjort, og
    // et valg tatt i etterkant skal ikke viske ut det noen gjorde i går.
    if (fra?.[s]) neste[s] = fra[s]
    // Nye oppføringer lages bare for trinnene arrangementet har. Et trinn som
    // er slått av er arbeid som ikke skal skje, og å føre det ville gitt appen
    // en mening om noe som ikke finnes.
    else if (steg.includes(s) && signatur) neste[s] = { by: signatur, at: nå }
  }

  return Object.keys(neste).length > 0 ? neste : undefined
}
