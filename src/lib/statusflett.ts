/**
 * Fletting av feltstatus, felt for felt.
 *
 * En `ControlStatus` bærer flere ting som ikke har noe med hverandre å gjøre:
 * hvor langt posten er kommet, hvem som har ansvar for hvert trinn, hakkene i
 * sjekklista, postkoden som er rettet i felt, ringen som er flyttet. Før ble
 * hele statusen valgt under ett, på tidspunktet for siste endring. Da kunne en
 * tildeling gjort hjemme kl. 10:05 slette en utsetting gjort uten dekning
 * kl. 10:00 — den som tildelte, hadde en kopi der posten ikke var satt ut, og
 * hele den kopien var «nyest».
 *
 * Her får hvert felt sitt eget tidspunkt, og to utgaver settes sammen felt for
 * felt: det nyeste av hvert vinner. Samme funksjon brukes på serveren (se
 * server/src/merge.ts) og på enheten (se `mergeRemoteStatuses` i lib/db.ts),
 * så de to aldri kan være uenige om utfallet.
 *
 * Modulen er ren og uten avhengigheter, og importeres av serveren.
 */
import type { ControlStatus } from './types.ts'

/**
 * Feltene som ikke flettes, fordi de enten er identiteten eller beskriver
 * statusen som helhet. `eventId` står på radene i enhetens base.
 */
const UTENFOR = new Set(['controlId', 'eventId', 'at', 'by', 'endret', 'stemplet'])

/**
 * Feltene som flyttes under ett når posten tas til et nytt trinn: trinnet,
 * hvem som tok den dit, og hvor telefonen sto. De hører sammen — et `utført`
 * fra den ene og en `state` fra den andre ville vært en status ingen har satt.
 */
const TRINN = new Set(['state', 'utført', 'gps'])
const TRINN_NØKKEL = 'state'

/**
 * Feltene som er oppslag der hver oppføring lever sitt eget liv: Kari huker av
 * batteriet mens Ståle tildeler prøveløpingen. Hver oppføring får egen nøkkel,
 * «tildelt.utsatt», «avkrysset.<oppgave-id>», «tagger.<navn>».
 */
const OPPSLAG = new Set(['tildelt', 'avkrysset', 'tagger'])

type Verdier = Record<string, unknown>

/**
 * Tidspunktet et felt sist ble endret.
 *
 * `endret` er spart: et felt som har en verdi og ikke står der, ble endret da
 * statusen sist ble det (`at`). Det holder lasten liten. Et felt uten verdi og
 * uten tidspunkt er aldri rørt — at Kari ikke har noen tildeling på posten,
 * betyr ikke at hun fjernet den Ståle satte.
 *
 * Tidspunktene gjelder bare når `stemplet` er lik `at`. En telefon som ikke har
 * oppdatert appen, kjenner ikke `endret`: den sender oppslaget videre urørt,
 * men med ny `at`. Da er tidspunktene foreldet, og hele statusen regnes som
 * satt på `at` — også det den mangler, slik den telefonen selv mener. Det
 * samme gjelder en status fra før feltene fantes.
 */
function stempel(s: ControlStatus, v: Verdier, nøkkel: string): string {
  const gyldig = s.stemplet !== undefined && s.stemplet === s.at
  if (!gyldig) return s.at ?? ''
  return s.endret?.[nøkkel] ?? (v[nøkkel] === undefined ? '' : (s.at ?? ''))
}

/** Verdiene i en status, nøklet slik de flettes. */
function verdier(s: ControlStatus): Verdier {
  const ut: Verdier = {}
  const trinn: Verdier = {}
  for (const [felt, verdi] of Object.entries(s)) {
    if (verdi === undefined || UTENFOR.has(felt)) continue
    if (TRINN.has(felt)) trinn[felt] = verdi
    else if (OPPSLAG.has(felt) && verdi && typeof verdi === 'object') {
      for (const [k, v] of Object.entries(verdi as Verdier)) {
        if (v !== undefined) ut[`${felt}.${k}`] = v
      }
    } else ut[felt] = verdi
  }
  ut[TRINN_NØKKEL] = trinn
  return ut
}

/** Nøklene en status sier noe om: de den har verdi for, og de den har slettet. */
function nøkler(s: ControlStatus, v: Verdier): string[] {
  return [...Object.keys(v), ...Object.keys(s.endret ?? {})]
}

/** Setter verdiene sammen til en status igjen. */
function bygg(
  controlId: string,
  v: Verdier,
  stempler: Map<string, string>,
  at: string | undefined,
  by: string | undefined,
): ControlStatus {
  const ut: Verdier = { controlId }
  for (const [nøkkel, verdi] of Object.entries(v)) {
    if (verdi === undefined) continue
    if (nøkkel === TRINN_NØKKEL) {
      Object.assign(ut, verdi)
      continue
    }
    const prikk = nøkkel.indexOf('.')
    const felt = prikk < 0 ? '' : nøkkel.slice(0, prikk)
    if (OPPSLAG.has(felt)) {
      const oppslag = (ut[felt] ??= {}) as Verdier
      oppslag[nøkkel.slice(prikk + 1)] = verdi
    } else ut[nøkkel] = verdi
  }
  if (at !== undefined) {
    ut.at = at
    ut.stemplet = at
    const endret: Record<string, string> = {}
    for (const [nøkkel, t] of stempler) {
      // Speilbildet av `stempel`: det som har en verdi og ble endret sist,
      // og det som aldri er satt og ikke finnes, trenger ikke stå her.
      if (v[nøkkel] === undefined ? t === '' : t === at) continue
      endret[nøkkel] = t
    }
    if (Object.keys(endret).length > 0) ut.endret = endret
  }
  if (by !== undefined) ut.by = by
  return ut as unknown as ControlStatus
}

/** JSON med nøklene sortert, så to like verdier alltid gir samme tekst. */
function tekst(verdi: unknown): string {
  return JSON.stringify(verdi, (_nøkkel, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Verdier).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : v,
  )
}

/** Om to statuser sier det samme, uavhengig av rekkefølgen på feltene. */
export function sammeStatus(a: ControlStatus, b: ControlStatus): boolean {
  return tekst(a) === tekst(b)
}

/** Ett millisekund etter, så en endring alltid er nyere enn det den bygger på. */
function rettEtter(t: string): string {
  const ms = Date.parse(t)
  return Number.isNaN(ms) ? '' : new Date(ms + 1).toISOString()
}

/**
 * Setter sammen to utgaver av statusen til samme post.
 *
 * For hvert felt vinner utgaven som endret det sist. Ved likt tidspunkt
 * beholdes det vi har — da er endringene enten identiske, eller det finnes
 * ingenting å skille dem på, og å bytte ville gjort utfallet avhengig av hvem
 * som kom sist. Et felt som er tatt bort, flettes som alle andre: en angret
 * utsetting eller en fjernet tildeling er også en endring.
 *
 * `at` og `by` følger den siste endringen samlet sett, som før.
 */
export function flettStatus(
  eksisterende: ControlStatus | undefined,
  ny: ControlStatus,
): ControlStatus {
  if (!eksisterende) return ny
  // Uten tidspunkt på noen av dem er det ingenting å flette på.
  if (eksisterende.at === undefined && ny.at === undefined) return ny

  const a = verdier(eksisterende)
  const b = verdier(ny)
  const ut: Verdier = {}
  const stempler = new Map<string, string>()
  let fraNy = 0
  let fraEksisterende = 0

  for (const nøkkel of new Set([...nøkler(eksisterende, a), ...nøkler(ny, b)])) {
    const ta = stempel(eksisterende, a, nøkkel)
    const tb = stempel(ny, b, nøkkel)
    const nyVinner = tb > ta
    if (nyVinner) fraNy++
    else fraEksisterende++
    ut[nøkkel] = nyVinner ? b[nøkkel] : a[nøkkel]
    stempler.set(nøkkel, nyVinner ? tb : ta)
  }

  const nyNyest = (ny.at ?? '') > (eksisterende.at ?? '')
  // Kom alt fra den ene, er det den som gjelder, akkurat som den er. Da blir
  // en status som sendes om igjen, eller som er eldre på alle punkter, heller
  // ikke regnet som en endring.
  if (fraNy === 0 && !nyNyest) return eksisterende
  if (fraEksisterende === 0 && nyNyest) return ny
  const nyest = nyNyest ? ny : eksisterende
  return bygg(eksisterende.controlId, ut, stempler, nyest.at, nyest.by)
}

/**
 * Merker en status som er endret på denne enheten med hva som faktisk ble
 * endret.
 *
 * Appen skriver hele statusen hver gang, også når bare ett felt er rørt. Her
 * sammenliknes den med det som sto, og bare feltene som er annerledes får det
 * nye tidspunktet; resten beholder sitt. Det er dette som lar `flettStatus` se
 * forskjell på «Ståle tildelte kontrollen» og «Ståle satte posten tilbake til
 * planlagt».
 *
 * Et endret felt får et tidspunkt som er senere enn det feltet hadde, selv om
 * klokka på enheten skulle stå bak: den som retter noe hen har sett, skal
 * vinne over det hen så.
 */
export function stempleEndring(
  før: ControlStatus | undefined,
  etter: ControlStatus,
): ControlStatus {
  const at = etter.at
  // Uten tidspunkt finnes det ikke noe å stemple med.
  if (at === undefined) return etter

  // En post uten status er planlagt, og har aldri vært noe annet.
  const grunnlag: ControlStatus = før ?? {
    controlId: etter.controlId,
    state: 'planlagt',
    at: '',
    stemplet: '',
  }
  const a = verdier(grunnlag)
  const b = verdier(etter)
  const stempler = new Map<string, string>()

  for (const nøkkel of new Set([...nøkler(grunnlag, a), ...Object.keys(b)])) {
    const sto = stempel(grunnlag, a, nøkkel)
    if (tekst(a[nøkkel]) === tekst(b[nøkkel])) {
      stempler.set(nøkkel, sto)
      continue
    }
    const etterDetSomSto = rettEtter(sto)
    stempler.set(nøkkel, at > etterDetSomSto ? at : etterDetSomSto)
  }

  return bygg(etter.controlId, b, stempler, at, etter.by)
}
