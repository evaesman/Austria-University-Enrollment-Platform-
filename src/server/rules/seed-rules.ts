import type { Condition, Localized, Produces } from "./types";

/**
 * Seed rules from spec section 8.2. All PUBLISHED, lastCheckedAt 2026-12-01.
 * `verify: true` shows a "verify" badge in the office UI.
 * Texts are guidance, written plainly; they cite their source and never give legal advice.
 */
export type SeedRule = {
  key: string;
  track: "A" | "B";
  title: Localized;
  description: Localized;
  conditions: Condition;
  produces: Produces;
  sourceUrl: string;
  sourceName: string;
  verify?: boolean;
  reviewIntervalDays?: number;
};

const L = (en: string, ru: string, uk: string, de: string): Localized => ({ en, ru, uk, de });

// Reusable conditions
const trackA = { fact: "track", op: "eq", value: "A" } as const;
const bachelor = { fact: "targetDegree", op: "eq", value: "BACHELOR" } as const;
const master = { fact: "targetDegree", op: "eq", value: "MASTER" } as const;
const ru = { fact: "citizenship", op: "eq", value: "RU" } as const;
const ua = { fact: "citizenship", op: "eq", value: "UA" } as const;
const displaced = { fact: "protectionStatus", op: "eq", value: "UA_DISPLACED_BLUE_CARD" } as const;
const germanProgram = { fact: "programLanguage", op: "in", value: ["DE", "DE_EN"] } as const;
const englishProgram = { fact: "programLanguage", op: "in", value: ["EN", "DE_EN"] } as const;
const germanC1plus = { fact: "germanLevel", op: "in", value: ["C1", "C2"] } as const;
const germanA2plus = { fact: "germanLevel", op: "in", value: ["A2", "B1", "B2", "C1", "C2"] } as const;
const schoolLeaver = { fact: "educationLevel", op: "in", value: ["SCHOOL_11Y", "COLLEGE_SPO"] } as const;
/** Needs a student residence permit: Russian citizens, or Ukrainians without displaced-person status. */
export const needsPermit: Condition = {
  all: [trackA, { any: [ru, { all: [ua, { fact: "protectionStatus", op: "eq", value: "NONE" }] }] }],
};
const uniWienHome = { fact: "homeUniversityKey", op: "eq", value: "univie" } as const;
const trackB = { fact: "track", op: "eq", value: "B" } as const;

const SRC = {
  studyInAustria: "https://studyinaustria.at/en/plan-your-studies/",
  oeadPermit: "https://oead.at/en/to-austria/entry-and-residence",
  enicRu: "https://www.aais.at/en/admission-recommendations",
  univieDeadlines: "https://studieren.univie.ac.at/en/admission-procedure/deadlines/",
  univieFees: "https://studieren.univie.ac.at/en/tuition-fee/",
  bmeia: "https://www.bmeia.gv.at/en/austrian-embassy-moscow/",
  appointment: "https://appointment.bmeia.gv.at",
  bfa: "https://www.bfa.gv.at/news.aspx",
  oesterreichUa: "https://www.oesterreich.gv.at/en/themen/menschen_aus_der_ukraine.html",
  vwu: "https://www.vorstudienlehrgang.at/en/",
  migration: "https://www.migration.gv.at/en/types-of-immigration/temporary-immigration/students/",
  univieErasmus: "https://international.univie.ac.at/en/studying-abroad/erasmus-studies/",
  studienwahl: "https://www.studienwahl.at",
  meldezettel: "https://www.oesterreich.gv.at/en/themen/leben_in_oesterreich/wohnen/3/Seite.1490013.html",
};

export const SEED_RULES: SeedRule[] = [
  // ───────────── Track A, both countries ─────────────
  {
    key: "A.passport",
    track: "A",
    title: L("Upload your passport", "Загрузите паспорт", "Завантажте паспорт", "Reisepass hochladen"),
    description: L(
      "Upload the photo page of your **international passport**. It should be valid until at least the end of your first semester.",
      "Загрузите страницу с фото **заграничного паспорта**. Он должен быть действителен как минимум до конца первого семестра.",
      "Завантажте сторінку з фото **закордонного паспорта**. Він має бути дійсним щонайменше до кінця першого семестру.",
      "Laden Sie die Fotoseite Ihres **Reisepasses** hoch. Er sollte mindestens bis zum Ende des ersten Semesters gültig sein.",
    ),
    conditions: trackA,
    produces: { category: "DOCUMENT", requiredDocumentType: "PASSPORT", order: 10 },
    sourceUrl: SRC.studyInAustria,
    sourceName: "Study in Austria",
  },
  {
    key: "A.school.certificate",
    track: "A",
    title: L("Upload your school-leaving certificate", "Загрузите аттестат", "Завантажте атестат", "Reifezeugnis hochladen"),
    description: L(
      "Upload your school-leaving certificate with its transcript of grades, as **one PDF**.",
      "Загрузите аттестат вместе с приложением с оценками **одним PDF-файлом**.",
      "Завантажте атестат разом із додатком з оцінками **одним PDF-файлом**.",
      "Laden Sie Ihr Reifezeugnis samt Notenaufstellung als **ein PDF** hoch.",
    ),
    conditions: { all: [trackA, bachelor] },
    produces: { category: "DOCUMENT", requiredDocumentType: "SCHOOL_CERTIFICATE", order: 20 },
    sourceUrl: SRC.studyInAustria,
    sourceName: "Study in Austria",
  },
  {
    key: "A.school.apostille",
    track: "A",
    title: L("Get an apostille on your school certificate", "Поставьте апостиль на аттестат", "Поставте апостиль на атестат", "Apostille auf dem Reifezeugnis"),
    description: L(
      "Your school-leaving certificate needs an **apostille** from the issuing country before it can be translated. Upload the apostilled certificate.",
      "На аттестат нужно поставить **апостиль** в стране выдачи, до перевода. Загрузите аттестат с апостилем.",
      "На атестат потрібно поставити **апостиль** у країні видачі, до перекладу. Завантажте атестат з апостилем.",
      "Ihr Reifezeugnis braucht eine **Apostille** aus dem Ausstellungsland, bevor es übersetzt wird. Laden Sie das apostillierte Zeugnis hoch.",
    ),
    conditions: { all: [trackA, bachelor] },
    produces: { category: "DOCUMENT", requiredDocumentType: "APOSTILLE", order: 21, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: -30 } },
    sourceUrl: SRC.studyInAustria,
    sourceName: "Study in Austria: recognition of documents",
  },
  {
    key: "A.school.translation",
    track: "A",
    title: L("Certified translation of your school certificate", "Заверенный перевод аттестата", "Засвідчений переклад атестата", "Beglaubigte Übersetzung des Reifezeugnisses"),
    description: L(
      "Have the certificate **and the apostille** translated into German or English by a certified (court-sworn) translator. Which language is accepted depends on the university.",
      "Закажите перевод аттестата **и апостиля** на немецкий или английский у присяжного (судебного) переводчика. Какой язык принимается, зависит от вуза.",
      "Замовте переклад атестата **та апостиля** німецькою або англійською в присяжного (судового) перекладача. Яка мова приймається, залежить від вишу.",
      "Lassen Sie Zeugnis **und Apostille** von einer gerichtlich beeideten Übersetzerin ins Deutsche oder Englische übersetzen. Welche Sprache akzeptiert wird, hängt von der Universität ab.",
    ),
    conditions: { all: [trackA, bachelor] },
    produces: { category: "DOCUMENT", requiredDocumentType: "CERTIFIED_TRANSLATION", order: 22, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: -14 } },
    sourceUrl: SRC.studyInAustria,
    sourceName: "Study in Austria: recognition of documents",
  },
  {
    key: "A.school.supplementary_exams",
    track: "A",
    title: L("Expect 2 supplementary exams", "Ожидайте 2 дополнительных экзамена", "Очікуйте 2 додаткові іспити", "Mit 2 Ergänzungsprüfungen rechnen"),
    description: L(
      "With an 11-year school certificate, Austrian universities usually require **2 supplementary exams** (Ergänzungsprüfungen) for a bachelor's, unless you have completed at least one year of university study. The university decides in your admission letter.",
      "С 11-летним аттестатом австрийские вузы для бакалавриата обычно назначают **2 дополнительных экзамена** (Ergänzungsprüfungen), если вы не отучились хотя бы год в университете. Решение вуз сообщает в письме о зачислении.",
      "З 11-річним атестатом австрійські виші для бакалаврату зазвичай призначають **2 додаткові іспити** (Ergänzungsprüfungen), якщо ви не провчилися щонайменше рік в університеті. Рішення виш повідомляє в листі про зарахування.",
      "Mit einem 11-jährigen Schulabschluss verlangen österreichische Universitäten für ein Bachelorstudium meist **2 Ergänzungsprüfungen**, außer Sie haben mindestens ein Jahr studiert. Die Universität entscheidet im Zulassungsbescheid.",
    ),
    conditions: { all: [trackA, bachelor, { fact: "educationLevel", op: "eq", value: "SCHOOL_11Y" }, { not: { fact: "yearsOfUniversityStudy", op: "gte", value: 1 } }] },
    produces: { category: "EXAM", order: 30 },
    sourceUrl: SRC.enicRu,
    sourceName: "ENIC NARIC Austria admission recommendation, Russian Federation (Oct 2025) and Ukraine",
  },
  {
    key: "A.german.certificate",
    track: "A",
    title: L("Upload your German certificate", "Загрузите сертификат по немецкому", "Завантажте сертифікат з німецької", "Deutschzertifikat hochladen"),
    description: L(
      "For a German-taught program you need **at least A2 German at application**. Upload your certificate (e.g. ÖSD, Goethe, telc).",
      "Для программы на немецком нужен **минимум уровень A2 на момент подачи**. Загрузите сертификат (например, ÖSD, Goethe, telc).",
      "Для програми німецькою потрібен **щонайменше рівень A2 на момент подачі**. Завантажте сертифікат (наприклад, ÖSD, Goethe, telc).",
      "Für ein deutschsprachiges Studium brauchen Sie **mindestens A2 bei der Bewerbung**. Laden Sie Ihr Zertifikat hoch (z. B. ÖSD, Goethe, telc).",
    ),
    conditions: { all: [trackA, germanProgram] },
    produces: { category: "DOCUMENT", requiredDocumentType: "LANGUAGE_CERT", order: 40, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: 0 } },
    sourceUrl: SRC.vwu,
    sourceName: "Vorstudienlehrgang der Wiener Universitäten",
    verify: true,
  },
  {
    key: "A.german.below_a2",
    track: "A",
    title: L("Reach German A2 before applying", "Достигните уровня A2 до подачи", "Досягніть рівня A2 до подачі", "Vor der Bewerbung Deutsch A2 erreichen"),
    description: L(
      "Your German level is below A2. For German-taught programs you need A2 at application. Plan a course and an exam early.",
      "Ваш уровень немецкого ниже A2. Для программ на немецком на момент подачи нужен A2. Запланируйте курс и экзамен заранее.",
      "Ваш рівень німецької нижчий за A2. Для програм німецькою на момент подачі потрібен A2. Заплануйте курс та іспит заздалегідь.",
      "Ihr Deutschniveau liegt unter A2. Für deutschsprachige Studien brauchen Sie A2 bei der Bewerbung. Planen Sie Kurs und Prüfung früh.",
    ),
    conditions: { all: [trackA, germanProgram, { not: germanA2plus }] },
    produces: { category: "EXAM", order: 41, warning: true, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: -30 } },
    sourceUrl: SRC.vwu,
    sourceName: "Vorstudienlehrgang der Wiener Universitäten",
    verify: true,
  },
  {
    key: "A.german.vwu",
    track: "A",
    title: L("Preparatory program (VWU) and EPD German exam", "Подготовительная программа (VWU) и экзамен EPD", "Підготовча програма (VWU) та іспит EPD", "Vorstudienlehrgang (VWU) und Ergänzungsprüfung Deutsch"),
    description: L(
      "Below C1 German, you are admitted on condition that you pass the **supplementary German exam (EPD)**. Most students prepare at the **Vorstudienlehrgang (VWU)**. The university tells you in your admission letter.",
      "При уровне немецкого ниже C1 вас зачисляют с условием сдать **дополнительный экзамен по немецкому (EPD)**. Обычно к нему готовятся на **подготовительных курсах VWU**. Вуз сообщит об этом в письме о зачислении.",
      "За рівня німецької нижче C1 вас зараховують з умовою скласти **додатковий іспит з німецької (EPD)**. Зазвичай до нього готуються на **підготовчих курсах VWU**. Виш повідомить про це в листі про зарахування.",
      "Unter C1 werden Sie mit der Auflage zugelassen, die **Ergänzungsprüfung Deutsch (EPD)** abzulegen. Die meisten bereiten sich im **Vorstudienlehrgang (VWU)** vor. Die Universität teilt dies im Zulassungsbescheid mit.",
    ),
    conditions: { all: [trackA, germanProgram, { not: germanC1plus }] },
    produces: { category: "EXAM", order: 42 },
    sourceUrl: SRC.vwu,
    sourceName: "Vorstudienlehrgang der Wiener Universitäten",
    verify: true,
  },
  {
    key: "A.english.certificate",
    track: "A",
    title: L("Upload your English certificate (B2/C1)", "Загрузите сертификат по английскому (B2/C1)", "Завантажте сертифікат з англійської (B2/C1)", "Englischzertifikat hochladen (B2/C1)"),
    description: L(
      "English-taught programs require **B2 or C1** depending on the program (e.g. IELTS, TOEFL, Cambridge). Check the level on the program page.",
      "Для программ на английском нужен уровень **B2 или C1** в зависимости от программы (например, IELTS, TOEFL, Cambridge). Уточните уровень на странице программы.",
      "Для програм англійською потрібен рівень **B2 або C1** залежно від програми (наприклад, IELTS, TOEFL, Cambridge). Уточніть рівень на сторінці програми.",
      "Englischsprachige Studien verlangen je nach Programm **B2 oder C1** (z. B. IELTS, TOEFL, Cambridge). Prüfen Sie das Niveau auf der Programmseite.",
    ),
    conditions: { all: [trackA, englishProgram] },
    produces: { category: "DOCUMENT", requiredDocumentType: "LANGUAGE_CERT", order: 43, title: null, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: 0 } },
    sourceUrl: SRC.studyInAustria,
    sourceName: "Study in Austria",
  },
  {
    key: "A.master.diploma",
    track: "A",
    title: L("Upload your bachelor's diploma", "Загрузите диплом бакалавра", "Завантажте диплом бакалавра", "Bachelordiplom hochladen"),
    description: L(
      "Upload your full diploma. It needs an **apostille** and a **certified translation** (German or English).",
      "Загрузите полный диплом. На нём нужен **апостиль** и **заверенный перевод** (на немецкий или английский).",
      "Завантажте повний диплом. На ньому потрібен **апостиль** і **засвідчений переклад** (німецькою або англійською).",
      "Laden Sie Ihr vollständiges Diplom hoch. Es braucht eine **Apostille** und eine **beglaubigte Übersetzung** (Deutsch oder Englisch).",
    ),
    conditions: { all: [trackA, master] },
    produces: { category: "DOCUMENT", requiredDocumentType: "DIPLOMA", order: 20, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: -14 } },
    sourceUrl: SRC.studyInAustria,
    sourceName: "Study in Austria",
  },
  {
    key: "A.master.supplement",
    track: "A",
    title: L("Upload your diploma supplement / transcript", "Загрузите приложение к диплому", "Завантажте додаток до диплома", "Diploma Supplement / Transcript hochladen"),
    description: L(
      "Upload the diploma supplement or transcript listing all courses and credits, with apostille and certified translation.",
      "Загрузите приложение к диплому со списком дисциплин и часов, с апостилем и заверенным переводом.",
      "Завантажте додаток до диплома зі списком дисциплін і кредитів, з апостилем і засвідченим перекладом.",
      "Laden Sie das Diploma Supplement oder Transcript mit allen Fächern und Credits hoch, mit Apostille und beglaubigter Übersetzung.",
    ),
    conditions: { all: [trackA, master] },
    produces: { category: "DOCUMENT", requiredDocumentType: "DIPLOMA_SUPPLEMENT", order: 21, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: -14 } },
    sourceUrl: SRC.studyInAustria,
    sourceName: "Study in Austria",
  },
  {
    key: "A.master.equivalence",
    track: "A",
    title: L("Equivalence check of your bachelor's", "Проверка эквивалентности диплома", "Перевірка еквівалентності диплома", "Gleichwertigkeitsprüfung des Bachelors"),
    description: L(
      "The university checks whether your bachelor's is equivalent. It may admit you with **extra requirements of up to 30 ECTS**.",
      "Вуз проверяет эквивалентность вашего бакалавриата и может зачислить с **дополнительными требованиями до 30 ECTS**.",
      "Виш перевіряє еквівалентність вашого бакалаврату і може зарахувати з **додатковими вимогами до 30 ECTS**.",
      "Die Universität prüft die Gleichwertigkeit Ihres Bachelors und kann Sie mit **Auflagen bis zu 30 ECTS** zulassen.",
    ),
    conditions: { all: [trackA, master] },
    produces: { category: "OTHER", order: 25 },
    sourceUrl: SRC.studyInAustria,
    sourceName: "Study in Austria",
  },
  {
    key: "A.name_change",
    track: "A",
    title: L("Name-change certificate", "Документ о смене фамилии", "Документ про зміну прізвища", "Nachweis der Namensänderung"),
    description: L(
      "Your name is spelled differently on your documents. Upload a **name-change certificate** (e.g. marriage certificate) with apostille and translation.",
      "Ваше имя в документах написано по-разному. Загрузите **документ о смене фамилии** (например, свидетельство о браке) с апостилем и переводом.",
      "Ваше ім'я в документах написано по-різному. Завантажте **документ про зміну прізвища** (наприклад, свідоцтво про шлюб) з апостилем і перекладом.",
      "Ihr Name ist auf Ihren Dokumenten unterschiedlich geschrieben. Laden Sie einen **Nachweis der Namensänderung** (z. B. Heiratsurkunde) mit Apostille und Übersetzung hoch.",
    ),
    conditions: { all: [trackA, { fact: "nameMismatch", op: "eq", value: true }] },
    produces: { category: "DOCUMENT", requiredDocumentType: "NAME_CHANGE", order: 15 },
    sourceUrl: SRC.studyInAustria,
    sourceName: "Study in Austria",
  },
  {
    key: "A.application.univie",
    track: "A",
    title: L("Submit your application at Uni Wien (u:space)", "Подайте заявку в Uni Wien (u:space)", "Подайте заявку до Uni Wien (u:space)", "Bewerbung an der Uni Wien (u:space) einreichen"),
    description: L(
      "Non-EU applicants apply online in **u:space** within the application window: winter 2026/27: 22 Jun – 3 Aug 2026; summer 2027: 16 Nov 2026 – 7 Jan 2027. You submit it yourself; we check it with you first.",
      "Заявители не из ЕС подают заявку онлайн в **u:space** в период подачи: зимний семестр 2026/27: 22 июня – 3 августа 2026; летний 2027: 16 ноября 2026 – 7 января 2027. Подаёте вы сами; мы проверяем заявку вместе с вами.",
      "Заявники не з ЄС подають заявку онлайн в **u:space** у період подачі: зимовий семестр 2026/27: 22 червня – 3 серпня 2026; літній 2027: 16 листопада 2026 – 7 січня 2027. Подаєте ви самі; ми перевіряємо заявку разом із вами.",
      "Nicht-EU-Bewerber:innen bewerben sich online in **u:space** innerhalb der Frist: WS 2026/27: 22. Juni – 3. Aug. 2026; SS 2027: 16. Nov. 2026 – 7. Jan. 2027. Sie reichen selbst ein; wir prüfen vorher gemeinsam.",
    ),
    conditions: { all: [trackA, { fact: "universityKey", op: "eq", value: "univie" }] },
    produces: { category: "FORM", order: 50, deadline: true, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: 0 } },
    sourceUrl: SRC.univieDeadlines,
    sourceName: "Universität Wien: deadlines",
  },
  {
    key: "A.application.other",
    track: "A",
    title: L("Submit your university application", "Подайте заявку в университет", "Подайте заявку до університету", "Bewerbung an der Universität einreichen"),
    description: L(
      "Apply through the university's online portal within its application window for non-EU applicants. The dates are shown with a verify badge until checked.",
      "Подайте заявку через онлайн-портал университета в период подачи для заявителей не из ЕС. Даты отмечены значком «проверить», пока их не подтвердили.",
      "Подайте заявку через онлайн-портал університету в період подачі для заявників не з ЄС. Дати позначені значком «перевірити», доки їх не підтвердили.",
      "Bewerben Sie sich über das Online-Portal der Universität innerhalb der Frist für Nicht-EU-Bewerber:innen. Die Daten tragen ein Prüf-Abzeichen, bis sie bestätigt sind.",
    ),
    conditions: { all: [trackA, { fact: "universityKey", op: "exists" }, { fact: "universityKey", op: "neq", value: "univie" }] },
    produces: { category: "FORM", order: 50, deadline: true, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: 0 } },
    sourceUrl: SRC.studyInAustria,
    sourceName: "Study in Austria",
    verify: true,
  },
  {
    key: "A.tuition",
    track: "A",
    title: L("Pay tuition and the ÖH fee", "Оплатите обучение и взнос ÖH", "Сплатіть навчання та внесок ÖH", "Studienbeitrag und ÖH-Beitrag zahlen"),
    description: L(
      "Non-EU students pay **€{{tuition}} per semester** plus the ÖH (student union) fee of about €{{oehFee}}. Pay after admission, by the university's deadline.",
      "Студенты не из ЕС платят **€{{tuition}} за семестр** плюс взнос ÖH (студенческий союз) около €{{oehFee}}. Оплата после зачисления, в срок вуза.",
      "Студенти не з ЄС сплачують **€{{tuition}} за семестр** плюс внесок ÖH (студентська спілка) близько €{{oehFee}}. Оплата після зарахування, у строк вишу.",
      "Nicht-EU-Studierende zahlen **€{{tuition}} pro Semester** plus ÖH-Beitrag von etwa €{{oehFee}}. Zahlung nach der Zulassung, bis zur Frist der Universität.",
    ),
    conditions: { all: [trackA, { not: { all: [ua, { fact: "uaTuitionWaiverActive", op: "eq", value: true }] } }] },
    produces: { category: "PAYMENT", order: 70, due: { relativeTo: "SEMESTER_START", offsetDays: 0 } },
    sourceUrl: SRC.univieFees,
    sourceName: "Universität Wien: tuition fee",
  },
  {
    key: "A.ua.tuition_waiver",
    track: "A",
    title: L("Tuition fee waiver for Ukrainian citizens", "Освобождение от платы за обучение для граждан Украины", "Звільнення від плати за навчання для громадян України", "Studienbeitragsbefreiung für ukrainische Staatsbürger:innen"),
    description: L(
      "Ukrainian citizens are currently **exempt from tuition fees**; you only pay the ÖH fee (about €{{oehFee}}). This is checked every semester.",
      "Граждане Украины сейчас **освобождены от платы за обучение**; платите только взнос ÖH (около €{{oehFee}}). Это перепроверяется каждый семестр.",
      "Громадяни України зараз **звільнені від плати за навчання**; сплачуєте лише внесок ÖH (близько €{{oehFee}}). Це перевіряється щосеместру.",
      "Ukrainische Staatsbürger:innen sind derzeit **vom Studienbeitrag befreit**; Sie zahlen nur den ÖH-Beitrag (etwa €{{oehFee}}). Wird jedes Semester geprüft.",
    ),
    conditions: { all: [trackA, ua, { fact: "uaTuitionWaiverActive", op: "eq", value: true }] },
    produces: { category: "OTHER", order: 70 },
    sourceUrl: SRC.univieFees,
    sourceName: "University pages (tuition fee)",
    verify: true,
  },
  {
    key: "A.arrival.registration",
    track: "A",
    title: L("Register your address after arrival", "Зарегистрируйтесь по адресу после приезда", "Зареєструйтеся за адресою після приїзду", "Wohnsitz nach der Ankunft anmelden"),
    description: L(
      "Register your address (**Meldezettel**) at the registration office within 3 days of moving in.",
      "Зарегистрируйте адрес (**Meldezettel**) в бюро регистрации в течение 3 дней после заселения.",
      "Зареєструйте адресу (**Meldezettel**) у бюро реєстрації протягом 3 днів після заселення.",
      "Melden Sie Ihren Wohnsitz (**Meldezettel**) innerhalb von 3 Tagen nach dem Einzug an.",
    ),
    conditions: { all: [trackA, { not: displaced }] },
    produces: { category: "ARRIVAL", order: 90 },
    sourceUrl: SRC.meldezettel,
    sourceName: "oesterreich.gv.at",
  },

  // ───────────── Track A, residence permit route ─────────────
  {
    key: "A.permit.funds",
    track: "A",
    title: L("Proof of funds for 12 months", "Подтверждение средств на 12 месяцев", "Підтвердження коштів на 12 місяців", "Nachweis finanzieller Mittel für 12 Monate"),
    description: L(
      "For the residence permit you show enough money for 12 months. Use the **proof-of-funds calculator** in Application & permit. Values are published by OeAD.",
      "Для ВНЖ нужно подтвердить достаточно средств на 12 месяцев. Воспользуйтесь **калькулятором средств** в разделе «Заявление и ВНЖ». Суммы публикует OeAD.",
      "Для дозволу на проживання потрібно підтвердити достатньо коштів на 12 місяців. Скористайтеся **калькулятором коштів** у розділі «Заява та дозвіл». Суми публікує OeAD.",
      "Für den Aufenthaltstitel weisen Sie ausreichende Mittel für 12 Monate nach. Nutzen Sie den **Rechner** unter „Bewerbung & Aufenthaltstitel“. Werte veröffentlicht der OeAD.",
    ),
    conditions: needsPermit,
    produces: { category: "DOCUMENT", requiredDocumentType: "PROOF_OF_FUNDS", order: 60, due: { relativeTo: "SEMESTER_START", offsetDays: -120 } },
    sourceUrl: SRC.oeadPermit,
    sourceName: "OeAD: entry and residence",
  },
  {
    key: "A.permit.insurance",
    track: "A",
    title: L("Health insurance", "Медицинская страховка", "Медичне страхування", "Krankenversicherung"),
    description: L(
      "You need health insurance valid in Austria for the permit (e.g. ÖGK student self-insurance, about €{{insurance}}/month).",
      "Для ВНЖ нужна медицинская страховка, действующая в Австрии (например, студенческое самострахование ÖGK, около €{{insurance}}/мес.).",
      "Для дозволу потрібне медичне страхування, чинне в Австрії (наприклад, студентське самострахування ÖGK, близько €{{insurance}}/міс.).",
      "Für den Aufenthaltstitel brauchen Sie eine in Österreich gültige Krankenversicherung (z. B. ÖGK-Selbstversicherung für Studierende, etwa €{{insurance}}/Monat).",
    ),
    conditions: needsPermit,
    produces: { category: "DOCUMENT", requiredDocumentType: "INSURANCE", order: 61, due: { relativeTo: "SEMESTER_START", offsetDays: -120 } },
    sourceUrl: SRC.oeadPermit,
    sourceName: "OeAD: entry and residence",
  },
  {
    key: "A.permit.accommodation",
    track: "A",
    title: L("Proof of accommodation", "Подтверждение жилья", "Підтвердження житла", "Unterkunftsnachweis"),
    description: L(
      "Upload a rental contract or a dormitory confirmation for the permit application.",
      "Загрузите договор аренды или подтверждение общежития для подачи на ВНЖ.",
      "Завантажте договір оренди або підтвердження гуртожитку для подачі на дозвіл.",
      "Laden Sie einen Mietvertrag oder eine Heimplatzbestätigung für den Antrag hoch.",
    ),
    conditions: needsPermit,
    produces: { category: "DOCUMENT", requiredDocumentType: "ACCOMMODATION", order: 62, due: { relativeTo: "SEMESTER_START", offsetDays: -120 } },
    sourceUrl: SRC.oeadPermit,
    sourceName: "OeAD: entry and residence",
  },

  // ───────────── Track A, Russia ─────────────
  {
    key: "A.ru.permit",
    track: "A",
    title: L("Apply for the residence permit at the Embassy in Moscow", "Подайте на ВНЖ в посольстве в Москве", "Подайте на дозвіл у посольстві в Москві", "Aufenthaltsbewilligung an der Botschaft Moskau beantragen"),
    description: L(
      "Apply for the **Residence permit – Student** in person at the **Austrian Embassy in Moscow**. Book an appointment at appointment.bmeia.gv.at and apply **3–4 months before the semester** starts.",
      "Подайте на **вид на жительство «Студент»** лично в **посольстве Австрии в Москве**. Запишитесь на appointment.bmeia.gv.at и подавайте **за 3–4 месяца до начала семестра**.",
      "Подайте на **дозвіл на проживання «Студент»** особисто в **посольстві Австрії в Москві**. Запишіться на appointment.bmeia.gv.at і подавайте **за 3–4 місяці до початку семестру**.",
      "Beantragen Sie die **Aufenthaltsbewilligung – Studierender** persönlich an der **Österreichischen Botschaft Moskau**. Termin über appointment.bmeia.gv.at, **3–4 Monate vor Semesterbeginn**.",
    ),
    conditions: { all: [trackA, ru] },
    produces: { category: "APPOINTMENT", order: 65, deadline: true, due: { relativeTo: "SEMESTER_START", offsetDays: -105 } },
    sourceUrl: SRC.bmeia,
    sourceName: "BMEIA: Austrian Embassy Moscow",
  },
  {
    key: "A.ru.visa_d",
    track: "A",
    title: L("Visa D to enter and collect your card", "Виза D для въезда и получения карты", "Віза D для в'їзду та отримання картки", "Visum D zur Einreise und Abholung der Karte"),
    description: L(
      "Once the permit is approved, you get a **visa D (valid 4 months)** to enter Austria and collect your residence card.",
      "После одобрения ВНЖ вы получаете **визу D (на 4 месяца)**, чтобы въехать в Австрию и получить карту.",
      "Після схвалення дозволу ви отримуєте **візу D (на 4 місяці)**, щоб в'їхати в Австрію та отримати картку.",
      "Nach der Bewilligung erhalten Sie ein **Visum D (4 Monate gültig)**, um einzureisen und Ihre Karte abzuholen.",
    ),
    conditions: { all: [trackA, ru] },
    produces: { category: "ARRIVAL", order: 80, due: { relativeTo: "SEMESTER_START", offsetDays: -7 } },
    sourceUrl: SRC.bmeia,
    sourceName: "BMEIA: Austrian Embassy Moscow",
  },
  {
    key: "A.ru.criminal_record",
    track: "A",
    title: L("Criminal record certificate with apostille", "Справка о несудимости с апостилем", "Довідка про несудимість з апостилем", "Strafregisterauszug mit Apostille"),
    description: L(
      "Get a criminal record certificate, add an apostille and a certified translation. It must be recent when you apply for the permit.",
      "Получите справку о несудимости, поставьте апостиль и сделайте заверенный перевод. На момент подачи на ВНЖ она должна быть свежей.",
      "Отримайте довідку про несудимість, поставте апостиль і зробіть засвідчений переклад. На момент подачі на дозвіл вона має бути свіжою.",
      "Besorgen Sie einen Strafregisterauszug mit Apostille und beglaubigter Übersetzung. Er muss bei Antragstellung aktuell sein.",
    ),
    conditions: { all: [trackA, ru] },
    produces: { category: "DOCUMENT", requiredDocumentType: "CRIMINAL_RECORD", order: 63, due: { relativeTo: "SEMESTER_START", offsetDays: -120 } },
    sourceUrl: SRC.migration,
    sourceName: "migration.gv.at",
  },
  {
    key: "A.ru.bank_warning",
    track: "A",
    title: L("Plan your proof of funds early", "Подготовьте подтверждение средств заранее", "Підготуйте підтвердження коштів заздалегідь", "Finanznachweis früh planen"),
    description: L(
      "Bank transfers from Russia can take a long time. Plan your proof of funds early. See the official information; we don't give banking advice.",
      "Банковские переводы из России могут идти долго. Подготовьте подтверждение средств заранее. Смотрите официальную информацию; банковских консультаций мы не даём.",
      "Банківські перекази з Росії можуть іти довго. Підготуйте підтвердження коштів заздалегідь. Дивіться офіційну інформацію; банківських консультацій ми не надаємо.",
      "Überweisungen aus Russland können lange dauern. Planen Sie Ihren Finanznachweis früh. Siehe offizielle Informationen; wir beraten nicht zu Bankfragen.",
    ),
    conditions: { all: [trackA, ru] },
    produces: { category: "OTHER", order: 59, warning: true },
    sourceUrl: SRC.oeadPermit,
    sourceName: "OeAD: entry and residence",
  },

  // ───────────── Track A, Ukraine ─────────────
  {
    key: "A.ua.displaced.no_permit",
    track: "A",
    title: L("No student residence permit needed", "ВНЖ студента не нужен", "Дозвіл студента не потрібен", "Keine Aufenthaltsbewilligung als Studierende:r nötig"),
    description: L(
      "With the displaced-person ID (blue card) you **don't need a student residence permit** while that right of residence applies: valid until 4 Mar 2027, automatically extended to 4 Mar 2028.",
      "С удостоверением перемещённого лица (синяя карта) **ВНЖ студента не нужен**, пока действует это право на пребывание: до 4 марта 2027, автоматически продлено до 4 марта 2028.",
      "З посвідченням переміщеної особи (синя картка) **дозвіл студента не потрібен**, доки діє це право на перебування: до 4 березня 2027, автоматично продовжено до 4 березня 2028.",
      "Mit dem Ausweis für Vertriebene (blaue Karte) **brauchen Sie keine Aufenthaltsbewilligung**, solange dieses Aufenthaltsrecht gilt: bis 4. März 2027, automatisch verlängert bis 4. März 2028.",
    ),
    conditions: { all: [trackA, ua, displaced] },
    produces: { category: "OTHER", order: 60 },
    sourceUrl: SRC.bfa,
    sourceName: "BFA",
  },
  {
    key: "A.ua.displaced.id",
    track: "A",
    title: L("Upload your displaced-person ID card", "Загрузите удостоверение перемещённого лица", "Завантажте посвідчення переміщеної особи", "Ausweis für Vertriebene hochladen"),
    description: L(
      "Upload both sides of your blue card. Universities ask for it as proof of your right of residence.",
      "Загрузите обе стороны синей карты. Вузы просят её как подтверждение права на пребывание.",
      "Завантажте обидва боки синьої картки. Виші просять її як підтвердження права на перебування.",
      "Laden Sie beide Seiten Ihrer blauen Karte hoch. Universitäten verlangen sie als Nachweis des Aufenthaltsrechts.",
    ),
    conditions: { all: [trackA, ua, displaced] },
    produces: { category: "DOCUMENT", requiredDocumentType: "DISPLACED_ID", order: 11 },
    sourceUrl: SRC.oesterreichUa,
    sourceName: "oesterreich.gv.at",
  },
  {
    key: "A.ua.displaced.meldezettel",
    track: "A",
    title: L("Keep your registration (Meldezettel) up to date", "Поддерживайте регистрацию (Meldezettel) актуальной", "Підтримуйте реєстрацію (Meldezettel) актуальною", "Meldezettel aktuell halten"),
    description: L(
      "Your right of residence depends on a valid registration. Update your Meldezettel whenever you move.",
      "Ваше право на пребывание зависит от действующей регистрации. Обновляйте Meldezettel при каждом переезде.",
      "Ваше право на перебування залежить від чинної реєстрації. Оновлюйте Meldezettel під час кожного переїзду.",
      "Ihr Aufenthaltsrecht hängt von einer gültigen Meldung ab. Aktualisieren Sie den Meldezettel bei jedem Umzug.",
    ),
    conditions: { all: [trackA, ua, displaced] },
    produces: { category: "OTHER", order: 61 },
    sourceUrl: SRC.oesterreichUa,
    sourceName: "oesterreich.gv.at",
  },
  {
    key: "A.ua.permit_route",
    track: "A",
    title: L("Residence permit route for Ukrainian citizens", "Путь к ВНЖ для граждан Украины", "Шлях до дозволу для громадян України", "Aufenthaltsbewilligung für ukrainische Staatsbürger:innen"),
    description: L(
      "Without displaced-person status you need a **student residence permit**. Applying inside Austria may be possible after visa-free entry: confirm with the immigration authority before you travel.",
      "Без статуса перемещённого лица нужен **ВНЖ студента**. Подача внутри Австрии может быть возможна после безвизового въезда: уточните в миграционной службе до поездки.",
      "Без статусу переміщеної особи потрібен **дозвіл студента**. Подання в Австрії може бути можливим після безвізового в'їзду: уточніть у міграційній службі до поїздки.",
      "Ohne Vertriebenenstatus brauchen Sie eine **Aufenthaltsbewilligung Studierender**. Eine Antragstellung im Inland kann nach visumfreier Einreise möglich sein: vor der Reise bei der Behörde bestätigen.",
    ),
    conditions: { all: [trackA, ua, { fact: "protectionStatus", op: "eq", value: "NONE" }, { fact: "currentCountry", op: "neq", value: "AT" }] },
    produces: { category: "APPOINTMENT", order: 65, due: { relativeTo: "SEMESTER_START", offsetDays: -90 } },
    sourceUrl: SRC.migration,
    sourceName: "migration.gv.at",
    verify: true,
  },

  // ───────────── Track B, Erasmus (home: Uni Wien) ─────────────
  {
    key: "B.mobility_online",
    track: "B",
    title: L("Apply in Mobility Online", "Подайте заявку в Mobility Online", "Подайте заявку в Mobility Online", "Bewerbung in Mobility Online"),
    description: L(
      "Uni Wien's internal Erasmus application runs in **Mobility Online**. Main round: **5 March**; second round: **5 October** (remaining places).",
      "Внутренняя заявка Uni Wien на Erasmus подаётся в **Mobility Online**. Основной раунд: **5 марта**; второй раунд: **5 октября** (оставшиеся места).",
      "Внутрішня заявка Uni Wien на Erasmus подається в **Mobility Online**. Основний раунд: **5 березня**; другий раунд: **5 жовтня** (залишкові місця).",
      "Die interne Erasmus-Bewerbung der Uni Wien läuft über **Mobility Online**. Hauptrunde: **5. März**; zweite Runde: **5. Oktober** (Restplätze).",
    ),
    conditions: { all: [trackB, uniWienHome] },
    produces: { category: "FORM", order: 10, deadline: true, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: 0 } },
    sourceUrl: SRC.univieErasmus,
    sourceName: "Universität Wien: Erasmus studies",
  },
  {
    key: "B.cv",
    track: "B",
    title: L("Upload your CV", "Загрузите резюме", "Завантажте резюме", "Lebenslauf hochladen"),
    description: L("A short CV in the language of the application (Europass format is fine).", "Краткое резюме на языке заявки (подойдёт формат Europass).", "Коротке резюме мовою заявки (підійде формат Europass).", "Kurzer Lebenslauf in der Sprache der Bewerbung (Europass-Format ist in Ordnung)."),
    conditions: trackB,
    produces: { category: "DOCUMENT", requiredDocumentType: "CV", order: 20, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: -7 } },
    sourceUrl: SRC.univieErasmus,
    sourceName: "Universität Wien: Erasmus studies",
  },
  {
    key: "B.motivation",
    track: "B",
    title: L("Upload your motivation letter", "Загрузите мотивационное письмо", "Завантажте мотиваційний лист", "Motivationsschreiben hochladen"),
    description: L("Explain why this host university and how it fits your studies. We can help with an outline; you write the letter.", "Объясните, почему этот вуз и как он связан с учёбой. Мы поможем с планом; письмо пишете вы.", "Поясніть, чому цей виш і як він пов'язаний з навчанням. Ми допоможемо з планом; лист пишете ви.", "Erklären Sie, warum diese Gasthochschule zu Ihrem Studium passt. Wir helfen bei der Gliederung; schreiben tun Sie selbst."),
    conditions: trackB,
    produces: { category: "DOCUMENT", requiredDocumentType: "MOTIVATION_LETTER", order: 21, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: -7 } },
    sourceUrl: SRC.univieErasmus,
    sourceName: "Universität Wien: Erasmus studies",
  },
  {
    key: "B.transcript",
    track: "B",
    title: L("Upload your transcript of records", "Загрузите выписку оценок", "Завантажте виписку оцінок", "Sammelzeugnis hochladen"),
    description: L("Download your current transcript (Sammelzeugnis) from u:space.", "Скачайте актуальную выписку (Sammelzeugnis) в u:space.", "Завантажте актуальну виписку (Sammelzeugnis) з u:space.", "Laden Sie Ihr aktuelles Sammelzeugnis aus u:space herunter."),
    conditions: trackB,
    produces: { category: "DOCUMENT", requiredDocumentType: "SCHOOL_TRANSCRIPT", order: 22, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: -7 } },
    sourceUrl: SRC.univieErasmus,
    sourceName: "Universität Wien: Erasmus studies",
  },
  {
    key: "B.language_cert",
    track: "B",
    title: L("Language certificate for your host university", "Языковой сертификат для принимающего вуза", "Мовний сертифікат для приймаючого вишу", "Sprachnachweis für die Gasthochschule"),
    description: L("Upload proof of the language level your host university requires.", "Загрузите подтверждение уровня языка, которого требует принимающий вуз.", "Завантажте підтвердження рівня мови, якого вимагає приймаючий виш.", "Laden Sie den Nachweis des von der Gasthochschule verlangten Sprachniveaus hoch."),
    conditions: trackB,
    produces: { category: "DOCUMENT", requiredDocumentType: "LANGUAGE_CERT", order: 23, due: { relativeTo: "APPLICATION_DEADLINE", offsetDays: -7 } },
    sourceUrl: SRC.univieErasmus,
    sourceName: "Universität Wien: Erasmus studies",
  },
  {
    key: "B.host_application",
    track: "B",
    title: L("Apply to your host university", "Подайте заявку в принимающий вуз", "Подайте заявку до приймаючого вишу", "Bewerbung an der Gasthochschule"),
    description: L("After nomination, apply at the host university by its own deadline.", "После номинации подайте заявку в принимающий вуз в его срок.", "Після номінації подайте заявку до приймаючого вишу в його строк.", "Nach der Nominierung bewerben Sie sich bis zur Frist der Gasthochschule."),
    conditions: trackB,
    produces: { category: "FORM", order: 40, deadline: true, due: { relativeTo: "HOST_DEADLINE", offsetDays: 0 } },
    sourceUrl: SRC.univieErasmus,
    sourceName: "Universität Wien: Erasmus studies",
  },
  {
    key: "B.learning_agreement",
    track: "B",
    title: L("Learning agreement", "Learning agreement", "Learning agreement", "Learning Agreement"),
    description: L(
      "Agree your courses abroad with your **study program director** and get the learning agreement signed **before departure**.",
      "Согласуйте курсы за рубежом с **руководителем программы** и подпишите learning agreement **до отъезда**.",
      "Погодьте курси за кордоном із **керівником програми** та підпишіть learning agreement **до від'їзду**.",
      "Stimmen Sie die Kurse mit der **Studienprogrammleitung** ab und lassen Sie das Learning Agreement **vor der Abreise** unterschreiben.",
    ),
    conditions: trackB,
    produces: { category: "FORM", requiredDocumentType: "LEARNING_AGREEMENT", order: 50, due: { relativeTo: "SEMESTER_START", offsetDays: -45 } },
    sourceUrl: SRC.univieErasmus,
    sourceName: "Universität Wien: Erasmus studies",
  },
  {
    key: "B.grant_info",
    track: "B",
    title: L("Erasmus+ grant", "Грант Erasmus+", "Грант Erasmus+", "Erasmus+-Zuschuss"),
    description: L(
      "The Erasmus+ grant is about **€{{grantMin}}–{{grantMax}} per month**, depending on the country, plus travel support.",
      "Грант Erasmus+ составляет около **€{{grantMin}}–{{grantMax}} в месяц** в зависимости от страны, плюс поддержка на дорогу.",
      "Грант Erasmus+ становить близько **€{{grantMin}}–{{grantMax}} на місяць** залежно від країни, плюс підтримка на дорогу.",
      "Der Erasmus+-Zuschuss beträgt etwa **€{{grantMin}}–{{grantMax}} pro Monat** je nach Land, plus Reisekostenzuschuss.",
    ),
    conditions: trackB,
    produces: { category: "OTHER", order: 60 },
    sourceUrl: SRC.univieErasmus,
    sourceName: "Universität Wien: Erasmus studies",
    verify: true,
  },
  {
    key: "B.departure",
    track: "B",
    title: L("Before you leave", "Перед отъездом", "Перед від'їздом", "Vor der Abreise"),
    description: L(
      "Confirm your arrival date with the host university and keep the signed learning agreement with you.",
      "Подтвердите дату приезда с принимающим вузом и возьмите подписанный learning agreement с собой.",
      "Підтвердьте дату приїзду з приймаючим вишем і візьміть підписаний learning agreement із собою.",
      "Bestätigen Sie Ihr Ankunftsdatum mit der Gasthochschule und nehmen Sie das unterschriebene Learning Agreement mit.",
    ),
    conditions: trackB,
    produces: { category: "ARRIVAL", order: 90, due: { relativeTo: "SEMESTER_START", offsetDays: -7 } },
    sourceUrl: SRC.univieErasmus,
    sourceName: "Universität Wien: Erasmus studies",
  },
];
