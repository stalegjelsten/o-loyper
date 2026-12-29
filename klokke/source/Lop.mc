using Toybox.Activity;
using Toybox.Application;
using Toybox.Attention;
using Toybox.Lang;
using Toybox.Math;
using Toybox.Position;
using Toybox.System;
using Toybox.Time;

// Klokkeløp: å løpe en løype, mens klokka stempler postene selv.
//
// Verten lager løpet i appen og får en kode. Den tastes her som koden fra
// appen, og serveren svarer med en nøkkel til løpet i stedet for til et
// arrangement (se `onKoblet` i Synk.mc og server/src/klokkelop.ts). Klokka
// henter lista over løypene, du velger én, og postene i den hentes.
//
// Tida starter når du løper ut av starttrekanten (eller på START, når løypa
// ikke har noen, eller GPS-en ikke vil). Posten stemples når GPS-en er
// innenfor radiusen — bare den neste, i rekkefølgen løypa har — og målet når
// du kommer dit, også om poster mangler. Vil ikke GPS-en, stempler du for
// hånd: LAP (BACK) gjør klar, og START bekrefter. Tidene sendes til serveren
// ved start, etter hver post og i mål, hver gang med alt.
//
// En poengløype (poengorientering) har poeng på postene og en makstid. Da
// stempler klokka hvilken som helst post den er ved, i den rekkefølgen
// løperen vil, teller ned makstida og viser poengene. `neste` er da den
// nærmeste posten som ikke er tatt, til «Vis vei», kartet og stempling for
// hånd; når alle er tatt, målet.
//
// I en vanlig løype kan løperen velge det samme underveis («Fri rekkefølge» i
// løpemenyen, `fri`): da stemples postene som i en poengløype, men uten poeng
// og makstid. Er postene tatt i en annen rekkefølge enn løypa har, eller
// mangler noen, får ikke resultatet noen plass (`iRekkefolge`, og
// `resultatstatus` i src/lib/klokkelop.ts).
//
// En intervalløype har poster der et drag slutter, pausen går, og det neste
// draget begynner når løperen løper ut igjen (LopDrag.mc).
//
// Løpet lever ved siden av koblingen til et arrangement (Modell) og tar over
// skjermen så lenge det varer. Alt lagres, så et løp overlever at appen
// lukkes og åpnes igjen.
(:loper)
module Lop {

    // Feltene i en post, i rekkefølgen serveren sender dem.
    const KODE = 0;
    const LAT = 1;
    const LON = 2;
    const ART = 3;

    var nokkel as Lang.String or Null = null;
    var tittel as Lang.String = "";
    // Løypene i løpet: [navn, antall poster, lengde i meter], og klassene
    // bak når løypa har flere. `null` til de er hentet.
    var oversikt as Lang.Array<Lang.Array> or Null = null;
    var radius as Lang.Number = 20;
    // Løypa som er valgt (plassen i `oversikt`), eller -1.
    var loype as Lang.Number = -1;
    var loypeNavn as Lang.String = "";
    // Klassen løperen valgte etter løypa, når den har flere; ellers "".
    // Sendes med løpet, så resultatene fordeles på klasser.
    var klasse as Lang.String = "";
    // Postene som stemples, uten start: [kode, lat, lon, art]. `null` til de er hentet.
    var poster as Lang.Array<Lang.Array> or Null = null;
    // Start i sekunder siden 1970, eller 0 før løpet er startet.
    var start as Lang.Number = 0;
    // Sekunder fra start til hver post, eller -1.
    var tider as Lang.Array<Lang.Number> = [] as Lang.Array<Lang.Number>;
    var manuelle as Lang.Array<Lang.Number> = [] as Lang.Array<Lang.Number>;
    // Strekkene løpt med hjelp («Vis vei» eller kartet): plassen i `poster`
    // til posten strekket går til. Merkes med † i resultatene.
    var hjelp as Lang.Array<Lang.Number> = [] as Lang.Array<Lang.Number>;
    // Om verten lar løperne få hjelp, og om en hjelpeskjerm står åpen nå.
    var hjelpTillatt as Lang.Boolean = true;
    var hjelpApen as Lang.Boolean = false;
    // Posten klokka venter på.
    var neste as Lang.Number = 0;
    // Løperen tar postene i den rekkefølgen hen vil, i en vanlig løype.
    var fri as Lang.Boolean = false;
    // Hjelpen er brukt siden forrige stempling, når rekkefølgen er fri: da
    // vites det først ved stemplingen hvilket strekk den gjaldt.
    var hjelpBrukt as Lang.Boolean = false;
    // Koden til posten som sist ble stemplet, til løperen har forlatt den:
    // står den flere ganger i løypa, skal ikke alle gangene stemples i ett.
    var staarVed as Lang.Array or Null = null;
    // Poengene til hver post i `poster` i en poengløype, eller `null` i en
    // vanlig løype. Makstida (sekunder), trekket per påbegynte minutt over,
    // og minuttene over før resultatet ikke teller (-1: ingen grense).
    var poeng as Lang.Array<Lang.Number> or Null = null;
    var makstid as Lang.Number = 0;
    var trekk as Lang.Number = 0;
    var grense as Lang.Number = -1;
    // Hvor langt varslene om makstida er kommet: 1 fem minutter igjen, 2 ute.
    var varslet as Lang.Number = 0;
    var ferdig as Lang.Boolean = false;
    // Økes for hver endring; `sendtVersjon` er det serveren sist fikk.
    var versjon as Lang.Number = 0;
    var sendtVersjon as Lang.Number = 0;
    // Plassen i løypa fra serveren etter målgang: [plass, av, sekunder bak].
    var plass as Lang.Array<Lang.Number> or Null = null;
    // Forsøket med denne koden: hvert nytt løp får en egen rad på serveren.
    var forsok as Lang.Number = 0;
    // Løperen valgte å holde løpet privat da løypa ble valgt: klokka
    // stempler som ellers, men verken sporet (Lopsspor.mc) eller tidene
    // (`usendt`) sendes. Til den som bare vil ha stemplinger i skogen.
    var privat as Lang.Boolean = false;
    // Tjenesten sporet blir offentlig på, til spørsmålet (fra serveren).
    var instans as Lang.String = "";
    // Om løpet er offentlig på tjenesten (`o` fra serveren). Et privat løp
    // (standard for nye) viser resultatene bare for de innloggede i klubben,
    // og spørsmålet sier da «Del med klubben». Uten feltet: offentlig.
    var offentlig as Lang.Boolean = true;
    // Kartflisene til arrangementet løpet hører til, `{ fv, fl, g }`, eller
    // `null`. Klokker som kan dreie et bilde, viser dem under «Kart» i
    // løpemenyen (Fliskart.mc).
    var kart as Lang.Dictionary or Null = null;

    // Starttrekanten, som en post [kode, lat, lon, "s"], eller `null` når
    // løypa ikke har noen. Tida starter når du løper ut av den (siste gang
    // før første post).
    var startPost as Lang.Array or Null = null;
    // Om du står i starttrekanten, og sist gang du var der (sekunder siden 1970).
    var iStart as Lang.Boolean = false;
    var sistIStart as Lang.Number = 0;
    // Om løperen startet løpet for hånd (LAP + bekreft). Da skal ikke en
    // passering av starttrekanten flytte starttiden.
    var manuellStart as Lang.Boolean = false;
    // Om du har vært et stykke unna målet siden start. Står start og mål
    // på samme sted, skal ikke målet stemple i det du løper ut.
    var forlotMaal as Lang.Boolean = false;

    // Forrige løpskode som ble brukt: huskes på tvers av økter (også etter
    // `glem`), så appen kan foreslå samme løp ved neste oppstart.
    var sistKode as Lang.String or Null = null;
    var sistTittel as Lang.String = "";
    var sistDato as Lang.String = "";

    // LAP (BACK) gjør klar til å stemple for hånd, og START bekrefter. Klar
    // til `klarTil` (System.getTimer), eller 0.
    const KLAR_MS = 10000;
    var klarTil as Lang.Number = 0;

    // START etter LAP svarer på spørsmålet, også når det nettopp er borte
    // fordi GPS-en stemplet posten først, tiden gikk ut, eller START alt er
    // trykket. Til da (System.getTimer) setter START derfor ikke aktiviteten
    // på pause (`fangStart` i LopView.mc). 0: ikke vernet.
    const VERN_MS = 5000;
    var vernTil as Lang.Number = 0;
    // LAP rett etter at GPS-en stemplet, gjelder posten den tok, og ikke den
    // neste (eller, i mål, å avslutte): til da, og navnet på posten.
    var gpsTil as Lang.Number = 0;
    var gpsPost as Lang.String = "";

    // Posten som sist ble stemplet, så klokka kan vise hvor den står i løypa
    // (`etterStempling`): mens du er innenfor radiusen etter GPS-stempling,
    // og en stund etter stempling for hånd. Avslører en løype eller
    // georeferering som er litt forskjøvet. Lagres ikke.
    var sistPost as Lang.Array or Null = null;
    var sistManuell as Lang.Boolean = false;
    // Til da (System.getTimer) vises avstanden etter stempling for hånd.
    var sistVisTil as Lang.Number = 0;
    const VIS_MANUELL_MS = 30000;

    // Det siste løpet som er over, til «Strekktider»: postene ([kode, art]),
    // tidene og det serveren har regnet av sporet. Står også etter at løpet
    // er glemt og koden tastet igjen, eller et nytt løp er valgt, og lagres
    // for seg («forrigeLop»). Feltene: k (løpskoden), nk (nøkkelen), fo
    // (forsøket), n (løypa), p, ti, m, h, pv (privat), og fra serveren
    // bt (tidene flyttet etter sporet), bb (sekunder bak beste per strekk),
    // bp (plassen per strekk) og bs (1 sporet, 2 brikketider).
    var forrige as Lang.Dictionary or Null = null;
    // Om strekktidene fra serveren er hentet siden appen startet, eller
    // siden de sist ble åpnet: de andre kan ha kommet i mål imens.
    var strekkFersk as Lang.Boolean = false;

    // Aktivitetens distanse (meter) da tida startet, så løpeskjermen viser
    // distansen i løypa uten oppvarmingen. Lagres ikke: åpnes appen midt i
    // løpet, er aktiviteten ny og teller fra null.
    var startDist as Lang.Float = 0.0;

    function aktiv() as Lang.Boolean {
        return nokkel != null;
    }

    function iGang() as Lang.Boolean {
        return start > 0 && !ferdig;
    }

    // Om løpet er startet, også når det er over.
    function startet() as Lang.Boolean {
        return start > 0;
    }

    // Et privat løp sendes aldri: verken sporet eller tidene forlater klokka.
    function usendt() as Lang.Boolean {
        return !privat && start > 0 && versjon != sendtVersjon;
    }

    // --- Lagring --------------------------------------------------------------

    function last() as Void {
        var sl = Application.Storage.getValue("sistLop");
        if (sl instanceof Lang.Dictionary) {
            var sk = sl["k"];
            sistKode = (sk instanceof Lang.String && sk.length() > 0) ? sk : null;
            var st0 = sl["t"];
            sistTittel = (st0 instanceof Lang.String) ? st0 : "";
            var sd = sl["d"];
            sistDato = (sd instanceof Lang.String) ? sd : "";
        }
        var fl = Application.Storage.getValue("forrigeLop");
        forrige = (fl instanceof Lang.Dictionary && fl["p"] instanceof Lang.Array && fl["ti"] instanceof Lang.Array)
            ? fl : null;
        var d = Application.Storage.getValue("lop");
        if (!(d instanceof Lang.Dictionary)) {
            return;
        }
        var k = d["k"];
        if (!(k instanceof Lang.String)) {
            return;
        }
        nokkel = k;
        var t = d["t"];
        tittel = (t instanceof Lang.String) ? t : "";
        var o = d["o"];
        oversikt = (o instanceof Lang.Array) ? (o as Lang.Array<Lang.Array>) : null;
        var r = d["r"];
        radius = (r instanceof Lang.Number) ? r : 20;
        var l = d["l"];
        loype = (l instanceof Lang.Number) ? l : -1;
        var n = d["n"];
        loypeNavn = (n instanceof Lang.String) ? n : "";
        var kl = d["kl"];
        klasse = (kl instanceof Lang.String) ? kl : "";
        var p = d["p"];
        poster = (p instanceof Lang.Array) ? (p as Lang.Array<Lang.Array>) : null;
        var st = d["st"];
        start = (st instanceof Lang.Number) ? st : 0;
        var ti = d["ti"];
        tider = (ti instanceof Lang.Array) ? (ti as Lang.Array<Lang.Number>) : [] as Lang.Array<Lang.Number>;
        var m = d["m"];
        manuelle = (m instanceof Lang.Array) ? (m as Lang.Array<Lang.Number>) : [] as Lang.Array<Lang.Number>;
        var hj = d["h"];
        hjelp = (hj instanceof Lang.Array) ? (hj as Lang.Array<Lang.Number>) : [] as Lang.Array<Lang.Number>;
        var ht = d["ht"];
        hjelpTillatt = (ht instanceof Lang.Boolean) ? ht : true;
        var fo = d["fo"];
        forsok = (fo instanceof Lang.Number) ? fo : 0;
        var pv = d["pv"];
        privat = (pv instanceof Lang.Boolean) ? pv : false;
        var ins = d["in"];
        instans = (ins instanceof Lang.String) ? ins : "";
        var of = d["of"];
        offentlig = (of instanceof Lang.Boolean) ? of : true;
        kart = Modell.lesFliskilde(d["kf"] as Lang.Object or Null);
        var sp = d["sp"];
        startPost = (sp instanceof Lang.Array) ? sp : null;
        var ms = d["ms"];
        manuellStart = (ms instanceof Lang.Boolean) ? ms : false;
        var fm = d["fm"];
        forlotMaal = (fm instanceof Lang.Boolean) ? fm : false;
        var ne = d["ne"];
        neste = (ne instanceof Lang.Number) ? ne : 0;
        var fr = d["fr"];
        fri = (fr instanceof Lang.Boolean) ? fr : false;
        var hb = d["hb"];
        hjelpBrukt = (hb instanceof Lang.Boolean) ? hb : false;
        var pg = d["pg"];
        poeng = (pg instanceof Lang.Array) ? (pg as Lang.Array<Lang.Number>) : null;
        var pr = d["pr"];
        if (pr instanceof Lang.Array && pr.size() == 3) {
            makstid = pr[0] as Lang.Number;
            trekk = pr[1] as Lang.Number;
            grense = pr[2] as Lang.Number;
        } else {
            poeng = null;
        }
        var f = d["f"];
        ferdig = (f instanceof Lang.Boolean) ? f : false;
        var u = d["u"];
        // Det som ikke var sendt da appen ble lukket, sendes nå.
        versjon = 1;
        sendtVersjon = (u instanceof Lang.Boolean && u) ? 0 : 1;
        if (poster != null && tider.size() != (poster as Lang.Array).size()) {
            poster = null;
            start = 0;
        }
        if (poeng != null && poster != null && (poeng as Lang.Array).size() != (poster as Lang.Array).size()) {
            poeng = null;
        }
        Drag.glem();
        if (poster != null) {
            Drag.last(d as Lang.Dictionary);
        }
        // Et løp som var over før strekktidene ble husket for seg.
        if (forrige == null && ferdig && start > 0) {
            huskForrige();
        }
    }

    function lagre() as Void {
        if (nokkel == null) {
            Application.Storage.deleteValue("lop");
            return;
        }
        try {
            var d = {} as Lang.Dictionary<Application.Storage.KeyType, Application.Storage.ValueType>;
            d.put("k", nokkel as Lang.String);
            d.put("t", tittel);
            if (oversikt != null) {
                d.put("o", oversikt as Application.Storage.ValueType);
            }
            d.put("r", radius);
            d.put("l", loype);
            d.put("n", loypeNavn);
            d.put("kl", klasse);
            if (poster != null) {
                d.put("p", poster as Application.Storage.ValueType);
            }
            d.put("st", start);
            d.put("ti", tider as Application.Storage.ValueType);
            d.put("m", manuelle as Application.Storage.ValueType);
            d.put("h", hjelp as Application.Storage.ValueType);
            d.put("ht", hjelpTillatt);
            d.put("ne", neste);
            d.put("fr", fri);
            d.put("hb", hjelpBrukt);
            if (poeng != null) {
                d.put("pg", poeng as Application.Storage.ValueType);
                var pr = [ makstid, trekk, grense ] as Lang.Array<Lang.Number>;
                d.put("pr", pr as Application.Storage.ValueType);
            }
            Drag.lagre(d);
            d.put("fo", forsok);
            d.put("pv", privat);
            d.put("in", instans);
            d.put("of", offentlig);
            if (kart != null) {
                d.put("kf", kart as Application.Storage.ValueType);
            }
            if (startPost != null) {
                d.put("sp", startPost as Application.Storage.ValueType);
            }
            d.put("ms", manuellStart);
            d.put("fm", forlotMaal);
            d.put("f", ferdig);
            d.put("u", usendt());
            var nv = Modell.hentLopernavn();
            if (nv.length() > 0) {
                d.put("nv", nv);
            }
            try {
                Application.Storage.setValue("lop", d);
            } catch (e) {
                // Fullt: løpet går foran kartet (Kartlager.mc).
                slippKart();
                Application.Storage.setValue("lop", d);
            }
        } catch (e) {
            // Lagringen er full: løpet lever i minnet til appen lukkes.
        }
    }

    // --- Det serveren gir -----------------------------------------------------

    // En ny kode er tastet: alt fra før er glemt.
    function begynn(ny as Lang.String, navn as Lang.String or Null) as Void {
        glem();
        nokkel = ny;
        tittel = navn == null ? "" : navn;
        lagre();
    }

    function settOversikt(data as Lang.Dictionary) as Void {
        var t = data["t"];
        if (t instanceof Lang.String) {
            tittel = t;
        }
        var r = data["r"];
        if (r instanceof Lang.Number) {
            radius = r;
        }
        var h = data["h"];
        hjelpTillatt = true;
        if (h instanceof Lang.Number && h == 0) {
            hjelpTillatt = false;
        }
        var ins = data["i"];
        if (ins instanceof Lang.String) {
            instans = ins;
        }
        var o = data["o"];
        offentlig = true;
        if (o instanceof Lang.Number && o == 0) {
            offentlig = false;
        }
        kart = Modell.lesFliskilde(data["k"] as Lang.Object or Null);
        var l = data["l"];
        oversikt = (l instanceof Lang.Array) ? (l as Lang.Array<Lang.Array>) : [] as Lang.Array<Lang.Array>;
        // Også med bare én løype velger løperen selv (LopView), for klokka
        // spør om sporet skal være offentlig før aktiviteten starter.
        lagre();
    }

    // Husker koden, tittelen og datoen til det siste løpet som ble koblet,
    // uavhengig av selve løpet («lop»), så appen kan foreslå det igjen.
    function huskLop(kode as Lang.String, navn as Lang.String or Null, dato as Lang.String or Null) as Void {
        sistKode = kode;
        sistTittel = navn != null ? navn : "";
        sistDato = dato != null ? dato : "";
        try {
            Application.Storage.setValue("sistLop", {
                "k" => sistKode,
                "t" => sistTittel,
                "d" => sistDato
            });
        } catch (e) {
        }
    }

    // Velger en løype. Postene hentes av Synk.
    // Aktiviteten tas ikke opp automatisk her: løperen kan fritt starte, pause
    // og stoppe klokka under oppvarming, og opptaket sikres når løpet starter.
    // `skjult`: løperen vil holde sporet privat, se `privat`.
    function velg(indeks as Lang.Number, kl as Lang.String, skjult as Lang.Boolean) as Void {
        privat = skjult;
        loype = indeks;
        klasse = kl;
        loypeNavn = "";
        var o = oversikt;
        if (o != null && indeks >= 0 && indeks < o.size()) {
            var rad = o[indeks];
            if (rad.size() > 0 && rad[0] instanceof Lang.String) {
                loypeNavn = rad[0] as Lang.String;
            }
        }
        poster = null;
        Drag.glem();
        startPost = null;
        iStart = false;
        manuellStart = false;
        start = 0;
        tider = [] as Lang.Array<Lang.Number>;
        manuelle = [] as Lang.Array<Lang.Number>;
        hjelp = [] as Lang.Array<Lang.Number>;
        nullstillFri();
        neste = 0;
        ferdig = false;
        plass = null;
        avbrytKlar();
        gpsTil = 0;
        versjon++;
        sendtVersjon = versjon;
        lagre();
    }

    function settLoype(data as Lang.Dictionary) as Void {
        var n = data["n"];
        if (n instanceof Lang.String) {
            loypeNavn = n;
        }
        var r = data["r"];
        if (r instanceof Lang.Number) {
            radius = r;
        }
        var p = data["p"];
        var ut = [] as Lang.Array<Lang.Array>;
        startPost = null;
        if (p instanceof Lang.Array) {
            for (var i = 0; i < p.size(); i++) {
                var post = p[i];
                if (!(post instanceof Lang.Array) || post.size() != 4) {
                    continue;
                }
                if ("s".equals(post[ART] as Lang.String)) {
                    if (startPost == null) {
                        startPost = post;
                    }
                } else {
                    ut.add(post);
                }
            }
        }
        poster = ut;
        // En poengløype: poengene til postene (uten start), og reglene
        // [makstid, trekk, grense] (`klokkeløype` på serveren).
        poeng = null;
        varslet = 0;
        var pg = data["pg"];
        var pr = data["pr"];
        if (pg instanceof Lang.Array && pg.size() == ut.size() && pr instanceof Lang.Array && pr.size() == 3) {
            poeng = pg as Lang.Array<Lang.Number>;
            makstid = pr[0] as Lang.Number;
            trekk = pr[1] as Lang.Number;
            grense = pr[2] as Lang.Number;
        }
        Drag.settLoype(poeng != null ? null : data["d"] as Lang.Object or Null, ut.size());
        tider = new Lang.Array<Lang.Number>[ut.size()];
        for (var j = 0; j < ut.size(); j++) {
            tider[j] = -1;
        }
        lagre();
    }

    // --- Løpet ----------------------------------------------------------------

    // LAP + bekreft med START før løpet: tida starter nå, låst mot ny start.
    function startManuell() as Void {
        manuellStart = true;
        startVed(Time.now().value());
    }

    // START før løpet (reserve): tida starter nå.
    function startNaa() as Void {
        startManuell();
    }

    // Starter løpet med tida `t` (sekunder siden 1970): da du forlot
    // starttrekanten, eller nå.
    function startVed(t as Lang.Number) as Void {
        if (poster == null || (poster as Lang.Array).size() == 0 || start > 0) {
            return;
        }
        forsok++;
        start = t;
        sistPost = null;
        iStart = false;
        forlotMaal = false;
        klarTil = 0;
        neste = 0;
        varslet = 0;
        ferdig = false;
        plass = null;
        var ai = Activity.getActivityInfo();
        var ed = ai != null ? ai.elapsedDistance : null;
        startDist = ed != null ? ed : 0.0;
        for (var j = 0; j < tider.size(); j++) {
            tider[j] = -1;
        }
        manuelle = [] as Lang.Array<Lang.Number>;
        hjelp = [] as Lang.Array<Lang.Number>;
        nullstillFri();
        Drag.nullstill();
        // Sikrer at aktiviteten går når løpet starter, med en ny runde så
        // oppvarmingen står for seg i Garmin Connect.
        Opptak.startMedRunde();
        dirrStart();
        endret();
    }

    // Løperen kom tilbake i starttrekanten og løp ut igjen før første post var
    // stemplet (f.eks. oppvarming gjennom start): flytt starten til siste utgang.
    function oppdaterStart(t as Lang.Number) as Void {
        if (!iGang() || manuellStart || harStempletPost()) {
            return;
        }
        start = t;
        iStart = false;
        forlotMaal = false;
        var ai = Activity.getActivityInfo();
        var ed = ai != null ? ai.elapsedDistance : null;
        startDist = ed != null ? ed : 0.0;
        Opptak.startMedRunde();
        dirrStart();
        Modell.visBeskjed("Ny start");
        endret();
    }

    // Om minst én ordinær post (ikke mål) er stemplet i dette løpet.
    function harStempletPost() as Lang.Boolean {
        var p = poster;
        if (p == null) {
            return false;
        }
        var n = p.size();
        for (var i = 0; i < n && i < tider.size(); i++) {
            if (!"m".equals(p[i][ART] as Lang.String) && tider[i] >= 0) {
                return true;
            }
        }
        return false;
    }

    // Meter løpt siden start, eller `null` uten opptak.
    function distanse(info as Activity.Info or Null) as Lang.Float or Null {
        var ed = info != null ? info.elapsedDistance : null;
        if (ed == null) {
            return null;
        }
        // En ny aktivitet (appen åpnet igjen) teller fra null.
        return ed >= startDist ? ed - startDist : ed;
    }

    // Sekunder siden start, eller 0.
    function tid() as Lang.Number {
        if (start <= 0) {
            return 0;
        }
        if (ferdig) {
            return sluttid();
        }
        return Time.now().value() - start;
    }

    // Tiden i mål, eller høyeste tid blant de stemplede postene (i poengløype
    // kan postene stemples i fri rekkefølge). Uten pausene mellom dragene.
    function sluttid() as Lang.Number {
        var n = tider.size();
        if (n == 0) {
            return 0;
        }
        var p = poster;
        if (p != null && n == p.size() && "m".equals(p[n - 1][ART] as Lang.String) && tider[n - 1] >= 0) {
            return tider[n - 1] - Drag.pauserFor(n - 1);
        }
        var maks = 0;
        for (var i = 0; i < n; i++) {
            var t = tider[i] - Drag.pauserFor(i);
            if (t > maks) {
                maks = t;
            }
        }
        return maks;
    }

    function nestePost() as Lang.Array or Null {
        var p = poster;
        if (p == null || !iGang() || neste >= p.size()) {
            return null;
        }
        return p[neste];
    }

    // Kalles for hver posisjon: starter tida når du løper ut av
    // starttrekanten, og stempler den neste posten — eller målet — når du er
    // der. `true` når noe ble ført, så det kan sendes.
    function sjekk() as Lang.Boolean {
        varsleMakstid();
        if (Modell.lat == null || Modell.lon == null) {
            return false;
        }
        // En «svak» posisjon bommer gjerne 30–50 m: den starter og stempler ikke.
        if (Modell.kvalitet < Position.QUALITY_USABLE) {
            return false;
        }
        Drag.folg();
        if (start <= 0) {
            return sjekkStart();
        }
        if (!iGang()) {
            return false;
        }
        // Før første post er stemplet: følg fortsatt starttrekanten så siste
        // utgang vinner (oppvarming gjennom start gir ikke feil starttid).
        if (!manuellStart && !harStempletPost() && startPost != null) {
            var ds = avstand(startPost as Lang.Array);
            if (ds != null) {
                if (ds <= radius || Drag.venter(ds)) {
                    if (!iStart) {
                        iStart = true;
                        // Det siden forrige utgang var oppvarming likevel.
                        Opptak.merkRunde();
                        dirrKlar();
                    }
                    sistIStart = Time.now().value();
                } else if (iStart && Drag.loper(ds)) {
                    oppdaterStart(Drag.gikk(sistIStart));
                    return true;
                }
            }
        }
        if (poster == null) {
            return false;
        }
        var p = poster as Lang.Array<Lang.Array>;
        if (p.size() == 0) {
            return false;
        }
        // I pausen mellom to drag stemples ingenting.
        if (Drag.sjekk()) {
            return true;
        }
        if (Drag.pause) {
            return false;
        }
        if (friRekke()) {
            if (sjekkFritt(p)) {
                return true;
            }
        } else if (neste >= 0 && neste < p.size()) {
            var d = avstand(p[neste]);
            if (d != null && d <= radius) {
                stemple(false);
                return true;
            }
            // Er løperen ved posten draget slutter ved, er det ikke målet, også
            // om de to er på samme sted.
            var slutt = Drag.sjekkSlutt();
            if (slutt > 0) {
                return slutt == 2;
            }
        }
        // Målet stemples når du kommer dit, også om poster mangler: da er det
        // feilstempling, som med brikke. Først når minst én ordinær post er
        // stemplet og du har vært et stykke unna, så oppvarming gjennom start
        // og mål ikke avslutter løpet.
        var mi = p.size() - 1;
        if ((mi > neste || friRekke()) && "m".equals(p[mi][ART] as Lang.String)) {
            var dm = avstand(p[mi]);
            if (dm != null) {
                if (dm > unna() && !forlotMaal) {
                    forlotMaal = true;
                    lagre();
                }
                if (harStempletPost() && forlotMaal && dm <= radius) {
                    neste = mi;
                    stemple(false);
                    return true;
                }
            }
        }
        return false;
    }

    // Så langt (meter) må løperen ha vært fra målet, eller posten et drag
    // slutter ved, for at det skal være over når hen kommer dit.
    function unna() as Lang.Number {
        return radius * 2 > 50 ? radius * 2 : 50;
    }

    // --- Poengløype ----------------------------------------------------------

    function erPoeng() as Lang.Boolean {
        return poeng != null;
    }

    // Om postene kan tas i hvilken som helst rekkefølge.
    function friRekke() as Lang.Boolean {
        return fri || erPoeng();
    }

    function nullstillFri() as Void {
        fri = false;
        hjelpBrukt = false;
        staarVed = null;
    }

    // Bytter mellom fri rekkefølge og rekkefølgen i løypa, midt i løpet.
    // Tilbake i rekkefølgen venter klokka på den første posten som mangler
    // etter den som sist ble stemplet, ellers på den siste i løypa (målet).
    function settFri(paa as Lang.Boolean) as Void {
        var p = poster;
        if (p == null || !iGang() || erPoeng() || paa == fri) {
            return;
        }
        if (Drag.pause) {
            Drag.startNaa();
        }
        fri = paa;
        avbrytKlar();
        if (paa) {
            // Hjelp som alt er merket på strekket klokka ventet, hører til
            // posten som faktisk blir den neste.
            if (hjelp.remove(neste)) {
                hjelpBrukt = true;
            }
            staarVed = sistPost;
        } else {
            var sist = -1;
            for (var i = 0; i < tider.size(); i++) {
                if (tider[i] >= 0 && (sist < 0 || tider[i] >= tider[sist])) {
                    sist = i;
                }
            }
            neste = etter(sist);
            if (neste >= p.size()) {
                neste = etter(-1);
            }
            if (hjelpBrukt) {
                hjelpBrukt = false;
                hjelp.add(neste);
            }
        }
        lagre();
    }

    // Den første posten etter `i` som ikke er stemplet, eller antallet.
    function etter(i as Lang.Number) as Lang.Number {
        i++;
        while (i < tider.size() && tider[i] >= 0) {
            i++;
        }
        return i;
    }

    // Hvor mange poster (uten målet) som er tatt, og hvor mange det er.
    function antallTatt() as Lang.Array<Lang.Number> {
        var p = poster;
        var tatt = 0;
        var av = 0;
        for (var i = 0; p != null && i < p.size(); i++) {
            if (!"m".equals(p[i][ART] as Lang.String)) {
                av++;
                if (tider[i] >= 0) {
                    tatt++;
                }
            }
        }
        return [ tatt, av ] as Lang.Array<Lang.Number>;
    }

    // Om postene som er stemplet, ble tatt i rekkefølgen løypa har.
    function iRekkefolge() as Lang.Boolean {
        var sist = 0;
        for (var i = 0; i < tider.size(); i++) {
            if (tider[i] >= 0) {
                if (tider[i] < sist) {
                    return false;
                }
                sist = tider[i];
            }
        }
        return true;
    }

    // Med fri rekkefølge: stempler en post som ikke er tatt, når du er
    // innenfor (målet stemples i `sjekk`, som i en vanlig løype). `neste`
    // blir den nærmeste posten som er igjen, eller målet når alle er tatt.
    function sjekkFritt(p as Lang.Array<Lang.Array>) as Lang.Boolean {
        var mi = p.size() - 1;
        var best = mi;
        var bestD = -1.0d;
        var ved = staarVed;
        if (ved != null) {
            var dv = avstand(ved);
            if (dv != null && dv > radius) {
                staarVed = null;
                ved = null;
            }
        }
        for (var i = 0; i <= mi; i++) {
            if (tider[i] >= 0 || "m".equals(p[i][ART] as Lang.String)) {
                continue;
            }
            if (ved != null && (ved[KODE] as Lang.String).equals(p[i][KODE] as Lang.String)) {
                // Den samme posten står flere ganger i løypa.
                continue;
            }
            var d = avstand(p[i]);
            if (d != null && d <= radius) {
                neste = i;
                stemple(false);
                return true;
            }
            if (d != null && (bestD < 0 || d < bestD)) {
                best = i;
                bestD = d;
            }
        }
        neste = best;
        return false;
    }

    // Poengene i en poengløype: [for postene, trekket, resultatet], der
    // trekket er per påbegynte minutt over makstida, og resultatet aldri
    // under null.
    function poengstatus() as Lang.Array<Lang.Number> {
        var sum = 0;
        var pg = poeng as Lang.Array<Lang.Number>;
        for (var i = 0; i < tider.size() && i < pg.size(); i++) {
            if (tider[i] >= 0) {
                sum += pg[i];
            }
        }
        var over = tid() - makstid;
        var tr = over > 0 ? ((over + 59) / 60) * trekk : 0;
        return [ sum, tr, sum > tr ? sum - tr : 0 ] as Lang.Array<Lang.Number>;
    }

    // Dirrer når fem minutter er igjen av makstida, og når den er ute.
    function varsleMakstid() as Void {
        if (!erPoeng() || !iGang()) {
            return;
        }
        var rest = makstid - tid();
        var nivaa = rest <= 0 ? 2 : (rest <= 300 ? 1 : 0);
        if (nivaa > varslet) {
            varslet = nivaa;
            Modell.visBeskjed(nivaa == 2 ? "Tida er ute!" : "5 min igjen");
            dirrMaal();
        }
    }

    // Før start: tida starter i det du løper ut av starttrekanten, regnet
    // fra sist du var innenfor — ikke når du først er et stykke unna.
    function sjekkStart() as Lang.Boolean {
        var sp = startPost;
        if (sp == null || poster == null) {
            return false;
        }
        var d = avstand(sp);
        if (d == null) {
            return false;
        }
        if (d <= radius) {
            if (!iStart) {
                iStart = true;
                dirrKlar();
            }
            sistIStart = Time.now().value();
            return false;
        }
        // I en intervalløype må løperen ha løpt fra starten, som i pausene
        // (LopDrag.mc).
        if (iStart && Drag.loper(d)) {
            startVed(Drag.gikk(sistIStart));
            return true;
        }
        return false;
    }

    // Avstanden til starttrekanten, eller `null`.
    function tilStart() as Lang.Double or Null {
        var sp = startPost;
        return sp == null ? null : avstand(sp);
    }

    // --- Stemple for hånd: LAP, så START -------------------------------------

    function gjorKlar() as Void {
        klarTil = System.getTimer() + KLAR_MS;
        vernTil = klarTil + VERN_MS;
    }

    function avbrytKlar() as Void {
        klarTil = 0;
        vernTil = 0;
    }

    // START er trykket, eller LAP kom rett etter GPS-en: enda et trykk på
    // START skal ikke gjøre noe annet.
    function vern() as Void {
        vernTil = System.getTimer() + VERN_MS;
    }

    // Om et trykk på START nå hører til LAP like før.
    function vernet() as Lang.Boolean {
        if (vernTil != 0 && System.getTimer() - vernTil > 0) {
            vernTil = 0;
        }
        return vernTil != 0;
    }

    // Om GPS-en nettopp stemplet en post eller målet. I pausen mellom to drag
    // starter LAP det neste draget, også med en gang.
    function gpsNettopp() as Lang.Boolean {
        if (gpsTil != 0 && System.getTimer() - gpsTil > 0) {
            gpsTil = 0;
        }
        return gpsTil != 0 && !Drag.pause;
    }

    function erKlar() as Lang.Boolean {
        if (klarTil == 0) {
            return false;
        }
        var kanStarte = start <= 0 && poster != null && (poster as Lang.Array).size() > 0;
        if (System.getTimer() > klarTil || (!kanStarte && nestePost() == null)) {
            klarTil = 0;
            return false;
        }
        return true;
    }

    function avstand(post as Lang.Array) as Lang.Double or Null {
        if (Modell.lat == null || Modell.lon == null) {
            return null;
        }
        var nord = ((post[LAT] as Lang.Numeric).toDouble() - (Modell.lat as Lang.Double)) * Modell.METER_PER_GRAD;
        var ost = ((post[LON] as Lang.Numeric).toDouble() - (Modell.lon as Lang.Double)) * Modell.METER_PER_GRAD * Modell.cosLat;
        return Math.sqrt(nord * nord + ost * ost).toDouble();
    }

    // Stempler den neste posten, med GPS-en eller for hånd.
    function stemple(manuell as Lang.Boolean) as Void {
        stempleVed(Time.now().value(), manuell);
    }

    // Stempler den neste posten med tida `naar` (sekunder siden 1970).
    function stempleVed(naar as Lang.Number, manuell as Lang.Boolean) as Void {
        var p = poster;
        klarTil = 0;
        if (p == null || !iGang() || neste >= p.size()) {
            return;
        }
        // Stemples den neste for hånd midt i pausen, var den over.
        if (Drag.pause) {
            Drag.begynn(Drag.gikk(naar), false);
        }
        var t = naar - start;
        var her = neste;
        tider[neste] = t;
        if (manuell && manuelle.indexOf(neste) < 0) {
            manuelle.add(neste);
        }
        var kode = p[neste][KODE] as Lang.String;
        var maal = "m".equals(p[neste][ART] as Lang.String);
        sistPost = p[neste];
        sistManuell = manuell;
        sistVisTil = System.getTimer() + VIS_MANUELL_MS;
        gpsTil = manuell ? 0 : System.getTimer() + VERN_MS;
        gpsPost = maal ? "Målet" : kode;
        staarVed = sistPost;
        // Med fri rekkefølge velges neste ustemplede post med en gang (også uten
        // GPS), så løperen ikke blir stående fast på samme post ved manuell stempling.
        var poengLop = erPoeng();
        var friLop = friRekke();
        if (friLop && (hjelpBrukt || hjelpApen)) {
            if (hjelp.indexOf(neste) < 0) {
                hjelp.add(neste);
            }
            hjelpBrukt = false;
        }
        if (!friLop) {
            neste = etter(neste);
            // Står hjelpen fortsatt åpen, er det neste strekket også hjulpet.
            if (hjelpApen && neste < p.size() && hjelp.indexOf(neste) < 0) {
                hjelp.add(neste);
            }
        } else if (!maal) {
            var nesteUstemplet = p.size() - 1;
            for (var i = 0; i < p.size(); i++) {
                if (tider[i] < 0 && !"m".equals(p[i][ART] as Lang.String)) {
                    nesteUstemplet = i;
                    break;
                }
            }
            neste = nesteUstemplet;
        }
        var dragslutt = Drag.stemplet(her, manuell);
        var ps = poengLop ? poengstatus() : null;
        if (friLop ? (maal || antallMangler() == 0) : neste >= p.size()) {
            slutt();
            Modell.visBeskjed((maal ? "I mål " : "Ferdig ") + (ps != null ? ps[2] + " p" : tidTekst(Drag.aktiv() ? sluttid() : t)));
            dirrMaal();
        } else if (dragslutt) {
            Opptak.nyRunde();
            Modell.visBeskjed("Drag " + (Drag.nr() - 1) + ": " + tidTekst(Drag.sisteTid()));
            dirrMaal();
        } else {
            // I en intervalløype tida på draget, som på skjermen.
            Modell.visBeskjed(kode + " stemplet " + (ps != null ? ps[0] + " p" : tidTekst(t - Drag.fra(her))));
            dirrPost();
        }
        endret();
    }

    // Avstanden og retningen til posten som sist ble stemplet, som
    // «31: 12 m NØ», eller `null` når den ikke skal vises: etter
    // GPS-stempling så lenge du er innenfor radiusen, etter stempling for
    // hånd i et halvt minutt («31 er 45 m SV»), så løperen ser hvor posten
    // står i løypa.
    function etterStempling() as Lang.String or Null {
        var post = sistPost;
        if (post == null) {
            return null;
        }
        var d = avstand(post);
        if (d == null) {
            return null;
        }
        if (sistManuell) {
            if (System.getTimer() > sistVisTil) {
                sistPost = null;
                return null;
            }
        } else if (d > radius) {
            sistPost = null;
            return null;
        }
        var kode = "m".equals(post[ART] as Lang.String) ? "Mål" : post[KODE] as Lang.String;
        var meter = (d as Lang.Double).toNumber();
        var tekst = meter.toString() + " m";
        if (meter >= 1) {
            tekst = tekst + " " + retning(post);
        }
        return sistManuell ? kode + " er " + tekst : kode + ": " + tekst;
    }

    // Kompassretningen fra deg til posten: N, NØ, Ø …
    function retning(post as Lang.Array) as Lang.String {
        var nord = ((post[LAT] as Lang.Numeric).toDouble() - (Modell.lat as Lang.Double)) * Modell.METER_PER_GRAD;
        var ost = ((post[LON] as Lang.Numeric).toDouble() - (Modell.lon as Lang.Double)) * Modell.METER_PER_GRAD * Modell.cosLat;
        var grader = Math.toDegrees(Math.atan2(ost, nord));
        if (grader < 0) {
            grader += 360.0;
        }
        var navn = ["N", "NØ", "Ø", "SØ", "S", "SV", "V", "NV"] as Lang.Array<Lang.String>;
        return navn[((grader + 22.5) / 45.0).toNumber() % 8];
    }

    // Går videre uten å stemple: posten mangler i resultatet.
    function hoppOver() as Void {
        var p = poster;
        if (p == null || !iGang()) {
            return;
        }
        neste = etter(neste);
        if (neste >= p.size()) {
            slutt();
        }
        endret();
    }

    // Løpet er over: resten av aktiviteten er nedjogg, i en egen runde.
    function slutt() as Void {
        ferdig = true;
        Opptak.nyRunde();
    }

    // Hva løperen gjør nå, til rundene i fit-fila (Opptak.nyRunde): navnet, og
    // koden i FIT-formatet (0 aktiv, 1 hvile, 2 oppvarming, 3 nedtrapping).
    // Står løperen i starttrekanten igjen før første post, er hen ikke startet.
    function rundeNaa() as [ Lang.String, Lang.Number ] {
        if (ferdig) {
            return [ "Nedjogg", 3 ];
        }
        if (start <= 0 || (iStart && !manuellStart && !harStempletPost())) {
            return [ "Oppvarming", 2 ];
        }
        if (!Drag.aktiv()) {
            return [ "Løpet", 0 ];
        }
        return Drag.pause ? [ "Pause " + (Drag.nr() - 1), 1 ] : [ "Drag " + Drag.nr(), 0 ];
    }

    // Løpet er over uten at alt er stemplet.
    function giOpp() as Void {
        if (!iGang()) {
            return;
        }
        slutt();
        endret();
    }

    // --- Hjelp: «Vis vei» og kartet -------------------------------------------

    // Om løperen kan få hjelp nå: verten tillater det, og det er noe å vise.
    function kanHjelpe() as Lang.Boolean {
        return hjelpTillatt && hjelpMaal() != null;
    }

    // Posten hjelpen viser vei til: den neste underveis, starttrekanten før.
    function hjelpMaal() as Lang.Array or Null {
        if (start <= 0) {
            return poster == null ? null : startPost;
        }
        return nestePost();
    }

    // En hjelpeskjerm åpnes eller lukkes. Underveis merkes strekket, og det
    // som stemples mens den står åpen. Før start merkes ingenting.
    function hjelpVises(apen as Lang.Boolean) as Void {
        hjelpApen = apen;
        if (friRekke()) {
            if (apen && iGang() && !hjelpBrukt) {
                hjelpBrukt = true;
                lagre();
            }
            return;
        }
        if (apen && iGang() && hjelp.indexOf(neste) < 0) {
            hjelp.add(neste);
            endret();
        }
    }

    function endret() as Void {
        versjon++;
        lagre();
        if (ferdig && start > 0) {
            huskForrige();
        }
    }

    // --- Strekktidene etter løpet ------------------------------------------------

    // Løpet er over: det blir «forrige», til strekktidene. Det serveren har
    // regnet for det samme forsøket, står; ellers hentes det på nytt.
    function huskForrige() as Void {
        var p = poster;
        var nk = nokkel;
        if (p == null || nk == null) {
            return;
        }
        var korte = [] as Lang.Array<Lang.Array>;
        for (var i = 0; i < p.size(); i++) {
            korte.add([ p[i][KODE], p[i][ART] ]);
        }
        var f = {
            "k" => sistKode != null ? sistKode as Lang.String : "",
            "nk" => nk,
            "fo" => forsok,
            "n" => loypeNavn,
            "p" => korte,
            "ti" => Drag.utenPauser(),
            "dt" => Drag.dragtider(),
            "m" => manuelle,
            "h" => hjelp,
            "pv" => privat
        } as Lang.Dictionary;
        var gammel = forrige;
        if (gammel != null && sammeForsok(gammel, nk, forsok)) {
            var felt = ["bt", "bb", "bp", "bs"] as Lang.Array<Lang.String>;
            for (var j = 0; j < felt.size(); j++) {
                if (gammel[felt[j]] != null) {
                    f.put(felt[j], gammel[felt[j]]);
                }
            }
        }
        forrige = f;
        strekkFersk = false;
        lagreForrige();
    }

    function lagreForrige() as Void {
        try {
            if (forrige == null) {
                Application.Storage.deleteValue("forrigeLop");
            } else {
                Application.Storage.setValue("forrigeLop", forrige as Application.Storage.ValueType);
            }
        } catch (e) {
            // Lagringen er full: strekktidene lever i minnet til appen lukkes.
        }
    }

    // Om det er strekktider å vise: løpet er over, eller du har løpt det
    // samme løpet før (koden er den samme).
    function harStrekktider() as Lang.Boolean {
        var f = forrige;
        if (f == null) {
            return false;
        }
        if (ferdig && start > 0) {
            return true;
        }
        var k = f["k"];
        var sk = sistKode;
        if (sk == null || !(k instanceof Lang.String)) {
            return false;
        }
        return sk.equals(k as Lang.String);
    }

    // Om strekktidene skal hentes fra serveren nå: tidene er sendt, ingen
    // løp er i gang, og løpet var ikke privat.
    function skalHenteStrekk() as Lang.Boolean {
        var f = forrige;
        if (f == null || strekkFersk || iGang() || usendt()) {
            return false;
        }
        var pv = f["pv"];
        if (pv instanceof Lang.Boolean && (pv as Lang.Boolean)) {
            return false;
        }
        var nk = f["nk"];
        if (nk instanceof Lang.String) {
            return true;
        }
        return false;
    }

    // Svaret fra serveren (`klokkestrekk` i src/lib/klokkestrekk.ts) for
    // forsøket `fo` med nøkkelen `nk`.
    function settStrekk(nk as Lang.String, fo as Lang.Number, data as Lang.Dictionary) as Void {
        strekkFersk = true;
        var f = forrige;
        if (f == null || !sammeForsok(f, nk, fo)) {
            return;
        }
        var ti = f["ti"] as Lang.Array;
        var t = data["t"];
        var b = data["b"];
        var p = data["p"];
        if (!(t instanceof Lang.Array) || t.size() != ti.size()) {
            return;
        }
        f.put("bt", heltall(t));
        f.remove("bb");
        f.remove("bp");
        if (b instanceof Lang.Array && b.size() == ti.size()) {
            f.put("bb", heltall(b));
        }
        if (p instanceof Lang.Array && p.size() == ti.size()) {
            f.put("bp", heltall(p));
        }
        var s = data["s"];
        f.put("bs", s instanceof Lang.Number ? s : 0);
        lagreForrige();
        // Det samme løpet som står på skjermen: plassen kan ha endret seg.
        if (nk.equals(nokkel) && fo == forsok) {
            settPlass(data);
            lagre();
        }
    }

    function sammeForsok(f as Lang.Dictionary, nk as Lang.String, fo as Lang.Number) as Lang.Boolean {
        var fn = f["nk"];
        var ff = f["fo"];
        if (!(fn instanceof Lang.String) || !(ff instanceof Lang.Number)) {
            return false;
        }
        return nk.equals(fn) && (ff as Lang.Number) == fo;
    }

    // Tallene i lista, med -1 for det som mangler.
    function heltall(liste as Lang.Array) as Lang.Array<Lang.Number> {
        var ut = new Lang.Array<Lang.Number>[liste.size()];
        for (var i = 0; i < liste.size(); i++) {
            var v = liste[i];
            ut[i] = v instanceof Lang.Number ? v : (v instanceof Lang.Float || v instanceof Lang.Double ? v.toNumber() : -1);
        }
        return ut;
    }

    // Det som sendes til serveren: hele løpet, så det siste vinner.
    function melding() as Lang.Dictionary<Lang.Object, Lang.Object> {
        var m = {
            "n" => forsok,
            "l" => loype,
            "k" => klasse,
            "st" => start,
            "t" => tider,
            "m" => manuelle,
            "h" => hjelp,
            "f" => ferdig
        } as Lang.Dictionary<Lang.Object, Lang.Object>;
        if (Drag.avgang.size() > 0) {
            m.put("a", Drag.avgang);
        }
        var nv = Modell.hentLopernavn();
        if (nv.length() > 0) {
            m.put("navn", nv);
        }
        var kb = Modell.hentKlubb();
        if (kb.length() > 0) {
            m.put("klubb", kb);
        }
        var eid = Modell.hentEventorId();
        if (eid.length() > 0) {
            m.put("eid", eid);
        }
        return m;
    }

    function settPlass(data as Lang.Dictionary) as Void {
        var pl = data["pl"];
        var av = data["av"];
        var bak = data["bak"];
        if (pl instanceof Lang.Number && av instanceof Lang.Number && bak instanceof Lang.Number) {
            plass = [ pl, av, bak ] as Lang.Array<Lang.Number>;
        }
    }

    function antallMangler() as Lang.Number {
        var n = 0;
        for (var i = 0; i < tider.size(); i++) {
            if (tider[i] < 0) {
                n++;
            }
        }
        return n;
    }

    function glem() as Void {
        Modell.generasjon++;
        nokkel = null;
        tittel = "";
        privat = false;
        oversikt = null;
        kart = null;
        loype = -1;
        loypeNavn = "";
        poster = null;
        start = 0;
        tider = [] as Lang.Array<Lang.Number>;
        manuelle = [] as Lang.Array<Lang.Number>;
        hjelp = [] as Lang.Array<Lang.Number>;
        hjelpTillatt = true;
        hjelpApen = false;
        nullstillFri();
        Drag.glem();
        glemKart();
        neste = 0;
        poeng = null;
        makstid = 0;
        trekk = 0;
        grense = -1;
        varslet = 0;
        ferdig = false;
        versjon = 0;
        sendtVersjon = 0;
        plass = null;
        forsok = 0;
        startPost = null;
        iStart = false;
        manuellStart = false;
        forlotMaal = false;
        avbrytKlar();
        gpsTil = 0;
        sistPost = null;
        Application.Storage.deleteValue("lop");
    }

    // «45:12», eller «1:02:03» over en time.
    function tidTekst(s as Lang.Number) as Lang.String {
        return Skjerm.tid(s);
    }

    // --- Vibrasjon og lyd -----------------------------------------------------

    // Du står i starttrekanten: ett kort dirr. Tida starter når du løper ut.
    function dirrKlar() as Void {
        if (Attention has :vibrate) {
            Attention.vibrate([ new Attention.VibeProfile(70, 120) ]);
        }
    }

    function dirrStart() as Void {
        if (Attention has :vibrate) {
            Attention.vibrate([ new Attention.VibeProfile(100, 300) ]);
        }
        if (Attention has :playTone) {
            Attention.playTone(Attention.TONE_START);
        }
    }

    // To korte og en lyd: som en brikke som piper. Stille når løperen har
    // slått av «Pip ved poster» (`Modell.pipPost`), og stempler med brikke.
    function dirrPost() as Void {
        if (!Modell.pipPost) {
            return;
        }
        if (Attention has :vibrate) {
            Attention.vibrate([
                new Attention.VibeProfile(100, 200),
                new Attention.VibeProfile(0, 120),
                new Attention.VibeProfile(100, 200)
            ]);
        }
        if (Attention has :playTone) {
            Attention.playTone(Attention.TONE_LAP);
        }
    }

    function dirrMaal() as Void {
        if (!Modell.pipPost) {
            return;
        }
        if (Attention has :vibrate) {
            Attention.vibrate([
                new Attention.VibeProfile(100, 600),
                new Attention.VibeProfile(0, 150),
                new Attention.VibeProfile(100, 600)
            ]);
        }
        if (Attention has :playTone) {
            Attention.playTone(Attention.TONE_SUCCESS);
        }
    }
}
