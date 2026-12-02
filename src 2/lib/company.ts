/**
 * Company data for invoices and the imprint. PLACEHOLDERS: replace before launch (pre-launch checklist).
 * Kept in one place so the invoice, imprint and emails stay consistent.
 */
export const COMPANY = {
  name: process.env.COMPANY_NAME || "[Company name GmbH]",
  address: process.env.COMPANY_ADDRESS || "[Street 1, 1010 Wien, Austria]",
  email: process.env.COMPANY_EMAIL || "[billing@example.at]",
  vatId: process.env.COMPANY_VAT_ID || "[ATU00000000]",
  register: process.env.COMPANY_REGISTER || "[FN 000000x, Handelsgericht Wien]",
  /** VAT treatment of the package fees; to be confirmed by the tax adviser. */
  vatNote:
    process.env.COMPANY_VAT_NOTE ||
    "[VAT note to be confirmed by the tax adviser, e.g. 20 % USt included, or: Umsatzsteuerbefreit, Kleinunternehmer gem. § 6 Abs. 1 Z 27 UStG]",
  isPlaceholder: !process.env.COMPANY_NAME,
};
