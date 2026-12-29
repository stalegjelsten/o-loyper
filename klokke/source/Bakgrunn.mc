using Toybox.Application;
using Toybox.Background;
using Toybox.Communications;
using Toybox.Lang;
using Toybox.PersistedContent;
using Toybox.System;

// Sender sporet og resultatet fra et klokkeløp mens appen er lukket.
//
// Den som løper uten telefon, avslutter gjerne appen i mål og er ved telefonen
// først senere. Da skal ikke sporet og tidene måtte vente på at appen åpnes
// igjen. Når appen lukkes med noe som venter, ber den om en tur i bakgrunnen
// hvert femte minutt (`planleggBakgrunn` i KlokkeApp.mc). Turen sender
// resultatet først, så bitene av sporet ett og ett, til det er tomt — eller
// til tiden en tur har, er brukt opp — og melder seg av når ingenting venter.
//
// Bakgrunnen har lite minne og ingen av de andre modulene, så den leser
// Storage selv, med de samme nøklene som Lop.mc («lop») og Lopsspor.mc («lsf»,
// «lsn», «ls0» …). Mens appen er åpen, er bakgrunnen meldt av, så de to aldri
// sender og sletter de samme bitene samtidig.
//
// Å skrive til Storage fra bakgrunnen krever Connect IQ 3.2; fēnix 5 kaster.
// Da melder bakgrunnen seg av, og det som venter, sendes neste gang appen er
// åpen ved telefonen, som før.
(:background :loper)
class Bakgrunn extends System.ServiceDelegate {

    // En tur i bakgrunnen får 30 sekunder. Etter dette startes ingen nye kall.
    const FRIST_MS = 20000;

    var startet as Lang.Number = 0;
    var lop as Lang.Dictionary or Null = null;
    var bit as Lang.Number = 0;

    function initialize() {
        ServiceDelegate.initialize();
    }

    function onTemporalEvent() as Void {
        startet = System.getTimer();
        neste();
    }

    // Det neste som venter: resultatet, så bitene.
    function neste() as Void {
        if (System.getTimer() - startet > FRIST_MS || !harTelefon() || serverUrl().length() == 0) {
            Background.exit(null);
            return;
        }
        var d = Application.Storage.getValue("lop");
        var navn = lopernavn();
        if (d instanceof Lang.Dictionary && d["u"] instanceof Lang.Boolean && (d["u"] as Lang.Boolean)
                && d["k"] instanceof Lang.String
                && d["st"] instanceof Lang.Number && (d["st"] as Lang.Number) > 0) {
            lop = d;
            var kropp = {
                "n" => d["fo"],
                "l" => d["l"],
                "k" => d["kl"] instanceof Lang.String ? d["kl"] : "",
                "st" => d["st"],
                "t" => d["ti"],
                "m" => d["m"],
                "h" => d["h"],
                "f" => d["f"]
            } as Lang.Dictionary<Lang.Object, Lang.Object>;
            // Når løperen gikk ut på hvert drag (LopDrag.mc).
            var av = d["av"];
            if (av instanceof Lang.Array) {
                kropp.put("a", av);
            }
            if (navn.length() > 0) {
                kropp.put("navn", navn);
            } else if (d["nv"] instanceof Lang.String && (d["nv"] as Lang.String).length() > 0) {
                kropp.put("navn", d["nv"] as Lang.String);
            }
            var kb = innstilling("klubb");
            if (kb.length() > 0) {
                kropp.put("klubb", kb);
            }
            var eid = innstilling("eventorId");
            if (eid.length() > 0) {
                kropp.put("eid", eid);
            }
            Communications.makeWebRequest(serverUrl() + "/api/klokke/lop", kropp, valg(d["k"] as Lang.String), method(:onLop));
            return;
        }
        var b = eldste();
        if (b != null) {
            var sporKropp = {
                "n" => b[1],
                "t" => b[2],
                "a" => b[3],
                "o" => b[4],
                "d" => b[5]
            } as Lang.Dictionary<Lang.Object, Lang.Object>;
            // Pulsen, når løperen har sagt ja til det (Lopsspor.sendPuls).
            var pulsJa = Application.Storage.getValue("lspuls");
            if (pulsJa instanceof Lang.Boolean && pulsJa
                    && b.size() > 6 && b[6] instanceof Lang.String && (b[6] as Lang.String).length() > 0) {
                sporKropp.put("h", b[6] as Lang.String);
            }
            if (navn.length() > 0) {
                sporKropp.put("navn", navn);
            }
            Communications.makeWebRequest(serverUrl() + "/api/klokke/lop/spor", sporKropp, valg(b[0] as Lang.String), method(:onBit));
            return;
        }
        // Ingenting venter lenger.
        stopp();
    }

    // Den eldste biten av sporet som venter, som i Lopsspor.eldste.
    function eldste() as Lang.Array or Null {
        var f = Application.Storage.getValue("lsf");
        var n = Application.Storage.getValue("lsn");
        bit = (f instanceof Lang.Number) ? f : 0;
        var til = (n instanceof Lang.Number) ? n : 0;
        while (bit < til) {
            var b = Application.Storage.getValue("ls" + bit.toString());
            if (b instanceof Lang.Array && b.size() >= 6) {
                return b as Lang.Array;
            }
            bit++;
        }
        return null;
    }

    // Valgene til kallet: JSON, med nøkkelen til løpet.
    function valg(nokkel as Lang.String) as {
        :method as Communications.HttpRequestMethod,
        :headers as Lang.Dictionary,
        :responseType as Communications.HttpResponseContentType
    } {
        return {
            :method => Communications.HTTP_REQUEST_METHOD_POST,
            :headers => {
                "Authorization" => "Bearer " + nokkel,
                "Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON
            },
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        };
    }

    function onLop(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        // Sendt, eller løpet finnes ikke lenger / er fullt: resultatet venter ikke mer.
        if (svarkode != 200 && svarkode != 400 && svarkode != 401 && svarkode != 409) {
            Background.exit(null);
            return;
        }
        try {
            var d = lop as Lang.Dictionary<Application.Storage.KeyType, Application.Storage.ValueType>;
            d.put("u", false);
            Application.Storage.setValue("lop", d);
        } catch (e) {
            stopp();
            return;
        }
        neste();
    }

    function onBit(
        svarkode as Lang.Number,
        data as Lang.Dictionary or Lang.String or PersistedContent.Iterator or Null
    ) as Void {
        // Sendt, eller avvist for godt (ødelagt bit, løpet er slettet eller fullt).
        if (svarkode != 200 && svarkode != 400 && svarkode != 401 && svarkode != 409) {
            Background.exit(null);
            return;
        }
        try {
            Application.Storage.deleteValue("ls" + bit.toString());
            Application.Storage.setValue("lsf", bit + 1);
        } catch (e) {
            stopp();
            return;
        }
        neste();
    }

    // Meldt av: appen sender resten neste gang den er åpen.
    function stopp() as Void {
        Background.deleteTemporalEvent();
        Background.exit(null);
    }

    // Som Modell.hentLopernavn: innstillingen «navn», og et navn fra en
    // eldre versjon som ikke er flyttet ennå.
    function lopernavn() as Lang.String {
        var navn = innstilling("navn");
        if (navn.length() > 0) {
            return navn;
        }
        try {
            var val = Application.Storage.getValue("lopernavn");
            if (val instanceof Lang.String && val.length() > 0) {
                return val;
            }
        } catch (e) {
        }
        return "";
    }

    // Klubb og Eventor-ID fra innstillingene, som Modell.hentKlubb og
    // hentEventorId. Serveren ser selv etter at Eventor-ID-en er tall.
    function innstilling(navn as Lang.String) as Lang.String {
        try {
            var val = Application.Properties.getValue(navn);
            if (val instanceof Lang.String && val.length() > 0) {
                return val;
            }
        } catch (e) {
        }
        return "";
    }

    function harTelefon() as Lang.Boolean {
        var innst = System.getDeviceSettings();
        return innst has :phoneConnected ? innst.phoneConnected : true;
    }

    // Som Synk.serverUrl: adressen fra innstillingene, normalisert.
    function serverUrl() as Lang.String {
        return ServerUrl.hent();
    }
}
