/**
 * Kommentarer tegnet rett i kartet.
 *
 * Løypelegging er en samtale: «her er det for tett, flytt posten hit», «denne
 * stien er ikke i terrenget lenger». Samtalen hører hjemme på stedet den
 * gjelder, ikke i en e-post ved siden av kartet.
 *
 * Geometrien ligger i kartmillimeter, samme system som postene. Det gjør at en
 * kommentar overlever en ny versjon av løypefila — den henger i terrenget, ikke
 * i fila. En lapp blir stående der den ble satt, også om posten den handler om
 * flyttes; det er nettopp forskjellen man vil se.
 */

export interface Point {
  x: number
  y: number
}

/**
 * En lapp står på ett punkt. En pil går fra et sted til et annet, og er formen
 * man trenger for å forklare en endring: «flytt fra her til hit».
 */
export type AnnotationGeometry =
  | { kind: 'lapp'; at: Point }
  | { kind: 'pil'; from: Point; to: Point }
  | StrekkGeometri

/**
 * Et strekk følger en linje gjennom terrenget: en sti som ikke finnes, en
 * kant som går et annet sted enn på kartet. Det blir til når noen går langs
 * med klokka og markerer start og slutt (se `klokkemerke.ts`), og har minst
 * to punkter.
 */
export interface StrekkGeometri {
  kind: 'strekk'
  punkter: Point[]
}

/**
 * Navnet på et punkt i geometrien, brukt når ett enkelt punkt skal flyttes.
 *
 * Navnene er de samme som feltene heter i geometrien, slik at et håndtak i
 * kartet kan peke rett på det punktet det drar i.
 */
export type GeometriDel = 'at' | 'from' | 'to'

export interface Reply {
  text: string
  by?: string
  at: string
}

/**
 * Et bilde eller lydklipp lagt ved en kommentar: hvordan stien ser ut nå, en
 * forklaring det går fortere å si enn å skrive med kalde fingre.
 *
 * Kommentaren bærer bare beskrivelsen; selve fila ligger på serveren (og på
 * telefonen som tok den, til den er sendt), se `lib/vedlegg.ts`. Et vedlegg
 * slettes med en gravstein, som kommentarene, så slettingen sprer seg.
 */
export interface Vedlegg {
  /** Tilfeldig og unik; det er også navnet fila har på serveren. */
  id: string
  art: 'bilde' | 'lyd'
  /** Medietypen, f.eks. `image/jpeg` eller `audio/mp4`. */
  type: string
  by?: string
  at: string
  /** Lengden på et lydklipp, i sekunder. */
  sekunder?: number
  deletedAt?: string
}

export type AnnotationStatus = 'åpen' | 'løst'

/**
 * Hva slags lapp dette er, og dermed hva den krever av andre.
 *
 * En **kommentar** er noe som må løses: «denne stubben er råtnet bort», «her
 * kommer man ikke opp». Den står åpen til noen har gjort noe med den, og den
 * telles i merket på fanen — den er en oppgave.
 *
 * Et **notat** er en huskelapp: «hengt litt lavt», «snitsla går på venstre
 * side». Den som leser det har nytte av det, men ingen skylder noe tilbake, og
 * derfor har et notat verken åpen/løst eller plass i opptellingen. Skillet er
 * hele poenget: uten det drukner de tre tingene som må ordnes i tjue lapper som
 * bare er greie å vite.
 */
export type AnnotationType = 'kommentar' | 'notat'

export interface Annotation {
  id: string
  eventId: string
  geometry: AnnotationGeometry
  text: string
  /**
   * Kommentar eller notat. Mangler på lapper skrevet før skillet fantes, og
   * leses da som kommentar — se `typeAv`.
   */
  type?: AnnotationType
  /**
   * Satt til `kart` når lappen gjelder bakgrunnskartet: en sti som ikke
   * finnes, en stein som mangler. Slike lapper følger med i rapporten til
   * karttegneren, se `lib/kartendringsrapport.ts`. Går på tvers av kommentar
   * og notat — en kartfeil kan være noe laget må ta hensyn til nå, eller bare
   * noe karttegneren bør få vite.
   */
  kategori?: 'kart'
  /** Posten kommentaren gjelder, satt når den ble skrevet med en post valgt. */
  controlId?: string
  /** Løyperevisjonen kommentaren ble skrevet på, så den kan leses i kontekst. */
  revisionId?: string
  /**
   * Kartversjonen som var i bruk da lappen ble skrevet. En kartfeil skal vises
   * på kartet den ble sett på, ikke på et som kanskje alt er rettet. Mangler
   * på lapper skrevet før feltet fantes, se `kartversjonFor`.
   */
  kartRevisionId?: string
  by?: string
  /**
   * Når kommentaren sist ble endret — teksten, statusen, geometrien, et svar.
   *
   * Dette er klokka synkroniseringen går etter: den nyeste utgaven vinner, se
   * `server/src/merge.ts`. En endring som ikke flytter den, er derfor en
   * endring ingen andre får se. Alt som endrer en lagret kommentar skal gå
   * gjennom `medEndring`.
   */
  at: string
  /**
   * Når kommentaren ble skrevet. Det er tidspunktet som vises ved navnet.
   *
   * Mangler på kommentarer som aldri er endret, og da er det `at` — se
   * `skrevetNår`.
   */
  skrevet?: string
  status: AnnotationStatus
  replies: Reply[]
  /** Bilder og lydklipp. Mangler på kommentarer uten. */
  vedlegg?: Vedlegg[]
  /**
   * Satt når kommentaren er slettet, framfor at raden fjernes.
   *
   * En hard sletting ville ikke overlevd synkronisering: den andre enheten vet
   * ingenting om at raden er borte, og ville sendt den tilbake ved neste pull.
   * Gravsteinen er det som gjør at en sletting faktisk sprer seg.
   */
  deletedAt?: string
}

/** Når kommentaren ble skrevet, uansett hvor mange ganger den er endret siden. */
export function skrevetNår(annotation: Annotation): string {
  return annotation.skrevet ?? annotation.at
}

/**
 * Kommentaren med en endring lagt på, stemplet slik at endringen når laget.
 *
 * `at` flyttes til nå, og tidspunktet den ble skrevet tas vare på i `skrevet`.
 * Uten det første ville serveren og de andre enhetene sett en utgave som ikke
 * er nyere enn den de har, og beholdt sin egen: en kommentar merket som løst
 * ville stått åpen hos alle andre, og et svar aldri kommet fram.
 */
export function medEndring(
  annotation: Annotation,
  endring: Partial<Annotation>,
  nå: string,
): Annotation {
  return {
    ...annotation,
    ...endring,
    skrevet: skrevetNår(annotation),
    // Aldri bakover: klokka på en telefon kan stå feil, og en endring skal
    // uansett være nyere enn det den endrer.
    at: nå > annotation.at ? nå : annotation.at,
  }
}

/**
 * Slår sammen to lister med svar.
 *
 * Samme svar kan komme inn flere ganger — køen sendes på nytt når nettet faller
 * ut midt i, og det er bedre å sende dobbelt enn å miste noe. Tidspunkt,
 * avsender og tekst til sammen er nok til å kjenne igjen et svar som er sett før;
 * to identiske svar i samme millisekund fra samme person er i praksis det samme
 * svaret.
 *
 * Ligger her framfor i serveren fordi begge sider trenger den: serveren når to
 * enheter har svart hver for seg, og enheten når den tar imot resultatet, se
 * `mergeRemoteAnnotations` i lib/db.ts.
 */
export function flettSvar(a: Reply[] = [], b: Reply[] = []): Reply[] {
  const sett = new Map<string, Reply>()
  for (const svar of [...a, ...b]) {
    sett.set(`${svar.at}|${svar.by ?? ''}|${svar.text}`, svar)
  }
  return [...sett.values()].sort((x, y) => x.at.localeCompare(y.at))
}

/**
 * Slår sammen to lister med vedlegg, som `flettSvar`.
 *
 * To som la ved hvert sitt bilde uten dekning skal begge komme fram, og en
 * sletting står seg: et vedlegg som er slettet på én av sidene, er slettet.
 */
export function flettVedlegg(a: Vedlegg[] = [], b: Vedlegg[] = []): Vedlegg[] {
  const sett = new Map<string, Vedlegg>()
  for (const v of [...a, ...b]) {
    const før = sett.get(v.id)
    const slettet = før?.deletedAt ?? v.deletedAt
    sett.set(v.id, slettet ? { ...(før ?? v), deletedAt: slettet } : (før ?? v))
  }
  return [...sett.values()].sort((x, y) => x.at.localeCompare(y.at))
}

/** Om to vedleggslister er like, så en fletting som ikke endret noe kan hoppes over. */
export function sammeVedlegg(a: Vedlegg[] = [], b: Vedlegg[] = []): boolean {
  if (a.length !== b.length) return false
  return a.every((v, i) => v.id === b[i].id && v.deletedAt === b[i].deletedAt)
}

/**
 * Punktet markøren skal stå på.
 *
 * For en pil er det spissen: det er dit blikket trekkes, og der kommentaren
 * hører hjemme — pila peker på det den handler om.
 */
export function anchorOf(annotation: Annotation): Point {
  const g = annotation.geometry
  if (g.kind === 'lapp') return g.at
  if (g.kind === 'pil') return g.to
  return strekkMidt(g)
}

/**
 * Punktet halvveis langs strekket. Der står lappen: midt på det den handler
 * om, ikke i den ene enden.
 */
export function strekkMidt(g: StrekkGeometri): Point {
  const p = g.punkter
  const total = linjeLengde(p)
  let igjen = total / 2
  for (let i = 1; i < p.length; i++) {
    const del = Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)
    if (del >= igjen && del > 0) {
      const t = igjen / del
      return { x: p[i - 1].x + (p[i].x - p[i - 1].x) * t, y: p[i - 1].y + (p[i].y - p[i - 1].y) * t }
    }
    igjen -= del
  }
  return p[p.length - 1]
}

/** Lengden langs punktene, i samme enhet som de. */
function linjeLengde(p: Point[]): number {
  let sum = 0
  for (let i = 1; i < p.length; i++) sum += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)
  return sum
}

/** Linja som tegnes i kartet: pilskaftet eller strekket, ellers ingen. */
export function linjeAv(geometry: AnnotationGeometry): Point[] | null {
  if (geometry.kind === 'pil') return [geometry.from, geometry.to]
  if (geometry.kind === 'strekk') return geometry.punkter
  return null
}

/**
 * Punktene i en geometri, hvert med navnet sitt.
 *
 * Rekkefølgen er den pila leses i — først der den starter, så der den peker —
 * slik at håndtakene i kartet kommer i samme rekkefølge som teksten «fra … til».
 */
export function geometriPunkter(
  geometry: AnnotationGeometry,
): { del: GeometriDel; punkt: Point }[] {
  if (geometry.kind === 'lapp') return [{ del: 'at', punkt: geometry.at }]
  // Et strekk har for mange punkter til et håndtak på hvert; endene er det
  // som oftest må rettes, der klokka startet eller sluttet litt feil.
  if (geometry.kind === 'strekk') {
    return [
      { del: 'from', punkt: geometry.punkter[0] },
      { del: 'to', punkt: geometry.punkter[geometry.punkter.length - 1] },
    ]
  }
  return [
    { del: 'from', punkt: geometry.from },
    { del: 'to', punkt: geometry.to },
  ]
}

/**
 * Samme geometri med ett punkt flyttet.
 *
 * Hører ikke delen hjemme i geometrien — «from» på en lapp — blir geometrien
 * stående urørt. Det er tryggere enn å gjette hva som var ment: en kommentar
 * skal ikke bytte form fordi et håndtak hang igjen fra forrige valg.
 */
export function medFlyttetPunkt(
  geometry: AnnotationGeometry,
  del: GeometriDel,
  punkt: Point,
): AnnotationGeometry {
  if (geometry.kind === 'lapp') {
    return del === 'at' ? { kind: 'lapp', at: punkt } : geometry
  }
  if (geometry.kind === 'strekk') {
    const punkter = [...geometry.punkter]
    if (del === 'from') punkter[0] = punkt
    else if (del === 'to') punkter[punkter.length - 1] = punkt
    else return geometry
    return { kind: 'strekk', punkter }
  }
  if (del === 'from') return { ...geometry, from: punkt }
  if (del === 'to') return { ...geometry, to: punkt }
  return geometry
}

/**
 * Retningen pilspissen skal peke, i grader med null rett nord og positivt med
 * klokka — samme regning som en CSS-rotasjon av et symbol som peker opp.
 *
 * Regnes i kartmillimeter framfor i skjermpiksler. Kartet tegnes i et
 * syntetisk lengde-/breddegradrom (se geo.ts), og der er nord og øst strukket
 * ulikt — men bare med forholdet mellom 111320 og 110574 meter per grad, altså
 * under en prosent. På en pilspiss er det en brøkdel av en grad, og prisen for
 * å slippe å regne om mot kartets tilstand ved hver tegning.
 */
export function arrowAngleDeg(from: Point, to: Point): number {
  return (Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI
}

/** Lengden på en pil eller et strekk i meter, til visning i panelet. */
export function arrowLengthM(
  geometry: AnnotationGeometry,
  mapScale: number,
): number | null {
  const linje = linjeAv(geometry)
  if (!linje) return null
  return (linjeLengde(linje) * mapScale) / 1000
}

/**
 * Arten lappen har.
 *
 * Alt som ble skrevet før notatene fantes, var noe noen ville ha svar på, og
 * leses derfor som kommentar. Å lese dem som notat ville tatt dem ut av
 * opptellingen — og et spørsmål ingen lenger ser at står ubesvart, er verre
 * enn en huskelapp som ligger i feil bunke.
 */
export function typeAv(annotation: Annotation): AnnotationType {
  return annotation.type ?? 'kommentar'
}

/** Om lappen gjelder bakgrunnskartet, og skal med til karttegneren. */
export function gjelderKartet(annotation: Annotation): boolean {
  return annotation.kategori === 'kart'
}

/**
 * Lappen med statusen byttet: åpen blir løst, løst blir åpen igjen. Et notat
 * er ingen oppgave og har ingen status å bytte, så det kommer uendret tilbake.
 * Lagres gjennom `medEndring`, som alle andre endringer.
 */
export function medByttetStatus(annotation: Annotation): Annotation {
  if (erNotat(annotation)) return annotation
  return { ...annotation, status: annotation.status === 'åpen' ? 'løst' : 'åpen' }
}

export function erNotat(annotation: Annotation): boolean {
  return typeAv(annotation) === 'notat'
}

/** Kommentarer som venter på at noen gjør noe. Notat teller ikke med. */
export function erÅpen(annotation: Annotation): boolean {
  return !erNotat(annotation) && annotation.status === 'åpen'
}

/** Hvor mange kommentarer som ennå ikke er merket som løst. */
export function openCount(annotations: Annotation[]): number {
  return annotations.filter(erÅpen).length
}

/**
 * Lappene som hører til én post, nyeste aktivitet først.
 *
 * Bare det som er knyttet til posten. En kommentar satt i terrenget ved siden
 * av hører til stedet, ikke til posten, og skal ikke dukke opp i postpanelet
 * bare fordi den ligger i nærheten.
 */
export function forPost(
  annotations: Annotation[],
  controlId: string,
): Annotation[] {
  return sortAnnotations(annotations.filter((a) => a.controlId === controlId))
}

/** De som ikke er slettet — det appen skal vise. */
export function live(annotations: Annotation[]): Annotation[] {
  return annotations.filter((a) => !a.deletedAt)
}

/**
 * Nyeste først, men uløste alltid før løste.
 *
 * Det som er avklart skal ikke skyve det som fortsatt henger ned i lista, uansett
 * hvor nylig noen svarte på det.
 */
export function sortAnnotations(annotations: Annotation[]): Annotation[] {
  return [...annotations].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'åpen' ? -1 : 1
    return lastActivity(b).localeCompare(lastActivity(a))
  })
}

/** Tidspunktet det sist skjedde noe med kommentaren, svar medregnet. */
export function lastActivity(annotation: Annotation): string {
  return annotation.replies.reduce(
    (siste, svar) => (svar.at > siste ? svar.at : siste),
    annotation.at,
  )
}

/** Kort forhåndsvisning til lister, der hele teksten ikke får plass. */
export function preview(text: string, lengde = 60): string {
  const enLinje = text.replace(/\s+/g, ' ').trim()
  return enLinje.length > lengde ? `${enLinje.slice(0, lengde - 1)}…` : enLinje
}
