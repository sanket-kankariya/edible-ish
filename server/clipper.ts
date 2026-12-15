import * as cheerio from "cheerio";
import type { ClippedRecipeDraft } from "../shared/types.js";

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

function extractText($el: cheerio.Cheerio<any>): string {
  return $el.text().replace(/\s+/g, " ").trim();
}

export async function clipRecipeFromUrl(targetUrl: string): Promise<ClippedRecipeDraft> {
  const parsedUrl = new URL(targetUrl);
  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    throw new Error("Only http:// and https:// URLs are supported");
  }

  const res = await fetch(targetUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch URL (HTTP ${res.status})`);
  }
  const html = await res.text();
  const $ = cheerio.load(html);

  let recipeLd: Record<string, unknown> | null = null;
  $('script[type="application/ld+json"]').each((_, el) => {
    if (recipeLd) return;
    try {
      const json = JSON.parse($(el).text());
      recipeLd = findRecipeJsonLd(json);
    } catch {
      // ignore malformed JSON-LD block
    }
  });

  const hostname = parsedUrl.hostname.replace(/^www\./, "");

  if (recipeLd) {
    const ld = recipeLd as Record<string, unknown>;
    const yieldVal = Array.isArray(ld.recipeYield)
      ? String(ld.recipeYield[0] ?? "")
      : String(ld.recipeYield ?? "");
    const ingredientsArr = Array.isArray(ld.recipeIngredient)
      ? ld.recipeIngredient.map((i) => String(i).trim()).filter(Boolean)
      : [];

    return {
      title: String(ld.name || $("title").text() || "Clipped Recipe").trim(),
      description: String(ld.description || "").trim(),
      yield: yieldVal.trim(),
      prepTime: parseIsoDuration(ld.prepTime),
      cookTime: parseIsoDuration(ld.cookTime),
      totalTime: parseIsoDuration(ld.totalTime),
      source: hostname,
      url: targetUrl,
      ingredients: ingredientsArr.join("\n"),
      instructions: flattenInstructions(ld.recipeInstructions),
      notes: "",
      imageUrl:
        normalizeImage(ld.image) ||
        $('meta[property="og:image"]').attr("content") ||
        null,
    };
  }

  // Fallback: microdata / common recipe selectors
  const title =
    extractText($('[itemprop="name"]').first()) ||
    $('meta[property="og:title"]').attr("content") ||
    $("h1").first().text().trim() ||
    $("title").text().trim() ||
    "Clipped Recipe";

  const ingredients = $('[itemprop="recipeIngredient"], [itemprop="ingredients"], .wprm-recipe-ingredient, .tasty-recipes-ingredients li')
    .map((_, el) => extractText($(el)))
    .get()
    .filter(Boolean);

  const instructions = $('[itemprop="recipeInstructions"] li, [itemprop="recipeInstructions"] p, .wprm-recipe-instruction-text, .tasty-recipes-instructions li')
    .map((_, el) => extractText($(el)))
    .get()
    .filter(Boolean);

  return {
    title,
    description:
      $('meta[property="og:description"]').attr("content") ||
      $('meta[name="description"]').attr("content") ||
      "",
    yield: extractText($('[itemprop="recipeYield"]').first()),
    prepTime: "",
    cookTime: "",
    totalTime: "",
    source: hostname,
    url: targetUrl,
    ingredients: ingredients.join("\n"),
    instructions: instructions.join("\n"),
    notes: "",
    imageUrl: $('meta[property="og:image"]').attr("content") || null,
  };
}
