import { rekkefølgeFor } from '../../../src/lib/klokkelop.ts'
import { createHash, randomUUID } from 'node:crypto'
import { lesKlokkeoppsett } from '../../../src/lib/klokke.ts'
import {
  lesFlisId,
  lesKlokkekart,
  MAKS_BILDE_BYTE,
  MAKS_FLISER,
} from '../../../src/lib/klokkekart.ts'
import { lesKlokkemerker } from '../../../src/lib/klokkemerke.ts'
import { lesKlokkespor } from '../../../src/lib/posisjon.ts'
import { aktiveSteg } from '../../../src/lib/status.ts'
import type { ControlStatus } from '../../../src/lib/types.ts'
import { type Handler, HttpFeil, lesJson, send } from '../http.ts'
import {
  byggKlokkedelta,
  byggKlokkepakke,
  kommentarerFraKlokke,
  lesKlokkemeldinger,
  statusFraKlokke,
} from '../klokke.ts'
import type { DelingsArrangement } from '../store.ts'
import type { Rutekontekst } from '../api.ts'
import { MAKS_INNLOGGING, MAKS_KLOKKER_PER_LØP } from './felles.ts'

/** Om bytene begynner som et PNG. */
function erPng(data: Buffer): boolean {
  return (
    data.length > 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47
  )
}

/** Kartbildene i en kropp, `{ [postId]: base64-PNG }`, sjekket og pakket ut. */
function lesKartbilder(rå: object): Map<string, Buffer> {
  const bilder = new Map<string, Buffer>()
  for (const [id, data] of Object.entries(rå as Record<string, unknown>)) {
    if (!id || id.length > 100 || typeof data !== 'string') {
      throw new HttpFeil(400, 'Ugyldig kartbilde.')
    }
    const png = Buffer.from(data, 'base64')
    if (png.length > MAKS_BILDE_BYTE || !erPng(png)) {
      throw new HttpFeil(400, `Kartbildet til ${id} er ikke et PNG, eller for stort.`)
    }
    bilder.set(id, png)
  }
  return bilder
}

/** Garmin-klokka: koblingen, oppsettet, kartbildene, pakka og det klokka sender. */
export function klokkeruter(k: Rutekontekst) {
  const {
    lukket,
    krev,
    klokkekoder,
    klokkeløp,
    store,
    ruter,
    avsenderFor,
    portvakt,
    posisjoner,
    settLru,
    sendKlokkebit,
    klokkeflis,
    oppsett,
  } = k

  const klokkepakkeCache = new Map<
    string,
    { tilstand: string; pakke: ReturnType<typeof byggKlokkepakke>; delta?: ReturnType<typeof byggKlokkedelta> }
  >()

  // --- Klokke --------------------------------------------------------------
  //
  // En Garmin-klokke når serveren gjennom Garmin Connect på telefonen, og ikke
  // appen. Se `klokke.ts` for hvorfor, og for hva som går fram og tilbake.

  /**
   * Engangskoden som kobler en klokke til arrangementet.
   *
   * Bak passordet som alt annet: det er en godkjent telefon som slipper klokka
   * inn, og klokka får aldri mer enn dette ene arrangementet.
   */
  lukket(
    'POST',
    '/api/events/:kode/klokke/koblingskode',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const kropp = await lesJson<{ navn?: unknown }>(req, MAKS_INNLOGGING)
      const navn =
        typeof kropp?.navn === 'string' ? kropp.navn.trim().slice(0, 60) : ''
      // Et navn må stå der: det er det som føres på postene klokka krysser av.
      send(
        res,
        201,
        klokkekoder.ny(arrangement.shareCode, navn || 'Klokke', (k) => klokkeløp.harKode(k)),
      )
    },
  )

  /** Posisjonene og trinnene, regnet ut av telefonen. Se src/lib/klokke.ts. */
  lukket(
    'PUT',
    '/api/events/:kode/klokke/oppsett',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const lest = lesKlokkeoppsett(await lesJson<unknown>(req))
      if (!lest) throw new HttpFeil(400, 'Ugyldig klokkeoppsett.')
      store.skrivKlokkeoppsett(arrangement.id, lest)
      send(res, 200, { punkter: lest.punkter.length })
    },
  )

  /**
   * Bytter engangskoden mot en klokkenøkkel.
   *
   * Åpen, for klokka har ikke noe å vise fram ennå — koden er adgangen. Seks
   * sifre er lite, så bremsen fra innloggingen står foran: ti forsøk per
   * avsender og hundre i alt i kvarteret, mot en kode som lever i ti minutter.
   */
  ruter.legg('POST', '/api/klokke/koble', async ({ req, res }) => {
    const avsender = avsenderFor(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(
        429,
        `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`,
        'for-mange-forsøk',
      )
    }

    const kropp = await lesJson<{ kode?: unknown; navn?: unknown }>(req, MAKS_INNLOGGING)
    // Klokka sender gjerne koden som et tall, og da er de ledende nullene
    // borte.
    const kode =
      typeof kropp?.kode === 'number'
        ? String(kropp.kode).padStart(6, '0')
        : typeof kropp?.kode === 'string'
          ? kropp.kode.trim()
          : ''

    // Koden til et klokkeløp: mange bruker den samme, og den brukes ikke opp.
    // Klokka får en nøkkel til løpet og en løper-id, og navnet den har fra
    // innstillingene på klokka eller Garmin Connect. Se `klokkelop.ts`.
    const løp = klokkeløp.åpentMedKode(kode)
    if (løp) {
      if (klokkeløp.antallFraKlokka(løp.id) >= MAKS_KLOKKER_PER_LØP) {
        throw new HttpFeil(409, 'Løpet er fullt.', 'fullt')
      }
      const navn =
        typeof kropp?.navn === 'string' && kropp.navn.trim()
          ? kropp.navn.trim().slice(0, 60)
          : 'Løper'
      const løper = randomUUID().replace(/-/g, '').slice(0, 16)
      // Har verten tildelt løperen en gafling, står den øverst på klokka.
      const liste = rekkefølgeFor(løp, navn)
      if (liste) klokkeløp.settRekkefølge(løp.id, løper, liste)
      const dato = new Date(løp.opprettet).toLocaleDateString('nb-NO', {
        timeZone: 'Europe/Oslo',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
      send(res, 200, {
        lop: 1,
        nokkel: portvakt.nyLøpsnøkkel(løp.id, løper, navn),
        tittel: løp.tittel,
        dato,
      })
      return
    }

    const kobling = klokkekoder.løsInn(kode)
    const arrangement = kobling ? store.finnArrangement(kobling.shareCode) : null
    if (!kobling || !arrangement) {
      portvakt.registrerFeil(avsender)
      throw new HttpFeil(
        401,
        'Ukjent kode. Lag en ny i appen.',
        'ukjent-kode',
      )
    }

    // `nokkel` uten «ø»: svaret leses av Monkey C, og et feltnavn i ren ASCII
    // er ett sted mindre der tegnsett kan gå galt. `eid` identifiserer
    // arrangementet entydig, så klokka ikke gjetter ut fra tittelen om den
    // fortsatt er på samme løp.
    send(res, 200, {
      nokkel: portvakt.nyKlokkenøkkel(kobling.shareCode, kobling.navn),
      tittel: arrangement.title,
      eid: arrangement.id,
    })
  })

  /**
   * Kartbildene rundt postene, tegnet av telefonen. Se src/lib/klokkekart.ts.
   *
   * Kroppen er `{ kart, bilder: { [postId]: base64-PNG } }`, og erstatter hele
   * settet: bildene hører til avbildningen de ble tegnet med.
   */
  lukket(
    'PUT',
    '/api/events/:kode/klokke/kart',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const kropp = await lesJson<{ kart?: unknown; bilder?: unknown }>(req)
      const kart = lesKlokkekart(kropp.kart)
      if (!kart || !kropp.bilder || typeof kropp.bilder !== 'object') {
        throw new HttpFeil(400, 'Ugyldig klokkekart.')
      }
      const bilder = lesKartbilder(kropp.bilder)
      // Det store settet er lastet opp på forhånd, se under. Mangler det et
      // bilde, får klokkene det vanlige settet framfor et kart med hull.
      if (kart.stor) {
        const harStort = store.storeKlokkebilder(arrangement.id, kart.v)
        if (![...bilder.keys()].every((id) => harStort.has(id))) delete kart.stor
      }
      // Kartflisene likeså: bare et helt sett (se under) kommer med.
      if (kart.fv && !store.harKlokkefliser(arrangement.id, kart.fv)) {
        delete kart.fv
        delete kart.fl
      }
      store.skrivKlokkekart(arrangement.id, kart, bilder)
      send(res, 200, {
        bilder: bilder.size,
        ...(kart.stor ? { stor: true } : {}),
        ...(kart.fv ? { fliser: true } : {}),
      })
    },
  )

  /**
   * Merket til kartet serveren har, og om det store bildesettet er med.
   * Telefonen spør før den tegner, så den ikke tegner og laster opp bildene
   * den selv eller en annen på laget alt har sendt.
   */
  lukket('GET', '/api/events/:kode/klokke/kart', ({ res, params }) => {
    const arrangement = krev(params.kode)
    const kart = store.hentKlokkekart(arrangement.id)
    send(res, 200, { v: kart?.v ?? null, stor: Boolean(kart?.stor), ...(kart?.fv ? { fv: kart.fv } : {}) })
  })

  /**
   * Kartflisene, se `FLIS_PIKSLER` i src/lib/klokkekart.ts. Kroppen er
   * `{ fv, fliser: { "i_j": base64-PNG }, antall? }`, noen fliser om gangen,
   * og sendes før kartet med `fv`. Den siste porsjonen har `antall`, og først
   * da er settet helt og kan tas i bruk.
   */
  lukket(
    'PUT',
    '/api/events/:kode/klokke/kart/fliser',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const kropp = await lesJson<{ fv?: unknown; fliser?: unknown; antall?: unknown }>(req)
      if (typeof kropp.fv !== 'string' || !/^[\w-]{1,40}$/.test(kropp.fv)) {
        throw new HttpFeil(400, 'Ugyldige kartfliser.')
      }
      if (!kropp.fliser || typeof kropp.fliser !== 'object') {
        throw new HttpFeil(400, 'Ugyldige kartfliser.')
      }
      const antall = kropp.antall
      if (
        antall !== undefined &&
        (typeof antall !== 'number' || !Number.isInteger(antall) || antall < 0 || antall > MAKS_FLISER)
      ) {
        throw new HttpFeil(400, 'Ugyldig antall kartfliser.')
      }
      const fliser = lesKartbilder(kropp.fliser)
      if (![...fliser.keys()].every((id) => lesFlisId(id))) {
        throw new HttpFeil(400, 'Ugyldig navn på en kartflis.')
      }
      store.skrivKlokkefliser(arrangement.id, kropp.fv, fliser, antall as number | undefined)
      send(res, 200, { fliser: fliser.size })
    },
  )

  /**
   * Det store bildesettet, se `STOR_FAKTOR` i src/lib/klokkekart.ts. Kroppen
   * er `{ v, bilder }`, noen bilder om gangen, og sendes før kartet med merket
   * `v`: bildene venter til kartet kommer og sier at de finnes.
   */
  lukket(
    'PUT',
    '/api/events/:kode/klokke/kart/stor',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const kropp = await lesJson<{ v?: unknown; bilder?: unknown }>(req)
      if (typeof kropp.v !== 'string' || !/^[\w-]{1,40}$/.test(kropp.v)) {
        throw new HttpFeil(400, 'Ugyldig klokkekart.')
      }
      if (!kropp.bilder || typeof kropp.bilder !== 'object') {
        throw new HttpFeil(400, 'Ugyldig klokkekart.')
      }
      const bilder = lesKartbilder(kropp.bilder)
      store.skrivStoreKlokkebilder(arrangement.id, kropp.v, bilder)
      send(res, 200, { bilder: bilder.size })
    },
  )

  /**
   * Legger en rute bare en koblet klokke slipper til, og gir handleren
   * arrangementet nøkkelen gjelder.
   */
  const forKlokke = (
    metode: string,
    mønster: string,
    handler: (
      ctx: Parameters<Handler>[0],
      arrangement: DelingsArrangement,
      navn: string,
    ) => Promise<void> | void,
  ) => {
    ruter.legg(metode, mønster, async (ctx) => {
      // Klokka viser ingen feil på skjermen, så loggen er eneste sted å se
      // hvordan det går: bildene alltid, de andre rutene bare når de feiler.
      // Nøkkelen står i en header og kommer aldri hit.
      const bilde = mønster.startsWith('/api/klokke/bilde')
      const sti = (ctx.req.url ?? '').split('?')[0]
      try {
        const klokke = portvakt.klokkeFor(ctx.req)
        if (!klokke) {
          throw new HttpFeil(
            401,
            'Klokka er ikke koblet. Lag en kode i appen.',
            'ikke-koblet',
          )
        }
        await handler(ctx, krev(klokke.shareCode), klokke.navn)
        if (bilde) console.log(`[klokke] ${metode} ${sti} ${ctx.res.statusCode}`)
      } catch (feil) {
        const kode = feil instanceof HttpFeil ? `${feil.status} ${feil.kode ?? ''}`.trim() : 'feil'
        console.log(`[klokke] ${metode} ${sti} ${kode}`)
        throw feil
      }
    })
  }

  /**
   * Postene med posisjon og status, slik de står nå.
   *
   * Klokka spør hvert halve minutt, for ingen kan si fra til den. `?m=` med
   * merket fra forrige svar gjør spørsmålet billig: er ingenting endret,
   * kommer bare merket tilbake. Sender klokka også `?gm=` (geometrimerket) og
   * bare statuser er endret, sendes en kompakt statusstreng framfor hele
   * postlista. Alt går over Bluetooth gjennom telefonen, og der er hver
   * kilobyte tid og batteri.
   *
   * Sender klokka også `lat` og `lon` (når brukeren har slått på posisjonsdeling
   * på klokka), registreres posisjonen i `posisjoner` i samme kall.
   */
  forKlokke('GET', '/api/klokke/pakke', ({ res, url }, arrangement, navn) => {
    const latRå = url.searchParams.get('lat')
    const lonRå = url.searchParams.get('lon')
    if (latRå !== null && lonRå !== null) {
      const lat = Number(latRå)
      const lon = Number(lonRå)
      const acc = Number(url.searchParams.get('acc') ?? '15')
      if (
        Number.isFinite(lat) &&
        Math.abs(lat) <= 90 &&
        Number.isFinite(lon) &&
        Math.abs(lon) <= 180
      ) {
        const enhet = `klokke-${createHash('sha256').update(navn).digest('hex').slice(0, 12)}`
        const sporRå = url.searchParams.get('spor')
        const spor = lesKlokkespor(sporRå, Date.now())
        if (spor.length > 0) posisjoner.leggTilSpor(arrangement.id, enhet, { navn }, spor)
        posisjoner.sett(
          arrangement.id,
          enhet,
          {
            navn,
            lat,
            lon,
            nøyaktighet: Number.isFinite(acc) && acc >= 0 ? Math.round(acc) : 15,
          },
          Date.now(),
          sporRå === null,
        )
      }
    }

    const tilstand = [
      store.merke(arrangement.id, 'event'),
      store.merke(arrangement.id, 'status'),
      store.merke(arrangement.id, 'klokke'),
      store.merke(arrangement.id, 'revisions'),
      store.merke(arrangement.id, 'oppgaver'),
    ].join('|')
    const cacheNøkkel = `${arrangement.id}\n${navn}`
    let post = klokkepakkeCache.get(cacheNøkkel)
    if (!post || post.tilstand !== tilstand) {
      const revisjon = arrangement.courseRevId
        ? store.finnRevisjon(arrangement.courseRevId)
        : null
      if (!revisjon || revisjon.kind !== 'løype') {
        throw new HttpFeil(404, 'Arrangementet har ingen løyper ennå.', 'ingen-løype')
      }
      const klokkeoppsett = store.hentKlokkeoppsett(arrangement.id)
      if (!klokkeoppsett || klokkeoppsett.punkter.length === 0) {
        throw new HttpFeil(
          404,
          'Postene mangler posisjon. Åpne arrangementet i appen på telefonen.',
          'ingen-posisjoner',
        )
      }
      const pakke = byggKlokkepakke(
        arrangement.title,
        revisjon,
        store.hentStatuser(arrangement.id),
        klokkeoppsett,
        navn,
        store.hentKlokkekart(arrangement.id),
        store.hentOppgaver(arrangement.id),
      )
      post = { tilstand, pakke }
      settLru(klokkepakkeCache, cacheNøkkel, post)
    }

    const { pakke } = post
    if (url.searchParams.get('m') === pakke.m) {
      send(res, 200, { m: pakke.m, uendret: true })
      return
    }
    if (url.searchParams.get('gm') === pakke.gm) {
      post.delta ??= byggKlokkedelta(pakke)
      send(res, 200, post.delta)
      return
    }
    send(res, 200, pakke)
  })

  /**
   * Kartbildet rundt én post, som fargeløp klokka tegner selv, i biter på
   * `RADER_PER_DEL` rader: `/api/klokke/bilde/<versjon>/<post-id i heks>/<første rad>`,
   * eller så mange klokka ber om med `/<antall>` til slutt (høyst
   * `MAKS_RADER_PER_DEL`). `?side=<piksler>` gir bare midten av bildet, og
   * `?farger=4` fire farger med paletten i `p` (klokker med lite minne).
   * `?lop=1` sier at klokka tegner etter antall fargeløp, så biten bare
   * begrenses av størrelsen.
   * Se klokkebilde.ts for hvorfor det ikke sendes som PNG. Et helt bilde er
   * over 40 kB, mer enn klokka tar imot i ett svar (-402).
   *
   * Versjonen står i stien, så et svar kan lagres så lenge noen vil: et nytt
   * kart har en ny adresse.
   */
  const klokkebilde = (
    ctx: Parameters<Handler>[0],
    arrangement: DelingsArrangement,
  ) => {
    const { params, url } = ctx
    const kart = store.hentKlokkekart(arrangement.id)
    if (!kart || kart.v !== params.v) {
      throw new HttpFeil(404, 'Kartet er tegnet på nytt.', 'nytt-kart')
    }
    const h = params.h ?? ''
    const id = /^(?:[0-9a-f]{2})+$/i.test(h) ? Buffer.from(h, 'hex').toString('utf8') : ''
    const stor = url.searchParams.get('stor') === '1'
    if (stor && !kart.stor) throw new HttpFeil(404, 'Kartet har ikke store bilder.', 'uten-bilde')
    if (!id) throw new HttpFeil(404, 'Posten har ikke noe kartbilde.', 'uten-bilde')
    sendKlokkebit(ctx, `${arrangement.id}:${store.merke(arrangement.id, 'klokke')}:${kart.v}:${id}:${stor ? 1 : 0}`, () => {
      const png = stor
        ? store.hentStortKlokkebilde(arrangement.id, kart.v, id)
        : store.hentKlokkebilde(arrangement.id, id)
      if (!png) throw new HttpFeil(404, 'Posten har ikke noe kartbilde.', 'uten-bilde')
      return png
    })
  }
  forKlokke('GET', '/api/klokke/bilde/:v/:h', klokkebilde)
  forKlokke('GET', '/api/klokke/bilde/:v/:h/:fra', klokkebilde)
  forKlokke('GET', '/api/klokke/bilde/:v/:h/:fra/:n', klokkebilde)
  forKlokke('GET', '/api/klokke/flis/:fv/:flis/:fra/:n', (ctx, arrangement) =>
    klokkeflis(ctx, arrangement.id),
  )

  /**
   * Avkryssingene fra klokka, som `{ meldinger: [...] }`.
   *
   * De blir til vanlige statuser og går samme vei som fra en telefon — samme
   * fletting, samme varsel. En klokke som har stått uten dekning i timevis,
   * sender hele køen når den får kontakt, og da er det tidspunktet i hver
   * melding som avgjør, ikke når den kom fram.
   */
  forKlokke('POST', '/api/klokke/status', async ({ req, res }, arrangement, navn) => {
    // Lista ligger i `meldinger`: Connect IQ kan bare sende et oppslag som
    // det ytterste i en JSON-kropp, ikke en liste.
    const kropp = await lesJson<{ meldinger?: unknown }>(req, 64 * 1024)
    const meldinger = lesKlokkemeldinger(kropp?.meldinger)
    if (!meldinger) throw new HttpFeil(400, 'Forventet en liste i «meldinger».')

    const klokkeoppsett = store.hentKlokkeoppsett(arrangement.id)
    const oppgaver = store.hentOppgaver(arrangement.id)
    const steg = klokkeoppsett?.steg ?? aktiveSteg(undefined)
    const statuser = new Map(
      store.hentStatuser(arrangement.id).map((s) => [s.controlId, s]),
    )
    // I rekkefølgen de skjedde: to meldinger om samme post skal bygge på
    // hverandre, og køen på klokka kan ha kommet i ulage.
    const nye: ControlStatus[] = []
    for (const melding of [...meldinger].sort((a, b) => a.t - b.t)) {
      const status = statusFraKlokke(
        statuser.get(melding.id),
        melding,
        navn,
        steg,
        oppgaver,
      )
      statuser.set(melding.id, status)
      nye.push(status)
    }

    const skrevet = store.skrivStatuser(arrangement.id, nye)
    if (skrevet > 0) oppsett.varsleStatus?.(arrangement.id)

    // Punktene markert på klokka ligger i samme kø, og blir kommentarer.
    // Mangler det postposisjoner å stedfeste dem med, kvitteres de likevel:
    // klokka kan ikke gjøre noe bedre med dem ved å sende dem om igjen.
    const merker = lesKlokkemerker(kropp?.meldinger)
    let kommentarer = 0
    if (merker.length > 0) {
      const revisjon = arrangement.courseRevId
        ? store.finnRevisjon(arrangement.courseRevId)
        : null
      const nyeKommentarer =
        revisjon?.kind === 'løype' && klokkeoppsett
          ? kommentarerFraKlokke(
              merker,
              revisjon,
              klokkeoppsett,
              [...statuser.values()],
              navn,
              arrangement.id,
            ).map((k) =>
              arrangement.mapRevId ? { ...k, kartRevisionId: arrangement.mapRevId } : k,
            )
          : []
      if (nyeKommentarer.length < merker.length) {
        console.log(`[klokke] ${merker.length - nyeKommentarer.length} markering(er) uten stedfesting`)
      }
      kommentarer = store.skrivAnnotasjoner(arrangement.id, nyeKommentarer)
    }
    send(res, 200, { written: skrevet, ...(merker.length > 0 ? { kommentarer } : {}) })
  })
}
