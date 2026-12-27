import {
  erOffentlig,
  grunnløyper,
  type Klokkeløp,
  resultatgrupper,
  type Løpsresultat,
  medBrikketider,
  visesFra,
} from '../../src/lib/klokkelop.ts'
import { SLINGRING_M } from '../../src/lib/stempling.ts'
import { tryggHtml, tryggJsonISkript } from './innlogging.ts'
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
}

/** Et løp i arkivet. */
export interface Arkivløp {
  kode: string
  tittel: string
  opprettet: number
  løyper: string[]
  antall: number
}

const dag = (ms: number) =>
  new Date(ms).toLocaleDateString('nb-NO', { timeZone: 'Europe/Oslo', day: 'numeric', month: 'long', year: 'numeric' })

/**
 * Løpsarkivet, `/lop`: alle løpene klubben har hatt med klokka, det nyeste
 * først, med et søk. Sida er åpen, men den som ikke er logget inn, får bare de
 * offentlige løpene der kartet og sporene er åpne (`kanSes`, silt i
 * `ruter/klokkelop.ts`): lenka har koden, og koden gir postene på klokka.
 */
export function løpsarkiv(løp: Arkivløp[], innlogget = false): string {
  const kodeskjema = `<form id="skjema" class="kode">
      <input id="kode" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required
        aria-label="Koden" placeholder="000000" />
      <button type="submit">Vis</button>
    </form>
    <script>
      document.getElementById('skjema').addEventListener('submit', function (e) {
        e.preventDefault()
        location.href = '/lop/' + document.getElementById('kode').value.replace(/\\D/g, '')
      })
    </script>`
  const år = new Map<number, Arkivløp[]>()
  for (const l of løp) {
    const å = Number(new Date(l.opprettet).toLocaleDateString('nb-NO', { timeZone: 'Europe/Oslo', year: 'numeric' }))
    år.set(å, [...(år.get(å) ?? []), l])
  }
  const lister = [...år]
    .map(
      ([å, liste]) => `<section>
      <h2>${å}</h2>
      <ul class="arkiv">${liste
        .map(
          (l) => `<li data-sok="${tryggHtml(`${l.tittel} ${l.løyper.join(' ')} ${dag(l.opprettet)}`.toLowerCase())}">
          <a href="/lop/${tryggHtml(l.kode)}"><strong>${tryggHtml(l.tittel)}</strong>
          <small>${tryggHtml(dag(l.opprettet))} · ${l.antall} ${l.antall === 1 ? 'løper' : 'løpere'}${
            l.løyper.length > 0 ? ` · ${tryggHtml(l.løyper.join(', '))}` : ''
          }</small></a>
        </li>`,
        )
        .join('')}</ul>
    </section>`,
    )
    .join('')
  return ramme(
    'Løpene i klubben',
    `<h1>Løpene i klubben</h1>
    <p>Løpene som er laget med klokka. Velg et løp for å se resultatene og strekktidene, spille av sporene
    eller laste opp et spor. Har du en kode fra klokka, kan du også taste den her.</p>
    ${kodeskjema}
    ${innlogget ? '' : '<p><a href="/?til=%2Flop">Logg inn</a> for å laste opp spor og se alle løpene. Uten innlogging står et løp her først når kartet og sporene er åpne.</p>'}
    ${
      løp.length === 0
        ? innlogget
          ? '<section><p>Ingen løp ennå. Et løp lages under «Løp med klokka» i menyen bak tittelen i appen.</p></section>'
          : '<section><p>Ingen åpne løp nå.</p></section>'
        : `<input id="sok" type="search" class="sok" placeholder="Søk etter løp, løype eller dato" aria-label="Søk" />
    ${lister}
    <p id="ingen" hidden>Ingen løp passer søket.</p>
    <script>
      ;(function () {
        var sok = document.getElementById('sok')
        sok.addEventListener('input', function () {
          var ord = sok.value.toLowerCase().split(/\\s+/).filter(Boolean)
          var noen = false
          ;[].forEach.call(document.querySelectorAll('section'), function (seksjon) {
            var synlige = 0
            ;[].forEach.call(seksjon.querySelectorAll('li[data-sok]'), function (li) {
              var tekst = li.getAttribute('data-sok')
              var vis = ord.every(function (o) { return tekst.indexOf(o) >= 0 })
              li.hidden = !vis
              if (vis) synlige++
            })
            if (seksjon.querySelector('ul.arkiv')) seksjon.hidden = synlige === 0
            if (synlige > 0) noen = true
          })
          document.getElementById('ingen').hidden = noen
        })
      })()
    </script>`
    }`,
  )
}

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
      `<h1>${tryggHtml(løp.tittel)}</h1>
    <p>Resultatene og sporene i dette løpet er bare for dem som er logget inn.
    <a href="/?til=${encodeURIComponent(`/lop/${kode}`)}">Logg inn</a> for å se dem.</p>`,
    )
  }
  if (!løp) {
    return ramme(
      'Resultater',
      `<h1>Fant ikke løpet</h1>
    <p>Koden ${tryggHtml(kode)} hører ikke til noe løp. Sjekk sifrene, eller <a href="/lop">prøv en annen</a>.</p>`,
    )
  }

  // Én tabell per klasse (`resultatgrupper`), med plassene innen klassen.
  // Brikketidene fra Eventor står foran klokka og fila for samme løper.
  const grupper = resultatgrupper(løp.løyper, medBrikketider(resultater))
  const løyper = grupper.map((gruppe, g) => klasseseksjon(gruppe, g, valg.kanSes)).join('')

  const dato = (ms: number) =>
    new Date(ms).toLocaleString('nb-NO', {
      timeZone: 'Europe/Oslo',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    })
  const sporene = valg.kanSes
    ? `<section class="sporene">
      <div>
        <h2>Kartet og sporene</h2>
        <p>Se løypene i kartet og spill av sporene til dem som har løpt, hele løpet eller strekk for strekk.
        Et trykk på et strekk øverst i tabellen åpner det strekket.</p>
      </div>
      <button type="button" id="se" data-se>Se sporene</button>
    </section>`
    : `<p class="venter">Kartet og sporene kan ses fra ${tryggHtml(dato(visesFra(løp)))}.</p>`
  // De to sidene i løpet, som i toppen av avspillingen (`avspillingsside` i App).
  const sider = `<nav class="sider" aria-label="Sidene i løpet">
      <span aria-current="page">Resultater</span>
      ${
        valg.kanSes
          ? '<button type="button" data-se>Kart og spor</button>'
          : `<span class="stengt" title="Kan ses fra ${tryggHtml(dato(visesFra(løp)))}">Kart og spor</span>`
      }
    </nav>`
  const hopp =
    grupper.length > 1
      ? `<nav class="hopp" aria-label="Klassene">${grupper
          .map((gr, g) => `<a href="#g${g}">${tryggHtml(gr.navn)}</a>`)
          .join('')}</nav>`
      : ''
  // Navnene som alt står i resultatene, til forslag når et spor lastes opp
  // for en annen.
  const navn = [...new Set(resultater.map((r) => r.navn))].sort((a, b) => a.localeCompare(b, 'nb'))
  const opplasting = valg.kanLasteOpp
    ? `<section>
      <h2>Last opp et spor</h2>
      <p>Løp du, eller en annen, uten klokkeappen? Last opp sporet fra klokka (GPX eller FIT, for eksempel fra
      Garmin Connect eller Strava), og skriv navnet til den som løp. Tidene regnes ut av sporet, som klokka ville
      stemplet, og løperen kommer i resultatlista med merket <span class="fil">fil</span>. Står løperen alt i lista
      med brikketider, gjelder de, og sporet spilles av med dem: velg navnet slik det står. Skriv i fornavnet for å
      velge blant løperne som alt står her${valg.innlogget ? ' og medlemmene i klubben' : ''}.</p>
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
      : `<p><a href="/?til=${encodeURIComponent(`/lop/${kode}`)}">Logg inn</a> for å laste opp et spor, for deg selv
    eller for en annen løper.</p>`

  return ramme(
    løp.tittel,
    `<header class="topp">
      <div>
        <p class="tilbake"><a href="/lop">← Alle løpene</a></p>
        <h1>${tryggHtml(løp.tittel)}</h1>
      </div>
      ${sider}
    </header>
    <p id="se-feil" class="feil" hidden></p>
    ${sporene}
    ${
      løp.brikketider
        ? `<p class="venter">Brikketidene er hentet fra Eventor ${tryggHtml(dato(løp.brikketider.hentet))}.</p>`
        : ''
    }
    <div id="resultater">${hopp}${løyper}</div>
    <details class="forklaring">
      <summary>Slik leser du tabellen</summary>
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
          ? `<p>«Drag» viser tiden på hvert drag uten pausene, og dem lagt sammen. Et nytt drag begynner når løperen går ut
      av ringen rundt posten. Klokka måler det, eller det leses av sporet: uten noen av delene mangler dragene etter
      det første. Tidene i «Strekktider»
      og plassen er også uten pausene, når de er kjent.</p>`
          : ''
      }
      <p>* er stemplet for hånd. ≈ er funnet i sporet: klokka stemplet ikke posten, men sporet viser at løperen var
      der, innenfor radiusen eller høyst ${SLINGRING_M} meter utenfor. ‡ er rettet av
      arrangøren, og ✓ er godkjent av arrangøren uten tid. † er løpt med hjelp på klokka (pil eller kart); et slikt strekk teller ikke
      når beste strekk regnes ut. <span class="fil">fil</span> er tider regnet av et opplastet spor, og
      <span class="fil brikke">brikke</span> er tidene fra brikka, hentet fra resultatlista i Eventor. Sida
      oppdaterer seg selv hvert halve minutt.</p>
    </details>
    ${opplasting}
    <script>${RESULTATSKRIPT}</script>
    <script>
      (function () {
        var kode = ${tryggJsonISkript(kode)}
        // «Se sporene», fanen «Kart og spor» og strekkene i tabellen åpner
        // alle avspillingen; et strekk åpner den rett i det strekket.
        function åpne(knapp) {
          var st = null
          try {
            var s0 = knapp.getAttribute('data-strekk')
            st = s0 ? JSON.parse(s0) : null
          } catch (e) {}
          // Inne i appen («Som publikum» i Spor): appen bytter selv til
          // avspillingen, uten å forlate sida.
          if (window.parent !== window) {
            window.parent.postMessage({ type: 'lop-kart', strekk: st }, location.origin)
            return
          }
          knapp.disabled = true
          fetch('/api/lop/' + kode + '/visning', { method: 'POST', credentials: 'same-origin' })
            .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d } }) })
            .then(function (s) {
              if (!s.ok) throw new Error(s.d && s.d.error || 'Fikk ikke åpnet sporene.')
              // Adressen bærer alt: appen henter løpet selv (lopKartKode i App).
              var mål = '/lop/' + kode + '/kart'
              try {
                var strekk = knapp.getAttribute('data-strekk')
                var st = strekk ? JSON.parse(strekk) : null
                if (st && st.løype != null && st.i != null) {
                  mål += '?loype=' + encodeURIComponent(st.løype) + '&strekk=' + encodeURIComponent(String(st.i))
                }
              } catch (e) {}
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
          var knapp = e.target.closest && e.target.closest('[data-se], [data-strekk]')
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
              if (!skriver && !ny.querySelector('.sporene') !== !document.querySelector('.sporene')) {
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
          knapp.disabled = true
          melding.hidden = false
          melding.className = ''
          melding.textContent = 'Laster opp …'
          var loype = document.getElementById('loype')
          var klasse = loype.options[loype.selectedIndex].getAttribute('data-klasse')
          var q = '?l=' + encodeURIComponent(loype.value) +
            (klasse ? '&k=' + encodeURIComponent(klasse) : '') +
            '&navn=' + encodeURIComponent(
              document.getElementById('fornavn').value.trim() + ' ' + document.getElementById('etternavn').value.trim()
            ) +
            '&filnavn=' + encodeURIComponent(fil.name)
          fetch('/api/lop/' + kode + '/spor' + q, { method: 'POST', body: fil, credentials: 'same-origin' })
            .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d } }) })
            .then(function (s) {
              if (!s.ok) throw new Error(s.d && s.d.error || 'Fikk ikke lastet opp sporet.')
              location.reload()
            })
            .catch(function (e) {
              knapp.disabled = false
              melding.className = 'feil'
              melding.textContent = e.message
            })
        })
      })()
    </script>`,
  )
}

function ramme(tittel: string, innhold: string): string {
  return `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#7a1fa2" media="(prefers-color-scheme: light)" />
<meta name="theme-color" content="#1c1c22" media="(prefers-color-scheme: dark)" />
<meta name="robots" content="noindex" />
<meta name="referrer" content="no-referrer" />
<link rel="icon" href="/favicon.png" sizes="48x48" />
<title>${tryggHtml(tittel)}</title>
<style>
  /* Lys og mørk etter innstillingen på enheten, som appen. */
  :root {
    color-scheme: light dark;
    --bg: #f4f4f6; --flate: #fff; --flate2: #fafafc; --tekst: #16161a; --tekst2: #3d3d49; --tittel: #2a1235;
    --svak: #5c5c6b; --svakere: #8a8a99; --svakest: #b0b0bb; --kant: #d5d5de; --linje: #ececf1; --linje-svak: #f3f3f6;
    --veksler: #e6e6ec; --veksler-hover: rgb(255 255 255 / 0.6);
    --aksent: #7a1fa2; --knapp: #7a1fa2; --aksent-bg: #ede3f3; --aksent-flate: #faf5fd; --aksent-kant: #ddcde8;
    --fokus: #f1e7f7; --hover: #f7f2fa; --blaa: #1d5a8c; --blaa-bg: #e1eef8;
    --feil: #b3261e; --feil-bg: #fbe4e2; --bom: #d8473b; --best: #0a6b34; --best-bg: #dff3e5;
    --tapfarge: #f47230; --tapstyrke: 0.4;
    --s0: #257de0; --s1: #f47230; --s2: #00b894; --s3: #f2a600; --s4: #ee7fac; --s5: #008a17; --s6: #6a4ce2; --s7: #ec4647;
    --sgraa: #b4b4c0;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #121216; --flate: #1c1c22; --flate2: #222229; --tekst: #ececf1; --tekst2: #c9c9d3; --tittel: #f0e4f7;
      --svak: #a3a3b2; --svakere: #858595; --svakest: #5f5f6c; --kant: #383842; --linje: #2b2b33; --linje-svak: #25252c;
      --veksler: #2b2b33; --veksler-hover: rgb(255 255 255 / 0.06);
      --aksent: #d39cf0; --knapp: #8e35b8; --aksent-bg: #3a2547; --aksent-flate: #231b2a; --aksent-kant: #47355a;
      --fokus: #35273f; --hover: #262030; --blaa: #8cc4f0; --blaa-bg: #1d3347;
      --feil: #ff8a80; --feil-bg: #4a1f1c; --bom: #ff6b5e; --best: #6fd394; --best-bg: #17361f;
      --tapfarge: #e76624; --tapstyrke: 0.45;
      --s0: #338ced; --s1: #e76624; --s2: #00a888; --s3: #d28e05; --s4: #e24d8b; --s5: #0aac23; --s6: #9887ef; --s7: #eb6263;
      --sgraa: #5f5f6c;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0 auto;
    max-width: 70rem;
    padding: 1.25rem;
    background: var(--bg);
    color: var(--tekst);
    font: 15px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  h1 { margin: 0 0 0.5rem; font-size: 1.35rem; color: var(--aksent); }
  h2 { margin: 0 0 0.5rem; font-size: 1.1rem; }
  h2 small { display: block; font-weight: 400; font-size: 0.85rem; color: var(--svak); }
  p { color: var(--svak); font-size: 0.9rem; }
  section {
    background: var(--flate);
    border: 1px solid var(--kant);
    border-radius: 12px;
    padding: 1rem;
    margin: 1rem 0;
  }
  .rull { overflow-x: auto; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; white-space: nowrap; }
  th, td { padding: 0.35rem 0.55rem; text-align: right; border-bottom: 1px solid var(--linje); vertical-align: top; }
  th[scope="row"] { text-align: left; position: sticky; left: 0; background: var(--flate); }
  thead th { font-size: 0.8rem; color: var(--svak); font-weight: 600; }
  th small, td small { display: block; font-size: 0.72rem; color: var(--svakere); font-weight: 400; }
  td.sum { font-weight: 600; }
  td.best { color: var(--best); font-weight: 600; }
  td.tom { color: var(--svakest); }
  form { display: flex; gap: 0.5rem; }
  input { font-size: 1.4rem; letter-spacing: 0.2em; width: 9rem; padding: 0.5rem; border: 1px solid var(--kant); border-radius: 10px; }
  button { font-size: 1rem; padding: 0.5rem 1rem; border: 0; border-radius: 10px; background: var(--knapp); color: #fff; }
  button:disabled { opacity: 0.6; }
  .fil { display: inline-block; font-size: 0.7rem; font-weight: 600; padding: 0 0.35rem; border-radius: 6px;
    background: var(--aksent-bg); color: var(--aksent); vertical-align: middle; }
  .fil.brikke { background: var(--blaa-bg); color: var(--blaa); }
  .feil { color: var(--feil); }
  form.opplasting { flex-wrap: wrap; align-items: end; }
  a { color: var(--aksent); }
  .tilbake { margin: 0 0 0.25rem; }
  header.topp { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 0.75rem; }
  header.topp h1 { margin: 0; }
  /* De to sidene i løpet: samme veksler som øverst i avspillingen. */
  nav.sider { display: inline-flex; padding: 3px; gap: 2px; border-radius: 12px; background: var(--veksler); }
  nav.sider > * { font: inherit; font-size: 0.92rem; font-weight: 600; padding: 0.45rem 0.9rem; border: 0;
    border-radius: 9px; background: none; color: var(--tekst2); cursor: pointer; }
  nav.sider [aria-current] { background: var(--flate); color: var(--aksent); box-shadow: 0 1px 2px rgb(0 0 0 / 0.15); cursor: default; }
  nav.sider button:hover { background: var(--veksler-hover); }
  nav.sider .stengt { color: var(--svakere); cursor: not-allowed; }
  section.sporene { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem;
    border-color: var(--aksent-kant); background: var(--aksent-flate); }
  section.sporene div { flex: 1 1 18rem; }
  section.sporene p { margin: 0; }
  nav.hopp { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  nav.hopp a { padding: 0.3rem 0.75rem; border: 1px solid var(--kant); border-radius: 999px; background: var(--flate);
    text-decoration: none; font-size: 0.9rem; }
  /* Et strekk i tabellhodet åpner strekket i kartet. */
  button.strekk { font: inherit; font-weight: 600; padding: 0.15rem 0.4rem; margin: -0.15rem -0.4rem; background: none;
    color: var(--aksent); border-radius: 6px; cursor: pointer; text-align: right; }
  button.strekk:hover, button.strekk:focus-visible { background: var(--aksent-bg); }
  button.strekk small { color: var(--aksent); opacity: 0.75; }
  details.forklaring { margin: 1rem 0; font-size: 0.9rem; color: var(--svak); }
  details.forklaring summary { cursor: pointer; }
  section { scroll-margin-top: 0.75rem; }
  input.sok { display: block; width: 100%; font-size: 1rem; letter-spacing: normal; margin: 1rem 0 0; }
  ul.arkiv { list-style: none; margin: 0; padding: 0; }
  ul.arkiv li + li { border-top: 1px solid var(--linje); }
  ul.arkiv a { display: block; padding: 0.55rem 0.2rem; text-decoration: none; color: inherit; }
  ul.arkiv a:hover strong { color: var(--aksent); }
  ul.arkiv small { display: block; color: var(--svak); font-size: 0.82rem; }
  form.opplasting label { display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.85rem; color: var(--svak); }
  ${RESULTATSTIL}
  p.personvern { margin: 1.5rem 0 0; text-align: center; font-size: 0.82rem; }
  p.personvern a { color: var(--svak); }
  form.opplasting input, form.opplasting select { font-size: 1rem; letter-spacing: normal; width: auto; padding: 0.45rem;
    border: 1px solid var(--kant); border-radius: 10px; }
</style>
</head>
<body>
  ${innhold}
  <p class="personvern"><a href="/personvern" target="_top">Personvern</a></p>
</body>
</html>
`
}
