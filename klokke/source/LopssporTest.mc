using Toybox.Application;
using Toybox.Lang;
using Toybox.Position;
using Toybox.System;
using Toybox.Test;

// Enhetstester for Lopsspor.mc, kjørt i simulatoren med `./bygg.sh test`.
// Fasiten er det `kodKlokkebit` i src/lib/lopsspor.ts gir, som serveren
// leser med `lesKlokkebit`: de to sidene må kode likt.

(:test)
function lopssporKoderSomServeren(logg as Test.Logger) as Lang.Boolean {
    var fasit = {
        0 => "A",
        1 => "C",
        -1 => "B",
        15 => "e",
        16 => "gB",
        -16 => "f",
        45 => "6C",
        -90 => "zF",
        1000 => "w-B",
        -123456 => "_jxH"
    } as Lang.Dictionary<Lang.Number, Lang.String>;
    var tall = fasit.keys();
    for (var i = 0; i < tall.size(); i++) {
        var v = tall[i] as Lang.Number;
        var kodet = Lopsspor.kod(v);
        logg.debug(v.toString() + " -> " + kodet);
        Test.assertEqualMessage(kodet, fasit[v], "kod(" + v.toString() + ")");
    }
    return true;
}

(:test)
function lopssporBiterVenterOgFjernes(logg as Test.Logger) as Lang.Boolean {
    // Starter med tomt lager for bitene.
    Lopsspor.forste = 0;
    Lopsspor.neste = 0;
    Lopsspor.apen = true;
    Lopsspor.nokkel = "nokkel";
    Lopsspor.forsok = 2;
    Lopsspor.t0 = 1780000000;
    Lopsspor.a0 = 58123456;
    Lopsspor.o0 = 8654321;
    Lopsspor.data = "CCA";
    Lopsspor.sisteT = 1780000001;
    Lopsspor.lukk();
    Test.assertEqual(Lopsspor.venter(), 1);
    var b = Lopsspor.eldste();
    Test.assert(b != null);
    var m = Lopsspor.melding(b as Lang.Array);
    Test.assertEqual(m["n"] as Lang.Number, 2);
    Test.assertEqual(m["t"] as Lang.Number, 1780000000);
    Test.assertEqual(m["d"] as Lang.String, "CCA");
    Lopsspor.fjern();
    Test.assertEqual(Lopsspor.venter(), 0);
    Test.assert(Application.Storage.getValue("ls0") == null);
    return true;
}

// Pulsen står for seg i biten, og sendes bare når løperen har sagt ja.
// Fasiten er `h` i «leser pulsen klokka koder» i src/lib/lopsspor.test.ts.
(:test)
function pulsenSendesBareEtterJa(logg as Test.Logger) as Lang.Boolean {
    var forPuls = Lopsspor.sendPuls;
    Lopsspor.forste = 0;
    Lopsspor.neste = 0;
    Lopsspor.apen = true;
    Lopsspor.nokkel = "nokkel";
    Lopsspor.forsok = 1;
    Lopsspor.t0 = 1780000000;
    Lopsspor.data = "CCA";
    Lopsspor.sisteT = 1780000001;
    Lopsspor.nyPuls();

    // Ikke spurt, og nei: ingenting tas opp.
    Lopsspor.sendPuls = null;
    Lopsspor.leggPuls(1780000000, 121);
    Lopsspor.sendPuls = false;
    Lopsspor.leggPuls(1780000000, 121);
    Test.assertEqual(Lopsspor.puls, "");

    Lopsspor.sendPuls = true;
    Lopsspor.leggPuls(1780000000, 121);
    // For tett på den forrige, ikke målt, og en feilmåling: hoppes over.
    Lopsspor.leggPuls(1780000003, 150);
    Lopsspor.leggPuls(1780000005, null);
    Lopsspor.leggPuls(1780000005, 255);
    Lopsspor.leggPuls(1780000006, 119);
    Lopsspor.leggPuls(1780000011, 140);
    logg.debug(Lopsspor.puls);
    Test.assertEqual(Lopsspor.puls, "AyHMDKqB");
    Lopsspor.lukk();

    var b = Lopsspor.eldste() as Lang.Array;
    Test.assertEqual(Lopsspor.melding(b)["h"] as Lang.String, "AyHMDKqB");
    // Et nei etterpå gjelder også biten som venter.
    Lopsspor.sendPuls = false;
    Test.assert(Lopsspor.melding(b)["h"] == null);
    // En bit fra en eldre versjon har ingen puls.
    Lopsspor.sendPuls = true;
    Test.assert(Lopsspor.melding(b.slice(0, 6))["h"] == null);
    Lopsspor.fjern();
    Lopsspor.sendPuls = forPuls;
    return true;
}

// Pulsmåleren slås på og leses av uten å krasje, også på klokkene med et eldre
// Connect IQ, som mangler `enableSensorType`. Svaret huskes til neste gang.
(:test)
function pulsmaalerenSlaasPaa(logg as Test.Logger) as Lang.Boolean {
    var forPuls = Lopsspor.sendPuls;
    Lopsspor.settPuls(true);
    var slag = Lopsspor.pulsNaa();
    logg.debug((Toybox.Sensor has :enableSensorType ? "enableSensorType" : "setEnabledSensors")
        + ", puls " + (slag == null ? "ikke målt" : slag.toString()));
    Lopsspor.sendPuls = null;
    Lopsspor.last();
    Test.assert(Lopsspor.sendPuls == true);
    Lopsspor.settPuls(false);
    Lopsspor.last();
    Test.assert(Lopsspor.sendPuls == false);
    Application.Storage.deleteValue("lspuls");
    Lopsspor.sendPuls = forPuls;
    return true;
}

// Taket: så mange biter som klokka tar opp (`maksBiter`), med det glisne
// tatt med, skal få plass: 1,5 kB til `glisneBiter`, så 0,75 kB, så 0,3, og
// 0,15 kB puls i hver.
// Simulatoren er ikke klokka, men et tak her er et tak der også.
(:test)
function lopssporTaketHolder(logg as Test.Logger) as Lang.Boolean {
    Lopsspor.last();
    var tett = "";
    for (var i = 0; i < 300; i++) {
        tett = tett + "CgBgB";
    }
    var n = 0;
    try {
        for (n = 0; n < Lopsspor.maksBiter; n++) {
            var lengde = n < Lopsspor.glisneBiter ? 1500 : (n < Lopsspor.glisnestBiter ? 750 : 300);
            Application.Storage.setValue("lstest" + n.toString(),
                [ "nokkel-til-lopet-12345678", 1, 1780000000, 58123456, 8654321, tett.substring(0, lengde), tett.substring(0, 150) ] as Lang.Array<Application.Storage.ValueType>);
        }
    } catch (e) {
        logg.error("Storage tok bare " + n.toString() + " biter");
    }
    for (var j = 0; j < Lopsspor.maksBiter; j++) {
        Application.Storage.deleteValue("lstest" + j.toString());
    }
    logg.debug(n.toString() + " av " + Lopsspor.maksBiter.toString() + " biter");
    Test.assertEqual(n, Lopsspor.maksBiter);
    return true;
}

// Bakgrunnen leser bitene selv, med de samme nøklene som Lopsspor.mc.
(:test)
function bakgrunnFinnerEldsteBit(logg as Test.Logger) as Lang.Boolean {
    Application.Storage.setValue("lsf", 4);
    Application.Storage.setValue("lsn", 7);
    Application.Storage.setValue("ls5",
        [ "nokkel", 1, 1780000000, 58123456, 8654321, "CCA" ] as Lang.Array<Application.Storage.ValueType>);
    var b = new Bakgrunn();
    var bit = b.eldste();
    Application.Storage.deleteValue("ls5");
    Application.Storage.deleteValue("lsf");
    Application.Storage.deleteValue("lsn");
    // «ls4» mangler og hoppes over.
    Test.assert(bit != null);
    Test.assertEqual(b.bit, 5);
    Test.assertEqual((bit as Lang.Array)[5] as Lang.String, "CCA");
    return true;
}

// Et privat løp sendes aldri: verken tidene (`usendt`) eller sporet.
(:test)
function privatLopSendesIkke(logg as Test.Logger) as Lang.Boolean {
    var forPrivat = Lop.privat;
    var forStart = Lop.start;
    var forVersjon = Lop.versjon;
    var forSendt = Lop.sendtVersjon;
    Lop.start = 1780000000;
    Lop.versjon = 3;
    Lop.sendtVersjon = 2;
    Lop.privat = false;
    var offentlig = Lop.usendt();
    Lop.privat = true;
    var privat = Lop.usendt();
    Lop.privat = forPrivat;
    Lop.start = forStart;
    Lop.versjon = forVersjon;
    Lop.sendtVersjon = forSendt;
    Test.assert(offentlig);
    Test.assert(!privat);
    return true;
}

// Etter stempling viser klokka hvor posten står i løypa: avstand og retning.
(:test)
function avstandEtterStempling(logg as Test.Logger) as Lang.Boolean {
    var forLat = Modell.lat;
    var forLon = Modell.lon;
    var forCos = Modell.cosLat;
    var forRadius = Lop.radius;
    Modell.lat = 60.0d;
    Modell.lon = 10.0d;
    Modell.cosLat = 0.5d;
    Lop.radius = 20;
    // Posten 10 m nord og 10 m øst for der du står.
    var post = ["31", 60.0d + 10.0d / Modell.METER_PER_GRAD, 10.0d + 10.0d / (Modell.METER_PER_GRAD * 0.5d), "p"] as Lang.Array;
    Test.assertEqual(Lop.retning(post), "NØ");
    Lop.sistPost = post;
    Lop.sistManuell = false;
    var auto = Lop.etterStempling();
    logg.debug(auto == null ? "null" : auto as Lang.String);
    // Utenfor radiusen etter GPS-stempling: ingenting.
    Lop.radius = 5;
    var utenfor = Lop.etterStempling();
    // For hånd: vises uansett avstand, en stund.
    Lop.sistPost = post;
    Lop.sistManuell = true;
    Lop.sistVisTil = System.getTimer() + 10000;
    var manuell = Lop.etterStempling();
    Lop.sistPost = null;
    Modell.lat = forLat;
    Modell.lon = forLon;
    Modell.cosLat = forCos;
    Lop.radius = forRadius;
    Test.assert(auto != null && (auto as Lang.String).equals("31: 14 m NØ"));
    Test.assert(utenfor == null);
    Test.assert(manuell != null && (manuell as Lang.String).equals("31 er 14 m NØ"));
    return true;
}

// Oppvarming gjennom start og mål uten å ha vært innom noen post skal ikke
// stemple mål; først etter minst én post kan målet stemple tidlig.
(:test)
function oppvarmingGjennomStartOgMaalStemplerIkkeMaal(logg as Test.Logger) as Lang.Boolean {
    Lop.glem();
    Modell.cosLat = 0.5d;
    Modell.kvalitet = Toybox.Position.QUALITY_GOOD;
    Lop.radius = 20;
    Lop.startPost = ["S", 60.0d, 10.0d, "s"] as Lang.Array;
    var post1 = ["31", 60.0d + 300.0d / Modell.METER_PER_GRAD, 10.0d, "p"] as Lang.Array;
    var post2 = ["32", 60.0d + 300.0d / Modell.METER_PER_GRAD, 10.0d + 300.0d / (Modell.METER_PER_GRAD * 0.5d), "p"] as Lang.Array;
    var maal = ["M", 60.0d, 10.0d + 100.0d / (Modell.METER_PER_GRAD * 0.5d), "m"] as Lang.Array;
    Lop.poster = [ post1, post2, maal ] as Lang.Array<Lang.Array>;
    Lop.tider = [ -1, -1, -1 ] as Lang.Array<Lang.Number>;
    Lop.start = 1780000000;
    Lop.neste = 0;
    Lop.ferdig = false;
    Lop.forlotMaal = true;
    Lop.manuellStart = false;

    // Står rett i mål uten noen stemplet post: skal IKKE fullføre.
    Modell.lat = maal[1] as Lang.Double;
    Modell.lon = maal[2] as Lang.Double;
    var sloUtUtenPost = Lop.sjekk();
    Test.assert(!sloUtUtenPost);
    Test.assert(!Lop.ferdig);

    // Etter minst én post (post 1) stemplet, godtas tidlig målstempling.
    Lop.tider[0] = 60;
    Lop.neste = 1;
    var sloUtMedPost = Lop.sjekk();
    Test.assert(sloUtMedPost);
    Test.assert(Lop.ferdig);
    Lop.glem();
    return true;
}

// Forrige løpskode og løpernavn huskes på tvers av Lop.glem().
(:test)
function forrigeLopOgNavnHuskes(logg as Test.Logger) as Lang.Boolean {
    Lop.huskLop("123456", "Trening", "10. des 2026");
    Modell.settLopernavn("  Ola Nordmann  ");
    Lop.glem();
    Lop.last();
    Test.assert(Lop.sistKode != null && (Lop.sistKode as Lang.String).equals("123456"));
    Test.assertEqual(Lop.sistTittel, "Trening");
    Test.assertEqual(Lop.sistDato, "10. des 2026");
    Test.assertEqual(Modell.hentLopernavn(), "Ola Nordmann");
    // Navnet fra klokka er innstillingen telefonen viser.
    Test.assertEqual(Application.Properties.getValue("navn"), "Ola Nordmann");
    return true;
}

// Et navn skrevet på klokka i en eldre versjon flyttes til innstillingen,
// men skriver ikke over et navn som alt står der.
(:test)
function gammeltNavnFlyttes(logg as Test.Logger) as Lang.Boolean {
    Application.Properties.setValue("navn", "");
    Application.Storage.setValue("lopernavn", "Kari Nordmann");
    Test.assertEqual(Modell.hentLopernavn(), "Kari Nordmann");
    Modell.flyttLopernavn();
    Test.assertEqual(Application.Properties.getValue("navn"), "Kari Nordmann");
    Test.assert(Application.Storage.getValue("lopernavn") == null);

    Application.Properties.setValue("navn", "Ola Nordmann");
    Application.Storage.setValue("lopernavn", "Kari Nordmann");
    Modell.flyttLopernavn();
    Test.assertEqual(Modell.hentLopernavn(), "Ola Nordmann");
    Test.assert(Application.Storage.getValue("lopernavn") == null);
    Application.Properties.setValue("navn", "");
    return true;
}

// Strekktidene fra det siste løpet står når koden tastes igjen, og svaret
// fra serveren (tidene etter sporet) havner på forsøket det ble spurt om.
(:test)
function strekktiderHuskesTilNesteGang(logg as Test.Logger) as Lang.Boolean {
    Lop.huskLop("654321", "Trening", "");
    Lop.begynn("nokkel-1", "Trening");
    Lop.poster = [ ["31", 60.0d, 10.0d, "p"], ["M", 60.0d, 10.0d, "m"] ] as Lang.Array<Lang.Array>;
    Lop.loypeNavn = "A";
    Lop.tider = [ 68, 213 ] as Lang.Array<Lang.Number>;
    Lop.manuelle = [] as Lang.Array<Lang.Number>;
    Lop.start = 1780000000;
    Lop.forsok = 1;
    Lop.ferdig = true;
    Lop.privat = true;
    Lop.endret();
    Test.assert(Lop.harStrekktider());
    // Et privat løp spør ikke serveren.
    Test.assert(!Lop.skalHenteStrekk());

    // Samme kode igjen: nytt løp, ny nøkkel, men strekktidene står.
    Lop.begynn("nokkel-2", "Trening");
    Lop.last();
    Test.assert(Lop.harStrekktider());
    Lop.settStrekk("nokkel-1", 1, { "t" => [73, 213], "b" => [3, 0], "p" => [2, 1], "s" => 1 });
    var f = Lop.forrige as Lang.Dictionary;
    Test.assertEqual((f["bt"] as Lang.Array<Lang.Number>)[0], 73);
    Test.assertEqual((f["bb"] as Lang.Array<Lang.Number>)[0], 3);
    // Et svar for et annet forsøk røres ikke.
    Lop.settStrekk("nokkel-1", 2, { "t" => [1, 2], "s" => 1 });
    Test.assertEqual(((Lop.forrige as Lang.Dictionary)["bt"] as Lang.Array<Lang.Number>)[0], 73);

    // En annen kode: ingen strekktider i menyen.
    Lop.huskLop("111111", "Annet", "");
    Test.assert(!Lop.harStrekktider());
    Lop.glem();
    Lop.forrige = null;
    Lop.lagreForrige();
    return true;
}

// Serveradresse fra Connect IQ-innstillingene: tåler mellomrom, avsluttende
// skråstreker, store bokstaver i skjema og manglende «https://», men avviser
// usikker «http://» og ugyldige adresser.
(:test)
function serverUrlNormaliseresRiktig(logg as Test.Logger) as Lang.Boolean {
    var forvent = [
        [ "", "" ],
        [ "   \t\n ", "" ],
        [ "https://loyper.klubb.no", "https://loyper.klubb.no" ],
        [ "  https://loyper.klubb.no///  ", "https://loyper.klubb.no" ],
        [ "HTTPS://Loyper.Klubb.no/", "https://Loyper.Klubb.no" ],
        [ "loyper.klubb.no", "https://loyper.klubb.no" ],
        [ "  loyper.klubb.no/o/ ", "https://loyper.klubb.no/o" ]
    ] as Lang.Array<Lang.Array<Lang.String> >;
    for (var i = 0; i < forvent.size(); i++) {
        var ut = ServerUrl.normaliser(forvent[i][0]);
        Test.assert(ut != null);
        Test.assertEqualMessage(ut as Lang.String, forvent[i][1], "normaliser(" + forvent[i][0] + ")");
    }
    Test.assert(ServerUrl.normaliser("http://loyper.klubb.no") == null);
    Test.assert(ServerUrl.normaliser("HTTP://loyper.klubb.no") == null);
    Test.assert(ServerUrl.normaliser("ftp://loyper.klubb.no") == null);
    Test.assert(ServerUrl.normaliser("https://") == null);
    Test.assert(ServerUrl.normaliser("bareord") == null);
    Test.assert(ServerUrl.normaliser("loyper klubb.no") == null);
    Test.assert(ServerUrl.normaliser(".klubb.no") == null);
    return true;
}
