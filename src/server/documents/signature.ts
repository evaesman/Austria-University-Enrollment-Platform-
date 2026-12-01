/** Same format as /api/documents/status, so AutoRefresh can tell when something changed. */
export function docsSignature(docs: { id: string; status: string }[]) {
  return [...docs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((d) => `${d.id}:${d.status}`).join(",");
}
