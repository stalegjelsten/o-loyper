using Toybox.Application;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.WatchUi;

// Bekreftelsen før en post føres til gjeldende trinn (eller meldes som problem).
//
// Holder postens id framfor en direkte array-referanse, så en bakgrunnssynk
// mens skjermen står åpen ikke kan føre til oppdatering av et forkastet objekt.
(:arrangor)
class BekreftView extends WatchUi.View {

    var postId as Lang.String;

    function initialize(id as Lang.String) {
        View.initialize();
        postId = id;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var midt = w / 2;
        var senter = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;

        var lys = Modell.lystTema;
        var bg = lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = lys ? Graphics.COLOR_DK_GRAY : Graphics.COLOR_LT_GRAY;
        var varsel = lys ? Graphics.COLOR_ORANGE : Graphics.COLOR_YELLOW;
        var okFarge = lys ? Graphics.COLOR_DK_GREEN : Graphics.COLOR_GREEN;

        dc.setColor(fg, bg);
        dc.clear();

        var post = Modell.finn(postId);
        if (post == null) {
            dc.drawText(midt, h / 2, Graphics.FONT_SMALL, "Posten finnes ikke", senter);
            return;
        }

        var kode = post[Modell.KODE] as Lang.String;
        var utstyr = Modell.utstyrPaa(post);

        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.13).toNumber(), Graphics.FONT_XTINY,
            Modell.modusOverskrift(Modell.modus), senter);

        // Tallfonter (FONT_NUMBER_HOT) mangler bokstaver — bruk FONT_LARGE for S1/F1 m.m.
        var kodeFont = erTall(kode) ? Graphics.FONT_NUMBER_HOT : Graphics.FONT_LARGE;
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.31).toNumber(), kodeFont, kode, senter);

        // Eventuell advarsel eller utstyrskrav i midtfeltet.
        var advarsel = null as Lang.String or Null;
        if (Modell.modus.equals("kontrollert") && Modell.erEgenUtsatt(postId)) {
            advarsel = "Du satte ut denne selv!";
        } else if (utstyr != null) {
            advarsel = utstyr;
        } else {
            var d = Modell.avstand(post);
            if (d != null && d > Modell.FORLATT_M) {
                advarsel = d.toNumber().toString() + " m fra posten";
            }
        }
        if (advarsel != null) {
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.50).toNumber(), Graphics.FONT_XTINY, advarsel, senter);
        }

        dc.setColor(okFarge, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.62).toNumber(), Graphics.FONT_TINY,
            Modell.modusBekreftTekst(Modell.modus), senter);

        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        var tallkode = erTall(kode);
        var antallSjekk = Modell.sjekkFor(Modell.modus).size();
        if (antallSjekk > 0) {
            // Sjekklista kommer før koden, så den nevnes først.
            dc.drawText(midt, (h * 0.72).toNumber(), Graphics.FONT_XTINY,
                "Så " + antallSjekk.toString() + (antallSjekk == 1 ? " sjekkpunkt" : " sjekkpunkter"), senter);
        }
        if (Modell.modus.equals("utsatt")) {
            if (tallkode && antallSjekk == 0) {
                dc.drawText(midt, (h * 0.72).toNumber(), Graphics.FONT_XTINY, "Så taster du koden", senter);
            }
            dc.drawText(midt, (h * 0.81).toNumber(), Graphics.FONT_XTINY, "OPP/NED: meld problem", senter);
        } else {
            if (tallkode && antallSjekk == 0 && Modell.modus.equals("kontrollert")) {
                dc.drawText(midt, (h * 0.72).toNumber(), Graphics.FONT_XTINY, "NED: annen kode", senter);
            }
            dc.drawText(midt, (h * 0.81).toNumber(), Graphics.FONT_XTINY, "OPP: meld problem", senter);
        }
        dc.drawText(midt, (h * 0.90).toNumber(), Graphics.FONT_XTINY, "BACK: avbryt", senter);
    }

    // Om koden er bare sifre, og dermed kan rettes med tallvelgeren.
    static function erTall(kode as Lang.String or Null) as Lang.Boolean {
        if (kode == null || kode.length() == 0) {
            return false;
        }
        var n = kode.toNumber();
        return n != null && n.toString().equals(kode);
    }
}

(:arrangor)
class BekreftDelegate extends WatchUi.BehaviorDelegate {

    var postId as Lang.String;

    function initialize(id as Lang.String) {
        BehaviorDelegate.initialize();
        postId = id;
    }

    // START. Ved utsetting spør klokka alltid etter koden på enheten som
    // henges opp, med postens kode ferdig tastet: det er den som skal stå i
    // lista, og en enhet fra feil pose blir oppdaget der og da. Koder som ikke
    // er tall (S1, F1) har ingen tallvelger, og bekreftes rett.
    function onSelect() as Lang.Boolean {
        return gaaVidere(Modell.modus.equals("utsatt") && harTallkode());
    }

    // OPP: meld problem på posten (manglende enhet, feil detalj e.l.). Ny
    // kode ved utsetting gis i tallvelgeren START åpner.
    function onPreviousPage() as Lang.Boolean {
        return meldProblem();
    }

    function meldProblem() as Lang.Boolean {
        Modell.merkPost(postId, "problem", null, null);
        Modell.dirrBekreft();
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
        return true;
    }

    // NED: ved utsetting meldes problem, som med OPP; ved kontroll endres
    // koden hvis en annen enhet henger i skogen.
    function onNextPage() as Lang.Boolean {
        if (Modell.modus.equals("utsatt")) {
            return meldProblem();
        }
        if (!Modell.modus.equals("kontrollert") || !harTallkode()) {
            return true;
        }
        return gaaVidere(true);
    }

    function harTallkode() as Lang.Boolean {
        var post = Modell.finn(postId);
        return post != null && BekreftView.erTall(post[Modell.KODE] as Lang.String);
    }

    // Har trinnet sjekkpunkter, går de først; så koden (når den skal tastes),
    // og til slutt avkryssingen.
    function gaaVidere(medKode as Lang.Boolean) as Lang.Boolean {
        if (Modell.sjekkFor(Modell.modus).size() > 0) {
            var v = new SjekkView(postId, medKode);
            WatchUi.switchToView(v, new SjekkDelegate(v), WatchUi.SLIDE_LEFT);
            return true;
        }
        fullforPost(postId, null, medKode);
        return true;
    }
}

// Fører posten til trinnet i modusen, og erstatter skjermen som står øverst
// (bekreftelsen eller sjekklista). Med `medKode` spør tallvelgeren først
// etter koden som henger der, med postens kode som utgangspunkt.
(:arrangor)
function fullforPost(postId as Lang.String, huket as Lang.Array<Lang.String> or Null,
        medKode as Lang.Boolean) as Void {
    if (medKode) {
        var post = Modell.finn(postId);
        var kode = post != null ? post[Modell.KODE] as Lang.String : "";
        if (BekreftView.erTall(kode)) {
            while (kode.length() < 3) {
                kode = "0" + kode;
            }
            var mottak = new Kodemottak(postId, huket);
            var velger = new TallView(Modell.modus.equals("utsatt") ? "Koden du henger" : "Koden som henger", kode);
            WatchUi.switchToView(velger, new TallDelegate(velger, mottak.method(:onKode)), WatchUi.SLIDE_LEFT);
            return;
        }
    }
    Modell.merkPost(postId, Modell.modus, null, huket);
    Modell.dirrBekreft();
    WatchUi.popView(WatchUi.SLIDE_RIGHT);
    (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
}

// Tar imot koden fra tallvelgeren og fører posten til trinnet med den.
(:arrangor)
class Kodemottak {

    var postId as Lang.String;
    var huket as Lang.Array<Lang.String> or Null;

    function initialize(id as Lang.String, hakk as Lang.Array<Lang.String> or Null) {
        postId = id;
        huket = hakk;
    }

    function onKode(kode as Lang.String) as Void {
        var tall = kode.toNumber();
        if (tall == null || tall == 0) {
            return;
        }
        Modell.merkPost(postId, Modell.modus, tall.toString(), huket);
        Modell.dirrBekreft();
        (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
    }
}
