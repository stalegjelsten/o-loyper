/**
 * Nøkkelen et arrangement deles med, og lenka den ligger i.
 *
 * Nøkkelen er hele adgangskontrollen: den som har den, kan se kartet, løypene og
 * statusen, og endre status. Det er samme valg som før — innlogging i skogen,
 * med hansker og flekkvis dekning, koster mer enn det smaker for et lag som
 * allerede kjenner hverandre — men konsekvensen er strengere nå som kartet og
 * løypene følger med: løypene før et løp er hemmelige, og en nøkkel som kan
 * gjettes er en løype som kan leses av dem som skal løpe den.
 *
 * Derfor er nøkkelen lang. Tjue tegn fra et alfabet på 31 gir vel 99 bit, som
 * ikke lar seg gjette selv av noen som prøver hele døgnet i årevis. Den gamle
 * åttetegnskoden på rundt 40 bit blir fortsatt godtatt, så delinger som er i
 * gang ikke ryker, men nye deler ut den lange.
 */

/**
 * Tegn som ikke lett forveksles når nøkkelen leses opp eller skrives av.
 *
 * I og L er ute fordi de likner 1, O fordi den likner 0, og 0 og 1 er ute av
 * samme grunn. Store bokstaver alene gjør at nøkkelen tåler å bli skrevet inn
 * med mobiltastaturets automatiske store forbokstav.
 */
const ALFABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/** Antall tegn i en ny nøkkel. Tjue tegn à 31 muligheter er drøyt 99 bit. */
const LENGDE = 20

/** Tegn mellom hver bindestrek når nøkkelen vises. */
const GRUPPE = 5

/**
 * Lager en ny delingsnøkkel: `K7QM2-ZBXR9-TFLP3-AWC4D`.
 *
 * Tilfeldigheten kommer fra `crypto.getRandomValues`, og tegnene trekkes med
 * avvisning framfor med rest. En rest ville gitt de første tegnene i alfabetet
 * litt større sjanse enn de siste — 256 deler ikke på 31 — og selv om skjevheten
 * er liten, er den unødvendig: å trekke et nytt tilfeldig tall når det første
 * ikke passer, koster ingenting og gir en jevn fordeling.
 */
export function lagDelingsnøkkel(): string {
  const tegn: string[] = []
  // Grensa er største multiplum av alfabetlengden under 256. Bytes over denne
  // kastes, slik at det som slipper gjennom fordeler seg jevnt.
  const grense = 256 - (256 % ALFABET.length)

  while (tegn.length < LENGDE) {
    const bøtte = crypto.getRandomValues(new Uint8Array(LENGDE))
    for (const n of bøtte) {
      if (n >= grense) continue
      tegn.push(ALFABET[n % ALFABET.length])
      if (tegn.length === LENGDE) break
    }
  }
  return grupper(tegn.join(''))
}

/**
 * Rydder opp i en nøkkel noen har limt inn eller skrevet av.
 *
 * Bindestreker, mellomrom og små bokstaver forsvinner, og nøkkelen settes opp
 * igjen i grupper. Det gjør at en nøkkel kopiert fra en e-post med linjeskift
 * midt i, eller tastet inn uten bindestreker, treffer det samme arrangementet.
 */
export function normaliserNøkkel(innskrevet: string): string {
  const rent = innskrevet.toUpperCase().replace(/[^A-Z0-9]/g, '')
  // Den gamle formen hadde åtte tegn i to grupper, og skal beholde den formen.
  if (rent.length === 8) return `${rent.slice(0, 4)}-${rent.slice(4)}`
  return grupper(rent)
}

/** Setter bindestrek for hver femte tegn, så nøkkelen kan leses høyt. */
function grupper(rent: string): string {
  const deler: string[] = []
  for (let i = 0; i < rent.length; i += GRUPPE) {
    deler.push(rent.slice(i, i + GRUPPE))
  }
  return deler.join('-')
}

/** Den gamle åttetegnskoden, som fortsatt skal virke. */
const GAMMEL_FORM = new RegExp(`^[${ALFABET}]{4}-[${ALFABET}]{4}$`)

/** Nøkkelen slik den lages i dag. */
const NY_FORM = new RegExp(`^([${ALFABET}]{${GRUPPE}}-){3}[${ALFABET}]{${GRUPPE}}$`)

/**
 * Sier om en nøkkel har en form vi kjenner igjen.
 *
 * Sjekken finnes for å kunne svare «dette er ikke en nøkkel» uten å spørre
 * serveren — og på serversiden for å slippe å slå opp søppel i basen.
 */
export function erGyldigNøkkel(nøkkel: string): boolean {
  return GAMMEL_FORM.test(nøkkel) || NY_FORM.test(nøkkel)
}

/** Stien delelenka bruker, etter fragmentskillet. */
const LENKESTI = '/del/'

/**
 * Lenka som gir umiddelbar tilgang til arrangementet.
 *
 * Nøkkelen ligger i fragmentet, ikke i stien. Det er ikke en smakssak:
 * fragmentet sendes aldri til noen tjener. En nøkkel i stien ville stått i
 * tilgangsloggen til hver mellomtjener lenka passerte, og blitt sendt videre i
 * `Referer` til alt appen senere hentet — mens fragmentet blir igjen i
 * nettleseren.
 */
export function delelenke(nøkkel: string, origin: string): string {
  return `${origin.replace(/\/+$/, '')}/#${LENKESTI}${normaliserNøkkel(nøkkel)}`
}

/**
 * Plukker nøkkelen ut av en delelenke, eller av bare fragmentet.
 *
 * Tar imot både `https://…/#/del/NØKKEL` og `#/del/NØKKEL`, siden det første er
 * det brukeren limer inn og det andre er det `location.hash` gir oss.
 */
export function nøkkelFraLenke(lenke: string): string | null {
  const skille = lenke.indexOf('#')
  const fragment = skille >= 0 ? lenke.slice(skille + 1) : lenke
  if (!fragment.startsWith(LENKESTI)) return null

  let dekodet: string
  try {
    dekodet = decodeURIComponent(fragment.slice(LENKESTI.length))
  } catch {
    // En lenke som er kuttet midt i en prosentkoding («…/del/ABC%») er ikke en
    // nøkkel. Den skal gi samme svar som enhver annen ugyldig lenke, ikke
    // velte appen i det den åpnes.
    return null
  }
  const nøkkel = normaliserNøkkel(dekodet)
  return erGyldigNøkkel(nøkkel) ? nøkkel : null
}

/**
 * Nøkkelen fra det brukeren limte inn, enten det var en hel lenke eller bare
 * nøkkelen. Folk limer inn det de har, og en app som bare tar imot det ene av
 * de to sender dem tilbake for å redigere teksten selv.
 */
export function nøkkelFraInnliming(tekst: string): string | null {
  const fraLenke = nøkkelFraLenke(tekst.trim())
  if (fraLenke) return fraLenke

  const nøkkel = normaliserNøkkel(tekst)
  return erGyldigNøkkel(nøkkel) ? nøkkel : null
}
