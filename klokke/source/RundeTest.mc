using Toybox.Lang;
using Toybox.Test;

// Rundene i fit-fila i et klokkeløp (`Lop.rundeNaa`, `Opptak.nyRunde`): én for
// hver del av økta, ikke for hver post.

(:debug :loper)
function erRunde(navn as Lang.String, kode as Lang.Number) as Void {
    var r = Lop.rundeNaa();
    Test.assertEqual(r[0], navn);
    Test.assertEqual(r[1], kode);
}

(:test :loper)
function rundeneIEtVanligLop(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "32", "M"]);
    var start = Lop.start;
    Lop.start = 0;
    erRunde("Oppvarming", 2);
    Lop.start = start;
    erRunde("Løpet", 0);
    // Tilbake i starttrekanten før første post: det var oppvarming likevel.
    Lop.manuellStart = false;
    Lop.iStart = true;
    erRunde("Oppvarming", 2);
    Lop.iStart = false;
    Lop.manuellStart = true;
    Test.assert(Testlop.gaaTil(0));
    erRunde("Løpet", 0);
    // Står løperen ved starten etter første post, er hen fortsatt i løpet.
    Lop.manuellStart = false;
    Lop.iStart = true;
    erRunde("Løpet", 0);
    Test.assert(Testlop.gaaTil(2));
    erRunde("Nedjogg", 3);
    Lop.glem();
    return true;
}

(:test :loper)
function rundeneIEnIntervalloype(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "32", "33", "M"]);
    Drag.plasser = [ 1 ] as Lang.Array<Lang.Number>;
    erRunde("Drag 1", 0);
    Lop.stemple(true);
    erRunde("Drag 1", 0);
    Lop.stemple(true);
    erRunde("Pause 1", 1);
    Drag.startNaa();
    erRunde("Drag 2", 0);
    Lop.giOpp();
    erRunde("Nedjogg", 3);
    Opptak.forkast();
    Lop.glem();
    return true;
}

// Kommer løperen i mål mens aktiviteten står på pause, begynner nedjoggen når den
// går igjen.
(:test :loper)
function rundenVenterTilAktivitetenGaar(logg as Test.Logger) as Lang.Boolean {
    Testlop.lag(["31", "M"]);
    Opptak.start();
    Test.assert(!Opptak.rundeVenter);
    Opptak.pause();
    Lop.giOpp();
    Test.assert(Opptak.rundeVenter);
    Opptak.fortsett();
    Test.assert(!Opptak.rundeVenter);
    Opptak.forkast();
    Lop.glem();
    return true;
}
