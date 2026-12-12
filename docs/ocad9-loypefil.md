# Løypefiler fra OCAD 9

Kartlagt ved å lage én endring om gangen i OCAD 9 og sammenligne filene med
grunnfila (prøvefilene, som ikke er i repoet, er
`00-grunnlag.ocd` og `1.ocd`–`42.ocd`, med `Kvaase 11.03.2026.ocd` som en ekte
løypefil). Målet er å kunne skrive alt løypeleggeren gjør tilbake i OCAD-format.

**Lesing:** `parseOcadCourses` gjør strengene om til OCAD 12-formen
(`medObjektstrenger`) og leser poster, beskrivelser, løyper, klasser, knekk,
merket løype, klipp i strekk og ring, flyttede nummer og påtrykk. Testene
står i `ocad9Course.test.ts`, og kjører mot prøvefilene når mappa med dem er satt i `OCAD_PROVEFILER`.

**Skriving:** `skrivLøyperOcad` i `ocadLoypeSkriv.ts` skriver poster (nye,
flyttede, slettede, ny kode og beskrivelse, klipp i ringen), løyper (nye,
ny rekkefølge, nytt navn, stigning) og løypevisningene (knekk, klipp i
strekket, flyttede nummer) inn i en kopi av fila, i OCAD 9 og OCAD 12/2018.
Om et utkast kan skrives, avgjør `hvorforIkkeOcad9` i `ocadSkrivbar.ts`.
Fila leses tilbake og holdes opp mot utkastet før den godtas. Testene står i
`ocadLoypeSkriv.test.ts`; med `OCAD_UT=<mappe>` legger de filene de skriver
der, til å åpne i OCAD.

## Filhodet

`AD 0C 01 00 09 00 04 00`: merket 0x0CAD, filtype 1 (løypelegging), versjon 9,
underversjon 4. Kartet ligger ikke i fila, det er et bakgrunnskart
(parameterstreng 8: filnavnet, `s1 r1`).

## Symbolene

`csMode` i symbolet sier om det er et løypeobjekt (1) eller et felles påtrykk
(0). Bare løypeobjekter har en streng av type 1.

| Symbol | Hva | Geometri | csMode |
| --- | --- | --- | --- |
| 701 | Start | punkt | 1 |
| 702 | Post | punkt | 1 |
| 703 | Løypenummer (tekst) | tekst | 0 |
| 703.001 | Kode i «alle poster» (tekst) | tekst | 0 |
| 704 | Forbindelseslinje | linje | 0 |
| 705 | Merket løype | linje | 1 |
| 706 | Mål | punkt | 1 |
| 707 | Grense som ikke kan krysses | linje | 0 |
| 708 | Kryssingspunkt | punkt | 0 |
| 709 | Forbudt område | flate | 0 |
| 710 | Farlig område | flate | 0 |
| 711 | Forbudt rute (kryss) | punkt | 0 |
| 712 | Førstehjelp | punkt | 0 |
| 713 | Drikke | punkt | 0 |
| 720 | Postbeskrivelse (øvre venstre hjørne) | punkt | 1 |
| 721–723 | Løypenavn, startnummer, arrangementsnavn | tekst | 1/0 |
| 760, 18.001 | Hvitt felt | flate | 0 |
| 900–902 | Tekst | tekst | 0 |
| 15.x–17.x | Bitene i en tegnet postbeskrivelse | | 0 |

Indeksoppføringen har fargen (`col`, 204 «Purple transparent», 203 «White
background», 202 «Purple») og statusen: 1 vanlig, 2 skjult (løypevisning), 3
slettet (kan angres), 0 midlertidig. Visningsfeltet (`view`, byte 31): 1 vanlig,
0 påtrykk, 3 laget av OCAD for en løypevisning, 2 det samme men endret for hånd,
4 midlertidig.

## Postene

Hver post er et objekt (701, 702 eller 706) med én koordinat, og en
parameterstreng av type 1 med objektets nummer i indeksen (1-basert) i `obj`:

```
S1  Ys
31  Yc  d1.10  g11.13
F1  Yf
M1  Ym          (merket løype, symbol 705)
D1  Yd          (postbeskrivelse, symbol 720)
```

Ledeteksten er koden. `Y` er slaget: `s` start, `c` post, `f` mål, `m` merket
løype, `d` postbeskrivelse. Beskrivelsen står i kolonnefelter (`c`–`h`, som IOF
C–H) med OCADs symbolnummer, ikke med tre desimaler som i OCAD 12 (`1.10`, ikke
`1.010`).

En ny post (`1.ocd`, `2.ocd`): et nytt 702-objekt og en ny type 1-streng. Det
nye objektet har fargen også i objekthodet (byte 16 = 204), noe postene OCAD
laget først ikke har.

En slettet post (`3.ocd`): objektet får status 3, og strengen får type 0. Begge
blir liggende.

## Løypene og klassene

Type 2, én per løype, postene i rekkefølge med slaget foran koden:

```
A  sS1  c31  c32  mM1  c33  fF1  C75
```

`m` er en merket løype mellom postene rundt den. `C` er klatring i meter
(`8.ocd`). Et nytt navn er bare en ny ledetekst (`6.ocd`). Ny rekkefølge, nye
poster og nye løyper er bare denne strengen (`4.ocd`, `5.ocd`).

Klasse (`7.ocd`), type 3: `H21  cA  r  f  t`, der `c` er løypa. Samtidig fikk
1031 feltet `a0`.

## Løypevisningene: knekk, klipp og flyttede nummer

Når en løype åpnes og noe endres i den, lagrer OCAD hele visningen av løypa
som skjulte objekter (status 2), hvert med en type 7-streng som sier hva det er:

```
A  fS1  t31     forbindelseslinja S1 → 31 (704)
A  d31          nummeret til 31 (703, teksten «1»)
<All>  o31      posten 31 i «alle poster» (702)
<All>  d31      koden til 31 i «alle poster» (703.001)
```

Objekter OCAD har laget selv, har `view` 3. Et objekt som er endret for hånd,
har `view` 2:

- **Knekk** (`10.ocd`): forbindelseslinja har flere punkter (`view` 2).
- **Klipp i strekket** (`13.ocd`): strekket står som to 704-objekter med den
  samme strengen `A f31 t32`, med et hull mellom.
- **Flyttet nummer** (`20.ocd`): 703-objektet til nummeret har ny plass
  (`view` 2). Nummerplassen gjelder alltid én løype. I «alle poster» står koden,
  ikke nummeret.
- **Merket løype, delvis** (`12.ocd`): 705-linja er tegnet for seg og begynner
  ikke ved ringen. Forbindelseslinja fram til den er et vanlig 704-strekk.

For å skrive en løype med knekk eller flyttede nummer må appen derfor skrive
hele visningen av løypa: én 704 for hvert strekk og én 703 for hvert nummer,
med strengene. Resten kan OCAD lage på nytt.

Et nummer er et tekstobjekt (Arial) med fem koordinater: ankeret (grunnlinja,
venstre kant) og rammen. Rammen er H = 1,236 × skriftstørrelsen høy, grunnlinja
står 0,172·H over bunnen, et siffer er 0,45·H bredt, og midten av sifrene står
0,29·H over ankeret (`NUMMERMIDT`).

## OCAD 12 og 2018

Det samme, men strengene står på objektene selv (objektstrengen etter
teksten, med `objectStringType` 1 på en post og 2 i en visning), og
symbolene er flyttet ett hakk: post 703, nummer 704, koden i «alle poster»
704.001, forbindelseslinje 705, merket løype 707.

```
1031  Yc  a31  d1.010  g12.107     posten 31 (703); ledeteksten er 10 + koden
00S1  Ys  aS1                       start (701), mål er 30M1 (706)
1  f33  t34                         forbindelseslinja i løype 1 (705)
1  d33                              nummeret til 33 i løype 1 (704)
<All>  d33                          koden i «alle poster» (704.001)
```

Løypene og klassene er strenger av type 2 og 3, som i OCAD 9. Ringklipp står
på samme måte som i OCAD 9. ocad2geojson leser ikke objektstrengen på objekter
som også har tekst (numrene); `rettObjektstrenger` i ocadLes.ts gjør det.

Visningene i OCAD 12 skrives alltid hele for en løype som er endret, siden
filene kan bli vist i programmer som ikke tegner løypa selv. En linje
løypeleggeren har slettet i OCAD, blir ikke skrevet igjen så lenge strekket
står som før.

## Påtrykk og layout

Felles påtrykk er vanlige objekter uten streng (`view` 0): forbudt område 709
(`30.ocd`), drikke 713 (`32.ocd`), grense 707 (`33.ocd`), tekst 901 (`40.ocd`),
hvitt felt 18.001 med farge 203 (`41.ocd`). De står i alle løyper. Hvordan et
påtrykk legges i bare én løype (`31`), er ikke funnet. Det er usikkert om OCAD 9
kan det.

Postbeskrivelsen på kartet (`34.ocd`) er et 720-objekt i øvre venstre hjørne,
med strengen `D1 Yd`. Selve tabellen tegner OCAD (15.x–17.x).

Utskriftsområdet (`42.ocd`) er type 1026:
`a10000.00 l0 r2 L-33.87 B-38.19 R167.13 T249.81` (målestokk og venstre,
nedre, høyre og øvre kant i mm). Det gjelder hele fila, ikke én løype.

Strengene 1024 (valgt løype), 1030 og 12 (visningen på skjermen) er lagret
skjermtilstand og kan ignoreres.

## Klipte ringer

Et klipp i ringen gjelder alle løyper og står som en ekstra koordinat på
postobjektet, ett klipp per koordinat. Hele 32-biters tallet (ikke koordinaten
med flaggene skilt ut) er en vinkel i tideler av grader mot klokka fra øst: x
der klippet begynner, y der det slutter.

| Fil | x | y | Klipp |
| --- | --- | --- | --- |
| `24.ocd` (nord) | 716 | 1031 | 71,6°–103,1° |
| `25.ocd` (øst) | −158 | 101 | −15,8°–10,1° |
| `23.ocd` (vest) | −1975 | −1622 | −197,5°–−162,2° |

Det er samme mål som appens `Ringklipp` (og Purple Pens `<circle-gaps>`).
Leses i `ocad9Ringklipp` i ocadCourse.ts.

Klipp for én løype (`22`) er ikke funnet. Postene finnes ikke som egne objekter
i en løypevisning, bare i «alle poster», så OCAD 9 har trolig ikke det.

## Det som mangler

- Postbeskrivelse med retning (kolonne G med himmelretning) i OCAD 9-form
- Påtrykk i én løype (`31`), og om OCAD 9 har det
- Skriving av påtrykk, layout, merket løype og andre slag poster (kartbytte,
  passeringspunkt): da gjøres løypene om til Purple Pen
- Om OCAD godtar visningene appen skriver, må prøves i OCAD
