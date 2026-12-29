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

    // Modusen øverst, koden stort, spørsmålet, og hva hver knapp gjør ved
    // knappen selv.
    function onUpdate(dc as Graphics.Dc) as Void {
        var h = dc.getHeight();
        var lys = Modell.lystTema;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = Skjerm.dempet(lys);

        dc.setColor(fg, lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK);
        dc.clear();

        var post = Modell.finn(postId);
        if (post == null) {
            Skjerm.linje(dc, h / 2, Graphics.FONT_SMALL, "Posten finnes ikke");
            return;
        }
        var kode = post[Modell.KODE] as Lang.String;
        var tallkode = erTall(kode);
        var modus = Modell.modus;

        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        Skjerm.enAv(dc, (h * 0.13).toNumber(), Graphics.FONT_XTINY, [ Modell.modusTittel(modus), Modell.modusKort(modus) ]);

        // Tallfontene mangler bokstaver, så S1 og F1 står i en tekstfont.
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        Skjerm.stort(dc, (h * 0.35).toNumber(), kode, true, tallkode ? Graphics.FONT_NUMBER_HOT : Graphics.FONT_LARGE);
        // Mellom ordene ved knappene når de står vannrett.
        Skjerm.linje(dc, (h * (0.58 + Skjerm.ORDPLASS / 170.0)).toNumber(), Graphics.FONT_SMALL, Modell.modusOverskrift(modus));

        // Eventuell advarsel eller utstyrskrav.
        var utstyr = Modell.utstyrPaa(post);
        var advarsel = null as Lang.String or Null;
        if (modus.equals("kontrollert") && Modell.erEgenUtsatt(postId)) {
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
            dc.setColor(Skjerm.varsel(lys), Graphics.COLOR_TRANSPARENT);
            // Nedenfor ordene ved NED og BACK når de står vannrett.
            var y = 0.70 + Skjerm.ORDPLASS / 50.0;
            Skjerm.linjeVedBue(dc, (h * y).toNumber(), Graphics.FONT_XTINY, advarsel);
        }

        // Kommer sjekklista eller koden etterpå, er posten ikke ført ennå.
        var mer = Modell.sjekkFor(modus).size() > 0 || (modus.equals("utsatt") && tallkode);
        Skjerm.knapp(dc, Skjerm.START, mer ? "videre" : Modell.modusSvar(modus), Skjerm.gronn(lys), true);
        Skjerm.knapp(dc, Skjerm.OPP, "problem", dempet, false);
        if (modus.equals("kontrollert") && tallkode) {
            Skjerm.knapp(dc, Skjerm.NED, "annen kode", dempet, false);
        }
        Skjerm.knapp(dc, Skjerm.BACK, "avbryt", dempet, false);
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

    // OPP: spør om posten har et problem (manglende enhet, feil detalj e.l.).
    // OPP og NED blar overalt ellers, så trykket fører aldri noe selv.
    function onPreviousPage() as Lang.Boolean {
        spurProblem(postId);
        return true;
    }

    // NED: ved kontroll endres koden hvis en annen enhet henger i skogen. Ny
    // kode ved utsetting gis i tallvelgeren START åpner.
    function onNextPage() as Lang.Boolean {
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

// Spørsmålet før et problem meldes, som `visJaNei`: «Nei» står først og er
// valgt. Det bytter ut bekreftelsen, som `SjekkDelegate` gjør, så ingen gammel
// skjerm ligger igjen under når problemet er meldt.
(:arrangor)
function spurProblem(postId as Lang.String) as Void {
    var post = Modell.finn(postId);
    var kode = post != null ? post[Modell.KODE] as Lang.String : "posten";
    var meny = Skjerm.meny("Problem på " + kode + "?");
    meny.addItem(new WatchUi.MenuItem("Nei", "Tilbake", :nei, {}));
    meny.addItem(new WatchUi.MenuItem("Meld problem", "Klubben ser det", :problem, {}));
    WatchUi.switchToView(meny, new ProblemDelegate(postId), WatchUi.SLIDE_UP);
}

(:arrangor)
class ProblemDelegate extends WatchUi.Menu2InputDelegate {

    var postId as Lang.String;

    function initialize(id as Lang.String) {
        Menu2InputDelegate.initialize();
        postId = id;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        if (item.getId() != :problem) {
            onBack();
            return;
        }
        Modell.merkPost(postId, "problem", null, null);
        Modell.dirrProblem();
        Modell.visKvittering("problem");
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
    }

    // Tilbake til bekreftelsen. Uten denne lukker menyen seg selv.
    function onBack() as Void {
        WatchUi.switchToView(new BekreftView(postId), new BekreftDelegate(postId), WatchUi.SLIDE_DOWN);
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
    Modell.visKvittering(Modell.modus);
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
        Modell.visKvittering(Modell.modus);
        (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
    }
}

// Kvitteringen etter en avkryssing, i noen sekunder i stedet for posten (eller
// radaren): hva som ble ført, den neste posten, og BACK for å angre. Uten den
// hoppet skjermen rett til neste post, og bare dirret sa at det gikk bra.
(:arrangor)
function tegnKvittering(dc as Graphics.Dc, fg as Lang.Number, bg as Lang.Number, dempet as Lang.Number,
        varsel as Lang.Number) as Void {
    var h = dc.getHeight();
    var x = dc.getWidth() / 2;
    var y = (h * 0.36).toNumber();
    var r = (h * 0.093).toNumber();
    var problem = Modell.kvitteringStatus.equals("problem");
    dc.setColor(problem ? varsel : Skjerm.gronn(Modell.lystTema),
        Graphics.COLOR_TRANSPARENT);
    dc.fillCircle(x, y, r);
    dc.setColor(bg, Graphics.COLOR_TRANSPARENT);
    // En hake, eller et utropstegn: et problem er ikke en post som er ferdig.
    dc.setPenWidth(r / 5 > 3 ? r / 5 : 3);
    if (problem) {
        dc.drawLine(x, y - r * 55 / 100, x, y + r * 10 / 100);
        dc.fillCircle(x, y + r * 48 / 100, r / 8 > 2 ? r / 8 : 2);
    } else {
        dc.drawLine(x - r * 46 / 100, y + r * 4 / 100, x - r * 12 / 100, y + r * 38 / 100);
        dc.drawLine(x - r * 12 / 100, y + r * 38 / 100, x + r * 50 / 100, y - r * 35 / 100);
    }
    dc.setPenWidth(1);
    dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
    Skjerm.linje(dc, (h * 0.55).toNumber(), Graphics.FONT_SMALL,
        Modell.kvitteringTekst(Modell.sistKode, Modell.kvitteringStatus));
    dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
    var neste = Modell.maal();
    var tekst = Modell.modusFerdigTekst(Modell.modus);
    if (neste != null && (neste[Modell.ID] as Lang.String).equals(Modell.sistId)) {
        // En post med problem gjenstår ved utsetting: da er den fortsatt nærmest.
        tekst = "Klubben ser det";
    } else if (neste != null) {
        var d = Modell.avstand(neste);
        tekst = "Neste: " + (neste[Modell.KODE] as Lang.String);
        if (d != null) {
            tekst = tekst + ", " + Skjerm.meter(d);
        }
    }
    // Nedenfor «angre» når det står vannrett.
    Skjerm.linje(dc, (h * (0.67 + Skjerm.ORDPLASS / 46.0)).toNumber(), Graphics.FONT_XTINY, tekst);
    Skjerm.knapp(dc, Skjerm.BACK, "angre", dempet, false);
    Skjerm.opptak(dc);
}

// BACK mens kvitteringen står: angrer avkryssingen. Svarer om trykket er tatt.
(:arrangor)
function angreKvittering() as Lang.Boolean {
    if (!Modell.harKvittering()) {
        return false;
    }
    angreSistePost();
    return true;
}

// Angrer siste avkryssing, fra kvitteringen eller menyen.
(:arrangor)
function angreSistePost() as Void {
    var synk = (Application.getApp() as KlokkeApp).getSynk();
    var kode = Modell.sistKode;
    if (Modell.angreSiste(synk.sendt)) {
        Modell.visBeskjed("Angret: " + kode);
        Modell.dirrBekreft();
        synk.kjorNaa();
    }
    Modell.slippKvittering();
    WatchUi.requestUpdate();
}
