import {
  erOffentlig,
  erPoengløp,
  grunnløyper,
  type Klokkeløp,
  type Løpsløype,
  type Løpsresultat,
  medBrikketider,
  type Resultatgruppe,
  resultatgrupper,
  sammenlign,
  tidTekst,
  visesFra,
} from '../../src/lib/klokkelop.ts'
import { SLINGRING_M } from '../../src/lib/stempling.ts'
import { tryggHtml, tryggJsonISkript } from './innlogging.ts'
import { løypetegning, lukketTegning, type Tegnevalg } from './loypetegning.ts'
import { RESULTATSTIL, RESULTATSKRIPT, klasseseksjon } from './resultattabell.ts'

/**
 * Resultatsida til et klokkeløp, `/lop/<kode>`: resultatlista og
 * strekktidene for hver løype, så løperne kan sammenligne seg.
 *
 * Åpen, som invitasjonssida, og av samme grunn: løperne har ingen bruker. Koden
 * de tastet på klokka, er adgangen — sida viser ikke mer enn den gir, og aldri
 * hvor postene står. `/lop` alene spør etter koden.
 */
export interface Løpssidevalg {
  /** Om kartet og sporene kan ses nå («Se sporene»). */
  kanSes: boolean
  /**
   * Om den som ser sida, er logget inn. Da kan hen laste opp spor, også for
   * andre løpere, og se arkivet med alle løpene.
   */
  innlogget: boolean
  /** Om den som ser sida, kan laste opp spor i løpet (`Klokkeløp.opplasting`). */
  kanLasteOpp: boolean
  /** Om løpet slipper alle med Eventor til, og serveren har Eventor: da står innloggingen der. */
  eventor: boolean
  /** Om koden fortsatt slipper løpere inn. Da står det hvilken løype på klokka hver klasse er. */
  åpent?: boolean
}

/** Et løp i arkivet. */
export interface Arkivløp {
  kode: string
  tittel: string
  /** Dagen løpet gjelder (`løpsdag`), ms. */
  dato: number
  løyper: Løpsløype[]
  antall: number
  /** Til når koden slipper løpere inn (ms), `alltid` i treningsbiblioteket, `null` når løpet er over. */
  åpentTil: number | 'alltid' | null
  /** Når kartet og sporene åpner, `null` når de er åpne. Før det tegnes ikke løypa. */
  kartFra: number | null
}

/** Så mange løp skal det være før søket er til hjelp. */
const SØK_FRA = 9
/** Klassene og plassene som står ved det siste løpet. */
const KLASSER_FREMST = 3
const PLASSER_FREMST = 3

const iOslo = (ms: number, valg: Intl.DateTimeFormatOptions) =>
  new Date(ms).toLocaleString('nb-NO', { timeZone: 'Europe/Oslo', ...valg })
const stor = (tekst: string) => tekst.charAt(0).toUpperCase() + tekst.slice(1)
const dag = (ms: number) => iOslo(ms, { day: 'numeric', month: 'long', year: 'numeric' })
const ukedagOgDag = (ms: number) => stor(iOslo(ms, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
const tidspunkt = (ms: number) => iOslo(ms, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const løpere = (n: number) => `${n} ${n === 1 ? 'løper' : 'løpere'}`
const løypekilometer = (m: number) => (m / 1000).toFixed(1).replace('.', ',')

/**
 * Dagen løpet gjelder: da den første løp det, eller da det ble laget når ingen
 * har løpt ennå. Et spor fra før løpet ble laget (lastet opp etterpå), flytter
 * det ikke bakover.
 */
export function løpsdag(løp: Pick<Klokkeløp, 'opprettet'>, starter: readonly number[]): number {
  const etter = starter.map((s) => s * 1000).filter((ms) => ms >= løp.opprettet && ms <= Date.now())
  return etter.length > 0 ? Math.min(...etter) : løp.opprettet
}

/** Løypa som tegnes for løpet: den lengste, med alle gaflingene. */
function tegnetLøype(løyper: readonly Løpsløype[]): Løpsløype[] {
  const lengde = (varianter: Løpsløype[]) => Math.max(...varianter.map((l) => l.lengde))
  return grunnløyper(løyper)
    .map((g) => g.varianter)
    .reduce<Løpsløype[]>((a, b) => (a.length === 0 || lengde(b) > lengde(a) ? b : a), [])
}

/** «1,9–3,9 km», eller tomt uten lengder. */
function lengdespenn(løyper: readonly Løpsløype[]): string {
  const lengder = løyper.map((l) => l.lengde).filter((m) => m > 0)
  if (lengder.length === 0) return ''
  return `${[...new Set([Math.min(...lengder), Math.max(...lengder)].map(løypekilometer))].join('–')} km`
}

/** Det som er annerledes ved løpet nå. Et løp som er over og har kartet åpent, har ingenting. */
function tilstand(l: Arkivløp): string {
  if (l.åpentTil === 'alltid') return 'Kan løpes når som helst'
  if (l.åpentTil !== null) return `Kan løpes til ${tidspunkt(l.åpentTil)}`
  return l.kartFra !== null ? `Kartet åpner ${tidspunkt(l.kartFra)}` : ''
}

/**
 * Lengden på det lengste ordet i tittelen, til stilen: skriften blir ikke større
 * enn at ordet får plass på én linje («Onsdagskarusellen»).
 */
const ordlengde = (tittel: string) => `style="--ord:${Math.max(6, ...tittel.split(/[\s-]+/).map((o) => o.length))}"`

const sted = (l: Arkivløp) => `/lop/${encodeURIComponent(l.kode)}`
const søketekst = (l: Arkivløp, løyper: string) =>
  tryggHtml(`${l.tittel} ${løyper} ${ukedagOgDag(l.dato)} ${dag(l.dato)}`.toLowerCase())

const kodeskjema = `<form id="skjema" class="kodefelt">
      <label for="kode">Kode fra klokka</label>
      <input id="kode" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required
        placeholder="6 sifre" title="Seks sifre" />
      <button type="submit">Vis løpet</button>
    </form>
    <script>
      document.getElementById('skjema').addEventListener('submit', function (e) {
        e.preventDefault()
        location.href = '/lop/' + document.getElementById('kode').value.replace(/\\D/g, '')
      })
    </script>`

/** De beste i hver klasse, til det siste løpet. Tomt når ingen har plass. */
function pallen(grupper: readonly Resultatgruppe[]): string {
  const medPlass = grupper
    .map((g) => ({
      navn: g.navn,
      beste: sammenlign(g.resultater, erPoengløp(g.løype) ? g.løype : null, g.varianter)
        .filter((s) => s.plass !== null && s.plass <= PLASSER_FREMST)
        .slice(0, PLASSER_FREMST),
    }))
    .filter((g) => g.beste.length > 0)
  if (medPlass.length === 0) return ''
  const resten = medPlass.length - KLASSER_FREMST
  return `<div class="pall">${medPlass
    .slice(0, KLASSER_FREMST)
    .map(
      (g) => `<section>
          <h3>${tryggHtml(g.navn)}</h3>
          <ol>${g.beste
            .map(
              (s) =>
                `<li value="${s.plass}"><span>${tryggHtml(s.resultat.navn)}</span> <strong>${
                  s.poeng ? `${s.poeng.sum} p` : s.tid !== null ? tidTekst(s.tid) : ''
                }</strong></li>`,
            )
            .join('')}</ol>
        </section>`,
    )
    .join('')}</div>${
    resten > 0 ? `<p class="resten">og ${resten} ${resten === 1 ? 'klasse' : 'klasser'} til</p>` : ''
  }`
}

const LUKKET: Tegnevalg = { bredde: 120, høyde: 100, ring: 30, strek: 5 }

/** Det siste løpet i klubben, stort øverst i arkivet. */
function fremst(l: Arkivløp, grupper: readonly Resultatgruppe[]): string {
  const navn = grunnløyper(l.løyper).map((g) => g.navn)
  const valg = { bredde: 480, høyde: 340, ring: 11, strek: 2.6, animert: true }
  const pall = pallen(grupper)
  // Klokka og brikka til samme løper er én løper, som på resultatsida.
  const antall = grupper.length > 0 ? grupper.reduce((n, g) => n + g.resultater.length, 0) : l.antall
  const nå = tilstand(l)
  return `<article class="fremst">
      <div class="om">
        <p class="nar">${tryggHtml(ukedagOgDag(l.dato))}</p>
        <h2 ${ordlengde(l.tittel)}><a href="${sted(l)}">${tryggHtml(l.tittel)}</a></h2>
        <p class="omfang">${[løpere(antall), lengdespenn(l.løyper)].filter(Boolean).join(', ')}</p>
        ${nå ? `<p class="na">${tryggHtml(nå)}</p>` : ''}
      </div>
      ${
        l.kartFra === null
          ? `<div class="tegning">${løypetegning(tegnetLøype(l.løyper), valg)}</div>`
          : `<div class="tegning stengt">${lukketTegning(LUKKET)}<p>Løypa vises når kartet åpner ${tryggHtml(tidspunkt(l.kartFra))}.</p></div>`
      }
      <div class="svar">
        ${pall || `<p>${tryggHtml(navn.join(', '))}. ${antall === 0 ? 'Ingen har løpt ennå.' : 'Ingen er i mål ennå.'}</p>`}
        <p class="veier"><a class="knapp" href="${sted(l)}">Resultater og strekktider</a>${
          l.kartFra === null ? ` <a class="knapp lett" href="${sted(l)}/kart" target="_top">Kart og spor</a>` : ''
        }</p>
      </div>
    </article>`
}

/** `bareISøk`: det siste løpet, som alt står øverst, kommer fram i lista bare når det søkes. */
function løpsrad(l: Arkivløp, bareISøk: boolean): string {
  const navn = grunnløyper(l.løyper).map((g) => g.navn)
  const valg = { bredde: 96, høyde: 72, ring: 4, strek: 1.3 }
  const nå = tilstand(l)
  return `<li data-sok="${søketekst(l, navn.join(' '))}"${bareISøk ? ' data-fremst hidden' : ''}><a href="${sted(l)}">
          ${l.kartFra === null ? løypetegning(tegnetLøype(l.løyper), valg) : lukketTegning({ ...valg, ring: 7, strek: 1.6 })}
          <time datetime="${new Date(l.dato).toISOString().slice(0, 10)}"><b>${iOslo(l.dato, { day: 'numeric' })}</b> ${iOslo(l.dato, {
            weekday: 'short',
          })}</time>
          <span class="hva"><strong>${tryggHtml(l.tittel)}</strong>
            <span class="klasser">${tryggHtml(navn.join(', '))}</span>${nå ? `<span class="na">${tryggHtml(nå)}</span>` : ''}</span>
          <span class="tall">${lengdespenn(l.løyper)}</span>
          <span class="tall">${løpere(l.antall)}</span>
        </a></li>`
}

/** Løpet som står øverst i arkivet: det siste noen har løpt, ellers det nyeste. */
export function fremsteLøp<L extends Arkivløp>(løp: readonly L[]): L | null {
  const sortert = [...løp].sort((a, b) => b.dato - a.dato)
  return sortert.find((l) => l.antall > 0) ?? sortert[0] ?? null
}

/**
 * Løpsarkivet, `/lop`: løpene klubben har hatt med klokka. Det siste står
 * stort øverst, med de beste i hver klasse og løypa, og resten måned for måned
 * under. Sida er åpen, men den som ikke er logget inn, får bare de offentlige
 * løpene der kartet og sporene er åpne (`kanSes`, silt i `ruter/klokkelop.ts`):
 * lenka har koden, og koden gir postene på klokka.
 *
 * `grupper` er resultatene i `fremsteLøp(løp)`, fordelt på klasser.
 */
export function løpsarkiv(løp: Arkivløp[], innlogget = false, grupper: readonly Resultatgruppe[] = []): string {
  const første = fremsteLøp(løp)
  const måneder = new Map<string, Arkivløp[]>()
  for (const l of [...løp].sort((a, b) => b.dato - a.dato)) {
    const m = stor(iOslo(l.dato, { month: 'long', year: 'numeric' }))
    måneder.set(m, [...(måneder.get(m) ?? []), l])
  }
  const liste =
    løp.length <= 1
      ? ''
      : `<div class="listehode"><h2>Flere løp</h2>${
          løp.length >= SØK_FRA
            ? '<input id="sok" type="search" class="sok" placeholder="Søk etter løp, løype eller dato" aria-label="Søk etter løp, løype eller dato" />'
            : ''
        }</div>
    ${[...måneder]
      .map(
        ([m, l]) => `<section class="maned"${l.every((x) => x === første) ? ' hidden' : ''}><h3>${m}</h3>
      <ul class="arkiv">${l.map((x) => løpsrad(x, x === første)).join('')}</ul></section>`,
      )
      .join('')}
    <p id="ingen" hidden>Ingen løp passer søket.</p>`

  return ramme(
    'Løpene i klubben',
    `<header class="band"><div class="inn">
      <div class="linje"><h1>Løpene i klubben</h1>${kodeskjema}</div>
      ${
        første
          ? fremst(første, grupper)
          : `<p class="tomt-arkiv">${
              innlogget
                ? 'Ingen løp ennå. Lag et under «Løp med klokka» i Oppsett i appen.'
                : 'Ingen åpne løp nå.'
            }</p>`
      }
    </div></header>
    <main class="inn">
      ${liste}
      ${
        innlogget
          ? ''
          : '<p class="merknad"><a href="/?til=%2Flop">Logg inn</a> for å laste opp spor og se alle løpene. Uten innlogging står et løp her først når kartet og sporene er åpne.</p>'
      }
    </main>
    <script>
      ;(function () {
        var sok = document.getElementById('sok')
        if (!sok) return
        sok.addEventListener('input', function () {
          var ord = sok.value.toLowerCase().split(/\\s+/).filter(Boolean)
          var noen = false
          ;[].forEach.call(document.querySelectorAll('li[data-sok]'), function (li) {
            var tekst = li.getAttribute('data-sok')
            var vis = ord.every(function (o) { return tekst.indexOf(o) >= 0 })
            // Uten et søk står det siste løpet bare øverst på sida.
            if (!ord.length && li.hasAttribute('data-fremst')) vis = false
            li.hidden = !vis
            if (vis) noen = true
          })
          ;[].forEach.call(document.querySelectorAll('.maned'), function (m) {
            m.hidden = !m.querySelector('li:not([hidden])')
          })
          document.getElementById('ingen').hidden = noen
        })
      })()
    </script>`,
  )
}

const TILBAKE = '<p class="tilbake"><a href="/lop">Alle løpene</a></p>'

export function løpsside(
  kode: string | null,
  løp: Klokkeløp | null,
  resultater: Løpsresultat[],
  valg: Løpssidevalg = { kanSes: false, innlogget: false, kanLasteOpp: false, eventor: false },
): string {
  if (!kode) return løpsarkiv([])
  if (løp && !erOffentlig(løp) && !valg.innlogget) {
    return ramme(
      løp.tittel,
      `<header class="band"><div class="inn">
      ${TILBAKE}
      <h1 class="tittel" ${ordlengde(løp.tittel)}>${tryggHtml(løp.tittel)}</h1>
      <p>Resultatene og sporene i dette løpet er bare for dem som er logget inn.</p>
      <p class="veier"><a class="knapp" href="/?til=${encodeURIComponent(`/lop/${kode}`)}">Logg inn</a></p>
    </div></header>`,
    )
  }
  if (!løp) {
    return ramme(
      'Resultater',
      `<header class="band"><div class="inn">
      ${TILBAKE}
      <h1 class="tittel">Fant ikke løpet</h1>
      <p>Koden ${tryggHtml(kode)} hører ikke til noe løp. Sjekk sifrene, og prøv igjen.</p>
      ${kodeskjema}
    </div></header>`,
    )
  }

  // Én tabell per klasse (`resultatgrupper`), med plassene innen klassen.
  // Brikketidene fra Eventor står foran klokka og fila for samme løper.
  // Klassene ingen har løpt, står sist: der er det ingenting å lese.
  const iFil = resultatgrupper(løp.løyper, medBrikketider(resultater))
  const grupper = [...iFil.filter((g) => g.resultater.length > 0), ...iFil.filter((g) => g.resultater.length === 0)]
  const løyper = grupper.map((gruppe, g) => klasseseksjon(gruppe, g, valg.kanSes, valg.åpent)).join('')
  const antall = grupper.reduce((n, g) => n + g.resultater.length, 0)

  const harDrag = løp.løyper.some((l) => l.drag?.length)
  const åpner = tryggHtml(tidspunkt(visesFra(løp)))
  // De to sidene i løpet, som i toppen av avspillingen (`avspillingsside` i App).
  const sider = `<nav class="sider" aria-label="Sidene i løpet">
      <span aria-current="page">Resultater</span>
      ${
        valg.kanSes
          ? '<button type="button" data-se>Kart og spor</button>'
          : `<span class="stengt" title="Kan ses fra ${åpner}">Kart og spor</span>`
      }
    </nav>`
  const tegnevalg = { bredde: 360, høyde: 230, ring: 9, strek: 2.2 }
  const kartet = valg.kanSes
    ? `<button type="button" class="tegning" id="se" data-se title="Se løypene i kartet, og spill av sporene">
        ${løypetegning(tegnetLøype(løp.løyper), tegnevalg)}<span>Se sporene</span></button>`
    : `<div class="tegning stengt">${lukketTegning(LUKKET)}</div>`
  const hopp =
    grupper.length > 1
      ? `<nav class="hopp" aria-label="Klassene">${grupper
          .map((gr, g) => `<a href="#g${g}">${tryggHtml(gr.navn)} <small>${gr.resultater.length}</small></a>`)
          .join('')}</nav>`
      : ''
  // Navnene som alt står i resultatene, til forslag når et spor lastes opp
  // for en annen.
  const navn = [...new Set(resultater.map((r) => r.navn))].sort((a, b) => a.localeCompare(b, 'nb'))
  const opplasting = valg.kanLasteOpp
    ? `<section>
      <h2>Last opp et spor</h2>
      <p>Løp du, eller en annen, uten klokkeappen? Last opp sporet (GPX eller FIT, for eksempel fra Garmin Connect
      eller Strava), så regnes tidene ut av det, og løperen kommer i resultatlista.</p>
      <form id="opplasting" class="opplasting">
        <label>Fornavn <input id="fornavn" name="fornavn" maxlength="40" list="navneliste" autocomplete="off" required /></label>
        <label>Etternavn <input id="etternavn" name="etternavn" maxlength="40" autocomplete="off" required /></label>
        <datalist id="navneliste">${navn.map((n) => `<option value="${tryggHtml(n)}"></option>`).join('')}</datalist>
        <label>Klasse <select id="loype" required>${grunnløyper(løp.løyper)
          .flatMap(({ navn: løypenavn, varianter }) => {
            // Er løypa gaflet, finner serveren gaflingen av sporet.
            const i = løp.løyper.indexOf(varianter[0])
            const klasser = varianter[0].klasser ?? []
            return klasser.length > 1
              ? klasser.map(
                  (k) =>
                    `<option value="${i}" data-klasse="${tryggHtml(k)}">${tryggHtml(k)} (${tryggHtml(løypenavn)})</option>`,
                )
              : [`<option value="${i}">${tryggHtml(klasser[0] ?? løypenavn)}</option>`]
          })
          .join('')}</select></label>
        <label>Fil <input id="fil" type="file" accept=".gpx,.fit" required /></label>
        <button type="submit">Last opp</button>
      </form>
      <p id="opp-melding" hidden></p>
      <details>
        <summary>Brikketider, puls og navn</summary>
        <p>Tidene fra et spor får merket <span class="fil">fil</span>. Står løperen alt i lista med brikketider, gjelder
        de, og sporet spilles av med dem: velg navnet slik det står. Skriv i fornavnet for å velge blant løperne som
        alt står her${valg.innlogget ? ' og medlemmene i klubben' : ''}.</p>
        <p>Løp du med klokkeappen, men uten puls? Last opp FIT- eller GPX-fila fra Garmin Connect (pakk ut zip-fila
        først). Sida kjenner igjen løpet og spør om pulsen skal legges til det, så det ikke blir en rad til.</p>
      </details>
    </section>`
    : valg.eventor
      ? `<section>
      <h2>Last opp et spor</h2>
      <p>Logg inn med brukeren din i Eventor, fra hvilken som helst klubb, for å laste opp et spor for deg selv
      eller en annen løper. Passordet går bare til Eventor og lagres ikke her.</p>
      <form id="eventor" class="opplasting">
        <label>Brukernavn i Eventor <input id="ev-bruker" autocomplete="username" required /></label>
        <label>Passord <input id="ev-passord" type="password" autocomplete="current-password" required /></label>
        <button type="submit">Logg inn</button>
      </form>
      <p id="ev-melding" class="feil" hidden></p>
      <p>Medlem i klubben? <a href="/?til=${encodeURIComponent(`/lop/${kode}`)}">Logg inn i appen</a>.</p>
    </section>`
      : `<section>
      <h2>Last opp et spor</h2>
      <p><a href="/?til=${encodeURIComponent(`/lop/${kode}`)}">Logg inn</a> for å laste opp et spor, for deg selv eller
      for en annen løper.</p>
    </section>`

  return ramme(
    løp.tittel,
    `<header class="band"><div class="inn lopet">
      <div class="om">
        ${TILBAKE}
        <h1 class="tittel" ${ordlengde(løp.tittel)}>${tryggHtml(løp.tittel)}</h1>
        <p class="omfang">${tryggHtml(ukedagOgDag(løpsdag(løp, resultater.map((r) => r.start))))}<br />
        ${antall === 0 ? 'Ingen har løpt ennå' : løpere(antall)}</p>
        ${sider}
        ${valg.kanSes ? '' : `<p class="venter">Kartet og sporene kan ses fra ${åpner}.</p>`}
        <p id="se-feil" class="feil" hidden></p>
      </div>
      ${kartet}
    </div></header>
    <main class="inn">
    <div id="resultater">${hopp}${løyper}</div>
    <div class="bunn">
    ${opplasting}
    <details class="forklaring">
      <summary>Slik leser du tabellen</summary>
      ${
        valg.kanSes
          ? `<p>Et trykk på et ${
              harDrag ? 'drag eller et strekk' : 'strekk'
            } øverst i tabellen åpner det i kartet, der sporene spilles av: hele løpet${
              harDrag ? ', ett drag om gangen' : ''
            } eller strekk for strekk.</p>`
          : ''
      }
      <p>Hver rute har strekktiden øverst, med plassen på strekket i det lille tallet, og sammenlagttiden ved posten
      under, med plassen der. Grønt er beste strekk. Jo mer oransje, desto mer tapte løperen mot den beste på strekket,
      og en rød strek under ruta er et anslått bom: strekket gikk mye tregere enn løperen ellers holdt mot de beste.
      «Bom» er de anslåtte bomtidene lagt sammen, og «Fart» er tiden per kilometer, regnet av løypelengden med rette
      strekk. Raden «Beste strekk» viser den beste tiden på hvert strekk og idealtiden så langt. «Tidstap» viser
      det samme som en graf: tiden bak idealløperen ved hver post.</p>
      ${
        grupper.some((g) => g.varianter.length > 1)
          ? `<p>Løypa er gaflet, og koden bak navnet er gaflingen løperen løp. Hvert strekk sammenlignes med dem som løp det
      samme strekket, og plassen underveis står ved postene alle gaflingene har. «Idealtid» og «Tidstap» regnes mot de
      beste på løperens egne strekk.</p>`
          : ''
      }
      ${
        grupper.some((g) => g.varianter.some((l) => l.drag))
          ? `<p>«Drag» viser tiden på hvert drag uten pausene, og dem lagt sammen. Et drag slutter når løperen er framme
      eller blir stående ved posten, og det neste begynner når hen løper derfra. Det leses av sporet, eller måles av
      klokka: uten noen av delene mangler dragene etter
      det første. Tidene i «Strekktider»
      og plassen er også uten pausene, når de er kjent.</p>`
          : ''
      }
      <p>Tiden ved en post er da løperen var nærmest den. Klokka stempler i kanten av ringen, og tiden rettes når
      sporet er sendt. Målet teller i det løperen kommer inn i ringen. * er stemplet for hånd. ≈ er funnet i sporet: klokka stemplet ikke posten, men sporet viser at løperen var
      der, innenfor radiusen eller høyst ${SLINGRING_M} meter utenfor. ‡ er rettet av
      arrangøren, og ✓ er godkjent av arrangøren uten tid. † er løpt med hjelp på klokka (pil eller kart); et slikt strekk teller ikke
      når beste strekk regnes ut. <span class="fil">fil</span> er tider regnet av et opplastet spor, og
      <span class="fil brikke">brikke</span> er tidene fra brikka, hentet fra resultatlista i Eventor${
        løp.brikketider ? ` ${tryggHtml(tidspunkt(løp.brikketider.hentet))}` : ''
      }. Sida oppdaterer seg selv hvert halve minutt.</p>
    </details>
    </div>
    </main>
    <script>${RESULTATSKRIPT}</script>
    <script>
      (function () {
        var kode = ${tryggJsonISkript(kode)}
        // Løypa øverst («Se sporene»), fanen «Kart og spor», strekkene og dragene i tabellene
        // åpner alle avspillingen; et strekk eller et drag åpner den rett i det.
        function les(knapp, navn) {
          try { return JSON.parse(knapp.getAttribute(navn) || 'null') } catch (e) { return null }
        }
        function åpne(knapp) {
          var st = les(knapp, 'data-strekk')
          var dr = les(knapp, 'data-drag')
          // Inne i appen («Som publikum» i Spor): appen bytter selv til
          // avspillingen, uten å forlate sida.
          if (window.parent !== window) {
            window.parent.postMessage({ type: 'lop-kart', strekk: st, drag: dr }, location.origin)
            return
          }
          knapp.disabled = true
          fetch('/api/lop/' + kode + '/visning', { method: 'POST', credentials: 'same-origin' })
            .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d } }) })
            .then(function (s) {
              if (!s.ok) throw new Error(s.d && s.d.error || 'Fikk ikke åpnet sporene.')
              // Adressen bærer alt: appen henter løpet selv (lopKartKode i App).
              var mål = '/lop/' + kode + '/kart'
              if (st) mål += '?loype=' + encodeURIComponent(st.løype) + '&strekk=' + encodeURIComponent(st.i)
              else if (dr) mål += '?loype=' + encodeURIComponent(dr.løype) + '&drag=' + encodeURIComponent(dr.nr)
              location.href = mål
            })
            .catch(function (e) {
              knapp.disabled = false
              var f = document.getElementById('se-feil')
              f.textContent = e.message
              f.hidden = false
            })
        }
        // På dokumentet: tabellene byttes ut når nye resultater kommer.
        document.addEventListener('click', function (e) {
          var knapp = e.target.closest && e.target.closest('[data-se], [data-strekk], [data-drag]')
          if (knapp) åpne(knapp)
        })
        // Nye resultater hvert halve minutt, uten å laste sida på nytt: skjemaet
        // for opplasting, rullingen og visningen som er valgt, skal stå.
        function oppdater() {
          if (document.hidden) return
          fetch(location.href, { credentials: 'same-origin', cache: 'no-store' })
            .then(function (r) { return r.ok ? r.text() : null })
            .then(function (html) {
              if (!html) return
              var ny = new DOMParser().parseFromString(html, 'text/html')
              var nye = ny.getElementById('resultater')
              var gamle = document.getElementById('resultater')
              if (!nye) return
              // Kartet og sporene er åpnet eller stengt siden sist: hele sida er en annen.
              var skriver = [].some.call(document.querySelectorAll('form input'), function (f) { return f.value })
              if (!skriver && !ny.querySelector('[data-se]') !== !document.querySelector('[data-se]')) {
                location.reload()
                return
              }
              if (nye.innerHTML === sist) return
              sist = nye.innerHTML
              var ruller = [].map.call(gamle.querySelectorAll('.rull'), function (r) { return r.scrollLeft })
              gamle.innerHTML = sist
              visResultater()
              ;[].forEach.call(gamle.querySelectorAll('.rull'), function (r, i) { r.scrollLeft = ruller[i] || 0 })
            })
            .catch(function () {})
        }
        var sist = document.getElementById('resultater').innerHTML
        setInterval(oppdater, 30000)
        document.addEventListener('visibilitychange', oppdater)
        // Fornavn og etternavn står hver for seg, så lappen i avspillingen
        // får de to første bokstavene i hvert (\`kortnavn\` i
        // src/lib/avspilling.ts). Forslagene er hele navn: medlemmene i
        // klubben fra Eventor (\`/api/medlemmer\`) og navnene i resultatene.
        // Velges et, deles det: det siste ordet blir etternavnet.
        var navnefelt = document.getElementById('fornavn')
        var etternavnfelt = document.getElementById('etternavn')
        var navneliste = document.getElementById('navneliste')
        var sist = ''
        if (navnefelt) navnefelt.addEventListener('input', function () {
          var q = navnefelt.value.trim()
          var valgt = [].some.call(navneliste.options, function (o) { return o.value === navnefelt.value })
          var ord = q.split(/\\s+/)
          if (valgt && ord.length > 1) {
            etternavnfelt.value = ord.pop()
            navnefelt.value = ord.join(' ')
            return
          }
          if (q.length < 2 || q === sist) return
          sist = q
          fetch('/api/medlemmer?q=' + encodeURIComponent(q), { credentials: 'same-origin' })
            .then(function (r) { return r.ok ? r.json() : null })
            .then(function (d) {
              if (!d || !d.tilgjengelig || q !== sist) return
              ;[].forEach.call(navneliste.querySelectorAll('option[data-medlem]'), function (o) { o.remove() })
              d.medlemmer.slice(0, 20).forEach(function (m) {
                var o = document.createElement('option')
                o.value = m.navn
                o.setAttribute('data-medlem', '')
                navneliste.appendChild(o)
              })
            })
            .catch(function () {})
        })
        var ev = document.getElementById('eventor')
        if (ev) ev.addEventListener('submit', function (e) {
          e.preventDefault()
          var knapp = ev.querySelector('button')
          var melding = document.getElementById('ev-melding')
          knapp.disabled = true
          fetch('/api/lop/' + kode + '/eventor', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              brukernavn: document.getElementById('ev-bruker').value,
              passord: document.getElementById('ev-passord').value,
            }),
          })
            .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d } }) })
            .then(function (s) {
              if (!s.ok) throw new Error(s.d && s.d.error || 'Fikk ikke logget inn.')
              location.reload()
            })
            .catch(function (e) {
              knapp.disabled = false
              melding.textContent = e.message
              melding.hidden = false
            })
        })
        var skjema = document.getElementById('opplasting')
        if (skjema) skjema.addEventListener('submit', function (e) {
          e.preventDefault()
          var fil = document.getElementById('fil').files[0]
          var melding = document.getElementById('opp-melding')
          if (!fil) return
          var knapp = skjema.querySelector('button')
          melding.hidden = false
          var loype = document.getElementById('loype')
          var klasse = loype.options[loype.selectedIndex].getAttribute('data-klasse')
          var q = '?l=' + encodeURIComponent(loype.value) +
            (klasse ? '&k=' + encodeURIComponent(klasse) : '') +
            '&navn=' + encodeURIComponent(
              document.getElementById('fornavn').value.trim() + ' ' + document.getElementById('etternavn').value.trim()
            ) +
            '&filnavn=' + encodeURIComponent(fil.name)
          function valg(tekst, ekstra) {
            var b = document.createElement('button')
            b.type = 'button'
            b.textContent = tekst
            b.addEventListener('click', function () { last(ekstra) })
            return b
          }
          // Klokkeappen har alt sendt løpet: pulsen til det, eller en egen rad?
          function spor(samme) {
            var start = new Date(samme.start)
            melding.className = ''
            melding.textContent = 'Fila er fra det samme løpet som sporet klokka sendte for ' + samme.navn +
              (samme.løype ? ' i ' + samme.løype : '') + ', kl. ' +
              start.toLocaleTimeString('nb', { hour: '2-digit', minute: '2-digit' }) +
              '. Vil du legge pulsen fra fila til det løpet? Bare pulsen lagres, og publikum ser den ikke.'
            var knapper = document.createElement('span')
            knapper.className = 'valg'
            knapper.appendChild(valg('Legg til pulsen', '&puls=' + encodeURIComponent(samme.id)))
            knapper.appendChild(valg('Nei, lag en egen rad', '&ny=1'))
            melding.appendChild(knapper)
          }
          function last(ekstra) {
            knapp.disabled = true
            melding.className = ''
            melding.textContent = 'Laster opp …'
            fetch('/api/lop/' + kode + '/spor' + q + ekstra, { method: 'POST', body: fil, credentials: 'same-origin' })
              .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d } }) })
              .then(function (s) {
                if (!s.ok && s.d && s.d.code === 'samme-løp' && s.d.samme) {
                  knapp.disabled = false
                  spor(s.d.samme)
                  return
                }
                if (!s.ok) throw new Error(s.d && s.d.error || 'Fikk ikke lastet opp sporet.')
                if (s.d.puls) {
                  knapp.disabled = false
                  skjema.reset()
                  melding.textContent = 'Pulsen er lagt til. Den står i grafen med fart og puls i avspillingen.'
                  return
                }
                location.reload()
              })
              .catch(function (e) {
                knapp.disabled = false
                melding.className = 'feil'
                melding.textContent = e.message
              })
          }
          last('')
        })
      })()
    </script>`,
  )
}

/**
 * Skriften i titlene (Schibsted Grotesk, OFL), i `public/skrifter/`. Slippes
 * forbi innloggingen i `sikkerhet.ts`. Tidene og brødteksten bruker skriften
 * enheten har.
 */
const SKRIFT = '/skrifter/schibsted-grotesk-1.woff2'

/**
 * Sida rundt: et gult felt øverst (`.band`), som åpent terreng på kartet, med
 * løypetrykket i lilla, og det som skal leses, på hvitt under.
 */
function ramme(tittel: string, innhold: string): string {
  return `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#ffc53d" media="(prefers-color-scheme: light)" />
<meta name="theme-color" content="#38290a" media="(prefers-color-scheme: dark)" />
<meta name="robots" content="noindex" />
<meta name="referrer" content="no-referrer" />
<link rel="icon" href="/favicon.png" sizes="48x48" />
<link rel="preload" href="${SKRIFT}" as="font" type="font/woff2" crossorigin />
<title>${tryggHtml(tittel)}</title>
<style>
  @font-face { font-family: "Schibsted Grotesk"; src: url("${SKRIFT}") format("woff2"); font-weight: 400 900; font-display: swap; }
  /* Lys og mørk etter innstillingen på enheten, som appen. */
  :root {
    color-scheme: light dark;
    --bg: #fff; --flate: #fff; --flate2: #f8f8fa; --tekst: #16161a; --tekst2: #3d3d49;
    --svak: #5c5c6b; --svakere: #767685; --svakest: #a4a4b0; --kant: #cfcfd8; --linje: #e6e6ec; --linje-svak: #f1f1f5;
    --veksler: #ececf1;
    --aksent: #7a1fa2; --knapp: #7a1fa2; --aksent-bg: #ede3f3; --aksent-kant: #ddcde8;
    --fokus: #f1e7f7; --hover: #faf6fc; --blaa: #1d5a8c; --blaa-bg: #e1eef8;
    --feil: #b3261e; --feil-bg: #fbe4e2; --bom: #d8473b; --best: #0a6b34; --best-bg: #dff3e5;
    --tapfarge: #f47230; --tapstyrke: 0.4;
    /* Kartet: åpent terreng, halvåpent, og løypetrykket. */
    --kart: #ffc53d; --kart-lys: #ffedc2; --kart-tekst: #16161a; --kart-svak: #533c00; --trykk: #a5008f;
    --kart-veksler: rgb(0 0 0 / 0.1); --kart-valgt: #fff;
    /* Lengden på det lengste ordet i tittelen (ordlengde). */
    --ord: 6;
    --s0: #257de0; --s1: #f47230; --s2: #00b894; --s3: #f2a600; --s4: #ee7fac; --s5: #008a17; --s6: #6a4ce2; --s7: #ec4647;
    --sgraa: #b4b4c0;
    --tittel: "Schibsted Grotesk", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    --side: max(clamp(1rem, 4vw, 3rem), env(safe-area-inset-left), env(safe-area-inset-right));
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #141418; --flate: #141418; --flate2: #1c1c22; --tekst: #ececf1; --tekst2: #c9c9d3;
      --svak: #a3a3b2; --svakere: #8b8b9b; --svakest: #63636f; --kant: #3d3d48; --linje: #2a2a32; --linje-svak: #222229;
      --veksler: #26262e;
      --aksent: #d39cf0; --knapp: #8e35b8; --aksent-bg: #3a2547; --aksent-kant: #47355a;
      --fokus: #35273f; --hover: #1e1a24; --blaa: #8cc4f0; --blaa-bg: #1d3347;
      --feil: #ff8a80; --feil-bg: #4a1f1c; --bom: #ff6b5e; --best: #6fd394; --best-bg: #17361f;
      --tapfarge: #e76624; --tapstyrke: 0.45;
      --kart: #38290a; --kart-lys: #2b220f; --kart-tekst: #fff3d6; --kart-svak: #d8bf8a; --trykk: #f58ae6;
      --kart-veksler: rgb(255 255 255 / 0.12); --kart-valgt: #5a4517;
      --s0: #338ced; --s1: #e76624; --s2: #00a888; --s3: #d28e05; --s4: #e24d8b; --s5: #0aac23; --s6: #9887ef; --s7: #eb6263;
      --sgraa: #5f5f6c;
    }
  }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  body { margin: 0; background: var(--bg); color: var(--tekst);
    font: 15px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .inn { max-width: 74rem; margin: 0 auto; padding-inline: var(--side); }
  /* Strekktabellene er brede: resultatsida bruker mer av en stor skjerm. */
  body:has(#resultater) .inn { max-width: 96rem; }
  h1, h2, h3 { margin: 0; font-family: var(--tittel); font-weight: 700; line-height: 1.15; letter-spacing: -0.01em; word-spacing: 0.06em; }
  p { margin: 0 0 0.75rem; max-width: 70ch; }
  a { color: var(--aksent); }
  :focus-visible { outline: 3px solid var(--aksent); outline-offset: 2px; border-radius: 4px; }
  .feil { color: var(--feil); }

  button, .knapp { display: inline-block; font: inherit; font-weight: 600; padding: 0.55rem 1rem; border: 0; border-radius: 8px;
    background: var(--knapp); color: #fff; text-decoration: none; cursor: pointer; }
  button:hover, .knapp:hover { filter: brightness(1.12); }
  button:disabled { opacity: 0.6; }
  .knapp.lett { background: none; color: var(--kart-tekst); box-shadow: inset 0 0 0 2px currentColor; }
  input, select { min-height: 2.75rem; font: inherit; font-size: 1rem; padding: 0.5rem 0.6rem; border: 1px solid var(--kant); border-radius: 8px;
    background: var(--flate); color: var(--tekst); }

  /* Det gule feltet øverst. */
  .band { background: var(--kart); color: var(--kart-tekst); padding: max(1.25rem, env(safe-area-inset-top)) 0 2.25rem; }
  .band .feil { color: inherit; font-weight: 700; }
  .band :focus-visible { outline-color: var(--kart-tekst); }
  .om { container-type: inline-size; }
  .tittel { font-size: min(clamp(2rem, 1.3rem + 2.6vw, 3.25rem), 100cqi / (var(--ord) * 0.58)); margin-bottom: 0.6rem; font-weight: 800; line-height: 1.02; letter-spacing: -0.025em;
    text-wrap: balance; overflow-wrap: break-word; }
  .omfang, .venter { color: var(--kart-svak); }
  .veier { display: flex; flex-wrap: wrap; gap: 0.6rem; margin: 0; }
  .tilbake { margin: 0 0 1.25rem; }
  .tilbake a { color: var(--kart-svak); font-weight: 600; text-decoration: none; }
  .tilbake a::before { content: ""; display: inline-block; width: 0.5em; height: 0.5em; margin-right: 0.45em; vertical-align: 0.08em;
    border: solid currentColor; border-width: 0 0 2px 2px; transform: rotate(45deg); }
  .tilbake a:hover { text-decoration: underline; }
  .kodefelt { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  .kodefelt label { color: var(--kart-svak); }
  .kodefelt input { width: 6.2rem; border-color: transparent; font-variant-numeric: tabular-nums; }
  .loype { display: block; width: 100%; height: auto; color: var(--trykk); }

  /* Arkivet: det siste løpet stort, resten måned for måned. */
  .linje { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.5rem; }
  .linje h1 { font-size: 1.15rem; }
  .fremst { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); grid-template-areas: "om tegning" "svar tegning";
    grid-template-rows: auto 1fr; gap: 1.5rem 3rem; margin-top: 2.75rem; }
  .fremst .om { grid-area: om; }
  .fremst .svar { grid-area: svar; }
  .fremst .tegning { grid-area: tegning; align-self: center; }
  .tegning.stengt .loype { width: 7.5rem; margin: 0 auto; }
  .fremst .tegning p { text-align: center; margin: 0 auto; color: var(--kart-svak); }
  .fremst h2 { font-size: min(clamp(2.4rem, 1.2rem + 4.4vw, 4.5rem), 100cqi / (var(--ord) * 0.58)); font-weight: 800; line-height: 0.98; letter-spacing: -0.03em;
    text-wrap: balance; overflow-wrap: break-word; margin-bottom: 0.75rem; }
  .fremst h2 a { color: inherit; text-decoration: none; }
  .fremst h2 a:hover { text-decoration: underline; text-decoration-thickness: 0.06em; text-underline-offset: 0.1em; }
  .nar { font-weight: 600; margin-bottom: 0.4rem; }
  .fremst p.omfang, .fremst p.na { margin-bottom: 0.25rem; }
  .band .na { font-weight: 600; }
  .pall { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 1.25rem 2.5rem; margin-bottom: 1.5rem; }
  .pall h3 { font-size: 1rem; margin-bottom: 0.3rem; }
  .pall ol { margin: 0; padding: 0; list-style: none; }
  .pall li { display: flex; align-items: baseline; gap: 0.5rem; padding: 0.3rem 0; border-top: 1px solid rgb(from var(--kart-tekst) r g b / 0.18); }
  .pall li::before { content: attr(value) "."; color: var(--kart-svak); font-variant-numeric: tabular-nums; }
  .pall li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pall li strong { font-variant-numeric: tabular-nums; }
  .resten { color: var(--kart-svak); margin-top: -0.75rem; }
  .tomt-arkiv { margin: 2.5rem 0 1rem; font-size: 1.1rem; }

  .listehode { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem 1.5rem; margin: 2.25rem 0 0; }
  .listehode h2 { font-size: 1.6rem; font-weight: 800; }
  input.sok { flex: 0 1 22rem; }
  .maned { margin-top: 1.75rem; }
  .maned h3 { font-size: 1rem; color: var(--svak); padding-bottom: 0.4rem; }
  ul.arkiv { list-style: none; margin: 0; padding: 0; }
  ul.arkiv li { border-top: 1px solid var(--linje); }
  ul.arkiv a { display: grid; grid-template-columns: 6rem 3rem minmax(0, 1fr) 6.5rem 5.5rem; align-items: center; gap: 0 1.25rem;
    padding: 0.6rem 0; text-decoration: none; color: inherit; }
  ul.arkiv .loype { background: var(--kart-lys); border-radius: 4px; }
  ul.arkiv time { line-height: 1.1; color: var(--svak); }
  ul.arkiv time b { display: block; font: 700 1.6rem/1 var(--tittel); color: var(--tekst); }
  ul.arkiv .hva { min-width: 0; }
  ul.arkiv .hva > * { display: block; }
  ul.arkiv strong { font: 700 1.15rem/1.25 var(--tittel); }
  ul.arkiv a:hover strong { color: var(--aksent); text-decoration: underline; text-underline-offset: 0.15em; }
  ul.arkiv .klasser { color: var(--svak); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  ul.arkiv .na { color: var(--aksent); font-weight: 600; font-size: 0.9rem; }
  ul.arkiv .tall { text-align: right; font-variant-numeric: tabular-nums; color: var(--svak); }
  .merknad { margin: 2rem 0 0; color: var(--svak); }

  /* Resultatsida. */
  .lopet { display: flex; align-items: end; justify-content: space-between; gap: 2rem; }
  .lopet .om { flex: 1; min-width: 0; }
  .lopet .omfang { margin: 0 0 1.25rem; }
  .lopet .venter { margin: 0.75rem 0 0; }
  .lopet .tegning { flex: 0 1 22rem; }
  button.tegning { padding: 0; background: none; color: var(--kart-tekst); text-align: center; }
  button.tegning span { display: inline-block; margin-top: 0.35rem; text-decoration: underline; text-underline-offset: 0.2em; }
  button.tegning:hover { filter: none; }
  button.tegning:hover .loype { stroke-width: 3; }
  /* De to sidene i løpet: samme veksler som øverst i avspillingen. */
  nav.sider { display: inline-flex; padding: 3px; gap: 2px; border-radius: 11px; background: var(--kart-veksler); }
  nav.sider > * { font: inherit; font-weight: 600; padding: 0.45rem 0.95rem; border: 0; border-radius: 8px; background: none;
    color: var(--kart-tekst); }
  nav.sider [aria-current] { background: var(--kart-valgt); }
  nav.sider button:hover { background: var(--kart-veksler); filter: none; }
  nav.sider .stengt { color: var(--kart-svak); opacity: 0.75; cursor: not-allowed; }
  nav.hopp { display: flex; flex-wrap: wrap; gap: 0.25rem 1.4rem; padding: 1rem 0 0; }
  nav.hopp a { padding: 0.3rem 0; font-weight: 600; text-decoration: none; }
  nav.hopp a:hover { text-decoration: underline; text-underline-offset: 0.2em; }
  nav.hopp small { font-weight: 400; color: var(--svakere); }
  .fil { display: inline-block; font-size: 0.7rem; font-weight: 600; padding: 0 0.35rem; border-radius: 4px;
    background: var(--aksent-bg); color: var(--aksent); vertical-align: middle; }
  .fil.brikke { background: var(--blaa-bg); color: var(--blaa); }
  .bunn { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 26rem), 1fr)); gap: 2rem 4rem; align-items: start;
    margin-top: 3rem; padding-top: 1.5rem; border-top: 1px solid var(--linje); color: var(--svak); }
  .bunn h2, details.forklaring summary { font: 700 1.15rem/1.3 var(--tittel); color: var(--tekst); margin: 0 0 0.6rem; }
  summary { cursor: pointer; }
  .bunn details details, .bunn section details { margin-top: 1rem; }
  .bunn section details p { margin-top: 0.5rem; }
  form.opplasting { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem; }
  form.opplasting label { display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.9rem; max-width: 100%; }
  form.opplasting input, form.opplasting select { max-width: 100%; }
  #opp-melding { margin-top: 0.75rem; color: var(--tekst); }
  #opp-melding.feil { color: var(--feil); }
  #opp-melding .valg { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.6rem; }
  #opp-melding .valg button + button { background: none; color: var(--aksent); box-shadow: inset 0 0 0 1px var(--aksent-kant); }
  footer.personvern { margin-block: 3rem 2rem; font-size: 0.9rem; }
  footer.personvern a { color: var(--svak); }
  ${RESULTATSTIL}

  /* Det siste løpet tegnes fra start til mål når sida åpnes. */
  @media (prefers-reduced-motion: no-preference) {
    .animert .strek { stroke-dasharray: 1; animation: strek 0.18s linear both; animation-delay: calc(0.15s + var(--n) * 1.5s); }
    .animert .post { animation: post 0.2s ease-out both; animation-delay: calc(0.1s + var(--n) * 1.5s); }
    @keyframes strek { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
    @keyframes post { from { opacity: 0; } to { opacity: 1; } }
  }
  @media (max-width: 760px) {
    .band { padding-bottom: 1.5rem; }
    .fremst { grid-template-columns: minmax(0, 1fr); grid-template-areas: "om" "tegning" "svar"; grid-template-rows: none; gap: 1rem; margin-top: 1.5rem; }
    .fremst .tegning { justify-self: center; width: min(100%, 22rem); }
    .fremst .tegning .loype { max-height: 13rem; }
    .stengt .loype { display: none; }
    .fremst .tegning.stengt { width: auto; justify-self: start; }
    .fremst .tegning.stengt p { text-align: left; }
    input.sok { flex: 1 1 100%; }
    ul.arkiv a { grid-template-columns: 4.25rem 2.3rem minmax(0, 1fr); gap: 0 0.75rem; }
    ul.arkiv .loype, ul.arkiv time { grid-row: 1 / span 2; }
    ul.arkiv time b { font-size: 1.3rem; }
    ul.arkiv .tall:not(:last-child) { display: none; }
    ul.arkiv .tall { grid-column: 3; text-align: left; }
    .lopet { align-items: start; gap: 0.75rem; }
    .lopet .tegning { flex: 0 0 6rem; margin-top: 2.5rem; }
    .lopet .tegning.stengt { display: none; }
    .lopet .loype, button.tegning:hover .loype { stroke-width: 5; }
    button.tegning span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
</style>
</head>
<body>
  ${innhold}
  <footer class="inn personvern"><a href="/personvern" target="_top">Personvern</a></footer>
</body>
</html>
`
}
