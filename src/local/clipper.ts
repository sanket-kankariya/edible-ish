import type { ClippedRecipeDraft } from "@shared/types";

function parseIsoDuration(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const m = raw.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return raw;
  const parts: string[] = [];
  if (m[1]) parts.push(`${m[1]} hr`);
  if (m[2]) parts.push(`${m[2]} min`);
  if (m[3] && !m[1] && !m[2]) parts.push(`${m[3]} sec`);
  return parts.join(" ");
}

function normalizeImage(img: unknown): string | null {
  if (!img) return null;
  if (typeof img === "string") return img;
  if (Array.isArray(img)) return normalizeImage(img[0]);
  if (typeof img === "object" && img !== null) {
    const obj = img as Record<string, unknown>;
    if (typeof obj.url === "string") return obj.url;
  }
  return null;
}

function flattenInstructions(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw.trim();
  if (Array.isArray(raw)) {
    const lines: string[] = [];
    for (const item of raw) {
      if (typeof item === "string") {
        lines.push(item.trim());
      } else if (typeof item === "object" && item !== null) {
        const obj = item as Record<string, unknown>;
        if (obj["@type"] === "HowToSection" && Array.isArray(obj.itemListElement)) {
          if (typeof obj.name === "string" && obj.name.trim()) {
            lines.push(`[${obj.name.trim()}]`);
          }
          lines.push(flattenInstructions(obj.itemListElement));
        } else if (typeof obj.text === "string") {
          lines.push(obj.text.trim());
        } else if (typeof obj.name === "string") {
          lines.push(obj.name.trim());
        }
      }
    }
    return lines.filter(Boolean).join("\n");
  }
  return "";
}

function findRecipeJsonLd(node: unknown): Record<string, unknown> | null {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeJsonLd(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    const typeVal = obj["@type"];
    const types = Array.isArray(typeVal) ? typeVal : [typeVal];
    if (types.some((t) => typeof t === "string" && t.toLowerCase() === "recipe")) {
      return obj;
    }
    if (obj["@graph"]) {
      const found = findRecipeJsonLd(obj["@graph"]);
      if (found) return found;
    }
  }
  return null;
}

export function parseRecipeFromHtml(html: string, sourceUrl = ""): ClippedRecipeDraft {
  const doc = new DOMParser().parseFromString(html, "text/html");
  let recipeLd: Record<string, unknown> | null = null;

  doc.querySelectorAll('script[type="application/ld+json"]').forEach((el) => {
    if (recipeLd) return;
    try {
      const json = JSON.parse(el.textContent || "");
      recipeLd = findRecipeJsonLd(json);
    } catch {
      // ignore malformed JSON-LD
    }
  });

  let hostname = "";
  if (sourceUrl) {
    try {
      hostname = new URL(sourceUrl).hostname.replace(/^www\./, "");
    } catch {
      hostname = "";
    }
  }

  const ogImage = doc.querySelector('meta[property="og:image"]')?.getAttribute("content") || null;

  if (recipeLd) {
    const ld = recipeLd as Record<string, unknown>;
    const yieldVal = Array.isArray(ld.recipeYield)
      ? String(ld.recipeYield[0] ?? "")
      : String(ld.recipeYield ?? "");
    const ingredientsArr = Array.isArray(ld.recipeIngredient)
      ? ld.recipeIngredient.map((i) => String(i).trim()).filter(Boolean)
      : [];

    return {
      title: String(ld.name || doc.title || "Clipped Recipe").trim(),
      description: String(ld.description || "").trim(),
      yield: yieldVal.trim(),
      prepTime: parseIsoDuration(ld.prepTime),
      cookTime: parseIsoDuration(ld.cookTime),
      totalTime: parseIsoDuration(ld.totalTime),
      source: hostname,
      url: sourceUrl,
      ingredients: ingredientsArr.join("\n"),
      instructions: flattenInstructions(ld.recipeInstructions),
      notes: "",
      imageUrl: normalizeImage(ld.image) || ogImage,
    };
  }

  const getText = (el: Element | null) => (el?.textContent || "").replace(/\s+/g, " ").trim();
  const title =
    getText(doc.querySelector('[itemprop="name"]')) ||
    doc.querySelector('meta[property="og:title"]')?.getAttribute("content") ||
    getText(doc.querySelector("h1")) ||
    doc.title ||
    "Clipped Recipe";

  const ingredients = Array.from(
    doc.querySelectorAll(
      '[itemprop="recipeIngredient"], [itemprop="ingredients"], .wprm-recipe-ingredient, .tasty-recipes-ingredients li'
    )
  )
    .map((el) => getText(el))
    .filter(Boolean);

  const instructions = Array.from(
    doc.querySelectorAll(
      '[itemprop="recipeInstructions"] li, [itemprop="recipeInstructions"] p, .wprm-recipe-instruction-text, .tasty-recipes-instructions li'
    )
  )
    .map((el) => getText(el))
    .filter(Boolean);

  return {
    title,
    description:
      doc.querySelector('meta[property="og:description"]')?.getAttribute("content") ||
      doc.querySelector('meta[name="description"]')?.getAttribute("content") ||
      "",
    yield: getText(doc.querySelector('[itemprop="recipeYield"]')),
    prepTime: "",
    cookTime: "",
    totalTime: "",
    source: hostname,
    url: sourceUrl,
    ingredients: ingredients.join("\n"),
    instructions: instructions.join("\n"),
    notes: "",
    imageUrl: ogImage,
  };
}

export async function clipRecipeFromUrlClient(
  targetUrl: string,
  relayEndpoint?: string
): Promise<ClippedRecipeDraft> {
  const parsed = new URL(targetUrl);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only http:// and https:// URLs are supported");
  }

  const fetchTarget = relayEndpoint?.trim()
    ? `${relayEndpoint.trim()}${relayEndpoint.includes("?") ? "&" : "?"}url=${encodeURIComponent(targetUrl)}`
    : targetUrl;

  try {
    const res = await fetch(fetchTarget);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    return parseRecipeFromHtml(html, targetUrl);
  } catch (err: any) {
    throw new Error(
      `Browser blocked direct fetch (CORS) or offline: ${err?.message || "network error"}. Use "Paste HTML" below or configure a stateless CORS relay in Import & Cookbook.`
    );
  }
}
