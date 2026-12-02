import type { LegalSet } from "./legal";

// ENTWURF (Deutsch). Vor dem Start von einer österreichischen Anwältin / einem Anwalt prüfen lassen.
export const de: LegalSet = {
  imprint: {
    title: "Impressum",
    intro: "Informationen gemäß § 5 E-Commerce-Gesetz (ECG) und § 25 Mediengesetz (MedienG).",
    sections: [
      { h: "Unternehmen", p: ["{name}", "{address}", "E-Mail: {email}"] },
      { h: "Firmenbuch und Steuer", p: ["Firmenbuch: {register}", "UID-Nummer: {vatId}"] },
      { h: "Unternehmensgegenstand", p: ["Begleitung und Dokumentenvorbereitung für ein Studium in Österreich und für Erasmus+-Mobilität. Wir erbringen keine Rechtsberatung und vertreten Kundinnen und Kunden nicht vor Behörden."] },
      { h: "Gewerberecht", p: ["[Gewerbeberechtigung und zuständige Gewerbebehörde, z. B. Magistratisches Bezirksamt, ergänzen]", "Mitglied der Wirtschaftskammer Österreich (WKO). Anwendbare Vorschriften: Gewerbeordnung (GewO), abrufbar unter ris.bka.gv.at."] },
      { h: "Medieninhaber und Blattlinie", p: ["Medieninhaber: {name}. Diese Website informiert über das Studium in Österreich und über unsere Leistungen."] },
      { h: "Streitbeilegung", p: ["Wir sind nicht verpflichtet und nicht bereit, an einem Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen."] },
    ],
  },
  privacy: {
    title: "Datenschutzerklärung",
    intro: "Hier erklären wir, welche personenbezogenen Daten wir verarbeiten, wozu, und welche Rechte du nach der DSGVO hast.",
    sections: [
      { h: "Verantwortlicher", p: ["{name}, {address}, {email}"] },
      { h: "Welche Daten", p: [
        "Konto: Name, E-Mail, Sprache, Passwort-Hash.",
        "Profil: Staatsangehörigkeit, Geburtsdatum, Ausbildung, Sprachniveaus, Zielstudium und ähnliche Angaben für deine Checkliste.",
        "Hochgeladene Dokumente, auch Reisepässe und Zeugnisse. Reisepässe und Ausweise prüfen nur Menschen; sie werden nie an einen KI-Dienst gesendet.",
        "Nachrichten im Chat und Anfragen an uns.",
        "Zahlungen: Paket, Beträge, Rechnungsdaten. Kartendaten verarbeitet Stripe; wir sehen nie deine vollständige Kartennummer.",
        "Terminbuchungen: Name, E-Mail, Wunschtermin und deine Notizen.",
        "Technische Protokolle (IP-Adresse, Zeit, Aktion) für die Sicherheit.",
      ] },
      { h: "Zwecke und Rechtsgrundlagen", p: [
        "Erbringung der gebuchten Leistung (Art. 6 Abs. 1 lit. b DSGVO).",
        "Aufbewahrung von Rechnungen für sieben Jahre (Art. 6 Abs. 1 lit. c DSGVO, § 132 BAO).",
        "Sicherheit, Missbrauchsschutz und Protokollierung von Dokumentzugriffen durch Mitarbeitende (Art. 6 Abs. 1 lit. f DSGVO).",
        "Analyse und optionale E-Mails nur mit deiner Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie jederzeit widerrufen.",
      ] },
      { h: "Auftragsverarbeiter", p: [
        "Hosting und Datenbank: [Anbieter], Rechenzentren in der EU.",
        "Dateispeicher: [S3-kompatibler Anbieter], EU-Region. Dateien sind verschlüsselt und nur über Links abrufbar, die nach 5 Minuten ablaufen.",
        "Anthropic (KI): beantwortet Routinefragen im Chat, prüft Dokumente außer Ausweisen vor und schlägt Studien vor. Reisepässe und Ausweise sind ausgenommen. Verarbeitung ggf. in den USA; Übermittlung auf Grundlage [EU-US Data Privacy Framework / Standardvertragsklauseln, zu bestätigen].",
        "Stripe (Zahlungen): Stripe Payments Europe Ltd., Irland.",
        "E-Mail-Versand: [Anbieter].",
        "Telegram (optional): nur wenn du Telegram für Benachrichtigungen verbindest. Telegram verarbeitet Daten außerhalb der EU.",
      ] },
      { h: "Speicherdauer", p: [
        "Wir speichern Konto und Dokumente, solange du den Dienst nutzt. Löschst du dein Konto, löschen wir es nach einer Frist von {graceDays} Tagen; Rechnungen müssen wir sieben Jahre aufbewahren.",
        "Zugriffsprotokolle bewahren wir [Zeitraum] auf, um nachweisen zu können, wer welches Dokument geöffnet hat.",
      ] },
      { id: "cookies", h: "Cookies", p: [
        "Notwendig: das Sitzungs-Cookie, das dich angemeldet hält, und das Cookie mit deiner Cookie-Auswahl.",
        "Funktional: eine anonyme Kennung (anon_id), mit der wir dein Quiz-Ergebnis bis zur Registrierung aufbewahren.",
        "Analyse, nur mit Einwilligung: Seitenaufrufe, gezählt mit dieser anonymen Kennung. Keine Werbe-Cookies Dritter.",
        "Du kannst deine Auswahl jederzeit über „Cookie-Einstellungen“ in der Fußzeile ändern.",
      ] },
      { h: "Deine Rechte", p: [
        "Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch. In deinem Konto kannst du deine Daten selbst herunterladen und dein Konto löschen.",
        "Du kannst dich bei der österreichischen Datenschutzbehörde beschweren (dsb.gv.at).",
      ] },
    ],
  },
  terms: {
    title: "Allgemeine Geschäftsbedingungen",
    intro: "Diese Bedingungen gelten für alle über diese Website gebuchten Leistungen von {name}.",
    sections: [
      { h: "1. Leistungen", p: [
        "Wir begleiten dich und helfen bei der Vorbereitung von Dokumenten für die Zulassung an österreichischen Hochschulen (Vollstudium) und für Erasmus+-Mobilität.",
        "Wir sind keine Rechtsanwälte. Wir erbringen keine Rechtsberatung und vertreten dich nicht vor Hochschulen oder Behörden. Alle Anträge reichst du selbst ein.",
      ] },
      { h: "2. Keine Erfolgsgarantie", p: ["Über Zulassung, Aufenthaltstitel und Erasmus-Plätze entscheiden Hochschulen und Behörden. Wir können kein Ergebnis garantieren."] },
      { h: "3. Pakete und Zahlung", p: [
        "Preise und Leistungsumfang ergeben sich aus der Preisseite zum Zeitpunkt der Buchung.",
        "Der Preis wird in zwei Teilen bezahlt: der erste Teil zu Beginn, der zweite in der im Paket genannten Phase. Kosten Dritter (Gebühren, Übersetzungen, Apostillen, Zertifikate) sind nicht enthalten.",
      ] },
      { h: "4. Mitwirkung", p: ["Deine Angaben und Dokumente müssen vollständig und wahr sein. Für Verzögerungen durch fehlende oder fehlerhafte Unterlagen haften wir nicht."] },
      { h: "5. Rücktrittsrecht", p: ["Als Verbraucherin oder Verbraucher kannst du binnen 14 Tagen ab Buchung ohne Angabe von Gründen zurücktreten. Wünschst du einen Beginn innerhalb dieser Frist, zahlst du den Anteil der bereits erbrachten Leistung."] },
      { h: "6. Haftung", p: ["Wir haften für Vorsatz und grobe Fahrlässigkeit. Bei leichter Fahrlässigkeit haften wir nur für Personenschäden. Zwingende Verbraucherschutzbestimmungen bleiben unberührt."] },
      { h: "7. Datenschutz", p: ["Siehe Datenschutzerklärung."] },
      { h: "8. Recht und Gerichtsstand", p: ["Es gilt österreichisches Recht unter Ausschluss der Verweisungsnormen. Verbraucherinnen und Verbraucher behalten den Schutz der zwingenden Bestimmungen ihres Wohnsitzstaates."] },
    ],
  },
};
