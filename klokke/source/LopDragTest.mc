using Toybox.Lang;
using Toybox.Position;
using Toybox.Test;
using Toybox.Time;

// Dragene i en intervalløype (LopDrag.mc), med hjelperne i LopFriTest.mc.

(:debug :loper)
module Testdrag {
    // Som Testlop.lag, med dragene fra serveren.
    function lag(koder as Lang.Array<Lang.String>, drag as Lang.Array<Lang.Number>) as Void {
        Testlop.lag(koder);
        Drag.settLoype(drag, koder.size());
    }

    // Skrur klokka fram: alt som er skjedd, er `s` sekunder eldre.
    function vent(s as Lang.Number) as Void {
        Lop.start -= s;
        if (Drag.sistVed > 0) {
            Drag.sistVed -= s;
        }
        if (Drag.stoVed > 0) {
            Drag.stoVed -= s;
        }
    }

    // `meter` nord for post `i`.
    function nord(i as Lang.Number, meter as Lang.Number) as Lang.Boolean {
        var p = (Lop.poster as Lang.Array<Lang.Array>)[i];
        Modell.lat = (p[Lop.LAT] as Lang.Double) + meter / Modell.METER_PER_GRAD;
        Modell.lon = p[Lop.LON] as Lang.Double;
        return Lop.sjekk();
    }

    // Et sekund fra eller til mens testen går, er greit.
    function nesten(a as Lang.Number, b as Lang.Number) as Lang.Boolean {
        return a - b <= 1 && b - a <= 1;
    }
}

(:test :loper)
function dragSlutterPauserOgBegynner(logg as Test.Logger) as Lang.Boolean {
    Testdrag.lag(["31", "50", "32", "M"], [ 1 ] as Lang.Array<Lang.Number>);
    Test.assertEqual(Drag.nr(), 1);
    Test.assert(Testlop.gaaTil(0));
    Test.assert(!Drag.pause);
    Test.assert(Testlop.gaaTil(1));
    // Draget varte 100 s, og pausen går.
    Test.assert(Drag.pause);
    Test.assert(Testdrag.nesten(Drag.sisteTid(), 100));
    Test.assertEqual(Drag.nr(), 2);
    Testdrag.vent(60);
    Test.assert(!Testdrag.nord(1, 5));
    Test.assert(Testdrag.nesten(Drag.tidNaa(), 60));
    // Neste post stemples ikke i pausen, men draget begynner når løperen løper
    // ut av ringen, regnet fra sist hen var innenfor.
    Testdrag.vent(3);
    Test.assert(Testdrag.nord(1, 30));
    Test.assert(!Drag.pause);
    Test.assertEqual(Drag.avgang.size(), 1);
    Test.assertEqual(Drag.avgang[0][0], 1);
    Test.assert(Testdrag.nesten(Drag.avgang[0][1], 160));
    Test.assert(Testdrag.nesten(Drag.tidNaa(), 3));
    Testdrag.vent(47);
    Test.assert(Testlop.gaaTil(2));
    Testdrag.vent(50);
    Test.assert(Testlop.gaaTil(3));
    Test.assert(Lop.ferdig);
    // Sluttida er dragene lagt sammen, og det som sendes, har pausen i.
    Test.assert(Testdrag.nesten(Lop.sluttid(), 200));
    Test.assert(Testdrag.nesten(Lop.tider[3], 260));
    var m = Lop.melding();
    Test.assertEqual((m["a"] as Lang.Array).size(), 1);
    var dt = (Lop.forrige as Lang.Dictionary)["dt"] as Lang.Array<Lang.Number>;
    Test.assertEqual(dt.size(), 2);
    Test.assert(Testdrag.nesten(dt[0], 100) && Testdrag.nesten(dt[1], 100));
    Lop.glem();
    Test.assert(!Drag.aktiv());
    return true;
}

// Tilbake i ringen før neste post: den siste utgangen gjelder. Startet for
// hånd er draget låst.
(:test :loper)
function dragSisteUtgangGjelder(logg as Test.Logger) as Lang.Boolean {
    Testdrag.lag(["31", "50", "32", "M"], [ 1 ] as Lang.Array<Lang.Number>);
    Testlop.gaaTil(0);
    Testlop.gaaTil(1);
    Testdrag.vent(20);
    Testdrag.nord(1, 0);
    Test.assert(Testdrag.nord(1, 30));
    Testdrag.vent(10);
    Test.assert(!Testdrag.nord(1, 5));
    Test.assert(Drag.pause);
    Testdrag.vent(30);
    Testdrag.nord(1, 0);
    Test.assert(Testdrag.nord(1, 30));
    Test.assertEqual(Drag.avgang.size(), 1);
    Test.assert(Testdrag.nesten(Drag.avgang[0][1], 160));
    Lop.glem();

    Testdrag.lag(["31", "50", "32", "M"], [ 1 ] as Lang.Array<Lang.Number>);
    Testlop.gaaTil(0);
    Testlop.gaaTil(1);
    Testdrag.vent(40);
    Lop.gjorKlar();
    Drag.startNaa();
    Test.assert(!Drag.pause && !Lop.erKlar());
    Testdrag.nord(1, 5);
    Test.assert(!Drag.pause);
    Testdrag.nord(1, 30);
    Test.assert(Testdrag.nesten(Drag.avgang[0][1], 140));
    Lop.glem();
    return true;
}

// Stemplet for hånd utenfor ringen varer pausen til løperen løper derfra, og
// den overlever at appen lukkes.
(:test :loper)
function dragStempletForHaandOgLagret(logg as Test.Logger) as Lang.Boolean {
    Testdrag.lag(["31", "50", "32", "M"], [ 1 ] as Lang.Array<Lang.Number>);
    Testlop.gaaTil(0);
    Test.assert(!Testdrag.nord(1, 45));
    Lop.stemple(true);
    Test.assert(Drag.pause);
    Test.assert(!Testdrag.nord(1, 45));
    Test.assert(Drag.pause);
    Lop.last();
    Test.assert(Drag.pause && Drag.aktiv());
    Test.assertEqual(Drag.ved, 1);
    Testdrag.vent(30);
    Test.assert(!Testdrag.nord(1, 50));
    Test.assert(Testdrag.nord(1, 80));
    Test.assert(!Drag.pause);
    Lop.last();
    Test.assertEqual(Drag.avgang.size(), 1);
    Lop.glem();
    return true;
}

// Alle dragene slutter på samme sted som målet, og GPS-en bommet på en post:
// klokka tar det ikke for målet, men draget er over når løperen blir stående.
(:test :loper)
function dragMedPostSomManglerErIkkeMaalet(logg as Test.Logger) as Lang.Boolean {
    Testdrag.lag(["31", "32", "50", "33", "M"], [ 2 ] as Lang.Array<Lang.Number>);
    var p = Lop.poster as Lang.Array<Lang.Array>;
    p[4][Lop.LAT] = p[2][Lop.LAT];
    p[4][Lop.LON] = p[2][Lop.LON];
    Test.assert(Testlop.gaaTil(0));
    // Forbi posten draget slutter ved, uten å stoppe.
    Test.assert(!Testlop.gaaTil(2));
    Test.assert(!Lop.ferdig && !Drag.pause);
    Test.assert(!Testdrag.nord(2, 100));
    // Uten 32: løperen kommer dit, og blir stående.
    Test.assert(!Testlop.gaaTil(2));
    Testdrag.vent(Drag.STAA_S);
    Test.assert(Testlop.gaaTil(2));
    Test.assert(Drag.pause && !Lop.ferdig);
    Test.assert(Lop.tider[1] < 0);
    // Tida er da løperen kom, ikke da klokka skjønte det.
    Test.assert(Testdrag.nesten(Lop.tider[2], 100));
    Test.assertEqual(Lop.neste, 3);
    // Siste drag slutter i målet på samme sted.
    Test.assert(Testdrag.nord(2, 60));
    Test.assert(Testlop.gaaTil(3));
    Test.assert(Testlop.gaaTil(4));
    Test.assert(Lop.ferdig);
    Lop.glem();
    return true;
}
