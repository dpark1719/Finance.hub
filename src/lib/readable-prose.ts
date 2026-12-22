/** Break prose at sentence boundaries, not decimal points or common abbreviations. */
export function splitProse(text: string): string[] {
  const lines: string[] = [];
  let start = 0;
  const pattern = /[.!?]\s+(?=[A-Z0-9])/g;
  for (const match of text.matchAll(pattern)) {
    const end = (match.index ?? 0) + 1;
    const before = text.slice(start, end);
    if (match[0][0] === "." && /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Mt|No|Fig|Inc|Ltd|Co|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|vs|approx|etc)\.|(?:\b[A-Za-z]\.){2,})$/i.test(before)) continue;
    const line = before.trim();
    if (line) lines.push(line);
    start = (match.index ?? 0) + match[0].length;
  }
  const tail = text.slice(start).trim();
  if (tail) lines.push(tail);
  return lines;
}
