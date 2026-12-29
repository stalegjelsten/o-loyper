using Toybox.Graphics;
using Toybox.Lang;
using Toybox.System;
using Toybox.Test;

// Avkryssingen i postutsettingen: kvitteringen, angringen og problemmeldingen,
// og navnet aktiviteten får.

(:debug :arrangor)
module Testposter {
    var nokkel as Lang.String or Null = null;

    // To poster: 31 der du står, og 102 et stykke nord for den.
    function lag() as Void {
        nokkel = Modell.nokkel;
        Modell.nokkel = "nokkel-test";
        Modell.oppdaterModus("utsatt");
        Modell.poster = [
            [ "a", "31", 60.0d, 10.0d, "planlagt", "", "" ],
            [ "b", "102", 60.003d, 10.0d, "planlagt", "", "" ]
        ] as Lang.Array<Lang.Array>;
        Modell.lat = 60.0d;
        Modell.lon = 10.0d;
        Modell.cosLat = 0.5d;
        Modell.ko = [] as Lang.Array<Lang.Dictionary>;
        Modell.valgt = null;
        Modell.varslet = {};
        Modell.tildeltMeg = {};
        Modell.slippKvittering();
        Modell.dataVersjon++;
    }

    function rydd() as Void {
        Modell.nokkel = nokkel;
        Modell.poster = [] as Lang.Array<Lang.Array>;
        Modell.ko = [] as Lang.Array<Lang.Dictionary>;
        Modell.lagreKo();
        Modell.lat = null;
        Modell.lon = null;
        Modell.valgt = null;
        Modell.varslet = {};
        Modell.sistId = null;
        Modell.beskjed = null;
        Modell.slippKvittering();
        Modell.dataVersjon++;
    }

    function status(i as Lang.Number) as Lang.String {
        return Modell.poster[i][Modell.STATUS] as Lang.String;
    }
}

(:test :arrangor)
function kvitteringenAngresOgGaarUt(logg as Test.Logger) as Lang.Boolean {
    Testposter.lag();
    Test.assert(!Modell.harKvittering());
    // Uten kvittering er BACK ikke angring.
    Test.assert(!angreKvittering());
    Modell.merkPost("a", "utsatt", null, null);
    Modell.visKvittering("utsatt");
    Test.assert(Modell.harKvittering());
    Test.assertEqual(Modell.kvitteringTekst(Modell.sistKode, Modell.kvitteringStatus), "31 er satt ut");
    Test.assert(angreKvittering());
    Test.assertEqual(Testposter.status(0), "planlagt");
    Test.assertEqual(Modell.ko.size(), 0);
    Test.assertEqual(Modell.gjeldendeBeskjed() as Lang.String, "Angret: 31");
    Test.assert(!Modell.harKvittering());
    // Et trykk til på BACK angrer ikke mer.
    Test.assert(!angreKvittering());
    // Når tida er ute, er BACK som ellers, og posten står.
    Modell.merkPost("a", "utsatt", null, null);
    Modell.visKvittering("utsatt");
    Test.assert(Modell.gjeldendeBeskjed() == null);
    Modell.kvitteringTil = System.getTimer() - 1;
    Test.assert(!angreKvittering());
    Test.assertEqual(Testposter.status(0), "utsatt");
    Testposter.rydd();
    return true;
}

// Klokka er framme ved neste post: den går foran kvitteringen.
(:test :arrangor)
function kvitteringenVikerForNestePost(logg as Test.Logger) as Lang.Boolean {
    Testposter.lag();
    Modell.merkPost("a", "utsatt", null, null);
    Modell.visKvittering("utsatt");
    Test.assert(!Modell.sjekkFramme());
    Test.assert(Modell.harKvittering());
    Modell.lat = 60.003d;
    Test.assert(Modell.sjekkFramme());
    Test.assert(!Modell.harKvittering());
    Test.assertEqual(Modell.valgt as Lang.String, "b");
    Testposter.rydd();
    return true;
}

// Et problem kan angres som en avkryssing, og heter noe annet.
(:test :arrangor)
function problemetKanAngres(logg as Test.Logger) as Lang.Boolean {
    Testposter.lag();
    Modell.merkPost("b", "problem", null, null);
    Modell.visKvittering("problem");
    Test.assertEqual(Testposter.status(1), "problem");
    Test.assertEqual(Modell.kvitteringTekst(Modell.sistKode, Modell.kvitteringStatus), "102 er meldt");
    Test.assert(angreKvittering());
    Test.assertEqual(Testposter.status(1), "planlagt");
    Testposter.rydd();
    return true;
}

// Aktiviteten heter det klokka gjør, uansett hvilken knapp som startet den.
(:test :loper)
function aktivitetenHeterDetKlokkaGjor(logg as Test.Logger) as Lang.Boolean {
    Lop.glem();
    Test.assertEqual(Opptak.navn(), "Postutsetting");
    Testlop.lag(["31", "M"]);
    Test.assertEqual(Opptak.navn(), "O-løp");
    // Målet er ikke en post.
    Test.assertEqual(Lop.antallTatt()[1], 1);
    Lop.glem();
    Test.assertEqual(Opptak.navn(), "Postutsetting");
    return true;
}

// «Kobler...» er ingen feil, og er borte når svaret er kommet.
(:test)
function kobleErIngenFeil(logg as Test.Logger) as Lang.Boolean {
    var synk = new Synk();
    synk.cachedServerUrl = "http://127.0.0.1:9";
    synk.feil = "Ukjent kode.";
    synk.koble("000000");
    if (synk.harTelefon()) {
        Test.assert(synk.kobler);
        Test.assert(synk.feil == null);
        // Et trykk til mens den venter, gir ingen ny forespørsel.
        var id = synk.kallId;
        synk.koble("000000");
        Test.assertEqual(synk.kallId, id);
    }
    synk.onKoblet(401, null);
    Test.assert(!synk.kobler);
    Test.assert(synk.feil != null);
    synk.onKoblet(404, null);
    Test.assertEqual(synk.feil as Lang.String, "Fant ikke serveren.");
    return true;
}

// «Knappene» følger det klokka gjør nå.
(:test :loper :arrangor)
function knappeneFolgerTilstanden(logg as Test.Logger) as Lang.Boolean {
    Lop.glem();
    Testposter.lag();
    Test.assertEqual(knappetekster()[0][0], "UTSETTING");
    Test.assertEqual(knappetekster()[1][0], "sett ut");
    Test.assertEqual(knappetekster()[2][0], "lukk appen");
    Modell.valgt = "b";
    Test.assertEqual(knappetekster()[2][0], "nærmeste");
    Testposter.rydd();
    Testlop.lag(["31", "32", "33", "M"]);
    Drag.plasser = [ 0 ] as Lang.Array<Lang.Number>;
    var start = Lop.start;
    Lop.start = 0;
    Test.assertEqual(knappetekster()[0][0], "FØR START");
    Test.assertEqual(knappetekster()[1][0], "start");
    Test.assertEqual(knappetekster()[2][0], "start nå");
    Lop.start = start;
    Opptak.start();
    Test.assertEqual(knappetekster()[1][0], "pause");
    Test.assertEqual(knappetekster()[2][0], "stemple");
    Lop.stemple(true);
    Test.assertEqual(knappetekster()[2][0], "start draget");
    Opptak.pause();
    Test.assertEqual(knappetekster()[1][0], "fortsett");
    Lop.giOpp();
    Test.assertEqual(knappetekster()[0][0], "I MÅL");
    Test.assertEqual(knappetekster()[1][0], "strekktider");
    Test.assertEqual(knappetekster()[1][1], "hold: fortsett");
    Opptak.forkast();
    Lop.glem();
    return true;
}
