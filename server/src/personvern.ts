import type { Måtenavn } from './innloggingsmater.ts'
import { tryggHtml } from './innlogging.ts'
import { UTKAST_LEVETID_DAGER } from './kartutkast.ts'

/**
 * Personvernerklæringen på `/personvern`, åpen for alle.
 *
 * Den er skrevet ut fra hvordan akkurat denne serveren er satt opp: hvem som
 * er ansvarlig (`PERSONVERN_ANSVARLIG`, `PERSONVERN_KONTAKT`), hvordan folk
 * logger inn, hvor lenge sporene tas vare på, og om Eventor og arrangørsystemet er
 * med. Det verten ikke har oppgitt, sier den rett ut. En ny måte å samle inn
 * eller dele opplysninger på, skal inn her samtidig.
 */
export interface Personvernoppsett {
  /** Navnet på tjenesten (`INSTANSNAVN`, ellers vertsnavnet). */
  instansnavn: string
  /** Klubben eller organisasjonen som er behandlingsansvarlig. */
  ansvarlig?: string
  /** Hvor man spør om innsyn og sletting: en e-postadresse eller en annen vei. */
  kontakt?: string
  måter: Måtenavn[]
  sporLevetidDager: number
  /** Henter serveren brikketider fra Eventor (`EVENTOR_API_KEY`)? */
  eventorApi: boolean
  arrangørsystem: boolean
  /**
   * Har verten en tjenestenøkkel (`TJENESTE_NOKKEL`)? Da kan en annen tjeneste
   * hos verten, som et kartarkiv, hente klokkeløpene og arrangementene en
   * person har tilgang til (`ruter/arkivkart.ts`).
   */
  tjenestenøkkel?: boolean
  /** Har verten slått på MCP for KI-assistenter (`MCP`)? Se `mcp/server.ts`. */
  mcp?: boolean
}

const avsnitt = (tekst: string) => `<p>${tekst}</p>`
const liste = (punkter: string[]) => `<ul>${punkter.map((p) => `<li>${p}</li>`).join('')}</ul>`

/** E-postadresser blir en lenke; alt annet står som det er. */
function kontaktHtml(kontakt: string): string {
  const trygt = tryggHtml(kontakt)
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(kontakt) ? `<a href="mailto:${trygt}">${trygt}</a>` : trygt
}

export function personvernside(o: Personvernoppsett): string {
  const her = tryggHtml(o.instansnavn)
  const ansvarlig = o.ansvarlig ? tryggHtml(o.ansvarlig) : null
  const kontakt = o.kontakt ? kontaktHtml(o.kontakt) : null
  const spørHvem = kontakt
    ? `Kontakt ${kontakt}.`
    : 'Verten har ikke oppgitt hvor du spør. Spør klubben som ga deg adressen.'

  const innlogging: string[] = []
  if (o.måter.includes('passord')) {
    innlogging.push(
      'Med det felles passordet har du ingen brukerkonto. Enheten husker at passordet er skrevet, i en informasjonskapsel som varer i 400 dager.',
    )
  }
  if (o.måter.includes('eventor')) {
    innlogging.push(
      'Logger du inn med Eventor, lagres navnet ditt, person-ID-en og klubben din fra Eventor, så klubben ser hvem som har gjort hva. Passordet ditt i Eventor sendes videre til Eventor for å sjekke det, og lagres ikke her.',
    )
  }
  if (o.måter.includes('lokal')) {
    innlogging.push(
      'Med en bruker på denne serveren lagres navnet ditt og brukernavnet. Passordet lagres bare som en saltet nøkkel (scrypt), og kan ikke leses tilbake.',
    )
  }
  if (o.måter.includes('eventor') || o.måter.includes('lokal')) {
    innlogging.push(
      'På brukeren din lagres også rollen din på tjenesten (bruker eller administrator) og om du har tilgang til kartarkivet. Administratorene ser lista over brukerne med navn, rolle og når hver sist logget inn, og hvilke arrangementer som ligger på serveren og hvem som har tilgang til dem — ikke løypene. Legger en administrator et privat kart i kartarkivet («Bare meg»), lagres hvilken bruker det hører til, så lenge kartet ligger der. Gir en administrator et kart i kartarkivet til enkelte brukere, lagres det hvem som har fått det og når, til kartet tas fra dem eller ut av arkivet; det ser bare administratorene som kan endre kartet. Ber en administrator om tilgang til et arrangement, lagres forespørselen med navnet og meldingen til eierne har svart. Et arrangement en administrator eller eieren sletter fra serveren, ligger i en papirkurv i 30 dager, med navnet på den som slettet det, før det slettes for godt med alt som hører til.',
    )
  }
  if (o.måter.includes('passkey')) {
    innlogging.push('Legger du til en passnøkkel, lagres bare den offentlige delen av den.')
  }
  if (o.måter.some((m) => m !== 'passord')) {
    innlogging.push('En innlogging varer i 180 dager på enheten, til du logger ut.')
  }

  const andre: string[] = [
    'Bakgrunnskartene: velger du et kart fra Kartverket, OpenStreetMap, Esri (flyfoto) eller MapAnt, henter nettleseren kartflisene rett derfra. Den som leverer flisene, ser da IP-adressen din og adressen til tjenesten (domenet, ikke hvilken side du er på). Det samme gjelder terrengmodellen fra Kartverket, som nettleseren henter for kartet når du velger høyderelieff i eksporten, åpner veivalgene, regner ut stigningen i en løype eller ser avspillingen av sporene i 3D: Kartverket får bare vite hvilket rektangel det gjelder, ikke løypa eller sporene.',
    'Garmin: klokkeappen sender og henter alt gjennom Garmin Connect på telefonen din.',
    'Kartverket, Miljødirektoratet og Forsvarsbygg: eiendommene i et kart i kartarkivet hentes av serveren fra Matrikkelen, med de statlig sikra friluftslivsområdene og Forsvarets skyte- og øvingsfelt. De får bare omrisset av kartet, ikke noe om deg. «Se eiendom» ved en eiendom åpner Kartverkets egen side.',
  ]
  if (o.måter.includes('eventor') || o.eventorApi) {
    andre.push(
      'Eventor (Norges Orienteringsforbund): ved innlogging, og når arrangøren henter brikketidene fra et løp der. Da kobles resultatene fra Eventor til sporene her, på navn, Eventor-ID eller tidene.',
    )
  }
  if (o.arrangørsystem) {
    andre.push(
      'Arrangørsystemet: klubbens arrangørsystem får løypene, statusen på postene og hvem som har tilgang til arrangementet.',
    )
  }

  if (o.tjenestenøkkel) {
    andre.push(
      'Andre tjenester hos verten, som et kartarkiv: med nøkkelen verten har gitt dem, kan de hente et klokkeløp med løypene, navnet og klubben til løperne, tidene ved postene og GPS-sporene, også fra et løp som ikke er offentlig. Med person-ID-en din i Eventor kan de også få lista over arrangementene du har tilgang til her, med kartet og løypene, så du kan bruke dem der. Er du fortsatt medlem i klubben, kan de også få lista over kartene du har tilgang til i kartarkivet her (navn, beskrivelse, målestokk og omriss, ikke kartfilene), og be om en engangsløype for deg på et av dem: da lagres person-ID-en din, hvilket kart det er, navnet du ga løypa og adressen du sendes tilbake til. Når du sender løypene, lagres de og bildene appen tegner av kartet med hver løype, her til tjenesten har hentet dem og slettet dem, og høyst et døgn. På enheten din ligger løypene til de er sendt eller forkastet; er døgnet gått, slettes de der neste gang appen åpnes. Det som er hentet, ligger der etter reglene til den tjenesten, og slettes ikke når det slettes her. Ber tjenesten om en engangsløype på et kart du har selv, kan den sende med kartfila, GPS-sporet ditt og tidene du stemplet ved postene; de lagres her på samme måte, og slettes med bestillingen, høyst etter et døgn. På enheten din ligger sporet og tidene med løypene til de er sendt eller forkastet.',
    )
  }

  if (o.mcp) {
    andre.push(
      'KI-assistenter: kobler du en assistent (som Claude) til brukeren din, lagres navnet assistenten oppga, om den kan skrive, når du koblet den til og når den sist ble brukt, og nøklene den får (bare som hasher). Assistenten ser bare det du selv har tilgang til, og det den henter — arrangementene, løypene, poststatusen og sjekklistene med navnene på dem som har ført dem eller har ansvaret, kommentarene og kartarkivet — sendes til den som leverer assistenten, etter reglene der. Den som eier et arrangement, kan også hente resultatene fra løpene med klokka der: navnet og klubben til løperne, plassene og tidene, men ikke GPS-sporene eller pulsen. Kommentarer den skriver, står i ditt navn. Koblingen varer til du kobler den fra under «Innlogging» i appen, bytter passord, eller den står ubrukt i 90 dager.',
    )
  }

  const innhold = `
    <h1>Personvern</h1>
    ${avsnitt(`Slik behandles opplysninger om deg på ${her}, en tjeneste for løypelegging, postutsetting og løp med klokka, laget med O-løyper.`)}

    <h2>Hvem som er ansvarlig</h2>
    ${avsnitt(
      ansvarlig
        ? `${ansvarlig} er behandlingsansvarlig for opplysningene på ${her}.${kontakt ? ` Spørsmål om personvern: ${kontakt}.` : ''}`
        : `Verten har ikke oppgitt hvem som er behandlingsansvarlig. Det er klubben eller organisasjonen som driver ${her}.${kontakt ? ` Spørsmål om personvern: ${kontakt}.` : ''}`,
    )}

    <h2>Hva som lagres</h2>
    <h3>Når du logger inn</h3>
    ${liste(innlogging)}
    <h3>I arrangementene</h3>
    ${liste([
      'Navnet ditt står ved det du fører: status på postene, kommentarer, oppgaver, versjoner av løypene og kartet, og den som sist lagret en rapport til karttegneren. Det er slik klubben ser hvem som gjorde hva.',
      `Retter du i kartet i et delt arrangement, er utkastet felles: de som kan rette i kartet, ser det du tegner etter noen sekunder, med navnet ditt ved det du sist endret. Det ligger på serveren til arrangementet slettes, eller i ${UTKAST_LEVETID_DAGER} dager etter at du tegnet det når klubben har gått over til en ny kartversjon.`,
      'Det ligger så lenge arrangementet ligger. Kart- og løypefilene ryddes bort når arrangementet er et år gammelt; historikken står.',
      'Skal løperne ha hver sin gafling av en løype, kan arrangøren skrive eller lime inn en løperliste: navnet, startnummeret, laget og etappen, og gaflingen hver har fått. De som har tilgang til arrangementet, ser den, og navnet kan trykkes på kartet til løperen og stå i fila til tidtakersystemet. Den ligger til arrangøren tar bort løperen eller arrangementet slettes.',
      'Posisjonen din deles bare når du slår det på i appen, og bare med klubben i arrangementet. Sporet etter deg tas vare på i 12 timer.',
      'Mens et delt arrangement er åpent, ser de andre i det navnet ditt, hvor i appen du er, hvilken post du har valgt, og om du har endringer som ikke er lagret eller sendt. Retter du i kartet, ser de også hvilket objekt du har valgt, og kan finne delen av kartet du ser på. Det holdes bare i minnet på serveren, og er borte litt over et minutt etter at du gikk ut — eller etter 12 timer, hvis du gikk fra noe som ikke var lagret eller sendt.',
    ])}
    <h3>Grunneiere i kartarkivet</h3>
    ${liste([
      'Til et kart i kartarkivet kan en administrator skrive inn hvem som eier eiendommene kartet dekker: navnet, telefon eller e-post, og en merknad, ved gårds- og bruksnummeret. Det skrives inn for hånd, til å be om lov før et løp.',
      'Alle som ser kartet i arkivet, ser grunneierne. Det står til en administrator tar det bort, eller kartet tas ut av arkivet.',
      'Eiendommene (gårds- og bruksnummer, bruksnavn og grenser) hentes fra Matrikkelen hos Kartverket, som er åpne data. Eierne hentes ikke derfra.',
    ])}
    <h3>Løp med klokka</h3>
    ${liste([
      'Navnet, klubben og Eventor-ID-en du har skrevet i klokkeinnstillingene (alle er valgfrie), tidene ved postene og GPS-sporet fra løpet. Poster klokka ikke stemplet, finner serveren igjen i sporet. Har arrangøren gitt løperne hver sin gafling på forhånd, står navnet ditt i den lista til løpet slettes. Arrangøren kan rette eller slette resultatet ditt, og laste ned resultatlista med navnene, klubbene, Eventor-ID-ene og tidene som en fil. Et spor kan også lastes opp på resultatsida, av deg eller av noen i klubben for deg.',
      'Et løp er privat med mindre arrangøren gjør det offentlig: da ser bare de som er logget inn, resultatene og sporene. I et offentlig løp kan alle med koden se resultatene, og sporene fra tidspunktet arrangøren har satt. Fra da står løpet også i løpsarkivet for alle, og er det det siste løpet der, står navnet og tiden til de tre beste i hver klasse øverst på sida.',
      'Har GPX- eller FIT-fila pulsen din, ligger den på serveren i fila, og vises i avspillingen av sporet: for dem som har tilgang til arrangementet, og for deg selv når du er logget inn. Publikum får den ikke, heller ikke i et offentlig løp. Vil du ikke at pulsen skal være med, tar du den ut av fila før den lastes opp. Klokkeappen sender pulsen bare når du har svart ja til det på klokka: den spør første gang et løp skal sendes, og du kan ombestemme deg med «Puls i sporet» i løpemenyen. Da vises den for de samme. Legges pulsen fra en fil til et løp klokka alt har sendt, lagres bare pulsen fra løpet, ikke fila. Pulsen slettes med sporet, og du kan be om å få den slettet før.',
      'Velger du «Privat» på klokka når løypa velges, sendes verken tidene eller sporet hit.',
      'Et løp i treningsbiblioteket er bare for dem som er logget inn: de ser treningen på startsida, og resultatene og sporene i den, så lenge den ligger der eller til sluttdatoen arrangøren har satt.',
      `Sporene slettes etter ${o.sporLevetidDager} dager. Resultatlista blir liggende med løpet.`,
    ])}
    <h3>Ellers</h3>
    ${liste([
      'IP-adressen din brukes til å bremse gjetting av passord og koder, og holdes bare i minnet.',
      'Informasjonskapslene er bare de som trengs for innloggingen. Det er ingen analyse, sporing eller reklame.',
      'Appen lagrer arrangementene på enheten din, så den virker uten dekning.',
    ])}

    <h2>Hvem andre som får noe</h2>
    ${liste(andre)}

    <h2>Rettighetene dine</h2>
    ${avsnitt(
      `Du kan be om innsyn i det som er lagret om deg, få det rettet eller slettet, og protestere mot at det brukes. ${spørHvem} Administratoren kan finne resultatene og sporene dine på tvers av løpene, gi deg en kopi og slette dem.`,
    )}
    ${avsnitt(
      'Mener du at opplysningene om deg ikke behandles riktig, kan du klage til <a href="https://www.datatilsynet.no/">Datatilsynet</a>.',
    )}
    <p class="tilbake"><a href="/">Til ${her}</a></p>`

  return åpenSide(`Personvern – ${her}`, innhold)
}

/**
 * Rammen rundt en åpen side fra serveren (personvernerklæringen og
 * `/kildekode`): samme utseende, uten noe fra appen. `tittel` må være trygg
 * HTML.
 */
export function åpenSide(tittel: string, innhold: string): string {
  return `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#7a1fa2" />
<meta name="referrer" content="no-referrer" />
<link rel="icon" href="/favicon.png" sizes="48x48" />
<title>${tittel}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 1.5rem; background: #f4f4f6; color: #16161a;
    font: 16px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 42rem; margin: 0 auto; background: #fff; border: 1px solid #d5d5de;
    border-radius: 14px; padding: 1.5rem 1.75rem; }
  h1 { margin: 0 0 0.75rem; font-size: 1.5rem; color: #7a1fa2; }
  h2 { margin: 1.6rem 0 0.4rem; font-size: 1.15rem; }
  h3 { margin: 1rem 0 0.3rem; font-size: 1rem; color: #5c5c6b; }
  p, li { color: #2c2c35; }
  ul { padding-left: 1.2rem; margin: 0.3rem 0; }
  li + li { margin-top: 0.35rem; }
  a { color: #7a1fa2; }
  .tilbake { margin-top: 1.6rem; }
</style>
</head>
<body>
<main>${innhold}
</main>
</body>
</html>
`
}
