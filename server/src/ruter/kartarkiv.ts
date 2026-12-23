import { erAdmin } from '../../../src/lib/tilgang.ts'
import { createReadStream } from 'node:fs'
import { lesKartinfo, type Kartinfo } from '../../../src/lib/kartinfo.ts'
import { HttpFeil, lesJson, MAKS_KROPP, send } from '../http.ts'
import { anbefaltFor } from '../../../src/lib/klubbfarger.ts'
import {
  kanSeKart,
  kanStyreKart,
  kanVæreUtsnittAv,
  lesKartsynlighet,
  MAKS_MERKNADER,
  lesArkivnorm,
  lesMålestokk,
  lesOmriss,
  MAKS_NORMANNET,
  medEtternavn,
  omrissTvil,
  ryddFilnavn,
  type Kartarkivliste,
  type Arkivkart,
  type Kartseer,
  type Mottakertreff,
} from '../../../src/lib/kartarkiv.ts'
import type { Rutekontekst } from '../api.ts'
import { lesGrunneiere } from '../../../src/lib/grunneiere.ts'
import { MAKS_KROPP_KARTINFO, harMerke, vedlegg } from './felles.ts'

/** Kartarkivet, se `kartarkiv.ts`. */
/**
 * Om kartet vises for den som spør (`kanSeKart`). Et kart uten omriss er bare
 * for administratorene, og et privat bare for den det er privat for.
 */
export const serKart = (kart: Arkivkart, seer: Kartseer) => kanSeKart(kart, seer)

/** Flere treff enn dette er et søk som må snevres inn. */
const MAKS_MOTTAKERTREFF = 20

export function kartarkivruter(k: Rutekontekst) {
  const {
    spørrer,
    erAdministrator,
    harKartarkiv,
    kartseer,
    harKartfiler,
    klubbfarger,
    kartarkiv,
    store,
    lukket,
    engangsløyper,
    adgang,
    oppsett,
  } = k

  // --- Kartarkivet ----------------------------------------------------------
  //
  // Bakgrunnskart verten har lagt ut, se `src/lib/kartarkiv.ts`. En
  // administrator styrer arkivet (rollen, som brukerne) og ser alle kartene.
  // Andre ser bare dem som er satt til `alle` og er georeferert — og bare når
  // en administrator har gitt dem kartarkivet (`harKartarkiv`): å være
  // innlogget er ikke nok. Et privat kart (`privat`) finnes bare for den ene
  // administratoren det er privat for: for de andre finnes det ikke, heller
  // ikke til å endre eller slette — bortsett fra i superadmin-modus, der en
  // superadministrator ser dem og kan rydde bort det som er blitt liggende.
  // Et kart kan også gis til enkelte brukere (`deltMed`): de ser og bruker
  // det uten å ha kartarkivet, men styrer det ikke (`kanStyreKart`).
  // Gjester slipper ikke til: rutene står ikke i `GJEST_UTENFOR`.

  const kartadministrator = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || !erAdmin(hvem.bruker)) {
      throw new HttpFeil(403, 'Bare en administrator kan styre kartarkivet.', 'ikke-admin')
    }
    return hvem.bruker
  }

  const ukjentKart = () => new HttpFeil(404, 'Fant ikke kartet.', 'ukjent-kart')

  /** Kartet, når den som spør, ser det; et kart hen ikke ser, finnes ikke. */
  const finnSynlig = (req: import('node:http').IncomingMessage, id: string) => {
    const kart = kartarkiv.finn(id)
    return kart && serKart(kart, kartseer(req)) ? kart : null
  }

  /**
   * Kartet, når den som spør, kan endre det. Et kart hen ikke ser, finnes
   * ikke; et privat kart hen bare har fått, kan hen ikke endre.
   */
  const krevStyrbart = (req: import('node:http').IncomingMessage, id: string) => {
    const kart = finnSynlig(req, id)
    if (!kart) throw ukjentKart()
    if (!kanStyreKart(kart, kartseer(req))) {
      throw new HttpFeil(403, 'Kartet er privat for en annen, og bare hen kan endre det.', 'ikke-ditt-kart')
    }
    return kart
  }

  const kartliste = (req: import('node:http').IncomingMessage): Kartarkivliste => {
    const seer = kartseer(req)
    const farger = klubbfarger.liste()
    return {
      kart: kartarkiv
        .liste()
        .filter((k) => serKart(k, seer))
        .map(({ deltMed = [], ...k }) => {
          const styrer = kanStyreKart(k, seer)
          return {
            ...k,
            fargeoppsett: anbefaltFor(farger, k.id),
            // Den som har fått et privat kart, og superadmin-modus, ser hvem det er fra.
            ...(k.privatFor && k.privatFor !== seer.brukerId
              ? { privatForNavn: adgang.brukere.finnBruker(k.privatFor)?.navn ?? 'en som er borte' }
              : {}),
            // Hvem andre som har fått kartet, er bare for den som styrer det.
            ...(styrer
              ? {
                  mottakere: deltMed.flatMap((brukerId) => {
                    const bruker = adgang.brukere.finnBruker(brukerId)
                    return bruker ? [{ brukerId, navn: bruker.navn }] : []
                  }),
                }
              : {}),
            ...(seer.brukerId !== null && deltMed.includes(seer.brukerId)
              ? { deltMedMeg: true as const }
              : {}),
            ...(seer.administrator && !styrer ? { bareSe: true as const } : {}),
          }
        }),
      kanStyre: seer.administrator,
    }
  }

  /**
   * Omrisset appen har regnet av georefereringen i fila. Et kart som skal
   * vises for andre, må være georeferert, så et omriss som er sendt, men ikke
   * kan stemme, avvises. Et kart uten georeferering legges inn uten omriss
   * (`valgfrittOmriss`), og georefereres siden i kartarkivet.
   */
  const krevOmriss = (verdi: unknown) => {
    let tolket = verdi
    if (typeof verdi === 'string') {
      try {
        tolket = JSON.parse(verdi)
      } catch {
        tolket = null
      }
    }
    const omriss = lesOmriss(tolket)
    if (!omriss) {
      throw new HttpFeil(
        400,
        'Kartet må være georeferert før det kan legges i kartarkivet.',
        'ikke-georeferert',
      )
    }
    const tvil = omrissTvil(omriss)
    if (tvil) throw new HttpFeil(400, tvil, 'ikke-georeferert')
    return omriss
  }

  /** Som `krevOmriss`, men uten omriss (tomt eller utelatt) er det `null`. */
  const valgfrittOmriss = (verdi: unknown) =>
    verdi === null || verdi === undefined || verdi === '' ? null : krevOmriss(verdi)

  /** Strømmer en kartfil til disk, og avviser den om den er tom eller for stor. */
  const skrivKartfil = async (id: string, req: import('node:http').IncomingMessage) => {
    const oppgitt = Number(req.headers['content-length'])
    if (Number.isFinite(oppgitt) && oppgitt > MAKS_KROPP) {
      throw new HttpFeil(413, 'Fila er for stor.')
    }
    const skrevet = await store.skrivKartarkivfil(id, req, MAKS_KROPP)
    if (skrevet === 'for-stor') throw new HttpFeil(413, 'Fila er for stor.')
    if (skrevet === 0) throw new HttpFeil(400, 'Tom fil.')
    return skrevet
  }

  lukket('GET', '/api/kartarkiv', ({ req, res }) => {
    send(res, 200, kartliste(req))
  })

  // Eiendommene innenfor et omriss, fra Matrikkelen hos Kartverket (se
  // `eiendommer.ts`), til grunneierne på et kart. For den som styrer
  // arkivet eller ser kart i det; serveren spør, så appen slipper CORS.
  const { eiendommer } = k
  lukket('POST', '/api/kartarkiv/eiendommer', async ({ req, res }) => {
    if (!erAdministrator(req) && !harKartarkiv(req)) {
      throw new HttpFeil(403, 'Du har ikke tilgang til kartarkivet.', 'ikke-kartarkiv')
    }
    const kropp = (await lesJson<Record<string, unknown>>(req, MAKS_KROPP_KARTINFO)) ?? {}
    const omriss = krevOmriss(kropp.omriss)
    try {
      send(res, 200, await eiendommer.hent(omriss))
    } catch (feil) {
      console.error('[api] kunne ikke hente eiendommer fra Kartverket', feil)
      throw new HttpFeil(
        502,
        'Fikk ikke hentet eiendommene fra Kartverket. Prøv igjen om litt.',
        'kartverket',
      )
    }
  })

  /**
   * Legger et kart i arkivet. Kroppen er fila selv, strømmet rett til disk som
   * kartfilene i et arrangement; resten står i adressen:
   * `?navn=&filnavn=&beskrivelse=&synlig=&omriss=&kartinfo=&utsnittAv=&annenEier=1&bruksavtale=1`
   * (omrisset og kartopplysningene som JSON, se `lib/kartarkivOmriss.ts` og
   * `lib/kartinfo.ts`). Uten `synlig` er kartet bare for administratorene, og
   * uten `omriss` (et kart som ikke er georeferert) er det alltid det.
   * Merknadene kan være lange, og settes med PUT etterpå.
   */
  lukket('POST', '/api/kartarkiv', async ({ req, res, url }) => {
    const admin = kartadministrator(req)
    const q = url.searchParams
    const filnavn = ryddFilnavn(q.get('filnavn') ?? '')
    const navn = (q.get('navn') || filnavn.replace(/\.[^.]*$/, '')).trim().slice(0, 120)
    if (!navn) throw new HttpFeil(400, 'Kartet må ha et navn.', 'mangler-navn')
    const omriss = valgfrittOmriss(q.get('omriss'))
    let kartinfo: Kartinfo | null = null
    const kartinfotekst = q.get('kartinfo')
    if (kartinfotekst) {
      try {
        kartinfo = lesKartinfo(JSON.parse(kartinfotekst))
      } catch (feil) {
        throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
      }
    }
    const utsnittAv = q.get('utsnittAv') || null
    if (utsnittAv && (!finnSynlig(req, utsnittAv) || !kanVæreUtsnittAv(null, utsnittAv, kartarkiv.liste()))) {
      throw new HttpFeil(400, 'Det større kartet finnes ikke i arkivet.', 'ukjent-kart')
    }
    // Et kart uten omriss kan være privat eller for administratorene, ikke for alle.
    const ønsket = lesKartsynlighet(q.get('synlig'))
    const synlig = ønsket === 'alle' && !omriss ? 'admin' : (ønsket ?? 'admin')
    const id = kartarkiv.opprett({
      utsnittAv,
      annenEier: q.get('annenEier') === '1',
      bruksavtale: q.get('bruksavtale') === '1',
      navn,
      filnavn,
      beskrivelse: (q.get('beskrivelse') ?? '').trim().slice(0, 1000),
      synlig,
      privatFor: synlig === 'privat' ? admin.id : null,
      lagtTilAv: admin.navn,
      kartinfo,
      omriss,
      norm: lesArkivnorm(q.get('norm')),
      normAnnet: (q.get('normAnnet') ?? '').trim().slice(0, MAKS_NORMANNET),
      målestokk: lesMålestokk(q.get('malestokk')),
    })
    let skrevet: number
    try {
      skrevet = await skrivKartfil(id, req)
    } catch (feil) {
      kartarkiv.slett(id)
      store.slettKartarkivfil(id)
      throw feil
    }
    const kart = kartarkiv.klar(id, skrevet)
    console.info(`[server] ${admin.navn} la «${navn}» i kartarkivet (${skrevet} bytes)`)
    send(res, 201, kart)
  })

  /**
   * Endrer det som står i kroppen: `navn`, `filnavn`, `beskrivelse`,
   * `synlig`, `kartinfo` og `omriss`. Et kart uten omriss kan ikke gis til
   * alle innloggede.
   */
  lukket('PUT', '/api/kartarkiv/:id', async ({ req, res, params }) => {
    const admin = kartadministrator(req)
    const før = krevStyrbart(req, params.id)
    if (!før.klar) throw ukjentKart()
    // Grunneierlista kan være lang på et kart over en by.
    const kropp = (await lesJson<Record<string, unknown>>(req, 32 * MAKS_KROPP_KARTINFO)) ?? {}
    const endring: Parameters<typeof kartarkiv.endre>[1] = {}
    if (Array.isArray(kropp.grunneiere)) endring.grunneiere = lesGrunneiere(kropp.grunneiere)
    if (typeof kropp.navn === 'string' && kropp.navn.trim()) {
      endring.navn = kropp.navn.trim().slice(0, 120)
    }
    if (typeof kropp.filnavn === 'string' && kropp.filnavn.trim()) {
      endring.filnavn = medEtternavn(kropp.filnavn, før.filnavn)
    }
    if (typeof kropp.beskrivelse === 'string') {
      endring.beskrivelse = kropp.beskrivelse.trim().slice(0, 1000)
    }
    if (typeof kropp.merknader === 'string') {
      endring.merknader = kropp.merknader.trim().slice(0, MAKS_MERKNADER)
    }
    if (typeof kropp.annenEier === 'boolean') endring.annenEier = kropp.annenEier
    if (typeof kropp.bruksavtale === 'boolean') endring.bruksavtale = kropp.bruksavtale
    if ('norm' in kropp) {
      const norm = lesArkivnorm(kropp.norm)
      if (kropp.norm !== null && !norm) throw new HttpFeil(400, 'Ukjent kartnorm.', 'ukjent-norm')
      endring.norm = norm
    }
    if (typeof kropp.normAnnet === 'string') {
      endring.normAnnet = kropp.normAnnet.trim().slice(0, MAKS_NORMANNET)
    }
    if ('målestokk' in kropp) endring.målestokk = lesMålestokk(kropp.målestokk)
    if ('utsnittAv' in kropp) {
      const forelder = typeof kropp.utsnittAv === 'string' && kropp.utsnittAv ? kropp.utsnittAv : null
      if (forelder && (!finnSynlig(req, forelder) || !kanVæreUtsnittAv(før.id, forelder, kartarkiv.liste()))) {
        throw new HttpFeil(
          400,
          'Kartet kan ikke være et utsnitt av seg selv, eller av et av sine egne utsnitt.',
          'ugyldig-utsnitt',
        )
      }
      endring.utsnittAv = forelder
    }
    if ('kartinfo' in kropp) {
      try {
        endring.kartinfo = lesKartinfo(kropp.kartinfo)
      } catch (feil) {
        throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
      }
    }
    if ('omriss' in kropp) endring.omriss = krevOmriss(kropp.omriss)
    const synlig = lesKartsynlighet(kropp.synlig)
    if (synlig) {
      if (synlig === 'alle' && !(endring.omriss ?? før.omriss)) {
        throw new HttpFeil(
          400,
          'Kartet er ikke georeferert, og kan ikke gis til andre før fila er byttet.',
          'ikke-georeferert',
        )
      }
      endring.synlig = synlig
      // Den som gjør kartet privat, får det for seg selv.
      endring.privatFor = synlig === 'privat' ? admin.id : null
    }
    // De anbefalte fargeoppsettene står på oppsettene, se `klubbfarger.ts`.
    if (Array.isArray(kropp.fargeoppsett)) {
      klubbfarger.anbefalFor(
        før.id,
        kropp.fargeoppsett.filter((v): v is string => typeof v === 'string'),
      )
    }
    kartarkiv.endre(params.id, endring)
    send(res, 200, kartliste(req))
  })

  /**
   * Bytter fila til kartet, typisk med en som er georeferert eller revidert.
   * Som ved opplastingen: fila er kroppen, og `?filnavn=&omriss=` i adressen.
   * Uten omriss (en fil som ikke er georeferert) bare for et kart som ikke er
   * gitt til andre.
   */
  lukket('PUT', '/api/kartarkiv/:id/fil', async ({ req, res, params, url }) => {
    const admin = kartadministrator(req)
    const før = krevStyrbart(req, params.id)
    if (!før.klar) throw ukjentKart()
    const omriss = valgfrittOmriss(url.searchParams.get('omriss'))
    if (!omriss && (før.synlig === 'alle' || før.deltMed)) {
      throw new HttpFeil(
        400,
        'Kartet er gitt til andre, og den nye fila må være georeferert.',
        'ikke-georeferert',
      )
    }
    const filnavn = medEtternavn(url.searchParams.get('filnavn') || før.filnavn, før.filnavn)
    const skrevet = await skrivKartfil(før.id, req)
    kartarkiv.nyFil(før.id, skrevet, filnavn, omriss, {
      målestokk: lesMålestokk(url.searchParams.get('malestokk')),
      norm: lesArkivnorm(url.searchParams.get('norm')),
    })
    console.info(`[server] ${admin.navn} byttet fila til «${før.navn}» i kartarkivet`)
    send(res, 200, kartliste(req))
  })

  /**
   * Søker etter noen å gi et kart (`?q=navn`): brukerne på tjenesten, og
   * medlemmene i klubben som ikke har logget inn ennå. Svarer ikke
   * medlemslista, kommer brukerne likevel.
   */
  lukket('GET', '/api/kartarkiv/mottakere', async ({ req, res, url }) => {
    const admin = kartadministrator(req)
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 80)
    const ord = q.toLocaleLowerCase('nb').split(/\s+/).filter(Boolean)
    if (ord.length === 0) {
      send(res, 200, { treff: [] })
      return
    }
    const treff: Mottakertreff[] = adgang.brukere
      .alleBrukere()
      .filter((b) => b.id !== admin.id)
      .filter((b) => ord.every((del) => b.navn.toLocaleLowerCase('nb').includes(del)))
      .map((b) => ({ brukerId: b.id, navn: b.navn }))
    const medlemmer = oppsett.medlemmer
    if (medlemmer) {
      const funnet = await medlemmer.søk(q).catch(() => [])
      for (const m of funnet) {
        if (adgang.brukere.brukerIdFor(medlemmer.kilde, m.eksternId) === null) {
          treff.push({ eksternId: m.eksternId, navn: m.navn })
        }
      }
    }
    send(res, 200, { treff: treff.slice(0, MAKS_MOTTAKERTREFF) })
  })

  /**
   * Gir kartet til enkelte brukere, eller tar det fra dem:
   * `{ gi?: ({ brukerId } | { eksternId })[], ta?: brukerId[] }`. En
   * `eksternId` er et medlem fra medlemslista som ikke har logget inn ennå;
   * kartet står klart ved første innlogging (`ventPå`).
   */
  lukket('PUT', '/api/kartarkiv/:id/mottakere', async ({ req, res, params }) => {
    const admin = kartadministrator(req)
    const kropp = (await lesJson<{ gi?: unknown; ta?: unknown }>(req, MAKS_KROPP)) ?? {}
    const gi = Array.isArray(kropp.gi) ? kropp.gi.slice(0, 200) : []
    const ta = Array.isArray(kropp.ta) ? kropp.ta.filter((v): v is string => typeof v === 'string') : []
    // Alle slås opp før noe skrives, så en ukjent ikke gir en halv endring.
    const medlemmer = oppsett.medlemmer
    const finnere: (() => string)[] = []
    for (const en of gi as ({ brukerId?: unknown; eksternId?: unknown } | null)[]) {
      const { brukerId, eksternId } = en ?? {}
      if (typeof brukerId === 'string' && adgang.brukere.finnBruker(brukerId)) {
        finnere.push(() => brukerId)
        continue
      }
      const medlem =
        medlemmer && typeof eksternId === 'string'
          ? await medlemmer.finn(eksternId).catch(() => {
              throw new HttpFeil(502, 'Fikk ikke sjekket medlemslista. Prøv igjen.')
            })
          : null
      if (!medlem || !medlemmer) throw new HttpFeil(400, 'Fant ikke brukeren.', 'ukjent-bruker')
      finnere.push(() => adgang.brukere.ventPå(medlemmer.kilde, medlem.eksternId, medlem.navn).id)
    }
    // Etter oppslagene: kartet kan være endret eller tatt ut mens de gikk.
    const kart = krevStyrbart(req, params.id)
    if (!kart.klar) throw ukjentKart()
    if (finnere.length > 0 && !kart.omriss) {
      throw new HttpFeil(
        400,
        'Kartet er ikke georeferert, og kan ikke gis til andre før det er det.',
        'ikke-georeferert',
      )
    }
    adgang.brukere.samlet(() => {
      for (const id of ta) kartarkiv.taDeling(kart.id, id)
      for (const finn of finnere) kartarkiv.del(kart.id, finn())
    })
    console.info(
      `[server] ${admin.navn} endret hvem som har fått «${kart.navn}» i kartarkivet (+${finnere.length}, -${ta.length})`,
    )
    send(res, 200, kartliste(req))
  })

  lukket('DELETE', '/api/kartarkiv/:id', ({ req, res, params }) => {
    const admin = kartadministrator(req)
    const før = krevStyrbart(req, params.id)
    kartarkiv.slett(params.id)
    store.slettKartarkivfil(params.id)
    klubbfarger.utenKart(params.id)
    console.info(`[server] ${admin.navn} tok «${før.navn}» ut av kartarkivet`)
    send(res, 200, kartliste(req))
  })

  /**
   * Om den som spør, har en engangsløype på kartet som ikke er gått ut (se
   * `src/lib/engangsloype.ts`). Da får hen fila uten kartarkivet, låst.
   */
  const harEngangsløypePå = (req: import('node:http').IncomingMessage, kartId: string) => {
    const personId = k.eventorpersonen(req)
    return personId !== null && engangsløyper.harPåKart(personId, kartId)
  }

  lukket('GET', '/api/kartarkiv/:id/fil', ({ req, res, params }) => {
    const kart = kartarkiv.finn(params.id)
    // Et kart den som spør ikke skal se, finnes ikke for hen.
    if (!kart?.klar) throw ukjentKart()
    const ser = serKart(kart, kartseer(req))
    if (!ser && !harEngangsløypePå(req, kart.id)) throw ukjentKart()
    const info = store.kartarkivfilInfo(kart.id)
    if (!info) throw ukjentKart()

    // Den som bare skal bruke kartene (`Bruker.kartfiler`), får fila til
    // appen, som tegner kartet av den, men uten at nettleseren tar vare på
    // den og uten et filnavn å lagre den under. Det samme den som bare får
    // kartet til en engangsløype.
    if (!ser || !harKartfiler(req)) {
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': info.size,
        'cache-control': 'private, no-store',
      })
    } else {
      const etag = `"${info.size}-${Math.trunc(info.mtimeMs)}"`
      if (harMerke(req.headers['if-none-match'], etag)) {
        res.writeHead(304, { etag, 'cache-control': 'private, no-cache' }).end()
        return
      }
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': info.size,
        etag,
        'cache-control': 'private, no-cache',
        'content-disposition': vedlegg(kart.filnavn),
      })
    }
    const strøm = createReadStream(info.sti)
    strøm.on('error', (feil) => {
      console.error('[api] kunne ikke lese kart i kartarkivet', kart.id, feil)
      res.destroy()
    })
    res.on('close', () => {
      if (!res.writableEnded) strøm.destroy()
    })
    strøm.pipe(res)
  })
}
