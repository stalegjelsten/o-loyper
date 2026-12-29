using Toybox.Application;
using Toybox.Lang;
using Toybox.Position;
using Toybox.System;
using Toybox.Test;
using Toybox.Time;

// Fri rekkefølge i et vanlig klokkeløp, og kartet lagret på klokka.

(:debug :loper)
module Testlop {
    // Post `i` ligger i * 200 m øst for (60, 10), målet sist.
    function lag(koder as Lang.Array<Lang.String>) as Void {
        Lop.glem();
        Lop.nokkel = "nokkel-test";
        Modell.cosLat = 0.5d;
        Modell.kvalitet = Position.QUALITY_GOOD;
        Lop.radius = 20;
        var p = [] as Lang.Array<Lang.Array>;
        var t = [] as Lang.Array<Lang.Number>;
        for (var i = 0; i < koder.size(); i++) {
            p.add([ koder[i], 60.0d, lon(koder, i), i == koder.size() - 1 ? "m" : "p" ]);
            t.add(-1);
        }
        Lop.poster = p;
        Lop.tider = t;
        Lop.manuellStart = true;
        Lop.forlotMaal = true;
        Lop.start = Time.now().value() - 100;
    }

    // To like koder er samme post, og ligger på samme sted.
    function lon(koder as Lang.Array<Lang.String>, i as Lang.Number) as Lang.Double {
        return 10.0d + koder.indexOf(koder[i]) * 200.0d / (Modell.METER_PER_GRAD * 0.5d);
    }

    function gaaTil(i as Lang.Number) as Lang.Boolean {
        var p = (Lop.poster as Lang.Array<Lang.Array>)[i];
        Modell.lat = p[Lop.LAT] as Lang.Double;
        Modell.lon = p[Lop.LON] as Lang.Double;
        return Lop.sjekk();
    }
}

(:test :loper)
function friRekkefolgeStemplerPostenDuErVed(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "32", "33", "34", "M"]);
    Test.assert(Testlop.gaaTil(0));
    Test.assertEqual(Lop.neste, 1);
    // I rekkefølge stempler ikke 34.
    Test.assert(!Testlop.gaaTil(3));
    Lop.settFri(true);
    Test.assert(Testlop.gaaTil(3));
    Test.assert(Lop.tider[3] >= 0);
    Test.assert(Lop.tider[1] < 0);
    // Den samme posten stemples ikke igjen.
    Test.assert(!Testlop.gaaTil(3));
    Test.assert(Testlop.gaaTil(1));
    Test.assertEqual(Lop.antallTatt()[0], 3);
    // Tilbake i rekkefølgen: 33 er den neste etter 32, og så målet, siden
    // 34 alt er tatt.
    Lop.tider[1] = Lop.tider[3] + 5;
    Lop.settFri(false);
    Test.assertEqual(Lop.neste, 2);
    Test.assert(!Lop.iRekkefolge());
    Test.assert(Testlop.gaaTil(2));
    Test.assertEqual(Lop.neste, 4);
    Test.assert(Testlop.gaaTil(4));
    Test.assert(Lop.ferdig);
    Lop.glem();
    return true;
}

(:test :loper)
function friRekkefolgeMaalMedPosterIgjen(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "32", "33", "M"]);
    Test.assert(Testlop.gaaTil(0));
    Lop.settFri(true);
    // Valget overlever at appen lukkes.
    Lop.last();
    Test.assert(Lop.fri);
    Test.assert(Testlop.gaaTil(3));
    Test.assert(Lop.ferdig);
    Test.assertEqual(Lop.antallMangler(), 2);
    Lop.glem();
    Test.assert(!Lop.fri);
    return true;
}

// En post som står to ganger i løypa (sommerfugl), stemples én gang per besøk.
(:test :loper)
function friRekkefolgeSammePostToGanger(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "32", "31", "33", "M"]);
    Lop.settFri(true);
    Test.assert(Testlop.gaaTil(0));
    Test.assert(!Testlop.gaaTil(0));
    Test.assert(Testlop.gaaTil(1));
    Test.assert(Testlop.gaaTil(2));
    Test.assertEqual(Lop.antallTatt()[0], 3);
    Lop.glem();
    return true;
}

// Hjelpen merkes på posten som faktisk stemples etterpå.
(:test :loper)
function friRekkefolgeMerkerHjelpen(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "32", "33", "M"]);
    Lop.settFri(true);
    Lop.hjelpVises(true);
    Lop.hjelpVises(false);
    Test.assertEqual(Lop.hjelp.size(), 0);
    Test.assert(Testlop.gaaTil(2));
    Test.assertEqual(Lop.hjelp.size(), 1);
    Test.assertEqual(Lop.hjelp[0], 2);
    Test.assert(Testlop.gaaTil(1));
    Test.assertEqual(Lop.hjelp.size(), 1);
    Lop.glem();
    return true;
}

(:test :loper)
function strekktideneStaarIBesoksrekkefolge(logg as Test.Logger) as Lang.Boolean {
    var r = strekkrekkefolge([ 10, 50, -1, 30, 90 ] as Lang.Array<Lang.Number>, 5);
    var fasit = [ 0, 3, 1, 4, 2 ];
    var vanlig = strekkrekkefolge([ 10, -1, 30 ] as Lang.Array<Lang.Number>, 3);
    for (var i = 0; i < 5; i++) {
        Test.assertEqual(r[i], fasit[i]);
    }
    for (var i = 0; i < 3; i++) {
        Test.assertEqual(vanlig[i], i);
    }
    return true;
}

// Kartet: flisene langs løypa regnes ut, lagres, leses igjen etter at appen
// er lukket, og kastes når noe viktigere trenger plassen.
(:test :loper :fliser)
function kartetLagresPaaKlokka(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "32", "33", "M"]);
    // 1,25 m per piksel, med y nedover.
    var perLat = Modell.METER_PER_GRAD / 1.25d;
    Lop.kart = { "fv" => "sett1", "fl" => 128,
        "g" => [ 60.0d, 10.0d, 500.0d, 0.0d, perLat * 0.5d, 500.0d, -perLat, 0.0d ] } as Lang.Dictionary;
    Test.assertEqual(Kartlager.prosent(), 0);
    var n = Kartlager.kjerne;
    logg.debug("fliser langs løypa: " + n);
    // 600 m er 480 piksler: fra 420 til 1060 og 420 til 580, altså 6 × 2.
    Test.assertEqual(n, 12);
    var rad = "";
    for (var i = 0; i < 64; i++) {
        rad += "z0";
    }
    for (var i = 0; i < n; i++) {
        Kartlager.rader = [];
        for (var y = 0; y < 128; y++) {
            Kartlager.rader.add(rad);
        }
        Kartlager.lagreFlis(Kartlager.liste[i]);
    }
    Test.assertEqual(Kartlager.prosent(), 100);
    // Som etter at appen er åpnet igjen.
    Kartlager.lest = false;
    Kartlager.har = {} as Lang.Dictionary<Lang.String, Lang.Boolean>;
    Kartlager.fv = "";
    Kartlager.listeFor = null;
    Test.assertEqual(Kartlager.prosent(), 100);
    var r = Kartlager.hentRader("sett1", Kartlager.liste[0]);
    Test.assert(r != null && (r as Lang.Array).size() == 128);
    Test.assert(Kartlager.hentRader("sett2", Kartlager.liste[0]) == null);
    Test.assert(slippKart());
    Test.assert(Kartlager.prosent() < 100);
    Test.assert(Kartlager.hentRader("sett1", Kartlager.liste[0]) != null);
    // Et nytt kart kaster det gamle.
    (Lop.kart as Lang.Dictionary).put("fv", "sett2");
    Test.assertEqual(Kartlager.prosent(), 0);
    Lop.glem();
    Test.assert(Application.Storage.getValue("kfi") == null);
    return true;
}

// START etter LAP hører til spørsmålet, også når det er borte: ellers satte
// trykket aktiviteten på pause (`fangStart` i LopView.mc).
(:test :loper)
function startEtterLapErVernet(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "32", "33", "M"]);
    Test.assert(!Lop.vernet());
    // GPS-en tar posten mens klokka spør.
    Lop.gjorKlar();
    Test.assert(Lop.erKlar());
    Test.assert(Testlop.gaaTil(0));
    Test.assert(!Lop.erKlar() && Lop.vernet());
    // Spørsmålet gikk ut på tid, og vernet litt etter det.
    Lop.gjorKlar();
    Lop.klarTil = System.getTimer() - 1;
    Test.assert(!Lop.erKlar() && Lop.vernet());
    Lop.vernTil = System.getTimer() - 1;
    Test.assert(!Lop.vernet());
    // Angret med LAP: START er pause igjen.
    Lop.gjorKlar();
    Lop.avbrytKlar();
    Test.assert(!Lop.erKlar() && !Lop.vernet());
    Lop.glem();
    return true;
}

// LAP rett etter at GPS-en stemplet, gjelder posten den tok, også i mål.
(:test :loper)
function lapEtterGpsGjelderPosten(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "32", "M"]);
    Test.assert(!Lop.gpsNettopp());
    Test.assert(Testlop.gaaTil(0));
    Test.assert(Lop.gpsNettopp());
    vedLap();
    Test.assert(!Lop.erKlar() && Lop.vernet());
    Test.assertEqual(Lop.gpsPost, "31");
    Lop.gpsTil = System.getTimer() - 1;
    vedLap();
    Test.assert(Lop.erKlar());
    // Stemplet for hånd kan den neste stemples med en gang.
    Lop.stemple(true);
    Test.assert(!Lop.gpsNettopp());
    vedLap();
    Test.assert(Lop.erKlar());
    Test.assert(Testlop.gaaTil(2));
    Test.assert(Lop.ferdig && Lop.gpsNettopp());
    Test.assertEqual(Lop.gpsPost, "Målet");
    Lop.glem();
    Test.assert(!Lop.gpsNettopp() && !Lop.vernet());
    return true;
}

// Aktiviteten går videre etter målgang, til løperen lagrer den.
(:test :loper)
function opptaketGaarVidereEtterMaal(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "M"]);
    Opptak.start();
    Test.assert(Opptak.erIGang() && !Opptak.erPause());
    // Trykket like etter LAP tas, og aktiviteten går.
    Lop.gjorKlar();
    Test.assert(!fangStart());
    Test.assert(Testlop.gaaTil(0));
    Test.assert(fangStart());
    Test.assert(!Opptak.erPause());
    // Står den alt på pause, setter START den i gang, som skjermen sier.
    Opptak.pause();
    Test.assert(!fangStart());
    Opptak.fortsett();
    Test.assert(Testlop.gaaTil(1));
    Test.assert(Lop.ferdig);
    Test.assert(Opptak.erIGang() && !Opptak.erPause());
    Opptak.forkast();
    Lop.glem();
    return true;
}
