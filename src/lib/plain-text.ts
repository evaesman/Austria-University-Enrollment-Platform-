/** Markdown-lite → plain text for the PDF: drop emphasis markers, turn links into "text (url)". Keeps snake_case. */
export const plainText = (md: string) =>
  md.replace(/\*\*|__|(?<!\w)[*_](?!\s)|(?<!\s)[*_](?!\w)/g, "").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");
