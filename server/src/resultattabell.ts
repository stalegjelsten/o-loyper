import {
  besøksrekkefølge,
  erPoengløp,
  postmerke,
  dragliste,
  grunnløype,
  type Dragresultat,
  type Løpspost,
  type Løpsløype,
  type Løpsresultat,
  minuttTekst,
  type Resultatgruppe,
  type Sammenlignet,
  sammenlign,
  stemplingsposter,
  tidTekst,
} from '../../src/lib/klokkelop.ts'
import {
  kolonneFor,
  type Strekkanalyse,
  strekkanalyse,
  type Strekkolonne,
  strekkolonner,
} from '../../src/lib/strekkanalyse.ts'
import { tryggHtml } from './innlogging.ts'

/**
 * Resultatene for én klasse på resultatsida (`løpsside`): en linje om løypa og
 * hvor langt klassen er kommet, strekktabellen og grafen over tiden bak idealløperen, med en veksler
 * mellom de to. Analysen er `strekkanalyse` i `src/lib/strekkanalyse.ts`.
 */

/**
 * Seriefargene i grafen, i fast rekkefølge etter resultatlista: fargen følger
 * løperen. De etter den åttende er grå.
 */
export const SERIEFARGER = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']

const farge = (n: number) => (n < SERIEFARGER.length ? `var(--s${n})` : 'var(--sgraa)')

/** Strekklengdene i meter (rett linje), fra forrige post eller start. `null` uten start. */
export function strekklengder(poster: Løpspost[]): (number | null)[] {
  const ut: (number | null)[] = []
  let forrige: Løpspost | null = null
  for (const p of poster) {
    if (p[3] !== 's') ut.push(forrige ? meter(forrige, p) : null)
    forrige = p
  }
  return ut
}

function meter(a: Løpspost, b: Løpspost): number {
  const r = (g: number) => (g * Math.PI) / 180
  const dLat = r(b[1] - a[1])
  const dLon = r(b[2] - a[2])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[1])) * Math.cos(r(b[1])) * Math.sin(dLon / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

const km = (m: number) => (m / 1000).toFixed(1).replace('.', ',')
const lengdetekst = (m: number) => (m >= 1000 ? `${km(m)} km` : `${Math.round(m / 10) * 10} m`)
/** «6:12 min/km». */
const fart = (sPerKm: number) => `${tidTekst(sPerKm)}<span class="enhet">/km</span>`

/** `åpent`: koden slipper fortsatt inn, så plassen løypa har på klokka, er til nytte. */
export function klasseseksjon(gruppe: Resultatgruppe, g: number, kanSes: boolean, åpent = false): string {
  if (erPoengløp(gruppe.løype)) return poengseksjon(gruppe, g, åpent)
  const { løype, indeks: i, navn: gruppenavn, klasse, resultater, varianter } = gruppe
  const gaflet = varianter.length > 1
  // Kolonnene i en gaflet løype er plassene i den lengste gaflingen.
  const lengst = varianter.reduce((a, b) => (b.poster.length > a.poster.length ? b : a), løype)
  const poster = stemplingsposter(gaflet ? lengst : løype)
  const kolonner = gaflet ? strekkolonner(varianter) : null
  const tabell = sammenlign(resultater, null, varianter)
  const analyse = strekkanalyse(tabell, løype.lengde, varianter)
  const lengder = strekklengder(gaflet ? lengst.poster : løype.poster)
  const drag = dragliste(resultater, varianter)
  const løypenavn = løype.gafling?.navn ?? løype.navn
  const km1 = varianter.map((l) => l.lengde).filter((m) => m > 0)
  const spenn = km1.length > 0 ? [...new Set([Math.min(...km1), Math.max(...km1)].map(km))].join('–') : ''
  const iMål = tabell.filter((s) => s.plass !== null).length
  const ute = tabell.filter((s) => s.status === 'underveis').length
  const uten = tabell.length - iMål - ute
  const idealtid = analyse.ideal.at(-1) ?? null

  const meta = [
    klasse && klasse !== løypenavn ? tryggHtml(løypenavn) : '',
    spenn ? `${spenn} km` : '',
    `${poster.filter((p) => p[3] !== 'm').length} poster`,
    gaflet ? `${varianter.length} gaflinger` : åpent ? `løype ${i + 1} på klokka` : '',
  ]
  const stilling = [
    `${iMål} i mål`,
    ute ? `${ute} ute` : '',
    uten ? `${uten} uten plass` : '',
    idealtid !== null && iMål > 1
      ? `<span title="Beste strekktid på hvert strekk, lagt sammen">idealtid ${tidTekst(idealtid)}</span>`
      : '',
  ]
  if (tabell.length === 0) return tomSeksjon(g, gruppenavn, meta)

  const veksler = `<div class="visning" role="tablist" aria-label="Visning">
        ${drag ? '<button type="button" role="tab" aria-selected="true" data-vis="drag">Drag</button>' : ''}
        <button type="button" role="tab" aria-selected="${!drag}" data-vis="tabell">Strekktider</button>
        <button type="button" role="tab" aria-selected="false" data-vis="graf">Tidstap</button>
      </div>`

  return `<section id="g${g}" class="klasse">
      ${klassehode(gruppenavn, meta, stilling, veksler)}
      ${drag ? `<div class="panel" data-panel="drag">${dragtabell(drag, grunnløype(løype), kanSes)}</div>` : ''}
      <div class="panel" data-panel="tabell"${drag ? ' hidden' : ''}>${strekktabell(poster, lengder, analyse, løype.id, kanSes, varianter, kolonner)}</div>
      <div class="panel" data-panel="graf" hidden>${graf(poster, analyse)}</div>
    </section>`
}

const ramse = (deler: string[]) => deler.filter(Boolean).join(', ')

/** Navnet på klassen, løypa og hvor langt klassen er kommet, med veksleren til høyre. */
const klassehode = (navn: string, meta: string[], stilling: string[], veksler = '') => `<header class="klassehode">
        <h2>${tryggHtml(navn)}</h2>
        <p>${ramse(meta)}<br />${ramse(stilling)}</p>
        ${veksler}
      </header>`

/** En klasse ingen har løpt: bare en linje. */
const tomSeksjon = (g: number, navn: string, meta: string[]) =>
  `<section id="g${g}" class="klasse tom"><h2>${tryggHtml(navn)}</h2><p>${ramse(meta)}. Ingen har løpt den ennå.</p></section>`

/**
 * Resultatene i en poengløype: etter poengsummen, med trekket for tid over
 * makstida, og for hver post når løperen tok den og som nummer hvor mange
 * (rekkefølgen er løperens egen).
 */
function poengseksjon(gruppe: Resultatgruppe, g: number, åpent: boolean): string {
  const { løype, indeks: i, navn: gruppenavn, klasse, resultater } = gruppe
  const regler = løype.poeng!
  const poster = stemplingsposter(løype)
  const tabell = sammenlign(resultater, løype)
  const iMål = tabell.filter((s) => s.plass !== null).length
  const ute = tabell.filter((s) => s.status === 'underveis').length
  const uten = tabell.length - iMål - ute
  const maks = regler.verdier.reduce((a, b) => a + b, 0)
  const meta = [
    klasse && klasse !== løype.navn ? tryggHtml(løype.navn) : '',
    'poengløype',
    `${poster.filter((p) => p[3] !== 'm').length} poster`,
    `${maks} p i alt`,
    `makstid ${minuttTekst(regler.makstid)}`,
    åpent ? `løype ${i + 1} på klokka` : '',
  ]
  const stilling = [`${iMål} i mål`, ute ? `${ute} ute` : '', uten ? `${uten} uten plass` : '']
  if (tabell.length === 0) return tomSeksjon(g, gruppenavn, meta)
  const regeltekst = `Postene tas i den rekkefølgen løperen vil, innen ${minuttTekst(regler.makstid)}. ${
    regler.trekk > 0 ? `For sent i mål: −${regler.trekk} p per påbegynte minutt.` : 'Ingen trekk for å komme for sent.'
  }${regler.grense !== null ? ` Mer enn ${regler.grense} min for sent teller ikke.` : ''}`

  const topp = poster
    .map(
      (p, n) =>
        `<th scope="col"><span class="strekkhode">${p[3] === 'm' ? 'Mål' : tryggHtml(p[0])}${
          p[3] === 'm' ? '' : `<small>${regler.verdier[n] ?? 0} p</small>`
        }</span></th>`,
    )
    .join('')

  const rader = tabell
    .map((s, n) => {
      const r = s.resultat
      const p = s.poeng!
      const rekke = besøksrekkefølge(r)
      const sum =
        s.status === 'underveis'
          ? `<span class="svak">${p.poeng} p …</span>`
          : `<strong>${p.sum} p</strong><small>${
              p.trekk > 0 ? `${p.poeng} − ${p.trekk}` : s.poeng?.bak ? `−${s.poeng.bak}` : '&nbsp;'
            }</small>`
      const tid =
        p.tid !== null
          ? `${tidTekst(p.tid)}${p.over > 0 ? `<small>+${tidTekst(p.over)} over</small>` : ''}`
          : '<span class="svak">–</span>'
      const celler = r.tider
        .map((t, k) => {
          const merke = postmerke(r, k)
          if (t === null) return `<td class="tom">${merke ? merkeHtml(merke) : '–'}</td>`
          const nr = rekke.indexOf(k) + 1
          const hjelp = s.strekk[k]?.hjelp ? '<span class="merke" title="Løpt med hjelp på klokka">†</span>' : ''
          const manuell = merkeHtml(merke)
          return `<td title="${tryggHtml(
            `${poster[k]?.[3] === 'm' ? 'Mål' : `Post ${poster[k]?.[0] ?? ''}`}: ${tidTekst(t)}, nr. ${nr} i rekkefølgen`,
          )}"><span class="st">${poster[k]?.[3] === 'm' ? '' : `${nr}.`}${manuell}${hjelp}</span><small>${tidTekst(
            t,
          )}</small></td>`
        })
        .join('')
      return `<tr data-loper="${n}">
        <th scope="row"><span class="navnecelle">${plassmerke(s)}<span class="navn"><span class="navnelinje"><span class="prikk" style="background:${farge(
          n,
        )}"></span>${navnedeler(r.navn)}</span><small class="under">${r.klubb ? tryggHtml(r.klubb) : ''}${kildemerke(
          s,
        )}</small></span></span></th>
        <td class="sum">${sum}</td>
        <td class="sum">${tid}</td>
        <td class="fart">${p.antall}</td>
        ${celler}
      </tr>`
    })
    .join('')

  return `<section id="g${g}" class="klasse">
      ${klassehode(gruppenavn, meta, stilling)}
      <p class="regler">${regeltekst}</p>
      <div class="rull"><table class="resultater">
      <thead><tr>
        <th scope="col" class="hode-navn">Navn</th>
        <th scope="col" class="sum">Poeng</th>
        <th scope="col" class="sum">Tid</th>
        <th scope="col" class="fart" title="Poster tatt">Poster</th>
        ${topp}
      </tr></thead>
      <tbody>${rader}</tbody>
    </table></div>
    </section>`
}

function plassmerke(s: Sammenlignet): string {
  if (s.plass !== null) {
    return `<span class="plass${s.plass <= 3 ? ` p${s.plass}` : ''}">${s.plass}</span>`
  }
  if (s.status === 'underveis') return '<span class="plass ute" title="Er ute i løypa">ute</span>'
  const merke = (tekst: string, hvorfor: string) => `<span class="plass mp" title="${hvorfor}">${tekst}</span>`
  if (!s.resultat.ferdig) return merke('ut', 'Ikke i mål: klokka har ikke gitt lyd fra seg på over fire timer')
  if (s.poeng) return s.poeng.forSent ? merke('sent', 'For sent i mål') : merke('ut', 'Ikke i mål')
  return s.resultat.tider.some((t) => t === null)
    ? merke('mp', 'Mangler en eller flere poster')
    : merke('fri', 'Postene er tatt i en annen rekkefølge enn løypa har')
}

/**
 * Navnet som fornavn og etternavn hver for seg (det siste ordet er
 * etternavnet), så en smal kolonne på telefon kan korte inn begge, og hele
 * navnet står i `title`.
 */
function navnedeler(navn: string): string {
  const ord = navn.trim().split(/\s+/)
  const etter = ord.length > 1 ? ord.pop()! : ''
  const før = ord.join(' ')
  return `<span class="navnetekst" title="${tryggHtml(navn)}"><span class="fornavn">${tryggHtml(før)}</span>${
    etter ? ` <span class="etternavn">${tryggHtml(etter)}</span>` : '<span class="etternavn"></span>'
  }</span>`
}

const merkeHtml = (m: ReturnType<typeof postmerke>) =>
  m ? `<span class="merke" title="${m.tekst}">${m.tegn}</span>` : ''

/** Variantkoden ved navnet, når løypa er gaflet. */
function gaflingsmerke(r: Løpsresultat): string {
  if (!r.gafling) return ''
  const valgt = r.valgtGafling
    ? `Løperen valgte ${tryggHtml(r.valgtGafling)} på klokka, men sporet viser ${tryggHtml(r.gafling.kode)}`
    : 'Gaflingen løperen løp'
  return ` <span class="fil gafling" title="${valgt}">${tryggHtml(r.gafling.kode)}${r.valgtGafling ? '≈' : ''}</span>`
}

/**
 * Tidene på hvert drag i en intervalløype, uten pausene, og dem lagt sammen.
 * `løypeId` er løypa i løypefila: draget er det samme i alle gaflingene. Med
 * kartet åpent (`kanSes`) er hvert drag en vei rett inn i avspillingen av det.
 */
function dragtabell(rader: Dragresultat[], løypeId: string, kanSes: boolean): string {
  if (rader.length === 0) return '<p class="tomt">Ingen drag ennå.</p>'
  const antall = rader[0].drag.length
  const beste = Array.from({ length: antall }, (_, i) =>
    Math.min(...rader.map((x) => x.drag[i].tid ?? Infinity)),
  )
  return `<div class="rull"><table class="resultater">
      <thead><tr>
        <th scope="col" class="hode-navn">Navn</th>
        <th scope="col" class="sum" title="Dragene lagt sammen, uten pausene">Sum</th>
        ${beste
          .map((_, i) =>
            kanSes
              ? `<th scope="col"><button type="button" class="strekk" data-drag="${tryggHtml(
                  JSON.stringify({ løype: løypeId, nr: i }),
                )}" title="Se draget i kartet">Drag ${i + 1}</button></th>`
              : `<th scope="col"><span class="strekkhode">Drag ${i + 1}</span></th>`,
          )
          .join('')}
      </tr></thead>
      <tbody>${rader
        .map(
          (x) => `<tr>
        <th scope="row"><span class="navnecelle"><span class="plass${
          x.plass !== null && x.plass <= 3 ? ` p${x.plass}` : ''
        }">${x.plass ?? '–'}</span><span class="navn"><span class="navnelinje">${navnedeler(
          x.resultat.navn,
        )}</span><small class="under">${gaflingsmerke(x.resultat)}</small></span></span></th>
        <td class="sum">${x.sum === null ? '<span class="svak">–</span>' : `<strong>${tidTekst(x.sum)}</strong>`}</td>
        ${x.drag
          .map((d, i) => {
            if (d.tid === null) return '<td class="tom">–</td>'
            const andel = beste[i] > 0 && d.bak ? Math.min(1, d.bak / beste[i]) : 0
            return `<td${d.plass === 1 ? ' class="best"' : andel > 0 ? ` style="--tap:${Math.round(andel * 100)}%"` : ''}><span class="st">${tidTekst(
              d.tid,
            )}<sup>${d.plass}</sup></span><small>${d.bak ? `+${tidTekst(d.bak)}` : '&nbsp;'}</small></td>`
          })
          .join('')}
      </tr>`,
        )
        .join('')}</tbody>
    </table></div>`
}

function kildemerke(s: Sammenlignet): string {
  const r = s.resultat
  if (r.kilde === 'fil') {
    return ` <span class="fil" title="Tidene er regnet av et opplastet spor${
      r.lastetOppAv ? `, lastet opp av ${tryggHtml(r.lastetOppAv)}` : ''
    }">fil</span>`
  }
  if (r.kilde === 'eventor') {
    return ` <span class="fil brikke" title="Brikketider fra Eventor${
      r.spor ? '. Sporet finnes også, og spilles av med disse tidene' : ''
    }">brikke${r.spor ? ' + spor' : ''}</span>`
  }
  return ''
}

function strekktabell(
  poster: Løpspost[],
  lengder: (number | null)[],
  analyse: Strekkanalyse,
  løypeId: string,
  kanSes: boolean,
  varianter: readonly Løpsløype[],
  kolonner: readonly Strekkolonne[] | null,
): string {
  const koder = new Map(varianter.map((l) => [l.id, stemplingsposter(l).map((p) => p[0])]))
  const harDrag = varianter.some((l) => l.drag)
  const topp = poster
    .map((p, n) => {
      // Der gaflingene har ulike poster, står koden i ruta til løperen.
      const kode = !kolonner || kolonner[n].sammePost ? tryggHtml(p[0]) : '⑂'
      const navn = p[3] === 'm' ? 'Mål' : `${n + 1}<span class="kode">${kode}</span>`
      const lengde = !kolonner || kolonner[n].felles ? lengder[n] : null
      const under = lengde !== null && lengde !== undefined ? `<small>${lengdetekst(lengde)}</small>` : ''
      // Med kartet åpent er hvert strekk en vei rett inn i det, strekk for strekk.
      return kanSes && (!kolonner || kolonner[n].felles)
        ? `<th scope="col"><button type="button" class="strekk" data-strekk="${tryggHtml(
            JSON.stringify({ løype: løypeId, i: n }),
          )}" title="Se strekket i kartet">${navn}${under}</button></th>`
        : `<th scope="col"><span class="strekkhode">${navn}${under}</span></th>`
    })
    .join('')

  // Raden med beste strekktid og idealløperen, øverst, til å lese de andre mot.
  const besterad = `<tr class="beste">
      <th scope="row"><span class="lang">Beste strekk</span><span class="kort">Beste</span></th><td class="sum"></td><td class="fart"></td><td class="bomsum"></td>
      ${analyse.beste
        .map(
          (b, n) =>
            `<td>${b === null ? '–' : tidTekst(b)}${
              analyse.ideal[n] != null ? `<small>${tidTekst(analyse.ideal[n] as number)}</small>` : ''
            }</td>`,
        )
        .join('')}
    </tr>`

  const rader = analyse.rader
    .map((rad, n) => {
      const s = rad.s
      const r = s.resultat
      const sum =
        s.tid !== null
          ? `<strong>${tidTekst(s.tid)}</strong>${s.bak ? `<small>+${tidTekst(s.bak)}</small>` : '<small>&nbsp;</small>'}`
          : s.status === 'underveis'
            ? '<span class="svak">…</span>'
            : '<span class="svak">–</span>'
      const egneKoder = koder.get(r.løype) ?? []
      /** Koden til posten, i en kolonne der gaflingene har ulike. */
      const kodeI = (i: number) => {
        const k = kolonner?.[kolonneFor(s.strekk.length, kolonner.length, i)]
        return k && !k.sammePost ? `<small class="gaflet">${tryggHtml(egneKoder[i] ?? '')}</small>` : ''
      }
      const celler = s.strekk
        .map((st, i) => {
          // En gafling med færre poster har målet i den samme kolonnen som de andre.
          const luft =
            kolonner && i === s.strekk.length - 1 ? '<td class="tom"></td>'.repeat(kolonner.length - s.strekk.length) : ''
          const tot = r.tider[i] ?? null
          const totPlass = rad.plassUnderveis[i]
          const hjelp = st.hjelp ? '<span class="merke" title="Løpt med hjelp på klokka">†</span>' : ''
          const merke = postmerke(r, i)
          const manuell = merkeHtml(merke)
          if (st.tid === null) {
            return `${luft}<td class="tom">${tot === null ? (merke?.tegn === '✓' ? '' : '–') : tidTekst(tot)}${manuell}${hjelp}${kodeI(i)}</td>`
          }
          const beste = rad.beste[i]
          // Tonen sier hvor mye løperen tapte mot den beste på strekket.
          const andel = beste && st.bak !== null && !st.hjelp ? Math.min(1, st.bak / beste) : 0
          const bom = rad.bom[i]
          const klasser = [st.plass === 1 ? 'best' : '', bom !== null ? 'bom' : '', st.hjelp ? 'hjelp' : '']
            .filter(Boolean)
            .join(' ')
          const tittel = [
            `Strekk ${i + 1}: ${tidTekst(st.tid)}`,
            st.plass !== null ? `${st.plass}. beste` : '',
            st.bak ? `+${tidTekst(st.bak)} bak beste` : '',
            tot !== null ? `sammenlagt ${tidTekst(tot)}${totPlass ? ` (${totPlass}.)` : ''}` : '',
            bom !== null ? `anslått bom ${tidTekst(bom)}` : '',
            merke ? merke.tekst[0].toLowerCase() + merke.tekst.slice(1) : '',
            st.hjelp ? 'løpt med hjelp på klokka' : '',
          ]
            .filter(Boolean)
            .join(', ')
          return `${luft}<td${klasser ? ` class="${klasser}"` : ''}${
            andel > 0 && st.plass !== 1 ? ` style="--tap:${Math.round(andel * 100)}%"` : ''
          } title="${tryggHtml(tittel)}"><span class="st">${tidTekst(st.tid)}${manuell}${hjelp}${
            st.plass !== null ? `<sup>${st.plass}</sup>` : ''
          }</span><small>${tot === null ? '' : tidTekst(tot)}${totPlass ? `<sup>${totPlass}</sup>` : ''}</small>${
            bom !== null ? `<small class="bomtid">bom ${tidTekst(bom)}</small>` : ''
          }${kodeI(i)}</td>`
        })
        .join('')
      return `<tr data-loper="${n}">
        <th scope="row"><span class="navnecelle">${plassmerke(s)}<span class="navn"><span class="navnelinje"><span class="prikk" style="background:${farge(
          n,
        )}"></span>${navnedeler(r.navn)}</span><small class="under">${r.klubb ? tryggHtml(r.klubb) : ''}${gaflingsmerke(
          r,
        )}${kildemerke(s)}</small></span></span></th>
        <td class="sum">${sum}</td>
        <td class="fart">${rad.perKm !== null ? fart(rad.perKm) : ''}</td>
        <td class="bomsum" title="Anslått tid tapt på strekk som gikk mye tregere enn løperen ellers holdt">${
          rad.bomSum > 0 ? tidTekst(rad.bomSum) : rad.normal === null ? '' : '–'
        }</td>
        ${celler}
      </tr>`
    })
    .join('')

  return `<div class="rull"><table class="resultater">
      <thead><tr>
        <th scope="col" class="hode-navn">Navn</th>
        <th scope="col" class="sum"${harDrag ? ' title="Uten pausene mellom dragene"' : ''}>Tid</th>
        <th scope="col" class="fart" title="Minutter per kilometer, regnet av løypelengden (rette strekk)">Fart</th>
        <th scope="col" class="bomsum" title="Anslått tid tapt på bom">Bom</th>
        ${topp}
      </tr></thead>
      <tbody>${besterad}${rader}</tbody>
    </table></div>`
}

/**
 * Tiden bak idealløperen ved hver post, én linje per løper: flat linje er et
 * strekk som den beste, en bratt nedover er tid tapt. Langs x-aksen står
 * idealtiden, så strekkene får bredde etter hvor lange de er i tid.
 */
function graf(poster: Løpspost[], analyse: Strekkanalyse): string {
  const B = 620
  const H = 270
  const v = 44
  const h = 16
  const o = 14
  const u = 30
  const ideal = analyse.ideal
  const harIdeal = ideal.length > 0 && ideal.every((t) => t !== null)
  const xVerdi = (i: number) => (harIdeal ? (ideal[i] as number) : i + 1)
  const xMaks = Math.max(1, xVerdi(poster.length - 1))
  const x = (verdi: number) => v + (verdi / xMaks) * (B - v - h)

  const linjer = analyse.rader
    .map((rad, n) => ({
      rad,
      n,
      punkter: rad.bakIdeal.map((b, egen) =>
        b === null ? null : { i: kolonneFor(rad.bakIdeal.length, poster.length, egen), egen, b },
      ),
    }))
    .filter((l) => l.punkter.some((p) => p !== null))
  const yMaksRå = Math.max(60, ...linjer.flatMap((l) => l.punkter.map((p) => p?.b ?? 0)))
  const steg = [30, 60, 120, 300, 600, 900, 1800, 3600].find((s) => yMaksRå / s <= 6) ?? 3600
  const yMaks = Math.ceil(yMaksRå / steg) * steg
  const y = (b: number) => o + (b / yMaks) * (H - o - u)

  const rutenett = Array.from({ length: yMaks / steg + 1 }, (_, k) => k * steg)
    .map(
      (t) =>
        `<line x1="${v}" x2="${B - h}" y1="${y(t)}" y2="${y(t)}" class="rute"/><text x="${v - 6}" y="${
          y(t) + 4
        }" class="akse" text-anchor="end">${t === 0 ? '0' : `+${tidTekst(t)}`}</text>`,
    )
    .join('')
  const hvert = poster.length > 18 ? 2 : 1
  const postmerker = poster
    .map((p, i) => {
      const px = x(xVerdi(i))
      return `<line x1="${px}" x2="${px}" y1="${o}" y2="${H - u}" class="postlinje"/>${
        i % hvert === 0 || p[3] === 'm'
          ? `<text x="${px}" y="${H - u + 16}" class="akse" text-anchor="middle">${p[3] === 'm' ? 'M' : i + 1}</text>`
          : ''
      }`
    })
    .join('')

  // De grå først, så de fargede ligger over; den første (vinneren) øverst.
  const tegnes = [...linjer].sort((a, b) => b.n - a.n)
  const spor = tegnes
    .map(({ rad, n, punkter }) => {
      const biter: string[] = []
      let bit = `M${x(0)},${y(0)}`
      let åpen = true
      punkter.forEach((p) => {
        if (p === null) {
          if (åpen && bit.includes('L')) biter.push(bit)
          åpen = false
          bit = ''
          return
        }
        const pkt = `${x(xVerdi(p.i)).toFixed(1)},${y(Math.max(0, p.b)).toFixed(1)}`
        bit = åpen ? `${bit} L${pkt}` : `M${pkt}`
        åpen = true
      })
      if (bit.includes('L')) biter.push(bit)
      const navn = tryggHtml(rad.s.resultat.navn)
      const prikker = punkter
        .map((p) =>
          p === null
            ? ''
            : `<circle cx="${x(xVerdi(p.i)).toFixed(1)}" cy="${y(Math.max(0, p.b)).toFixed(1)}" r="3.5"><title>${navn}, ${
                poster[p.i]?.[3] === 'm' ? 'mål' : `post ${p.i + 1}`
              }: ${tidTekst(rad.s.resultat.tider[p.egen] as number)}, +${tidTekst(Math.max(0, p.b))} bak idealtid${
                rad.plassUnderveis[p.egen] ? `, ${rad.plassUnderveis[p.egen]}. plass` : ''
              }</title></circle>`,
        )
        .join('')
      return `<g class="serie${n >= SERIEFARGER.length ? ' grå' : ''}" data-loper="${n}" style="--farge:${farge(n)}">
        <path d="${biter.join(' ')}" class="spor-linje"/><path d="${biter.join(' ')}" class="treff"/>${prikker}</g>`
    })
    .join('')

  const forklaring = linjer
    .map(
      ({ rad, n }) =>
        `<li data-loper="${n}"><span class="prikk" style="background:${farge(n)}"></span>${tryggHtml(
          rad.s.resultat.navn,
        )}${rad.s.plass !== null ? ` <small>${rad.s.plass}.</small>` : ''}</li>`,
    )
    .join('')

  return `<figure class="graf">
      <figcaption>Tid bak idealløperen (beste strekk lagt sammen) ved hver post. Flatt er som den beste, bratt ned er tid tapt.
      Langs bunnen står postene, med avstand etter idealtiden på strekket.</figcaption>
      <div class="rull"><svg viewBox="0 0 ${B} ${H}" role="img" aria-label="Tid bak idealløperen ved hver post">
        ${rutenett}${postmerker}
        <line x1="${v}" x2="${B - h}" y1="${y(0)}" y2="${y(0)}" class="null"/>
        ${spor}
      </svg></div>
      <ul class="forklaring-graf">${forklaring}</ul>
    </figure>`
}

/** Stilen til resultatene, lagt inn i `ramme` i `lopsside.ts`. */
export const RESULTATSTIL = `
  section.klasse { margin-top: 2.25rem; scroll-margin-top: 0.75rem; }
  .klassehode { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: end; gap: 0.5rem 1.5rem; margin-bottom: 0.75rem; }
  .klassehode h2, .klasse.tom h2 { font-size: 1.9rem; font-weight: 800; line-height: 1; letter-spacing: -0.02em; }
  .klassehode p { margin: 0; line-height: 1.35; color: var(--svak); font-variant-numeric: tabular-nums; }
  .klasse.tom { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.25rem 1.5rem; padding-top: 1rem; border-top: 1px solid var(--linje); }
  .klasse.tom + .klasse.tom { margin-top: 1rem; }
  .klasse.tom h2 { font-size: 1.15rem; letter-spacing: -0.01em; }
  .klasse.tom p, p.regler { margin: 0; color: var(--svak); }
  p.regler { margin-bottom: 0.75rem; }
  p.tomt { color: var(--svak); }
  .enhet { font-size: 0.8em; color: var(--svakere); font-weight: 400; }

  .visning { display: inline-flex; padding: 3px; gap: 2px; border-radius: 9px; background: var(--veksler); }
  .visning button { font-size: 0.9rem; font-weight: 600; padding: 0.35rem 0.8rem; border-radius: 7px; background: none; color: var(--tekst2); }
  .visning button:hover { filter: none; color: var(--aksent); }
  .visning button[aria-selected="true"] { background: var(--bg); color: var(--aksent); box-shadow: 0 1px 2px rgb(0 0 0 / 0.2); }

  /* Teksten i navnekolonna står på linje med overskriften over. */
  .rull { overflow-x: auto; margin-left: -0.55rem; }
  .graf .rull { margin-left: 0; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; white-space: nowrap; }
  th, td { text-align: right; vertical-align: top; }
  thead th { font-size: 0.8rem; color: var(--svak); font-weight: 600; }
  th small, td small { display: block; font-size: 0.72rem; color: var(--svakere); font-weight: 400; }
  td.sum { font-weight: 600; }
  td.best { color: var(--best); font-weight: 600; }
  td.tom { color: var(--svakest); }
  /* Et strekk eller et drag i tabellhodet åpner det i kartet. */
  button.strekk { font: inherit; font-weight: 600; padding: 0.15rem 0.4rem; margin: -0.15rem -0.4rem; background: none;
    color: var(--aksent); border-radius: 6px; text-align: right; }
  button.strekk:hover, button.strekk:focus-visible { background: var(--aksent-bg); filter: none; }
  button.strekk small { color: var(--aksent); opacity: 0.75; }

  table.resultater { margin: 0 0 0.5rem; font-size: 0.9rem; }
  table.resultater th, table.resultater td { padding: 0.4rem 0.55rem; border-bottom: 1px solid var(--linje); }
  table.resultater thead th { position: sticky; top: 0; background: var(--flate); vertical-align: bottom; border-bottom: 2px solid var(--kant); }
  table.resultater th[scope="row"], table.resultater .hode-navn { position: sticky; left: 0; z-index: 1; background: var(--flate);
    text-align: left; box-shadow: 1px 0 0 var(--linje); }
  table.resultater .hode-navn { z-index: 2; }
  table.resultater tbody tr:hover th[scope="row"], table.resultater tbody tr:hover td:not(.best):not([style]) { background: var(--hover); }
  tr.fokus th[scope="row"] { background: var(--fokus) !important; }
  .navnecelle { display: flex; gap: 0.55rem; align-items: start; }
  .navn { font-weight: 600; min-width: 9rem; }
  small.gaflet { color: var(--aksent); opacity: 0.8; }
  .fil.gafling { background: var(--linje); color: var(--tekst2); }
  .kort { display: none; }
  .navn small.under:empty { display: none; }
  .navn small { display: block; font-weight: 400; color: var(--svakere); font-size: 0.75rem; margin-left: 0.95rem; }
  .prikk { display: inline-block; width: 0.55rem; height: 0.55rem; border-radius: 50%; margin-right: 0.4rem; vertical-align: 0.05em; }
  .plass { flex: none; display: inline-grid; place-items: center; min-width: 1.6rem; height: 1.6rem; padding: 0 0.3rem; border-radius: 999px;
    font-size: 0.8rem; font-weight: 700; background: var(--linje-svak); color: var(--tekst2); }
  .plass.p1 { background: #f5d76e; color: #5a4300; }
  .plass.p2 { background: #d9dde3; color: #3a3f47; }
  .plass.p3 { background: #e6b58c; color: #5b3214; }
  .plass.ute { background: var(--blaa-bg); color: var(--blaa); font-weight: 600; font-size: 0.72rem; }
  .plass.mp { background: var(--feil-bg); color: var(--feil); font-weight: 600; font-size: 0.72rem; }
  td.sum strong { font-size: 1rem; }
  td.fart, td.bomsum { color: var(--svak); }
  .svak { color: var(--svakest); }

  table.resultater td sup { font-size: 0.65rem; color: var(--svakere); margin-left: 0.15rem; font-weight: 400; vertical-align: 0.4em; }
  table.resultater td .st { font-weight: 600; }
  table.resultater td[style] { background: color-mix(in oklab, var(--tapfarge) calc(var(--tap) * var(--tapstyrke)), var(--flate)); }
  table.resultater td.best { background: var(--best-bg); }
  table.resultater td.best .st { color: var(--best); }
  table.resultater td.best sup { color: var(--best); font-weight: 700; }
  table.resultater td.bom { box-shadow: inset 0 -3px 0 var(--bom); }
  small.bomtid { color: var(--feil) !important; font-weight: 600; }
  .merke { color: var(--aksent); font-weight: 700; margin-left: 0.1rem; cursor: help; }
  tr.beste th, tr.beste td { background: var(--flate2); font-size: 0.8rem; color: var(--svak); font-style: italic; }
  tr.beste th[scope="row"] { font-weight: 600; background: var(--flate2); }
  .strekkhode, button.strekk { display: inline-flex; flex-direction: column; align-items: flex-end; }
  .kode { font-size: 0.72rem; font-weight: 400; color: var(--svakere); margin-left: 0.25rem; }
  button.strekk .kode { color: var(--aksent); opacity: 0.75; }

  figure.graf { margin: 0; }
  figure.graf figcaption { font-size: 0.85rem; color: var(--svak); margin-bottom: 0.5rem; max-width: 46rem; }
  figure.graf svg { width: 100%; max-width: 54rem; min-width: 30rem; height: auto; display: block; font: 11px system-ui, sans-serif; }
  .graf .rute { stroke: var(--linje); }
  .graf .postlinje { stroke: var(--linje-svak); }
  .graf .null { stroke: var(--svakere); }
  .graf .akse { fill: var(--svakere); font-variant-numeric: tabular-nums; }
  .graf .serie .spor-linje { fill: none; stroke: var(--farge); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .graf .serie .treff { fill: none; stroke: transparent; stroke-width: 12; }
  .graf .serie circle { fill: var(--farge); stroke: var(--flate); stroke-width: 1.5; }
  .graf .serie.grå .spor-linje { stroke-width: 1.25; }
  .graf .serie.grå circle { r: 2.5; }
  .graf svg.fokus .serie { opacity: 0.15; }
  .graf svg.fokus .serie.fokus { opacity: 1; }
  .graf .serie.fokus .spor-linje { stroke-width: 3; }
  ul.forklaring-graf { display: flex; flex-wrap: wrap; gap: 0.25rem 0.9rem; list-style: none; margin: 0.6rem 0 0; padding: 0; font-size: 0.85rem; }
  ul.forklaring-graf li { cursor: default; padding: 0.1rem 0.3rem; border-radius: 6px; }
  ul.forklaring-graf li.fokus { background: var(--fokus); }
  ul.forklaring-graf small { color: var(--svakere); }
  /* Smal skjerm: til slutt, så det går foran det over. */
  @media (max-width: 600px) {
    .klassehode { grid-template-columns: minmax(0, 1fr); justify-items: start; }
    /* Tabellen går helt ut til kanten av skjermen, så flere strekk får plass. */
    .panel > .rull, .klasse > .rull { margin-inline: calc(-1 * var(--side)); }
    table.resultater th:first-child { padding-left: var(--side) !important; }
    /* Bare navnekolonna står fast mens strekkene og tida rulles, og den er
       smal. Alle radene har samme høyde: navnet og klubben kortes inn på én
       linje hver (fornavn og etternavn hver for seg), og bomtiden står bare
       som streken under ruta. */
    table.resultater { font-size: 0.82rem; }
    table.resultater th, table.resultater td { padding: 0.3rem 0.35rem; }
    table.resultater tbody th, table.resultater tbody td { height: 3.4rem; }
    table.resultater th[scope="row"], table.resultater .hode-navn { width: 7.4rem; min-width: 7.4rem; max-width: 7.4rem; }
    .navnecelle { gap: 0.3rem; align-items: center; }
    .plass { min-width: 1.3rem; height: 1.3rem; padding: 0 0.2rem; font-size: 0.68rem; }
    .plass.ute, .plass.mp { font-size: 0.58rem; }
    table.resultater .navn { flex: 1 1 auto; min-width: 0; width: auto; line-height: 1.25; }
    .navnelinje { display: flex; align-items: baseline; min-width: 0; }
    /* Fornavn, etternavn og klubb på hver sin linje, kortet inn når de ikke får plass. */
    .navnetekst { display: flex; flex-direction: column; min-width: 0; overflow: hidden; }
    .fornavn, .etternavn { display: block; min-height: 1.25em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .prikk { display: none; }
    .navn small.under, .navn small.under:empty { display: block; min-height: 1.2em; margin-left: 0; font-size: 0.68rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .navn .fil { font-size: 0.6rem; padding: 0 0.25rem; }
    td.sum strong { font-size: 0.9rem; }
    small.bomtid { display: none; }
    .lang { display: none; }
    .kort { display: inline; }
    /* Farten og bomsummen får ikke plass (bommene er merket i strekkene). */
    table.resultater .fart, table.resultater .bomsum { display: none; }
  }
`

/**
 * Skriptet til resultatene: veksleren mellom tabellen og grafen (husket på
 * enheten), og at en løper lyser opp i grafen når man peker på hen. Sida kaller `visResultater` igjen når
 * den har byttet ut tabellene med nye (`lopsside.ts`).
 */
export const RESULTATSKRIPT = `
  function visResultater() {
    var NØKKEL = 'lopsside.visning'
    function vis(seksjon, hva) {
      // En løype uten drag har ikke den visningen.
      if (!seksjon.querySelector('[data-panel="' + hva + '"]')) return
      ;[].forEach.call(seksjon.querySelectorAll('[data-vis]'), function (b) {
        b.setAttribute('aria-selected', String(b.getAttribute('data-vis') === hva))
      })
      ;[].forEach.call(seksjon.querySelectorAll('[data-panel]'), function (p) {
        p.hidden = p.getAttribute('data-panel') !== hva
      })
    }
    var husket = null
    try { husket = localStorage.getItem(NØKKEL) } catch (e) {}
    ;[].forEach.call(document.querySelectorAll('section.klasse'), function (seksjon) {
      if (husket) vis(seksjon, husket)
      ;[].forEach.call(seksjon.querySelectorAll('[data-vis]'), function (b) {
        b.addEventListener('click', function () {
          var hva = b.getAttribute('data-vis')
          try { localStorage.setItem(NØKKEL, hva) } catch (e) {}
          ;[].forEach.call(document.querySelectorAll('section.klasse'), function (s) { vis(s, hva) })
        })
      })
      var svg = seksjon.querySelector('figure.graf svg')
      function fokus(n) {
        ;[].forEach.call(seksjon.querySelectorAll('[data-loper]'), function (el) {
          el.classList.toggle('fokus', n !== null && el.getAttribute('data-loper') === n)
        })
        if (svg) svg.classList.toggle('fokus', n !== null)
      }
      ;[].forEach.call(seksjon.querySelectorAll('.graf [data-loper], tr[data-loper]'), function (el) {
        el.addEventListener('mouseenter', function () { fokus(el.getAttribute('data-loper')) })
        el.addEventListener('mouseleave', function () { fokus(null) })
      })
    })
  }
  visResultater()
`
