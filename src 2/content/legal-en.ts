import type { LegalSet } from "./legal";

// DRAFT legal texts (English). To be reviewed by an Austrian lawyer before launch (pre-launch checklist).
export const en: LegalSet = {
  imprint: {
    title: "Imprint",
    intro: "Information according to § 5 E-Commerce Act (ECG) and § 25 Media Act (MedienG).",
    sections: [
      { h: "Company", p: ["{name}", "{address}", "Email: {email}"] },
      { h: "Register and tax", p: ["Company register: {register}", "VAT ID: {vatId}"] },
      { h: "Business purpose", p: ["Guidance and document preparation for studying in Austria and for Erasmus+ mobility. We do not provide legal advice and do not represent clients before authorities."] },
      { h: "Trade law", p: ["[Trade licence and competent trade authority, e.g. Magistratisches Bezirksamt, to be added]", "Member of the Austrian Economic Chamber (WKO). Applicable regulations: Trade Regulation Act (GewO), available at ris.bka.gv.at."] },
      { h: "Media owner and editorial line", p: ["Media owner: {name}. This website informs about studying in Austria and about our services."] },
      { h: "Disputes", p: ["We are not obliged and not willing to take part in dispute resolution before a consumer arbitration board."] },
    ],
  },
  privacy: {
    title: "Privacy policy",
    intro: "This policy explains which personal data we process, why, and what rights you have under the GDPR.",
    sections: [
      { h: "Controller", p: ["{name}, {address}, {email}"] },
      { h: "What we process", p: [
        "Account: name, email, language, password hash.",
        "Profile: citizenship, date of birth, education, language levels, target program, and similar data you enter for your checklist.",
        "Documents you upload, including passports and certificates. Passports and ID documents are checked by people only and are never sent to an AI service.",
        "Messages in chat and requests you send us.",
        "Payments: package, amounts, invoice data. Card data is handled by Stripe; we never see your full card number.",
        "Bookings: name, email, preferred time and your notes.",
        "Technical logs (IP address, time, action) to keep the service secure.",
      ] },
      { h: "Purposes and legal bases", p: [
        "Providing the service you booked (Art. 6(1)(b) GDPR).",
        "Keeping invoices for seven years as required by tax law (Art. 6(1)(c) GDPR, § 132 BAO).",
        "Security, fraud prevention and audit logs of staff access to documents (Art. 6(1)(f) GDPR).",
        "Analytics and optional emails only with your consent (Art. 6(1)(a) GDPR). You can withdraw consent at any time.",
      ] },
      { h: "Processors", p: [
        "Hosting and database: [provider], data centres in the EU.",
        "File storage: [S3-compatible provider], EU region. Files are encrypted and shared only through links that expire after 5 minutes.",
        "Anthropic (AI): answers routine chat questions, pre-checks non-identity documents and suggests programs. Passports and ID documents are excluded. Data may be processed in the USA; transfer under [EU–US Data Privacy Framework / standard contractual clauses, to be confirmed].",
        "Stripe (payments): Stripe Payments Europe Ltd., Ireland.",
        "Email delivery: [provider].",
        "Telegram (optional): only if you connect Telegram for notifications. Telegram processes data outside the EU.",
      ] },
      { h: "Retention", p: [
        "We keep your account and documents while you use the service. When you delete your account, we erase it after a {graceDays}-day grace period, except invoices, which we must keep for seven years.",
        "Audit logs are kept for [period] to prove who accessed which document.",
      ] },
      { id: "cookies", h: "Cookies", p: [
        "Essential: the session cookie that keeps you signed in, and the cookie that stores your consent choice.",
        "Functional: an anonymous id (anon_id) that lets us keep your quiz result until you create an account.",
        "Analytics, only with consent: page visits counted with that anonymous id. No third-party advertising cookies.",
        "You can change your choice at any time with “Cookie settings” in the footer.",
      ] },
      { h: "Your rights", p: [
        "You can request access, correction, deletion, restriction, data portability, and object to processing. In your account you can download your data and delete your account yourself.",
        "You can complain to the Austrian Data Protection Authority (Datenschutzbehörde, dsb.gv.at).",
      ] },
    ],
  },
  terms: {
    title: "Terms of service",
    intro: "These terms apply to all services of {name} booked through this website.",
    sections: [
      { h: "1. What we do", p: [
        "We give guidance and help you prepare documents for admission to Austrian universities (degree studies) and for Erasmus+ mobility.",
        "We are not lawyers. We do not give legal advice and do not represent you before universities or authorities. You submit all applications yourself.",
      ] },
      { h: "2. No guarantee", p: ["Decisions on admission, residence permits and Erasmus places are made by universities and authorities. We cannot guarantee any result."] },
      { h: "3. Packages and payment", p: [
        "Prices and what each package includes are shown on the pricing page at the time of booking.",
        "The price is paid in two parts: the first part when you start, the second part at the stage named in your package. Third-party costs (fees, translations, apostilles, certificates) are not included.",
      ] },
      { h: "4. Your cooperation", p: ["Your information and documents must be complete and true. Delays caused by missing or incorrect documents are not our responsibility."] },
      { h: "5. Right of withdrawal", p: [
        "As a consumer you can withdraw within 14 days of booking without giving reasons. If you ask us to start within that period, you pay for the part of the service already provided.",
      ] },
      { h: "6. Liability", p: ["We are liable for intent and gross negligence. For slight negligence we are liable only for personal injury. Mandatory consumer protection rules remain unaffected."] },
      { h: "7. Data protection", p: ["See our privacy policy."] },
      { h: "8. Law and jurisdiction", p: ["Austrian law applies, excluding its conflict-of-law rules. Consumers keep the protection of the mandatory law of their country of residence."] },
    ],
  },
};
