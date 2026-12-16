export const INGREDIENT_SECTIONS = ["Must Have", "Common", "Optional"] as const;
export const INSTRUCTION_SECTIONS = ["Pre Prep", "Cooking", "Garnishing"] as const;

export interface ParsedStructuredSections {
  buckets: Record<string, string[]>;
  extras: Array<{ title: string; items: string[] }>;
}

function normalizeKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function isSectionHeaderLine(line: string): boolean {
  const trimmed = line.trim();
  return (trimmed.startsWith("[") && trimmed.endsWith("]")) || trimmed.startsWith("#");
}

export function extractSectionTitle(line: string): string {
  return line.trim().replace(/^\[|\]$|^#+\s*/g, "").trim();
}

export function parseStructuredText(
  text: string,
  canonicalSections: readonly string[],
  defaultSection: string
): ParsedStructuredSections {
  const buckets: Record<string, string[]> = {};
  for (const sec of canonicalSections) {
    buckets[sec] = [];
  }

  const canonicalLookup = new Map<string, string>(
    canonicalSections.map((sec) => [normalizeKey(sec), sec])
  );

  const extraMap = new Map<string, string[]>();
  const extraOrder: string[] = [];

  let currentCanonical: string | null = defaultSection;
  let seenCanonical = false;
  let currentExtra: string | null = null;

  const lines = (text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (isSectionHeaderLine(line)) {
      const rawTitle = extractSectionTitle(line);
      if (!rawTitle) continue;
      const matched = canonicalLookup.get(normalizeKey(rawTitle));
      if (matched) {
        currentCanonical = matched;
        currentExtra = null;
        seenCanonical = true;
      } else if (seenCanonical && currentCanonical) {
        // Preserve nested sub-headers (e.g. [Making Gravy] inside [Cooking])
        buckets[currentCanonical].push(`[${rawTitle}]`);
      } else {
        currentCanonical = null;
        currentExtra = rawTitle;
        if (!extraMap.has(rawTitle)) {
          extraMap.set(rawTitle, []);
          extraOrder.push(rawTitle);
        }
      }
      continue;
    }

    if (currentExtra) {
      extraMap.get(currentExtra)!.push(line);
    } else if (currentCanonical) {
      buckets[currentCanonical].push(line);
    }
  }

  const extras = extraOrder
    .map((title) => ({ title, items: extraMap.get(title) || [] }))
    .filter((e) => e.items.length > 0);

  return { buckets, extras };
}

export function serializeStructuredText(
  buckets: Record<string, string[]>,
  canonicalSections: readonly string[],
  extras: Array<{ title: string; items: string[] }> = []
): string {
  const blocks: string[] = [];

  for (const sec of canonicalSections) {
    const items = (buckets[sec] || []).map((l) => l.trim()).filter(Boolean);
    if (items.length > 0) {
      blocks.push(`[${sec}]\n${items.join("\n")}`);
    }
  }

  for (const extra of extras) {
    const items = extra.items.map((l) => l.trim()).filter(Boolean);
    if (items.length > 0) {
      blocks.push(`[${extra.title}]\n${items.join("\n")}`);
    }
  }

  return blocks.join("\n\n");
}
