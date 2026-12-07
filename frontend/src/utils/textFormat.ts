const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export const PRESERVED_TERM_SEPARATOR = ' \u00b7 ';

function safeFromCodePoint(codePoint: number, fallback: string): string {
  if (
    !Number.isInteger(codePoint) ||
    codePoint <= 0 ||
    codePoint > 0x10ffff ||
    (codePoint >= 0xd800 && codePoint <= 0xdfff)
  ) {
    return fallback;
  }
  try {
    return String.fromCodePoint(codePoint);
  } catch {
    return fallback;
  }
}

/**
 * Safely decode HTML entities (e.g. `&#x20;`, `&amp;`, `&#39;`) into plain text
 * without DOM parsing or `dangerouslySetInnerHTML`. Invalid numeric or unknown
 * entities never throw and are preserved unchanged.
 */
export function decodeHtmlEntities(value: string): string {
  let current = value;
  for (let pass = 0; pass < 2; pass++) {
    const next = current.replace(
      /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos|nbsp);/g,
      (full, entity: string) => {
        if (entity.startsWith('#x') || entity.startsWith('#X')) {
          const codePoint = Number.parseInt(entity.slice(2), 16);
          return safeFromCodePoint(codePoint, full);
        }
        if (entity.startsWith('#')) {
          const codePoint = Number.parseInt(entity.slice(1), 10);
          return safeFromCodePoint(codePoint, full);
        }
        return NAMED_ENTITIES[entity] ?? full;
      }
    );
    if (next === current) break;
    current = next;
  }
  return current.replace(/\u00a0/g, ' ').trim();
}

/**
 * Normalize a five-line summary item by decoding HTML entities and removing any
 * duplicated leading numbering or bullet prefix (e.g., "1. ", "1) ", "1: ",
 * "Line 1: ", "\u2022 ", "- ").
 */
export function cleanSummaryLine(line: string, zeroBasedIndex?: number): string {
  let cleaned = decodeHtmlEntities(line.replace(/\r?\n/g, ' '));
  const withoutExplicitPrefix = cleaned
    .replace(/^(?:line\s*\d+\s*[:.)\-]\s*|\d+\s*[.):\-]\s*|[-*\u2022]+\s+)/i, '')
    .trim();
  if (withoutExplicitPrefix) {
    cleaned = withoutExplicitPrefix;
  }

  if (zeroBasedIndex !== undefined) {
    const oneBased = zeroBasedIndex + 1;
    const bareIdxPattern = new RegExp(`^${oneBased}\\s+(?=[A-Za-z(\"'\\\`])`);
    const withoutBareIndex = cleaned.replace(bareIdxPattern, '').trim();
    if (withoutBareIndex) {
      cleaned = withoutBareIndex;
    }
  }
  return cleaned;
}

/**
 * Clean, deduplicate, and return individual preserved terms.
 */
export function normalizePreservedTerms(terms: string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of terms) {
    const cleaned = decodeHtmlEntities(raw).replace(/\s+/g, ' ').trim();
    if (cleaned && !seen.has(cleaned.toLowerCase())) {
      seen.add(cleaned.toLowerCase());
      result.push(cleaned);
    }
  }
  return result;
}

/**
 * Format preserved terms with consistent middle-dot spacing (`Term A \u00b7 Term B`).
 */
export function formatPreservedTerms(terms: string[]): string {
  return normalizePreservedTerms(terms).join(PRESERVED_TERM_SEPARATOR);
}
