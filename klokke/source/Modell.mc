using Toybox.Application;
using Toybox.Attention;
using Toybox.Lang;
using Toybox.Math;
using Toybox.Position;
using Toybox.Sensor;
using Toybox.System;
using Toybox.Time;

// Det klokka vet: nøkkelen, postene, køen av avkryssinger, arbeidsmodus og hvor
// den står.
//
// Alt som må overleve at appen lukkes, ligger i `Application.Storage`:
// nøkkelen, metadata, postene delt opp i blokker (så per-nøkkel-grensa i
// Connect IQ 3.x ikke treffes på store løp) og avkryssingskøen.
//
// En post er en liste, ikke et oppslag — se `Klokkepost` i
// server/src/klokke.ts for rekkefølgen.
module Modell {

    // Feltene i en post, i rekkefølgen serveren sender dem.
    const ID = 0;
    const KODE = 1;
    const LAT = 2;
    const LON = 3;
    const STATUS = 4;
    const BESKRIVELSE = 5;
    const UTSTYR = 6;

    // Så nær regnes det som at du står på posten, i meter.
    const PAA_POSTEN_M = 15.0;
    const PAA_POSTEN_M2 = 225.0;
    // Så langt unna må du før samme post kan varsle igjen.
    (:arrangor)
    const FORLATT_M = 40.0;
    (:arrangor)
    const FORLATT_M2 = 1600.0;
    // Lengste postbeskrivelse som lagres.
    (:arrangor)
    const MAKS_BESKRIVELSE = 60;
    // Antall poster per nøkkel i `Application.Storage`.
    (:arrangor)
    const BLOKK_STR = 25;

    const METER_PER_GRAD = 111195.0;

    // Loggsporet: et punkt hvert 5. sekund når du har flyttet deg 10 m, og
    // ellers hvert halve minutt. Punktene sendes med neste spørring etter
    // postene, se `Synk.hentPakke`, og venter her til serveren har fått dem.
    (:arrangor)
    const SPOR_MIN_MS = 5000;
    (:arrangor)
    const SPOR_MIN_M = 10.0;
    (:arrangor)
    const SPOR_MAKS_MS = 30000;
    // Flere ventende punkter enn dette (ti minutter i løp), og de eldste faller
    // ut: klokka har lite minne, og et spor med et hull er bedre enn en krasj.
    (:arrangor)
    const SPOR_MAKS_PUNKTER = 120;

    var nokkel as Lang.String or Null = null;
    (:arrangor)
    var arrangementId as Lang.String or Null = null;
    (:arrangor)
    var tittel as Lang.String = "";
    (:arrangor)
    var merke as Lang.String or Null = null;
    (:arrangor)
    var geomMerke as Lang.String or Null = null;
    (:arrangor)
    var steg as Lang.Array<Lang.String> = [ "planlagt", "utsatt" ];
    // Kartbildene rundt postene: `v` (versjon), `r` (side i piksler), `mpp`
    // (meter per piksel) og `g` (avbildningen fra grader til piksler). Se
    // src/lib/klokkekart.ts. `null` når telefonen ikke har tegnet dem.
    (:arrangor)
    var kart as Lang.Dictionary or Null = null;
    // Om hovedskjermen viser kartbildet (når det finnes) eller bare pila.
    var visKart as Lang.Boolean = true;
    // Om kartbildet dreies så retningen du peker er opp, på klokkene som kan
    // dreie et bilde (se `kanDreieKart` i HovedView.mc). Ellers kartets opp.
    var kursOpp as Lang.Boolean = true;
    // En kort beskjed i statuslinja, og når den forsvinner.
    var beskjed as Lang.String or Null = null;
    var beskjedTil as Lang.Number = 0;
    (:arrangor)
    var poster as Lang.Array<Lang.Array> = [];
    (:arrangor)
    var ko as Lang.Array<Lang.Dictionary> = [];
    (:arrangor)
    var antallBlokker as Lang.Number = 0;

    // Metadata for to-person-kontroll og «Bare mine»-filter.
    // `egenUtsatt` er oppslag indeks -> true; `tildeltMeg` er modus -> (indeks -> true).
    (:arrangor)
    var egenUtsatt as Lang.Dictionary<Lang.Number, Lang.Boolean> = {};
    (:arrangor)
    var tildeltMeg as Lang.Dictionary<Lang.String, Lang.Dictionary<Lang.Number, Lang.Boolean> > = {};

    // Sjekkpunktene arrangementet har satt opp, som `[id, trinn, tekst]` i den
    // rekkefølgen lista leses — se `o` i `Klokkepakke`. Klokka viser dem for
    // modusen når en post bekreftes (SjekkView.mc).
    (:arrangor)
    const SJEKK_ID = 0;
    (:arrangor)
    const SJEKK_TRINN = 1;
    (:arrangor)
    const SJEKK_TEKST = 2;
    (:arrangor)
    var sjekk as Lang.Array<Lang.Array> = [];
    // Hakkene på postene: postindeks -> indekser i `sjekk`.
    (:arrangor)
    var hakk as Lang.Dictionary<Lang.Number, Lang.Array<Lang.Number> > = {};

    // Brukerinnstillinger på klokka.
    var modus as Lang.String = "utsatt";
    (:arrangor)
    var modusRang as Lang.Number = 4;
    // Økes når poster, status, modus eller tildeling endres (for cache i visninger).
    (:arrangor)
    var dataVersjon as Lang.Number = 0;
    // Står på fra start: den som har fått poster, skal bare se dem. Uten
    // tildelinger på aktivt trinn har filteret ingen virkning (se `harMine`).
    var bareMine as Lang.Boolean = true;
    var lystTema as Lang.Boolean = false;
    // Vibrasjon og lyd når klokka stempler en post eller mål i et klokkeløp.
    // Slås av i løpemenyen når man stempler med brikke og bare vil spore
    // løpet, så klokka ikke piper i kapp med postenheten.
    var pipPost as Lang.Boolean = true;
    // Posisjonsdeling til laget: på ved oppstart, kan slås av i menyen.
    (:arrangor)
    var delPosisjon as Lang.Boolean = true;

    // Økes hver gang kobling/arrangement endres, så gamle nettverkssvar ignoreres.
    var generasjon as Lang.Number = 0;

    // Posisjonen, i grader. `null` til GPS-en har funnet seg selv.
    var lat as Lang.Double or Null = null;
    var lon as Lang.Double or Null = null;
    // Der økta startet: første brukbare posisjon. Når postene er ferdige,
    // viser klokka vei tilbake hit — til bilen, som regel. Lagres, så en app
    // som blir lukket og åpnet igjen midt i økta, husker det.
    (:arrangor)
    var startLat as Lang.Double or Null = null;
    (:arrangor)
    var startLon as Lang.Double or Null = null;
    // Et lagret startpunkt eldre enn dette hører til en annen økt.
    (:arrangor)
    const START_MAKS_S = 43200;
    var cosLat as Lang.Double = 1.0d;
    var kvalitet as Lang.Number = Position.QUALITY_NOT_AVAILABLE;
    // Retningen du beveger deg, i radianer fra nord. Reserve for kompasset.
    var kurs as Lang.Float or Null = null;
    // Farten fra GPS-en (m/s), eller `null`.
    var fart as Lang.Float or Null = null;

    // Sporpunktene som venter på å bli sendt, flatt: lat, lon, getTimer(), …
    (:arrangor)
    var spor as Lang.Array<Lang.Numeric> = [] as Lang.Array<Lang.Numeric>;

    // Glattet kompassretning (sirkulær EMA i enhetssirkel-koordinater).
    var glattX as Lang.Double or Null = null;
    var glattY as Lang.Double or Null = null;

    // Posten som er valgt for hånd, eller `null` når klokka viser den nærmeste.
    var valgt as Lang.String or Null = null;
    // Postene det alt er dirret for, så klokka ikke dirrer hvert sekund.
    (:arrangor)
    var varslet as Lang.Dictionary<Lang.String, Lang.Boolean> = {};

    // Siste avkryssing i denne økta, så brukeren kan angre fra menyen.
    (:arrangor)
    var sistId as Lang.String or Null = null;
    (:arrangor)
    var sistKode as Lang.String = "";
    (:arrangor)
    var sistForrigeStatus as Lang.String = "planlagt";
    (:arrangor)
    var sistForrigeKode as Lang.String = "";
    (:arrangor)
    var sistMeldingTid as Lang.Number = 0;

    // Kvitteringen etter en avkryssing: hva posten (`sistKode`) ble ført til,
    // og til når den vises (System.getTimer), eller 0. Se `tegnKvittering`.
    (:arrangor)
    const KVITTERING_MS = 4000;
    (:arrangor)
    var kvitteringStatus as Lang.String = "";
    (:arrangor)
    var kvitteringTil as Lang.Number = 0;

    // --- Lagring og lasting ---------------------------------------------------

    function last() as Void {
        var innst = Application.Storage.getValue("innst");
        if (innst instanceof Lang.Dictionary) {
            var lys = innst["lys"];
            if (lys instanceof Lang.Boolean) {
                lystTema = lys;
            }
            var pip = innst["pip"];
            if (pip instanceof Lang.Boolean) {
                pipPost = pip;
            }
            lastPostvalg(innst as Lang.Dictionary);
        }
        lastPoster();
    }

    // Valgene som bare gjelder postutsettingen.
    (:arrangor)
    function lastPostvalg(innst as Lang.Dictionary) as Void {
        var m = innst["modus"];
        if (m instanceof Lang.String) {
            oppdaterModus(m);
        }
        // Ny nøkkel: under «mine» ligger `false` lagret fra da filteret var
        // av som standard, og det skal ikke holde det av nå.
        var mine = innst["bm"];
        if (mine instanceof Lang.Boolean) {
            bareMine = mine;
        }
        var vk = innst["kart"];
        if (vk instanceof Lang.Boolean) {
            visKart = vk;
        }
        var ko0 = innst["kurs"];
        if (ko0 instanceof Lang.Boolean) {
            kursOpp = ko0;
        }
    }

    // Koblingen til arrangementet, postene og køen, slik de sto sist.
    (:arrangor)
    function lastPoster() as Void {
        var lagretNokkel = Application.Storage.getValue("nokkel");
        nokkel = (lagretNokkel instanceof Lang.String) ? lagretNokkel : null;

        var start = Application.Storage.getValue("start");
        if (start instanceof Lang.Array && start.size() == 3 && erTall(start[0] as Lang.Object or Null)
                && erTall(start[1] as Lang.Object or Null) && start[2] instanceof Lang.Number
                && Time.now().value() - (start[2] as Lang.Number) < START_MAKS_S) {
            startLat = (start[0] as Lang.Numeric).toDouble();
            startLon = (start[1] as Lang.Numeric).toDouble();
        }

        var meta = Application.Storage.getValue("meta");
        if (meta instanceof Lang.Dictionary) {
            var t = meta["t"];
            tittel = (t instanceof Lang.String) ? t : "";
            var eid = meta["eid"];
            arrangementId = (eid instanceof Lang.String) ? eid : null;
            var mk = meta["m"];
            merke = (mk instanceof Lang.String) ? mk : null;
            var gm = meta["gm"];
            geomMerke = (gm instanceof Lang.String) ? gm : null;
            var s = meta["s"];
            if (s instanceof Lang.Array) {
                steg = lesStrengListe(s as Lang.Array);
            }
            var n = meta["n"];
            antallBlokker = (n instanceof Lang.Number) ? n : 0;
            kart = lesKart(Application.Storage.getValue("kart") as Lang.Object or Null);
            settMetaIndekser(meta["eu"], meta["tm"]);
            var sj = Application.Storage.getValue("sj");
            sjekk = (sj instanceof Lang.Array) ? lesSjekk(sj as Lang.Array) : [];
            settHakk(meta["ak"]);

            poster = [];
            var lasteOk = true;
            for (var b = 0; b < antallBlokker; b++) {
                var blokk = Application.Storage.getValue("p" + b.toString());
                if (blokk instanceof Lang.Array) {
                    for (var i = 0; i < blokk.size(); i++) {
                        if (blokk[i] instanceof Lang.Array) {
                            poster.add(medDeltStatus(blokk[i] as Lang.Array));
                        }
                    }
                } else {
                    lasteOk = false;
                    break;
                }
            }
            if (!lasteOk) {
                poster = [];
                merke = null;
                geomMerke = null;
            }
        }

        var lagretKo = Application.Storage.getValue("ko");
        if (lagretKo instanceof Lang.Array) {
            ko = [];
            for (var j = 0; j < lagretKo.size(); j++) {
                if (lagretKo[j] instanceof Lang.Dictionary) {
                    ko.add(lagretKo[j] as Lang.Dictionary);
                }
            }
        }
        sikreGyldigModus();
        leggPaaKo();
    }

    function lagreInnstillinger() as Void {
        try {
            Application.Storage.setValue("innst", {
                "modus" => modus,
                "lys" => lystTema,
                "pip" => pipPost,
                "bm" => bareMine,
                "kart" => visKart,
                "kurs" => kursOpp
            });
        } catch (e) {
        }
    }

    // Løpernavnet som brukes i klokkeløp: innstillingen «navn», den samme som
    // står i Connect IQ-appen på telefonen. Klokka skriver dit når navnet
    // endres på den (settLopernavn), så det finnes bare ett navn.
    function hentLopernavn() as Lang.String {
        try {
            var val = Application.Properties.getValue("navn");
            if (val instanceof Lang.String) {
                var rent = trimTekst(val);
                if (rent.length() > 0) {
                    return rent;
                }
            }
        } catch (e) {
        }
        // Navn skrevet på klokka før det ble én innstilling, til det er flyttet.
        try {
            var lagret = Application.Storage.getValue("lopernavn");
            if (lagret instanceof Lang.String && lagret.length() > 0) {
                return lagret;
            }
        } catch (e) {
        }
        return "";
    }

    // Et navn skrevet på klokka i en eldre versjon («lopernavn» i Storage)
    // flyttes til innstillingen, når den er tom. Kjøres når appen åpnes.
    function flyttLopernavn() as Void {
        try {
            var lagret = Application.Storage.getValue("lopernavn");
            if (!(lagret instanceof Lang.String)) {
                return;
            }
            var val = Application.Properties.getValue("navn");
            var tom = !(val instanceof Lang.String) || trimTekst(val).length() == 0;
            if (tom && lagret.length() > 0) {
                Application.Properties.setValue("navn", kort(lagret, MAKS_NAVN));
            }
            Application.Storage.deleteValue("lopernavn");
        } catch (e) {
        }
    }

    // Klubben og Eventor-ID-en fra innstillingene i Connect IQ-appen på
    // telefonen. Begge er valgfrie; Eventor-ID-en er bare tall, ellers tom.
    function hentKlubb() as Lang.String {
        try {
            var val = Application.Properties.getValue("klubb");
            if (val instanceof Lang.String) {
                return trimTekst(val);
            }
        } catch (e) {
        }
        return "";
    }

    function hentEventorId() as Lang.String {
        try {
            var val = Application.Properties.getValue("eventorId");
            if (val instanceof Lang.String) {
                return bareSiffer(trimTekst(val));
            }
        } catch (e) {
        }
        return "";
    }

    // Løpskoden fra innstillingene i Connect IQ-appen: seks sifre, ellers tom.
    // Synk.kobleFraInnstilling kobler til løpet når koden er ny.
    function hentLopskode() as Lang.String {
        try {
            var val = Application.Properties.getValue("lopskode");
            if (val instanceof Lang.String) {
                var kode = bareSiffer(trimTekst(val));
                return kode.length() == 6 ? kode : "";
            }
        } catch (e) {
        }
        return "";
    }

    function bareSiffer(s as Lang.String) as Lang.String {
        if (s.length() == 0) {
            return "";
        }
        var tegn = s.toCharArray();
        for (var i = 0; i < tegn.size(); i++) {
            if (tegn[i] < '0' || tegn[i] > '9') {
                return "";
            }
        }
        return s;
    }

    // Høyst så mange tegn, som feltet i innstillingene (maxLength i settings.xml).
    const MAKS_NAVN = 40;

    // Navnet skrevet på klokka går rett i innstillingen, så telefonen viser det.
    function settLopernavn(navn as Lang.String) as Void {
        var rent = kort(trimTekst(navn), MAKS_NAVN);
        try {
            Application.Properties.setValue("navn", rent);
            Application.Storage.deleteValue("lopernavn");
        } catch (e) {
        }
    }

    function kort(s as Lang.String, maks as Lang.Number) as Lang.String {
        if (s.length() <= maks) {
            return s;
        }
        var del = s.substring(0, maks);
        return del != null ? trimTekst(del) : s;
    }

    function trimTekst(s as Lang.String) as Lang.String {
        var tegn = s.toCharArray();
        var fra = 0;
        var til = tegn.size();
        while (fra < til && tegn[fra] == ' ') {
            fra++;
        }
        while (til > fra && tegn[til - 1] == ' ') {
            til--;
        }
        if (fra == 0 && til == tegn.size()) {
            return s;
        }
        if (fra >= til) {
            return "";
        }
        var ut = s.substring(fra, til);
        return ut != null ? ut : "";
    }

    (:arrangor)
    function lagreKo() as Void {
        try {
            Application.Storage.setValue("ko", ko as Application.Storage.ValueType);
        } catch (e) {
            // Lagringen er full: køen lever fortsatt i minnet og sendes så snart
            // forbindelsen er tilbake.
        }
    }

    (:arrangor)
    function lagrePakke() as Void {
        var forrige = antallBlokker;
        var nyAntall = (poster.size() + BLOKK_STR - 1) / BLOKK_STR;
        try {
            for (var b = 0; b < nyAntall; b++) {
                var fra = b * BLOKK_STR;
                var til = fra + BLOKK_STR;
                if (til > poster.size()) {
                    til = poster.size();
                }
                Application.Storage.setValue(
                    "p" + b.toString(),
                    poster.slice(fra, til) as Application.Storage.ValueType
                );
            }
            for (var r = nyAntall; r < forrige; r++) {
                Application.Storage.deleteValue("p" + r.toString());
            }
            antallBlokker = nyAntall;
            Application.Storage.setValue("meta", {
                "t" => tittel,
                "eid" => arrangementId,
                "m" => merke,
                "gm" => geomMerke,
                "s" => steg,
                "n" => antallBlokker,
                "eu" => eksporterIndeksListe(egenUtsatt),
                "tm" => eksporterTildelt(),
                "ak" => eksporterHakk()
            });
            if (sjekk.size() > 0) {
                Application.Storage.setValue("sj", sjekk as Application.Storage.ValueType);
            } else {
                Application.Storage.deleteValue("sj");
            }
            if (kart != null) {
                Application.Storage.setValue("kart", kart as Application.Storage.ValueType);
            } else {
                Application.Storage.deleteValue("kart");
            }
        } catch (e) {
            // For stor for lagringen. Postene lever i minnet til appen lukkes;
            // merkene glemmes så alt hentes på nytt neste gang.
            slettPakkeLagring(forrige > nyAntall ? forrige : nyAntall);
            antallBlokker = 0;
        }
    }

    (:arrangor)
    function slettPakkeLagring(antall as Lang.Number) as Void {
        Application.Storage.deleteValue("meta");
        Application.Storage.deleteValue("kart");
        Application.Storage.deleteValue("sj");
        for (var b = 0; b < antall; b++) {
            Application.Storage.deleteValue("p" + b.toString());
        }
    }

    // --- Kobling og pakker ----------------------------------------------------

    // Tar i bruk en ny nøkkel.
    //
    // Er det et annet arrangement enn sist, kastes postene og køen: en
    // avkryssing fra forrige løp har ingenting å gjøre i dette.
    (:arrangor)
    function settNokkel(ny as Lang.String, navn as Lang.String or Null, eid as Lang.String or Null) as Void {
        generasjon++;
        var samme = false;
        if (eid != null && arrangementId != null) {
            samme = eid.equals(arrangementId);
        } else if (eid == null && arrangementId == null && navn != null && navn.length() > 0) {
            samme = navn.equals(tittel);
        }
        if (!samme) {
            slettPakkeLagring(antallBlokker);
            poster = [];
            ko = [];
            merke = null;
            geomMerke = null;
            antallBlokker = 0;
            egenUtsatt = {};
            tildeltMeg = {};
            sjekk = [];
            hakk = {};
            sistId = null;
            Application.Storage.deleteValue("ko");
        }
        nokkel = ny;
        arrangementId = eid;
        tittel = navn == null ? "" : navn;
        valgt = null;
        varslet = {};
        dataVersjon++;
        try {
            Application.Storage.setValue("nokkel", ny);
        } catch (e) {
        }
    }

    // Nøkkelen gjelder ikke lenger. Postene og køen blir liggende: kobles
    // klokka til det samme arrangementet igjen, går avkryssingene ut da.
    (:arrangor)
    function mistNokkel() as Void {
        generasjon++;
        nokkel = null;
        Application.Storage.deleteValue("nokkel");
    }

    // Glemmer alt: nøkkelen, postene og køen.
    (:arrangor)
    function kobleFra() as Void {
        generasjon++;
        nokkel = null;
        arrangementId = null;
        tittel = "";
        merke = null;
        geomMerke = null;
        steg = [ "planlagt", "utsatt" ];
        poster = [];
        ko = [];
        egenUtsatt = {};
        tildeltMeg = {};
        sjekk = [];
        hakk = {};
        kart = null;
        valgt = null;
        varslet = {};
        sistId = null;
        dataVersjon++;
        delPosisjon = true;
        spor = [] as Lang.Array<Lang.Numeric>;
        slettPakkeLagring(antallBlokker);
        antallBlokker = 0;
        Application.Storage.deleteValue("nokkel");
        Application.Storage.deleteValue("ko");
    }

    // Tar imot en full pakke fra serveren.
    (:arrangor)
    function settPakke(data as Lang.Dictionary) as Void {
        var t = data["t"];
        if (t instanceof Lang.String) {
            tittel = t;
        }
        var mk = data["m"];
        merke = (mk instanceof Lang.String) ? mk : null;
        var gm = data["gm"];
        geomMerke = (gm instanceof Lang.String) ? gm : null;
        var s = data["s"];
        if (s instanceof Lang.Array) {
            steg = lesStrengListe(s);
        }
        var p = data["p"];
        if (p instanceof Lang.Array) {
            poster = lesPoster(p);
        }
        settMetaIndekser(data["eu"] as Lang.Object or Null, data["tm"] as Lang.Object or Null);
        var o = data["o"];
        sjekk = (o instanceof Lang.Array) ? lesSjekk(o) : [];
        settHakk(data["ak"] as Lang.Object or Null);
        kart = lesKart(data["k"] as Lang.Object or Null);
        sikreGyldigModus();
        leggPaaKo();
        dataVersjon++;
        lagrePakke();
    }

    // Kartet fra pakka, eller `null` når det mangler eller ikke ser riktig ut.
    (:arrangor)
    function lesKart(k as Lang.Object or Null) as Lang.Dictionary or Null {
        if (!(k instanceof Lang.Dictionary)) {
            return null;
        }
        var v = k["v"];
        var r = k["r"];
        var mpp = k["mpp"];
        var g = k["g"];
        if (!(v instanceof Lang.String) || !(r instanceof Lang.Number)
                || !erTall(mpp as Lang.Object or Null) || !(g instanceof Lang.Array) || g.size() != 8) {
            return null;
        }
        var tall = new Lang.Array<Lang.Double>[8];
        for (var i = 0; i < 8; i++) {
            if (!erTall(g[i] as Lang.Object or Null)) {
                return null;
            }
            tall[i] = (g[i] as Lang.Numeric).toDouble();
        }
        var ut = { "v" => v, "r" => r, "mpp" => (mpp as Lang.Numeric).toDouble(), "g" => tall } as Lang.Dictionary;
        // Siden i det store bildesettet, når serveren har det.
        var stor = k["stor"];
        if (stor instanceof Lang.Number && stor > r) {
            ut.put("stor", stor);
        }
        // Kartflisene, når serveren har dem: se Fliskart.mc.
        var fv = k["fv"];
        var fl = k["fl"];
        if (fv instanceof Lang.String && fl instanceof Lang.Number && fl > 0) {
            ut.put("fv", fv);
            ut.put("fl", fl);
        }
        return ut;
    }

    // Kartflisene fra klokkeløpet: `{ fv, fl, g }`, se `klokkeløpsoversikt`
    // i server/src/klokkelop.ts. `null` når løpet ikke har noen.
    (:ikkeFliser)
    function lesFliskilde(k as Lang.Object or Null) as Lang.Dictionary or Null {
        return null;
    }

    // Bare klokkene som viser o-kartet i fliser (Fliskart.mc), tar vare på den.
    (:fliser)
    function lesFliskilde(k as Lang.Object or Null) as Lang.Dictionary or Null {
        if (!(k instanceof Lang.Dictionary)) {
            return null;
        }
        var fv = k["fv"];
        var fl = k["fl"];
        var g = k["g"];
        if (!(fv instanceof Lang.String) || !(fl instanceof Lang.Number) || fl <= 0
                || !(g instanceof Lang.Array) || g.size() != 8) {
            return null;
        }
        var tall = new Lang.Array<Lang.Double>[8];
        for (var i = 0; i < 8; i++) {
            if (!erTall(g[i] as Lang.Object or Null)) {
                return null;
            }
            tall[i] = (g[i] as Lang.Numeric).toDouble();
        }
        return { "fv" => fv, "fl" => fl, "g" => tall } as Lang.Dictionary;
    }

    function erTall(x as Lang.Object or Null) as Lang.Boolean {
        return x instanceof Lang.Number || x instanceof Lang.Float
            || x instanceof Lang.Double || x instanceof Lang.Long;
    }

    // Fra grader til piksler i kartflaten, se `avbild` i src/lib/klokkekart.ts.
    (:arrangor)
    function tilPiksel(la as Lang.Double, lo as Lang.Double) as [Lang.Double, Lang.Double] or Null {
        if (kart == null) {
            return null;
        }
        var g = (kart as Lang.Dictionary)["g"] as Lang.Array<Lang.Double>;
        var dLat = la - g[0];
        var dLon = lo - g[1];
        return [ g[2] + g[3] * dLat + g[4] * dLon, g[5] + g[6] * dLat + g[7] * dLon ];
    }

    // En retning i terrenget (radianer fra nord) som vinkel på kartbildet,
    // regnet fra «opp» med klokka. Kartets opp er sjelden helt nord.
    (:arrangor)
    function retningPaaKart(retning as Lang.Double) as Lang.Double or Null {
        if (kart == null) {
            return null;
        }
        var g = (kart as Lang.Dictionary)["g"] as Lang.Array<Lang.Double>;
        var dLat = Math.cos(retning);
        var dLon = Math.sin(retning) / cosLat;
        var px = g[3] * dLat + g[4] * dLon;
        var py = g[6] * dLat + g[7] * dLon;
        return Math.atan2(px, -py).toDouble();
    }

    // Velger posten med denne koden som den neste. Gjenstående poster i aktiv
    // modus går foran, så en kode som finnes to ganger gir den som er igjen.
    (:arrangor)
    function velgKode(tall as Lang.Number) as Lang.Boolean {
        var reserve = null as Lang.String or Null;
        for (var i = 0; i < poster.size(); i++) {
            var kode = poster[i][KODE];
            if (!(kode instanceof Lang.String) || (kode as Lang.String).toNumber() != tall) {
                continue;
            }
            var id = poster[i][ID] as Lang.String;
            if (gjenstaarIndeks(i)) {
                valgt = id;
                return true;
            }
            if (reserve == null) {
                reserve = id;
            }
        }
        if (reserve != null) {
            // Posten er ferdig i denne modusen; si fra i stedet for å lede dit.
            visBeskjed("Post " + tall.toString() + " er ferdig");
            return false;
        }
        visBeskjed("Fant ikke post " + tall.toString());
        return false;
    }

    // Kilometer med to desimaler, eller «--» uten distanse. Aldri under null:
    // før aktiviteten har gått, kan `elapsedDistance` være litt negativ, og
    // da ble det «-0.00».
    function kmTekst(meter as Lang.Numeric or Null) as Lang.String {
        if (meter == null) {
            return "--";
        }
        var km = meter.toFloat() / 1000.0;
        return (km < 0.005 ? 0.0 : km).format("%.2f");
    }

    function visBeskjed(tekst as Lang.String) as Void {
        beskjed = tekst;
        beskjedTil = System.getTimer() + 5000;
    }

    // Beskjeden som gjelder nå, eller `null`.
    function gjeldendeBeskjed() as Lang.String or Null {
        if (beskjed != null && System.getTimer() > beskjedTil) {
            beskjed = null;
        }
        // Et strekk som er i gang, står der så lenge det varer: det er lett å
        // glemme at klokka fortsatt måler.
        return beskjed == null ? strekkBeskjed() : beskjed;
    }

    (:arrangor)
    function strekkBeskjed() as Lang.String or Null {
        return strekkKat != null ? "Strekk " + strekkLengde().toNumber().toString() + " m" : null;
    }

    // Tar imot en kompakt delta-oppdatering (bare statusstreng + evt. eu/tm).
    // Gir `false` hvis lengden ikke stemmer og full pakke bør hentes i stedet.
    (:arrangor)
    function settDelta(data as Lang.Dictionary) as Lang.Boolean {
        var st = data["st"];
        if (!(st instanceof Lang.String)) {
            return false;
        }
        var tegn = st.toCharArray();
        if (tegn.size() != poster.size()) {
            return false;
        }
        for (var i = 0; i < tegn.size(); i++) {
            poster[i][STATUS] = tegnTilStatus(tegn[i]);
        }
        var mk = data["m"];
        merke = (mk instanceof Lang.String) ? mk : null;
        var gm = data["gm"];
        if (gm instanceof Lang.String) {
            geomMerke = gm;
        }
        settMetaIndekser(data["eu"] as Lang.Object or Null, data["tm"] as Lang.Object or Null);
        settHakk(data["ak"] as Lang.Object or Null);
        leggPaaKo();
        dataVersjon++;
        lagrePakke();
        return true;
    }

    (:arrangor)
    function tegnTilStatus(c as Lang.Char) as Lang.String {
        if (c == 'p') { return "planlagt"; }
        if (c == 's') { return "sjekket"; }
        if (c == 'm') { return "merket"; }
        if (c == 'M') { return "merke-kontrollert"; }
        if (c == 'u') { return "utsatt"; }
        if (c == 'k') { return "kontrollert"; }
        if (c == 'r') { return "prøveløpt"; }
        if (c == 'i') { return "innhentet"; }
        if (c == '!') { return "problem"; }
        return "planlagt";
    }

    (:arrangor)
    function lesStrengListe(inn as Lang.Array) as Lang.Array<Lang.String> {
        var ut = [] as Lang.Array<Lang.String>;
        for (var i = 0; i < inn.size(); i++) {
            if (inn[i] instanceof Lang.String) {
                ut.add(inn[i] as Lang.String);
            }
        }
        return ut;
    }

    (:arrangor)
    function lesPoster(inn as Lang.Array) as Lang.Array<Lang.Array> {
        var ut = [] as Lang.Array<Lang.Array>;
        for (var i = 0; i < inn.size(); i++) {
            if (inn[i] instanceof Lang.Array) {
                var post = inn[i] as Lang.Array;
                if (post.size() > BESKRIVELSE) {
                    var tekst = post[BESKRIVELSE];
                    if (tekst instanceof Lang.String && tekst.length() > MAKS_BESKRIVELSE) {
                        post[BESKRIVELSE] = tekst.substring(0, MAKS_BESKRIVELSE - 3) + "...";
                    }
                    ut.add(medDeltStatus(post));
                }
            }
        }
        return ut;
    }

    // Posten med statusen fra lista over trinnene: hver post kommer med sin egen
    // tekst, og med mange poster er det minnet de minste klokkene mangler.
    (:arrangor)
    function medDeltStatus(post as Lang.Array) as Lang.Array {
        var i = post.size() > STATUS ? steg.indexOf(post[STATUS] as Lang.String) : -1;
        if (i >= 0) {
            post[STATUS] = steg[i];
        }
        return post;
    }

    (:arrangor)
    function settMetaIndekser(euInn as Lang.Object or Null, tmInn as Lang.Object or Null) as Void {
        egenUtsatt = {};
        if (euInn instanceof Lang.Array) {
            for (var i = 0; i < euInn.size(); i++) {
                if (euInn[i] instanceof Lang.Number) {
                    egenUtsatt.put(euInn[i] as Lang.Number, true);
                }
            }
        }
        tildeltMeg = {};
        if (tmInn instanceof Lang.Dictionary) {
            var nokler = tmInn.keys();
            for (var k = 0; k < nokler.size(); k++) {
                var trinn = nokler[k];
                var liste = tmInn[trinn];
                if (trinn instanceof Lang.String && liste instanceof Lang.Array) {
                    var sett = {} as Lang.Dictionary<Lang.Number, Lang.Boolean>;
                    for (var j = 0; j < liste.size(); j++) {
                        if (liste[j] instanceof Lang.Number) {
                            sett.put(liste[j] as Lang.Number, true);
                        }
                    }
                    if (sett.size() > 0) {
                        tildeltMeg.put(trinn, sett);
                    }
                }
            }
        }
    }

    // Sjekkpunktene fra pakka: bare de som har id, trinn og tekst.
    (:arrangor)
    function lesSjekk(inn as Lang.Array) as Lang.Array<Lang.Array> {
        var ut = [] as Lang.Array<Lang.Array>;
        for (var i = 0; i < inn.size(); i++) {
            var o = inn[i];
            if (o instanceof Lang.Array && o.size() > SJEKK_TEKST
                    && o[SJEKK_ID] instanceof Lang.String
                    && o[SJEKK_TRINN] instanceof Lang.String
                    && o[SJEKK_TEKST] instanceof Lang.String) {
                ut.add(o);
            }
        }
        return ut;
    }

    // Hakkene fra pakka eller lagringen: `[postindeks, sjekkindeks, …]`.
    (:arrangor)
    function settHakk(inn as Lang.Object or Null) as Void {
        hakk = {};
        if (!(inn instanceof Lang.Array)) {
            return;
        }
        for (var i = 0; i < inn.size(); i++) {
            var rad = inn[i];
            if (!(rad instanceof Lang.Array) || rad.size() < 2 || !(rad[0] instanceof Lang.Number)) {
                continue;
            }
            var paa = [] as Lang.Array<Lang.Number>;
            for (var j = 1; j < rad.size(); j++) {
                if (rad[j] instanceof Lang.Number) {
                    paa.add(rad[j] as Lang.Number);
                }
            }
            if (paa.size() > 0) {
                hakk.put(rad[0] as Lang.Number, paa);
            }
        }
    }

    (:arrangor)
    function eksporterHakk() as Lang.Array<Lang.Array<Lang.Number> > {
        var ut = [] as Lang.Array<Lang.Array<Lang.Number> >;
        var nokler = hakk.keys();
        for (var i = 0; i < nokler.size(); i++) {
            var paa = hakk[nokler[i]];
            if (paa != null) {
                ut.add(([ nokler[i] ] as Lang.Array<Lang.Number>).addAll(paa));
            }
        }
        return ut;
    }

    // Indeksene i `sjekk` for sjekkpunktene på et trinn.
    (:arrangor)
    function sjekkFor(trinn as Lang.String) as Lang.Array<Lang.Number> {
        var ut = [] as Lang.Array<Lang.Number>;
        for (var i = 0; i < sjekk.size(); i++) {
            if (trinn.equals(sjekk[i][SJEKK_TRINN] as Lang.String)) {
                ut.add(i);
            }
        }
        return ut;
    }

    // Om sjekkpunktet står huket av på posten.
    (:arrangor)
    function erHuket(postIndeks as Lang.Number, sjekkIndeks as Lang.Number) as Lang.Boolean {
        var paa = hakk[postIndeks];
        return paa != null && paa.indexOf(sjekkIndeks) >= 0;
    }

    // Setter hakkene på trinnet for posten til akkurat de med id i `ider`, og
    // lar hakkene på andre trinn stå — som serveren gjør med meldingen.
    (:arrangor)
    function huk(postIndeks as Lang.Number, trinn as Lang.String, ider as Lang.Array<Lang.String>) as Void {
        if (postIndeks < 0) {
            return;
        }
        var fra = hakk[postIndeks];
        var paa = [] as Lang.Array<Lang.Number>;
        if (fra != null) {
            for (var i = 0; i < fra.size(); i++) {
                var n = fra[i];
                if (n < sjekk.size() && !trinn.equals(sjekk[n][SJEKK_TRINN] as Lang.String)) {
                    paa.add(n);
                }
            }
        }
        var mine = sjekkFor(trinn);
        for (var j = 0; j < mine.size(); j++) {
            if (ider.indexOf(sjekk[mine[j]][SJEKK_ID]) >= 0) {
                paa.add(mine[j]);
            }
        }
        if (paa.size() > 0) {
            hakk.put(postIndeks, paa);
        } else {
            hakk.remove(postIndeks);
        }
    }

    (:arrangor)
    function eksporterIndeksListe(sett as Lang.Dictionary<Lang.Number, Lang.Boolean>) as Lang.Array<Lang.Number> {
        return sett.keys();
    }

    (:arrangor)
    function eksporterTildelt() as Lang.Dictionary<Lang.String, Lang.Array<Lang.Number> > {
        var ut = {} as Lang.Dictionary<Lang.String, Lang.Array<Lang.Number> >;
        var nokler = tildeltMeg.keys();
        for (var i = 0; i < nokler.size(); i++) {
            var trinn = nokler[i];
            var sett = tildeltMeg[trinn];
            if (sett != null) {
                ut.put(trinn, sett.keys());
            }
        }
        return ut;
    }

    (:arrangor)
    function leggPaaKo() as Void {
        for (var i = 0; i < ko.size(); i++) {
            var m = ko[i];
            var id = m["id"];
            if (id instanceof Lang.String) {
                var post = finn(id);
                if (post != null) {
                    var s = m["s"];
                    if (s instanceof Lang.String) {
                        post[STATUS] = s;
                    }
                    if (m.hasKey("k") && m["k"] instanceof Lang.String) {
                        post[KODE] = m["k"];
                    }
                    var a = m["a"];
                    if (s instanceof Lang.String && a instanceof Lang.Array) {
                        huk(finnIndeks(id), s, a as Lang.Array<Lang.String>);
                    }
                }
            }
        }
    }

    (:arrangor)
    function finnIndeks(id as Lang.String) as Lang.Number {
        for (var i = 0; i < poster.size(); i++) {
            var pid = poster[i][ID];
            if (pid instanceof Lang.String && pid.equals(id)) {
                return i;
            }
        }
        return -1;
    }

    (:arrangor)
    function finn(id as Lang.String) as Lang.Array or Null {
        var idx = finnIndeks(id);
        return idx >= 0 ? poster[idx] : null;
    }

    // --- Arbeidsmodus og tildeling --------------------------------------------

    (:arrangor)
    function tilgjengeligeModuser() as Lang.Array<Lang.String> {
        var ut = [] as Lang.Array<Lang.String>;
        for (var i = 0; i < steg.size(); i++) {
            var s = steg[i];
            if (!s.equals("planlagt")) {
                ut.add(s);
            }
        }
        if (ut.size() == 0) {
            ut.add("utsatt");
        }
        return ut;
    }

    (:arrangor)
    function oppdaterModus(nyModus as Lang.String) as Void {
        modus = nyModus;
        modusRang = trinnRang(nyModus);
    }

    (:arrangor)
    function sikreGyldigModus() as Void {
        var mulige = tilgjengeligeModuser();
        for (var i = 0; i < mulige.size(); i++) {
            if (mulige[i].equals(modus)) {
                modusRang = trinnRang(modus);
                return;
            }
        }
        oppdaterModus("utsatt");
    }

    (:arrangor)
    function settModus(nyModus as Lang.String) as Void {
        oppdaterModus(nyModus);
        valgt = null;
        varslet = {};
        dataVersjon++;
        lagreInnstillinger();
    }

    (:arrangor)
    function modusNavn(m as Lang.String) as Lang.String {
        if (m.equals("sjekket")) { return "Sjekk"; }
        if (m.equals("merket")) { return "Merking"; }
        if (m.equals("merke-kontrollert")) { return "Merkekontroll"; }
        if (m.equals("utsatt")) { return "Utsetting"; }
        if (m.equals("kontrollert")) { return "Kontroll"; }
        if (m.equals("prøveløpt")) { return "Prøveløping"; }
        if (m.equals("innhentet")) { return "Innhenting"; }
        return m;
    }

    // Statusen en post har, som i appen.
    (:arrangor)
    function statusNavn(s as Lang.String) as Lang.String {
        if (s.equals("planlagt")) { return "Planlagt"; }
        if (s.equals("sjekket")) { return "Sjekket"; }
        if (s.equals("merket")) { return "Merket"; }
        if (s.equals("merke-kontrollert")) { return "Merking OK"; }
        if (s.equals("utsatt")) { return "Satt ut"; }
        if (s.equals("kontrollert")) { return "Kontrollert"; }
        if (s.equals("prøveløpt")) { return "Prøveløpt"; }
        if (s.equals("innhentet")) { return "Hentet inn"; }
        if (s.equals("problem")) { return "Problem"; }
        return s;
    }

    // Indeksene til postene, sortert etter kode (tall først, så resten).
    (:arrangor)
    function indekserEtterKode() as Lang.Array<Lang.Number> {
        var n = poster.size();
        var ut = new Lang.Array<Lang.Number>[n];
        var rang = new Lang.Array<Lang.Number>[n];
        for (var i = 0; i < n; i++) {
            ut[i] = i;
            rang[i] = kodeRang(i);
        }
        // Innstikksortering med forhåndsberegnet rang (unngår gjentatt toNumber).
        for (var i = 1; i < n; i++) {
            var x = ut[i];
            var nx = rang[x];
            var j = i - 1;
            while (j >= 0 && rang[ut[j]] > nx) {
                ut[j + 1] = ut[j];
                j--;
            }
            ut[j + 1] = x;
        }
        return ut;
    }

    (:arrangor)
    function kodeRang(i as Lang.Number) as Lang.Number {
        var kode = poster[i][KODE];
        var tall = kode instanceof Lang.String ? (kode as Lang.String).toNumber() : null;
        return tall != null ? tall : 100000 + i;
    }

    (:arrangor)
    function modusKort(m as Lang.String) as Lang.String {
        if (m.equals("sjekket")) { return "SJEKK"; }
        if (m.equals("merket")) { return "MERK"; }
        if (m.equals("merke-kontrollert")) { return "MKONT"; }
        if (m.equals("utsatt")) { return "UTSETT"; }
        if (m.equals("kontrollert")) { return "KONTR"; }
        if (m.equals("prøveløpt")) { return "PRØVE"; }
        if (m.equals("innhentet")) { return "HENT"; }
        return "";
    }

    // Modusen med store bokstaver, øverst på skjermene. `toUpper` tar ikke
    // nødvendigvis ø.
    (:arrangor)
    function modusTittel(m as Lang.String) as Lang.String {
        return m.equals("prøveløpt") ? "PRØVELØPING" : modusNavn(m).toUpper();
    }

    // Det START gjør med posten i modusen, ved knappen på postskjermen.
    (:arrangor)
    function modusKnapp(m as Lang.String) as Lang.String {
        if (m.equals("sjekket")) { return "sjekk"; }
        if (m.equals("merket")) { return "merk"; }
        if (m.equals("utsatt")) { return "sett ut"; }
        if (m.equals("prøveløpt")) { return "prøveløp"; }
        if (m.equals("innhentet")) { return "hent inn"; }
        return "kontroller";
    }

    // Svaret START gir på spørsmålet i bekreftelsen (`modusOverskrift`), når
    // posten føres med en gang.
    (:arrangor)
    function modusSvar(m as Lang.String) as Lang.String {
        if (m.equals("merket")) { return "merket"; }
        if (m.equals("utsatt")) { return "sett ut"; }
        if (m.equals("prøveløpt")) { return "funnet"; }
        if (m.equals("innhentet")) { return "hent inn"; }
        return "riktig";
    }

    // Kvitteringen når posten er ført: «31 er satt ut».
    (:arrangor)
    function kvitteringTekst(kode as Lang.String, status as Lang.String) as Lang.String {
        if (status.equals("sjekket")) { return kode + " er sjekket"; }
        if (status.equals("merket")) { return kode + " er merket"; }
        if (status.equals("merke-kontrollert")) { return kode + ": merking OK"; }
        if (status.equals("utsatt")) { return kode + " er satt ut"; }
        if (status.equals("kontrollert")) { return kode + " er kontrollert"; }
        if (status.equals("prøveløpt")) { return kode + " er prøveløpt"; }
        if (status.equals("innhentet")) { return kode + " er hentet inn"; }
        if (status.equals("problem")) { return kode + " er meldt"; }
        return kode + " er ført";
    }

    (:arrangor)
    function modusOverskrift(m as Lang.String) as Lang.String {
        if (m.equals("sjekket")) { return "Postplass OK?"; }
        if (m.equals("merket")) { return "Merking ferdig?"; }
        if (m.equals("merke-kontrollert")) { return "Merking OK?"; }
        if (m.equals("utsatt")) { return "Koden på plass?"; }
        if (m.equals("kontrollert")) { return "Stemmer koden?"; }
        if (m.equals("prøveløpt")) { return "Funnet posten?"; }
        if (m.equals("innhentet")) { return "Hentet inn?"; }
        return "Bekreft post";
    }

    (:arrangor)
    function modusFerdigTekst(m as Lang.String) as Lang.String {
        if (m.equals("utsatt")) { return "Alle poster er satt ut"; }
        if (m.equals("kontrollert")) { return "Alle poster kontrollert"; }
        if (m.equals("innhentet")) { return "Alle poster hentet inn"; }
        return "Alt ferdig (" + modusNavn(m) + ")";
    }

    (:arrangor)
    function trinnRang(s as Lang.String) as Lang.Number {
        if (s.equals("problem")) { return -1; }
        if (s.equals("planlagt")) { return 0; }
        if (s.equals("sjekket")) { return 1; }
        if (s.equals("merket")) { return 2; }
        if (s.equals("merke-kontrollert")) { return 3; }
        if (s.equals("utsatt")) { return 4; }
        if (s.equals("kontrollert")) { return 5; }
        if (s.equals("prøveløpt")) { return 6; }
        if (s.equals("innhentet")) { return 7; }
        return 0;
    }

    (:arrangor)
    function harMine() as Lang.Boolean {
        return tildeltMeg.hasKey(modus);
    }

    (:arrangor)
    function erMin(indeks as Lang.Number) as Lang.Boolean {
        var sett = tildeltMeg[modus];
        return sett != null && sett.hasKey(indeks);
    }

    (:arrangor)
    function erEgenUtsatt(postId as Lang.String) as Lang.Boolean {
        var idx = finnIndeks(postId);
        return idx >= 0 && egenUtsatt.hasKey(idx);
    }

    (:arrangor)
    function gjenstaarForRang(post as Lang.Array, maalRang as Lang.Number) as Lang.Boolean {
        var s = post[STATUS];
        if (!(s instanceof Lang.String)) {
            return false;
        }
        var rang = trinnRang(s);
        if (maalRang <= 4) {
            // Før og med utsetting: alt lavere enn målet (inkl. problem) gjenstår.
            return rang < maalRang;
        }
        if (maalRang == 5) {
            // Kontroll gjelder utsatte poster og poster med problem.
            return rang == 4 || rang == -1;
        }
        // Prøveløping og innhenting: poster som står ute i skogen.
        return rang >= 4 && rang < maalRang;
    }

    // Om posten fortsatt gjenstår i gjeldende modus (uten tildelingsfilter).
    (:arrangor)
    function gjenstaarStatus(post as Lang.Array) as Lang.Boolean {
        return gjenstaarForRang(post, modusRang);
    }

    // Om posten på `indeks` skal med (tar hensyn til «Bare mine»-filteret).
    (:arrangor)
    function gjenstaarIndeks(indeks as Lang.Number) as Lang.Boolean {
        if (!gjenstaarStatus(poster[indeks])) {
            return false;
        }
        if (bareMine && harMine()) {
            return erMin(indeks);
        }
        return true;
    }

    (:arrangor)
    function antallGjenstaar() as Lang.Number {
        var n = 0;
        for (var i = 0; i < poster.size(); i++) {
            if (gjenstaarIndeks(i)) {
                n++;
            }
        }
        return n;
    }

    // Hvor mange poster som gjenstår i en modus, uten filteret «bare mine».
    (:arrangor)
    function antallGjenstaarI(m as Lang.String) as Lang.Number {
        var maalRang = trinnRang(m);
        var n = 0;
        for (var i = 0; i < poster.size(); i++) {
            if (gjenstaarForRang(poster[i], maalRang)) {
                n++;
            }
        }
        return n;
    }

    (:arrangor)
    function antallGjenstaarUtenFilter() as Lang.Number {
        var n = 0;
        for (var i = 0; i < poster.size(); i++) {
            if (gjenstaarStatus(poster[i])) {
                n++;
            }
        }
        return n;
    }

    (:arrangor)
    function utstyrPaa(post as Lang.Array) as Lang.String or Null {
        if (post.size() > UTSTYR && post[UTSTYR] instanceof Lang.String) {
            var u = post[UTSTYR] as Lang.String;
            if (u.length() > 0) {
                return u;
            }
        }
        return null;
    }

    // --- Posisjon, retning og avstand -----------------------------------------

    // Tar imot en posisjon fra GPS-en. Gir `true` når klokka nettopp kom fram
    // til en post, så den som kaller kan dirre.
    function settPosisjon(info as Position.Info) as Lang.Boolean {
        kvalitet = info.accuracy;
        var pos = info.position;
        if (pos == null || kvalitet < Position.QUALITY_POOR) {
            return false;
        }
        var grader = pos.toDegrees();
        lat = grader[0].toDouble();
        lon = grader[1].toDouble();
        cosLat = Math.cos(Math.toRadians(lat as Lang.Double)).toDouble();
        fart = info.speed;
        if (info.heading != null && fart != null && fart > 0.5) {
            kurs = info.heading;
        }
        return vedPosisjon();
    }

    // Det postutsettingen gjør med en ny posisjon: strekket som markeres,
    // startpunktet, loggsporet, og om du er framme ved en post.
    (:arrangor)
    function vedPosisjon() as Lang.Boolean {
        leggTilStrekk();
        // Ikke utløs ankomstvarsel når GPS-en bare har «POOR» kvalitet (ofte 30–50 m feil).
        if (kvalitet < Position.QUALITY_USABLE) {
            return false;
        }
        if (startLat == null) {
            startLat = lat;
            startLon = lon;
            try {
                Application.Storage.setValue("start",
                    [ lat as Lang.Double, lon as Lang.Double, Time.now().value() ]);
            } catch (e) {
            }
        }
        leggTilSpor();
        return sjekkFramme();
    }

    // Tar vare på posisjonen som et sporpunkt, når det er tid for et nytt.
    (:arrangor)
    function leggTilSpor() as Void {
        if (!delPosisjon || nokkel == null || lat == null || lon == null) {
            return;
        }
        var naa = System.getTimer();
        var n = spor.size();
        if (n >= 3) {
            var dt = naa - (spor[n - 1] as Lang.Number);
            if (dt < SPOR_MIN_MS) {
                return;
            }
            if (dt < SPOR_MAKS_MS) {
                var nord = ((spor[n - 3] as Lang.Double) - (lat as Lang.Double)) * METER_PER_GRAD;
                var ost = ((spor[n - 2] as Lang.Double) - (lon as Lang.Double)) * METER_PER_GRAD * cosLat;
                if (nord * nord + ost * ost < SPOR_MIN_M * SPOR_MIN_M) {
                    return;
                }
            }
        }
        spor.add(lat as Lang.Double);
        spor.add(lon as Lang.Double);
        spor.add(naa);
        if (spor.size() > SPOR_MAKS_PUNKTER * 3) {
            spor = spor.slice(spor.size() - SPOR_MAKS_PUNKTER * 3, null);
        }
    }

    // Sporpunktene som tekst til serveren: «sek,lat,lon;…», eldste først, der
    // sek er hvor mange sekunder siden punktet ble tatt. Klokka og serveren
    // trenger ikke være enige om hva klokka er: bare om hvor lenge siden.
    (:arrangor)
    function sporTekst(antall as Lang.Number) as Lang.String {
        var naa = System.getTimer();
        var tekst = "";
        for (var i = 0; i < antall; i++) {
            var sek = (naa - (spor[i * 3 + 2] as Lang.Number)) / 1000;
            if (i > 0) {
                tekst += ";";
            }
            tekst += sek.toString() + ","
                + (spor[i * 3] as Lang.Double).format("%.5f") + ","
                + (spor[i * 3 + 1] as Lang.Double).format("%.5f");
        }
        return tekst;
    }

    // Serveren har fått de `antall` eldste punktene.
    (:arrangor)
    function fjernSpor(antall as Lang.Number) as Void {
        var n = antall * 3;
        spor = n >= spor.size() ? [] as Lang.Array<Lang.Numeric> : spor.slice(n, null);
    }

    // Kvadrert avstand i m² uten kvadratrot og uten allokeringer.
    function avstand2(post as Lang.Array) as Lang.Double or Null {
        if (lat == null || lon == null) {
            return null;
        }
        var nord = ((post[LAT] as Lang.Numeric).toDouble() - (lat as Lang.Double)) * METER_PER_GRAD;
        var ost = ((post[LON] as Lang.Numeric).toDouble() - (lon as Lang.Double)) * METER_PER_GRAD * cosLat;
        return nord * nord + ost * ost;
    }

    // Startpunktet som en «post» med bare posisjon, til `avstand` og
    // `peiling`. `null` til klokka har hatt en brukbar posisjon.
    (:arrangor)
    function startpunkt() as Lang.Array or Null {
        if (startLat == null || startLon == null) {
            return null;
        }
        return [ "", "", startLat as Lang.Double, startLon as Lang.Double ];
    }

    // Økta er avsluttet med vilje: neste økt får sitt eget startpunkt.
    (:arrangor)
    function glemStart() as Void {
        startLat = null;
        startLon = null;
        try {
            Application.Storage.deleteValue("start");
        } catch (e) {
        }
    }

    // Meter til posten, eller `null` uten posisjon.
    function avstand(post as Lang.Array) as Lang.Double or Null {
        var d2 = avstand2(post);
        return d2 != null ? Math.sqrt(d2).toDouble() : null;
    }

    // Retningen til posten, i radianer med klokka fra nord.
    function peiling(post as Lang.Array) as Lang.Double or Null {
        if (lat == null || lon == null) {
            return null;
        }
        var nord = ((post[LAT] as Lang.Numeric).toDouble() - (lat as Lang.Double)) * METER_PER_GRAD;
        var ost = ((post[LON] as Lang.Numeric).toDouble() - (lon as Lang.Double)) * METER_PER_GRAD * cosLat;
        return Math.atan2(ost, nord).toDouble();
    }

    // Glattet retning klokka peker (radianer fra nord), eller `null`.
    function klokkeretning() as Lang.Double or Null {
        var info = Sensor.getInfo();
        var raa = null as Lang.Double or Null;
        if (info has :heading && info.heading != null) {
            raa = (info.heading as Lang.Numeric).toDouble();
        } else if (kurs != null) {
            raa = (kurs as Lang.Float).toDouble();
        }
        if (raa == null) {
            return null;
        }
        var cx = Math.cos(raa).toDouble();
        var cy = Math.sin(raa).toDouble();
        if (glattX == null || glattY == null) {
            glattX = cx;
            glattY = cy;
        } else {
            glattX = 0.65d * (glattX as Lang.Double) + 0.35d * cx;
            glattY = 0.65d * (glattY as Lang.Double) + 0.35d * cy;
        }
        return Math.atan2(glattY as Lang.Double, glattX as Lang.Double).toDouble();
    }

    (:arrangor)
    function sjekkFramme() as Lang.Boolean {
        var naermesteNyId = null as Lang.String or Null;
        var naermesteD2 = PAA_POSTEN_M2 + 1.0;

        for (var i = 0; i < poster.size(); i++) {
            var post = poster[i];
            var id = post[ID] as Lang.String;
            var d2 = avstand2(post);
            if (d2 == null) {
                continue;
            }
            var gjen = gjenstaarIndeks(i);
            if (varslet.hasKey(id)) {
                if (d2 > FORLATT_M2 || !gjen) {
                    varslet.remove(id);
                }
            } else if (d2 <= PAA_POSTEN_M2 && gjen) {
                varslet.put(id, true);
                if (d2 < naermesteD2) {
                    naermesteD2 = d2;
                    naermesteNyId = id;
                }
            }
        }
        if (naermesteNyId != null) {
            // Posten du står nærmest er den du vil krysse av.
            valgt = naermesteNyId;
            slippKvittering();
            return true;
        }
        return false;
    }

    // --- Hvilken post klokka viser (O(N) uten allokeringer) -------------------

    // Nærmeste gjenstående post i O(N) uten å bygge noen sortert kopi.
    (:arrangor)
    function naermeste() as Lang.Array or Null {
        var beste = null as Lang.Array or Null;
        var besteD2 = null as Lang.Double or Null;
        for (var i = 0; i < poster.size(); i++) {
            if (!gjenstaarIndeks(i)) {
                continue;
            }
            if (lat == null) {
                return poster[i];
            }
            var d2 = avstand2(poster[i]);
            if (d2 != null && (besteD2 == null || d2 < (besteD2 as Lang.Double))) {
                besteD2 = d2;
                beste = poster[i];
            }
        }
        return beste;
    }

    // De `maks` nærmeste gjenstående postene, sortert nærmest først.
    // O(N) i praksis (tidlig avvisning mot k-te avstand) og allokerer bare inntil `maks` plasser.
    (:arrangor)
    function naermesteIndekser(maks as Lang.Number) as Lang.Array<Lang.Number> {
        if (maks <= 0 || poster.size() == 0) {
            return [] as Lang.Array<Lang.Number>;
        }
        var idx = new Lang.Array<Lang.Number>[maks];
        var avst = new Lang.Array<Lang.Double>[maks];
        var k = 0;
        for (var i = 0; i < poster.size(); i++) {
            if (!gjenstaarIndeks(i)) {
                continue;
            }
            if (lat == null) {
                idx[k] = i;
                k++;
                if (k == maks) {
                    break;
                }
                continue;
            }
            var d2 = avstand2(poster[i]);
            var verdi = d2 != null ? d2 : 0.0d;
            if (k == maks && verdi >= avst[maks - 1]) {
                continue;
            }
            var pos = k < maks ? k : maks - 1;
            if (k < maks) {
                k++;
            }
            while (pos > 0 && avst[pos - 1] > verdi) {
                idx[pos] = idx[pos - 1];
                avst[pos] = avst[pos - 1];
                pos--;
            }
            idx[pos] = i;
            avst[pos] = verdi;
        }
        if (k == 0) {
            return [] as Lang.Array<Lang.Number>;
        }
        return k < maks ? (idx.slice(0, k) as Lang.Array<Lang.Number>) : idx;
    }

    // Sortert liste av indekser (in-place insertion sort — ingen slice-kopiering).
    // Brukes bare ved blaing og kart, ikke på hver skjermoppdatering.
    (:arrangor)
    function gjenstaaendeIndekser() as Lang.Array<Lang.Number> {
        var n = antallGjenstaar();
        if (n == 0) {
            return [] as Lang.Array<Lang.Number>;
        }
        var idx = new Lang.Array<Lang.Number>[n];
        var avst = new Lang.Array<Lang.Double>[n];
        var k = 0;
        for (var i = 0; i < poster.size(); i++) {
            if (!gjenstaarIndeks(i)) {
                continue;
            }
            var d2 = avstand2(poster[i]);
            var verdi = d2 != null ? d2 : 0.0d;
            if (lat == null) {
                idx[k] = i;
                avst[k] = verdi;
            } else {
                var pos = k;
                while (pos > 0 && avst[pos - 1] > verdi) {
                    idx[pos] = idx[pos - 1];
                    avst[pos] = avst[pos - 1];
                    pos--;
                }
                idx[pos] = i;
                avst[pos] = verdi;
            }
            k++;
        }
        return idx;
    }

    // Posten klokka viser vei til: den valgte (hvis den fortsatt gjenstår),
    // ellers den nærmeste som gjenstår. `null` når alt er gjort.
    (:arrangor)
    function maal() as Lang.Array or Null {
        if (valgt != null) {
            var idx = finnIndeks(valgt as Lang.String);
            if (idx >= 0 && gjenstaarIndeks(idx)) {
                return poster[idx];
            }
            valgt = null;
        }
        return naermeste();
    }

    // Rangeringen til valgt post (1-indeksert), eller 0 når klokka følger nærmeste.
    // O(N) uten allokering.
    (:arrangor)
    function valgtPlass() as Lang.Number {
        if (valgt == null) {
            return 0;
        }
        var valgtIdx = finnIndeks(valgt as Lang.String);
        if (valgtIdx < 0 || !gjenstaarIndeks(valgtIdx)) {
            return 0;
        }
        var valgtD2 = avstand2(poster[valgtIdx]);
        var foran = 0;
        for (var i = 0; i < poster.size(); i++) {
            if (i == valgtIdx || !gjenstaarIndeks(i)) {
                continue;
            }
            if (valgtD2 == null) {
                if (i < valgtIdx) {
                    foran++;
                }
            } else {
                var d2 = avstand2(poster[i]);
                if (d2 != null && (d2 < valgtD2 || (d2 == valgtD2 && i < valgtIdx))) {
                    foran++;
                }
            }
        }
        return foran + 1;
    }

    // Blar til en post lenger unna (+1) eller nærmere (-1).
    (:arrangor)
    function bla(retning as Lang.Number) as Void {
        var liste = gjenstaaendeIndekser();
        if (liste.size() == 0) {
            return;
        }
        var naa = maal();
        var plass = 0;
        if (naa != null) {
            var naaId = naa[ID] as Lang.String;
            for (var i = 0; i < liste.size(); i++) {
                if ((poster[liste[i]][ID] as Lang.String).equals(naaId)) {
                    plass = i;
                    break;
                }
            }
        }
        plass += retning;
        if (plass < 0) {
            plass = 0;
        }
        if (plass >= liste.size()) {
            plass = liste.size() - 1;
        }
        // Øverst i lista er «den nærmeste», og den skal følge deg når du går.
        valgt = plass == 0 ? null : (poster[liste[plass]][ID] as Lang.String);
    }

    // --- Avkryssing og angre --------------------------------------------------

    // Fører posten til `nyStatus` (vanligvis gjeldende `modus`, eller `"problem"`),
    // og legger meldingen i køen til serveren. Slår opp posten på id i `poster`
    // så en bakgrunnssynk mens bekreftelsen sto åpen ikke etterlater gammelt objekt.
    //
    // `huket` er id-ene til sjekkpunktene som ble huket av på trinnet, når
    // klokka viste sjekklista; `null` når den ikke gjorde det, og da rører
    // serveren ikke hakkene.
    (:arrangor)
    function merkPost(postId as Lang.String, nyStatus as Lang.String, nyKode as Lang.String or Null,
            huket as Lang.Array<Lang.String> or Null) as Void {
        var idx = finnIndeks(postId);
        var post = idx >= 0 ? poster[idx] : null;
        var forrigeStatus = (post != null && post[STATUS] instanceof Lang.String)
            ? (post[STATUS] as Lang.String) : "planlagt";
        var forrigeKode = (post != null && post[KODE] instanceof Lang.String)
            ? (post[KODE] as Lang.String) : "";

        var tid = Time.now().value();
        var melding = {
            "id" => postId,
            "s" => nyStatus,
            "t" => tid
        } as Lang.Dictionary;

        if (nyKode != null && !nyKode.equals(forrigeKode)) {
            melding.put("k", nyKode);
            if (post != null) {
                post[KODE] = nyKode;
            }
        }
        var noyaktighet = noyaktighetM();
        if (nyStatus.equals("utsatt") && lat != null && lon != null && noyaktighet != null) {
            melding.put("g", [ lat as Lang.Double, lon as Lang.Double, noyaktighet ]);
        }
        if (post != null) {
            post[STATUS] = nyStatus;
        }
        if (huket != null && !nyStatus.equals("problem")) {
            melding.put("a", huket);
            huk(idx, nyStatus, huket);
        }

        // Huskes for «Angre siste» i menyen.
        sistId = postId;
        sistKode = (nyKode != null) ? nyKode : forrigeKode;
        sistForrigeStatus = forrigeStatus;
        sistForrigeKode = forrigeKode;
        sistMeldingTid = tid;

        ko.add(melding);
        lagreKo();
        valgt = null;
        varslet.remove(postId);
        dataVersjon++;
        if (!nyStatus.equals("problem")) {
            Opptak.runde();
        }
    }

    // Tidspunktet for siste markering i økta. Det er det lenka til telefonen
    // peker på markeringen med, se `merkeFraLenke` i src/lib/klokkemerke.ts.
    (:arrangor)
    var sistMerkeTid as Lang.Number or Null = null;

    // Markerer stedet du står (kartfeil, sti, vegetasjon …), så det blir en
    // kommentar i løypeleggingen. Går i samme kø som avkryssingene — uten
    // `id`, så serveren skiller dem fra hverandre, se src/lib/klokkemerke.ts.
    // Gir `false` når klokka ikke har en fersk posisjon å markere.
    (:arrangor)
    function merkHer(kategori as Lang.String) as Lang.Boolean {
        var noyaktighet = noyaktighetM();
        if (lat == null || lon == null || noyaktighet == null) {
            return false;
        }
        var tid = Time.now().value();
        sistMerkeTid = tid;
        ko.add({
            "m" => kategori,
            "t" => tid,
            "g" => [ lat as Lang.Double, lon as Lang.Double, noyaktighet ]
        } as Lang.Dictionary);
        lagreKo();
        return true;
    }

    // --- Strekk: en markering fra her til der --------------------------------

    // En sti som ikke finnes, et hogstfelt som er større enn på kartet: det
    // som er feil langs et strekk, ikke på ett punkt. Du starter der det
    // begynner, går langs, og avslutter der det slutter; klokka tar vare på
    // punkter underveis, og hele strekket blir én kommentar med en linje i
    // løypeleggingen. Se `Klokkemerke` i src/lib/klokkemerke.ts.

    // Kategorien til strekket som er i gang, eller `null`.
    (:arrangor)
    var strekkKat as Lang.String or Null = null;
    // Når det startet, i sekunder siden 1970. Blir markeringens tidspunkt.
    (:arrangor)
    var strekkTid as Lang.Number = 0;
    // Nøyaktigheten ved start, i meter.
    (:arrangor)
    var strekkNoy as Lang.Number = 0;
    // Punktene så langt, flatt: lat, lon, lat, lon … Det første er starten.
    (:arrangor)
    var strekkPunkter as Lang.Array<Lang.Double> = [] as Lang.Array<Lang.Double>;
    (:arrangor)
    var strekkLengdeSum as Lang.Double = 0.0d;

    // Så tett punktene tas, og hvor mange det kan bli før hvert andre
    // tynnes bort. 80 punkter er under to kB i køen.
    (:arrangor)
    const STREKK_MIN_M = 10.0d;
    (:arrangor)
    const STREKK_MAKS = 80;

    // Starter et strekk der du står. `false` uten GPS-posisjon.
    (:arrangor)
    function startStrekk(kategori as Lang.String) as Lang.Boolean {
        var noyaktighet = noyaktighetM();
        if (lat == null || lon == null || noyaktighet == null) {
            return false;
        }
        strekkKat = kategori;
        strekkTid = Time.now().value();
        strekkNoy = noyaktighet;
        strekkPunkter = [ lat as Lang.Double, lon as Lang.Double ] as Lang.Array<Lang.Double>;
        strekkLengdeSum = 0.0d;
        return true;
    }

    // Legger posisjonen til strekket, når du har flyttet deg langt nok.
    (:arrangor)
    function leggTilStrekk() as Void {
        var n = strekkPunkter.size();
        if (strekkKat == null || n < 2 || lat == null || lon == null) {
            return;
        }
        var seg = avstandM(strekkPunkter[n - 2], strekkPunkter[n - 1], lat as Lang.Double, lon as Lang.Double);
        if (seg < STREKK_MIN_M) {
            return;
        }
        strekkPunkter.add(lat as Lang.Double);
        strekkPunkter.add(lon as Lang.Double);
        strekkLengdeSum += seg;
        if (strekkPunkter.size() > STREKK_MAKS * 2) {
            // Hvert andre punkt bort, men det første og det siste blir.
            var tynnet = [] as Lang.Array<Lang.Double>;
            var antall = strekkPunkter.size() / 2;
            for (var i = 0; i < antall; i++) {
                if (i % 2 == 0 || i == antall - 1) {
                    tynnet.add(strekkPunkter[i * 2]);
                    tynnet.add(strekkPunkter[i * 2 + 1]);
                }
            }
            strekkPunkter = tynnet;
            var sum = 0.0d;
            for (var j = 2; j + 1 < strekkPunkter.size(); j += 2) {
                sum += avstandM(strekkPunkter[j - 2], strekkPunkter[j - 1], strekkPunkter[j], strekkPunkter[j + 1]);
            }
            strekkLengdeSum = sum;
        }
    }

    // Lengden så langt, i meter, langs punktene inkludert fram til der du står.
    (:arrangor)
    function strekkLengde() as Lang.Double {
        var n = strekkPunkter.size();
        if (lat != null && lon != null && n >= 2) {
            var siste = avstandM(strekkPunkter[n - 2], strekkPunkter[n - 1], lat as Lang.Double, lon as Lang.Double);
            if (siste >= 2.0d) {
                return strekkLengdeSum + siste;
            }
        }
        return strekkLengdeSum;
    }

    // Avslutter strekket der du står, og legger det i køen. `false` når det
    // ikke ble noe av: uten GPS, eller kortere enn ett punkt til.
    (:arrangor)
    function avsluttStrekk() as Lang.Boolean {
        if (strekkKat == null) {
            return false;
        }
        if (lat != null && lon != null) {
            var n = strekkPunkter.size();
            if (avstandM(strekkPunkter[n - 2], strekkPunkter[n - 1], lat as Lang.Double, lon as Lang.Double) >= 2.0d) {
                strekkPunkter.add(lat as Lang.Double);
                strekkPunkter.add(lon as Lang.Double);
            }
        }
        if (strekkPunkter.size() < 4) {
            return false;
        }
        // Starten i `g`, som en vanlig markering; resten i `l`. En server som
        // ikke kjenner `l`, lager et punkt av starten.
        ko.add({
            "m" => strekkKat as Lang.String,
            "t" => strekkTid,
            "g" => [ strekkPunkter[0], strekkPunkter[1], strekkNoy ],
            "l" => strekkPunkter.slice(2, null)
        } as Lang.Dictionary);
        lagreKo();
        sistMerkeTid = strekkTid;
        avbrytStrekk();
        return true;
    }

    (:arrangor)
    function avbrytStrekk() as Void {
        strekkKat = null;
        strekkPunkter = [] as Lang.Array<Lang.Double>;
        strekkLengdeSum = 0.0d;
    }

    // Avstand i meter mellom to punkter, flatt regnet: nøyaktig nok på de
    // korte avstandene mellom punktene i et strekk.
    function avstandM(la1 as Lang.Double, lo1 as Lang.Double, la2 as Lang.Double, lo2 as Lang.Double) as Lang.Double {
        var nord = (la2 - la1) * METER_PER_GRAD;
        var ost = (lo2 - lo1) * METER_PER_GRAD * cosLat;
        return Math.sqrt(nord * nord + ost * ost).toDouble();
    }

    // Posten som nettopp ble ført: viser kvitteringen en liten stund.
    (:arrangor)
    function visKvittering(status as Lang.String) as Void {
        kvitteringStatus = status;
        // «Angret: 31» like før gjelder ikke lenger.
        beskjed = null;
        kvitteringTil = System.getTimer() + KVITTERING_MS;
        if (kvitteringTil == 0) {
            kvitteringTil = 1;
        }
    }

    (:arrangor)
    function harKvittering() as Lang.Boolean {
        if (kvitteringTil != 0 && System.getTimer() - kvitteringTil > 0) {
            kvitteringTil = 0;
        }
        return kvitteringTil != 0;
    }

    // Kvitteringen viker for det neste: en knapp, eller en ny post.
    (:arrangor)
    function slippKvittering() as Void {
        kvitteringTil = 0;
    }

    (:arrangor)
    function kanAngre() as Lang.Boolean {
        return sistId != null && finn(sistId as Lang.String) != null;
    }

    // Angrer siste avkryssing. `sendtAntall` er hvor mange meldinger foran i
    // køen som akkurat nå er underveis til serveren og derfor ikke må slettes.
    (:arrangor)
    function angreSiste(sendtAntall as Lang.Number) as Lang.Boolean {
        if (sistId == null) {
            return false;
        }
        var id = sistId as Lang.String;
        var post = finn(id);
        if (post == null) {
            sistId = null;
            return false;
        }
        // Trinnet som angres, er ikke gjort lenger, og hakkene på det heller
        // ikke — serveren rydder dem på samme vis (`ryddAvkryssinger`).
        var angret = post[STATUS];
        if (angret instanceof Lang.String) {
            huk(finnIndeks(id), angret, [] as Lang.Array<Lang.String>);
        }
        post[STATUS] = sistForrigeStatus;
        post[KODE] = sistForrigeKode;

        // Ligger meldingen fortsatt bakerst i køen og er ikke sendt ennå, kan vi
        // bare ta den ut. Ellers legger vi inn en ny melding med forrige status.
        var fjernet = false;
        if (ko.size() > sendtAntall) {
            var siste = ko[ko.size() - 1];
            var sid = siste["id"];
            var stid = siste["t"];
            if (sid instanceof Lang.String && sid.equals(id)
                && stid instanceof Lang.Number && stid == sistMeldingTid) {
                ko = ko.slice(0, ko.size() - 1) as Lang.Array<Lang.Dictionary>;
                fjernet = true;
            }
        }
        if (!fjernet) {
            var retur = {
                "id" => id,
                "s" => sistForrigeStatus,
                "t" => Time.now().value()
            } as Lang.Dictionary;
            if (!sistKode.equals(sistForrigeKode)) {
                retur.put("k", sistForrigeKode);
            }
            ko.add(retur);
        }

        lagreKo();
        valgt = id;
        sistId = null;
        slippKvittering();
        dataVersjon++;
        return true;
    }

    // Nøyaktigheten i meter, grovt anslått. `null` når klokka ikke har en
    // fersk posisjon (da står `lat`/`lon` igjen fra en tidligere fiks).
    //
    // «POOR» tas med: posisjonen der en post ble satt ut skal lagres uansett,
    // og ±50 m forteller i ettertid at signalet var svakt — det er nettopp det
    // man vil vite når posisjonen ikke stemmer med kartet.
    function noyaktighetM() as Lang.Number or Null {
        if (kvalitet >= Position.QUALITY_GOOD) {
            return 10;
        }
        if (kvalitet >= Position.QUALITY_USABLE) {
            return 25;
        }
        if (kvalitet >= Position.QUALITY_POOR) {
            return 50;
        }
        return null;
    }

    // Tar bort de `antall` første fra køen, etter at serveren har tatt dem imot.
    (:arrangor)
    function kvitter(antall as Lang.Number) as Void {
        if (antall >= ko.size()) {
            ko = [] as Lang.Array<Lang.Dictionary>;
        } else {
            ko = ko.slice(antall, null) as Lang.Array<Lang.Dictionary>;
        }
        lagreKo();
    }

    // --- Vibrasjon og lyd -----------------------------------------------------

    // Dobbel puls når du ankommer innen 15 m av en post.
    function dirrAnkomst() as Void {
        if (Attention has :vibrate) {
            Attention.vibrate([
                new Attention.VibeProfile(100, 400),
                new Attention.VibeProfile(0, 180),
                new Attention.VibeProfile(100, 400)
            ]);
        }
    }

    // Kort kontant puls når en post bekreftes avkrysset.
    function dirrBekreft() as Void {
        if (Attention has :vibrate) {
            Attention.vibrate([
                new Attention.VibeProfile(90, 150)
            ]);
        }
        if (Attention has :playTone) {
            Attention.playTone(Attention.TONE_SUCCESS);
        }
    }

    // To korte når et problem er meldt, og ingen lyd: det skal ikke kunne tas
    // for at posten er ført.
    (:arrangor)
    function dirrProblem() as Void {
        if (Attention has :vibrate) {
            Attention.vibrate([
                new Attention.VibeProfile(100, 100),
                new Attention.VibeProfile(0, 120),
                new Attention.VibeProfile(100, 100)
            ]);
        }
    }

    // --- Uten postutsetting (O-løyper løper, se Smaa.mc) -------------------------

    (:ikkeArrangor)
    function slippKvittering() as Void {
    }

    (:ikkeArrangor)
    function lastPostvalg(innst as Lang.Dictionary) as Void {
    }

    (:ikkeArrangor)
    function lastPoster() as Void {
    }

    (:ikkeArrangor)
    function vedPosisjon() as Lang.Boolean {
        return false;
    }

    (:ikkeArrangor)
    function strekkBeskjed() as Lang.String or Null {
        return null;
    }

    (:ikkeArrangor)
    function glemStart() as Void {
    }

    (:ikkeArrangor)
    function kobleFra() as Void {
    }
}
