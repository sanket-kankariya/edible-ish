import JSZip from "jszip";
import type { ClippedRecipeDraft, Recipe, RecipeInput } from "@shared/types";
import { parseIngredientLines } from "@shared/units";
import {
  INGREDIENT_SECTIONS,
  INSTRUCTION_SECTIONS,
  extractSectionTitle,
  isSectionHeaderLine,
  serializeStructuredText,
} from "@shared/recipeSections";

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function parseDurationMinutes(raw: string): number | null {
  if (!raw.trim()) return null;
  let total = 0;
  let matched = false;
  const hrMatch = raw.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|h)\b/i);
  if (hrMatch) {
    total += Math.round(Number(hrMatch[1]) * 60);
    matched = true;
  }
  const minMatch = raw.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|min|m)\b/i);
  if (minMatch) {
    total += Math.round(Number(minMatch[1]));
    matched = true;
  }
  if (!matched && /^\d+$/.test(raw.trim())) {
    total = Number(raw.trim());
    matched = true;
  }
  return matched && total > 0 ? total : null;
}

export function computeTotalTime(prepTime: string, cookTime: string): string {
  const prep = parseDurationMinutes(prepTime);
  const cook = parseDurationMinutes(cookTime);
  if (prep === null || cook === null) return "";
  const total = prep + cook;
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  if (hrs > 0 && mins > 0) return `${hrs} hr ${mins} mins`;
  if (hrs > 0) return `${hrs} ${hrs === 1 ? "hr" : "hrs"}`;
  return `${mins} mins`;
}

const PANTRY_COMMON_SET = new Set([
  "oil",
  "cooking oil",
  "olive oil",
  "extra virgin olive oil",
  "vegetable oil",
  "canola oil",
  "sunflower oil",
  "sesame oil",
  "coconut oil",
  "mustard oil",
  "butter",
  "unsalted butter",
  "salted butter",
  "ghee",
  "salt",
  "kosher salt",
  "sea salt",
  "black salt",
  "sugar",
  "white sugar",
  "brown sugar",
  "powdered sugar",
  "water",
  "warm water",
  "hot water",
  "cold water",
  "ice water",
  "black pepper",
  "ground black pepper",
  "pepper",
  "turmeric",
  "turmeric powder",
  "haldi",
  "cumin",
  "cumin seeds",
  "cumin powder",
  "jeera",
  "coriander powder",
  "dhaniya powder",
  "garam masala",
  "red chilli powder",
  "red chili powder",
  "chilli powder",
  "chili powder",
  "kashmiri red chilli powder",
  "kashmiri chili powder",
  "cayenne",
  "cayenne pepper",
  "paprika",
  "smoked paprika",
  "cinnamon",
  "cinnamon stick",
  "cardamom",
  "green cardamom",
  "cloves",
  "bay leaf",
  "bay leaves",
  "oregano",
  "dried oregano",
  "thyme",
  "dried thyme",
  "rosemary",
  "dried basil",
  "kasuri methi",
  "dried fenugreek leaves",
  "vinegar",
  "white vinegar",
  "apple cider vinegar",
  "soy sauce",
  "cornstarch",
  "cornflour",
  "baking powder",
  "baking soda",
  "red pepper flakes",
  "chili flakes",
  "chilli flakes",
  "asafoetida",
  "hing",
  "mustard seeds",
]);

function toTitleCase(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function classifyIngredientsOffline(rawIngredients: string): string {
  const lines = (rawIngredients || "")
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-*•]\s*/, ""))
    .filter(Boolean);

  if (lines.length === 0) return "";
  // Preserve already structured ingredients
  if (lines.some((l) => isSectionHeaderLine(l))) {
    return lines.join("\n");
  }

  const mustHave: string[] = [];
  const common: string[] = [];
  const commonSeen = new Set<string>();
  const optional: string[] = [];

  for (const raw of lines) {
    if (/\(optional\)|\boptional\b|\bfor garnish\b|\bto garnish\b|\bfor serving\b|\bto serve\b/i.test(raw)) {
      optional.push(raw);
      continue;
    }

    const parsed = parseIngredientLines(raw)[0];
    const core = (parsed?.name || raw).toLowerCase().trim();
    if (PANTRY_COMMON_SET.has(core)) {
      if (!commonSeen.has(core)) {
        commonSeen.add(core);
        common.push(toTitleCase(core));
      }
    } else {
      mustHave.push(raw);
    }
  }

  return serializeStructuredText(
    {
      "Must Have": mustHave,
      Common: common,
      Optional: optional,
    },
    INGREDIENT_SECTIONS
  );
}

const PREP_ONLY_START =
  /^(?:\(optional\)\s*)?(wash|rinse|peel|chop|roughly chop|finely chop|slice|thinly slice|dice|mince|grate|crush|grind|soak|drain|pat dry|marinate|measure|preheat|cut|cube|whisk|combine|mix|knead|strain|sift)\b/i;
const HEAT_VERB =
  /\b(saut[eé]|fry|deep[- ]fry|shallow[- ]fry|stir[- ]fry|boil|simmer|roast|bake|cook|grill|steam|heat|melt|toast|broil|sear|braise|poach|pressure cook|whistle)\b/i;
const GARNISH_START =
  /^(?:\(optional\)\s*)?(garnish|serve|top with|drizzle|sprinkle|plate|finish with|scatter)\b/i;

export function classifyInstructionsOffline(rawInstructions: string): string {
  const lines = (rawInstructions || "")
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^\d+[.)]\s*/, "").replace(/^[-*•]\s*/, ""))
    .filter(Boolean);

  if (lines.length === 0) return "";
  if (lines.some((l) => isSectionHeaderLine(l))) {
    return lines.join("\n");
  }

  const prePrep: string[] = [];
  const cooking: string[] = [];
  const garnishing: string[] = [];

  for (const step of lines) {
    if (GARNISH_START.test(step) || /\bfor garnish\b|\bserve hot\b|\bserve warm\b|\bserve immediately\b/i.test(step)) {
      garnishing.push(step);
    } else if (PREP_ONLY_START.test(step) && !HEAT_VERB.test(step)) {
      prePrep.push(step);
    } else {
      cooking.push(step);
    }
  }

  return serializeStructuredText(
    {
      "Pre Prep": prePrep,
      Cooking: cooking,
      Garnishing: garnishing,
    },
    INSTRUCTION_SECTIONS
  );
}

export function classifyDraftOffline(draft: ClippedRecipeDraft): ClippedRecipeDraft {
  const totalTime = draft.totalTime || computeTotalTime(draft.prepTime, draft.cookTime);
  return {
    ...draft,
    totalTime,
    ingredients: classifyIngredientsOffline(draft.ingredients),
    instructions: classifyInstructionsOffline(draft.instructions),
  };
}

function parseIsoDurationStr(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  const m = trimmed.match(/^P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m || (!m[1] && !m[2] && !m[3])) return trimmed;
  const parts: string[] = [];
  if (m[1]) parts.push(`${m[1]} ${Number(m[1]) === 1 ? "hr" : "hrs"}`);
  if (m[2]) parts.push(`${m[2]} mins`);
  if (m[3] && !m[1] && !m[2]) parts.push(`${m[3]} sec`);
  return parts.join(" ");
}

function flattenJsonLdInstructions(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw.trim();
  if (Array.isArray(raw)) {
    const lines: string[] = [];
    for (const step of raw) {
      if (typeof step === "string") {
        if (step.trim()) lines.push(step.trim());
      } else if (step && typeof step === "object") {
        const s = step as Record<string, unknown>;
        const stepType = asArray(s["@type"]).map((t) => String(t).toLowerCase());
        if (stepType.includes("howtosection") && Array.isArray(s.itemListElement)) {
          if (typeof s.name === "string" && s.name.trim()) {
            lines.push(`[${s.name.trim()}]`);
          }
          const nested = flattenJsonLdInstructions(s.itemListElement);
          if (nested) lines.push(nested);
        } else {
          const text = String(s.text || s.name || "").trim();
          if (text) lines.push(text);
        }
      }
    }
    return lines.filter(Boolean).join("\n");
  }
  return "";
}

function formatJsonLdNutrition(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw.trim();
  if (typeof raw !== "object" || raw === null) return "";
  const n = raw as Record<string, unknown>;
  const map: Array<[string, string]> = [
    ["calories", "Calories"],
    ["proteinContent", "Protein"],
    ["carbohydrateContent", "Carbohydrates"],
    ["fatContent", "Fat"],
    ["saturatedFatContent", "Saturated Fat"],
    ["fiberContent", "Fiber"],
    ["sugarContent", "Sugar"],
    ["sodiumContent", "Sodium"],
    ["cholesterolContent", "Cholesterol"],
  ];
  const lines: string[] = [];
  for (const [key, label] of map) {
    const val = n[key];
    if (val !== undefined && val !== null && String(val).trim()) {
      lines.push(`${label}: ${String(val).trim()}`);
    }
  }
  return lines.join("\n");
}

function extractJsonLdComments(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw.trim();
  return asArray(raw)
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const c = item as Record<string, unknown>;
        return String(c.text || c.name || "").trim();
      }
      return "";
    })
    .filter(Boolean)
    .join("\n\n");
}

function extractJsonLdImages(raw: unknown): string[] {
  if (!raw) return [];
  return asArray(raw)
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const o = item as Record<string, unknown>;
        return String(o.url || o.contentUrl || "").trim();
      }
      return "";
    })
    .filter((u) => /^https?:\/\/|^data:image\//i.test(u));
}

function normalizeJsonLdRecipe(obj: Record<string, unknown>): RecipeInput | null {
  const typeVal = obj["@type"];
  const types = asArray(typeVal).map((t) => String(t).toLowerCase());
  if (!types.includes("recipe") && !obj.recipeIngredient && !obj.ingredients) {
    return null;
  }

  const name = String(obj.name || obj.title || "Imported Recipe").trim();
  const ingredients = asArray(
    (obj.recipeIngredient as string[] | string | undefined) ??
      (obj.ingredients as string[] | string | undefined)
  )
    .map((x) => String(x).trim())
    .filter(Boolean)
    .join("\n");

  const instructions = flattenJsonLdInstructions(obj.recipeInstructions ?? obj.instructions);

  const labelTitles: string[] = [];
  for (const field of [obj.recipeCategory, obj.recipeCuisine, obj.keywords]) {
    if (typeof field === "string") {
      labelTitles.push(
        ...field
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      );
    } else if (Array.isArray(field)) {
      labelTitles.push(...field.map((s) => String(s).trim()).filter(Boolean));
    }
  }

  const prepTime = parseIsoDurationStr(obj.prepTime);
  const cookTime = parseIsoDurationStr(obj.cookTime);
  const totalTime =
    parseIsoDurationStr(obj.totalTime) || computeTotalTime(prepTime, cookTime);

  const authorSource =
    obj.author && typeof obj.author === "object"
      ? String((obj.author as Record<string, unknown>).name || "")
      : typeof obj.author === "string"
        ? obj.author
        : "";
  const source = String(obj.creditText || authorSource || obj.source || "").trim();
  const url = String(
    obj.isBasedOn || obj.url || (typeof obj.mainEntityOfPage === "string" ? obj.mainEntityOfPage : "") || ""
  ).trim();

  const notes = [String(obj.notes || "").trim(), extractJsonLdComments(obj.comment)]
    .filter(Boolean)
    .join("\n\n");

  const nutrition = formatJsonLdNutrition(obj.nutrition);
  const images = extractJsonLdImages(obj.image);

  let rating: number | null = null;
  if (typeof obj.rating === "number") {
    rating = Math.min(5, Math.max(1, Math.round(obj.rating)));
  } else if (obj.aggregateRating && typeof obj.aggregateRating === "object") {
    const rv = Number((obj.aggregateRating as Record<string, unknown>).ratingValue);
    if (Number.isFinite(rv) && rv > 0) {
      rating = Math.min(5, Math.max(1, Math.round(rv)));
    }
  }

  return {
    title: name,
    description: String(obj.description || "").trim(),
    yield: Array.isArray(obj.recipeYield)
      ? String(obj.recipeYield[0] || "")
      : String(obj.recipeYield || ""),
    prepTime,
    cookTime,
    totalTime,
    source,
    url,
    rating,
    ingredients: classifyIngredientsOffline(ingredients),
    instructions: classifyInstructionsOffline(instructions),
    notes,
    nutrition,
    images,
    labelTitles,
  };
}

export function parseJsonImport(rawText: string): RecipeInput[] {
  const parsed = JSON.parse(rawText);
  const items: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.recipes)
      ? parsed.recipes
      : parsed && Array.isArray(parsed["@graph"])
        ? parsed["@graph"]
        : [parsed];

  const results: RecipeInput[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.title === "string" && typeof obj.ingredients === "string") {
      results.push({
        title: obj.title,
        description: String(obj.description || ""),
        yield: String(obj.yield || ""),
        prepTime: String(obj.prepTime || ""),
        cookTime: String(obj.cookTime || ""),
        totalTime: String(obj.totalTime || ""),
        source: String(obj.source || ""),
        url: String(obj.url || ""),
        ingredients: obj.ingredients,
        instructions: String(obj.instructions || ""),
        notes: String(obj.notes || ""),
        nutrition: String(obj.nutrition || ""),
        rating: typeof obj.rating === "number" ? obj.rating : null,
        labelTitles: Array.isArray(obj.labels)
          ? obj.labels
              .map((l: any) => (typeof l === "string" ? l : String(l?.title || "")))
              .filter(Boolean)
          : Array.isArray(obj.labelTitles)
            ? obj.labelTitles.map(String)
            : [],
      });
      continue;
    }
    const normalized = normalizeJsonLdRecipe(obj);
    if (normalized) results.push(normalized);
  }
  return results;
}

async function gunzipUint8(bytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream !== "undefined") {
    try {
      const ds = new DecompressionStream("gzip");
      const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(ds);
      return await new Response(stream).text();
    } catch {
      // Not gzipped, fall through to UTF-8 text
    }
  }
  return new TextDecoder().decode(bytes);
}

export async function parsePaprikaArchive(file: File): Promise<RecipeInput[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const results: RecipeInput[] = [];

  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir || !name.endsWith(".paprikarecipe")) continue;
    const rawBytes = await entry.async("uint8array");
    const jsonStr = await gunzipUint8(rawBytes);
    const data = JSON.parse(jsonStr) as Record<string, unknown>;
    results.push({
      title: String(data.name || "Paprika Recipe").trim(),
      description: String(data.description || "").trim(),
      yield: String(data.servings || "").trim(),
      prepTime: String(data.prep_time || "").trim(),
      cookTime: String(data.cook_time || "").trim(),
      totalTime: String(data.total_time || "").trim(),
      source: String(data.source || "").trim(),
      url: String(data.source_url || "").trim(),
      rating: typeof data.rating === "number" && data.rating > 0 ? data.rating : null,
      ingredients: classifyIngredientsOffline(String(data.ingredients || "").trim()),
      instructions: classifyInstructionsOffline(String(data.directions || "").trim()),
      notes: String(data.notes || "").trim(),
      nutrition: String(data.nutritional_info || "").trim(),
      labelTitles: Array.isArray(data.categories)
        ? data.categories.map(String).filter(Boolean)
        : [],
    });
  }
  return results;
}

export function isStandardizedFormatText(rawText: string): boolean {
  return /\[(Recipe Details|Must Have|Common|Optional|Pre[- ]?Prep|Cooking|Garnishing|Nutrition)\]/i.test(
    rawText
  );
}

function normalizeStdHeader(rawTitle: string): string {
  return rawTitle.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function parseStandardizedRecipeChunk(chunk: string): RecipeInput {
  const lines = chunk.split(/\r?\n/);

  let title = "";
  let description = "";
  let source = "";
  let url = "";
  let prepTime = "";
  let cookTime = "";
  let totalTime = "";
  let yieldVal = "";
  let labelTitles: string[] = [];

  const ingredientLines: string[] = [];
  const instructionLines: string[] = [];
  const notesLines: string[] = [];
  const nutritionLines: string[] = [];

  type Zone = "details" | "ingredients" | "instructions" | "notes" | "nutrition";
  let zone: Zone = "details";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (isSectionHeaderLine(line)) {
      const titleText = extractSectionTitle(line);
      const norm = normalizeStdHeader(titleText);

      if (norm === "recipedetails") {
        zone = "details";
        continue;
      }
      if (norm === "musthave" || norm === "common" || norm === "optional") {
        zone = "ingredients";
        const canonical =
          norm === "musthave" ? "Must Have" : norm === "common" ? "Common" : "Optional";
        ingredientLines.push(`[${canonical}]`);
        continue;
      }
      if (norm === "ingredients") {
        zone = "ingredients";
        continue;
      }
      if (norm === "preprep" || norm === "cooking" || norm === "garnishing") {
        zone = "instructions";
        const canonical =
          norm === "preprep" ? "Pre Prep" : norm === "cooking" ? "Cooking" : "Garnishing";
        instructionLines.push(`[${canonical}]`);
        continue;
      }
      if (norm === "instructions" || norm === "directions" || norm === "steps") {
        zone = "instructions";
        continue;
      }
      if (norm === "notes" || norm === "note") {
        zone = "notes";
        continue;
      }
      if (norm === "nutrition") {
        zone = "nutrition";
        continue;
      }

      // Nested subsection inside ingredients or instructions (e.g., [Making Gravy])
      if (zone === "ingredients") {
        ingredientLines.push(`[${titleText}]`);
      } else if (zone === "instructions") {
        instructionLines.push(`[${titleText}]`);
      }
      continue;
    }

    if (zone === "details") {
      const kv = line.match(/^([A-Za-z ]+?):\s*(.*)$/);
      if (kv) {
        const k = kv[1].trim().toLowerCase();
        const v = kv[2].trim();
        if (k === "name" || k === "title") title = v;
        else if (k === "description") description = v;
        else if (k === "source") source = v;
        else if (k === "source url" || k === "url") url = v;
        else if (k === "prep time" || k === "prep") prepTime = v;
        else if (k === "cooking time" || k === "cook time" || k === "cook") cookTime = v;
        else if (k === "total time" || k === "total") totalTime = v;
        else if (k === "serves" || k === "servings" || k === "yield") yieldVal = v;
        else if (k === "labels" || k === "tags") {
          labelTitles = v
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        }
      } else if (!title) {
        title = line.replace(/^#+\s*/, "");
      } else if (!description) {
        description = line;
      }
    } else if (zone === "ingredients") {
      ingredientLines.push(line.replace(/^[-*•]\s*/, ""));
    } else if (zone === "instructions") {
      instructionLines.push(line.replace(/^\d+[.)]\s*/, "").replace(/^[-*•]\s*/, ""));
    } else if (zone === "notes") {
      notesLines.push(line.replace(/^[-*•]\s*/, ""));
    } else if (zone === "nutrition") {
      nutritionLines.push(line.replace(/^[-*•]\s*/, ""));
    }
  }

  if (!totalTime) {
    totalTime = computeTotalTime(prepTime, cookTime);
  }

  return {
    title: title || "Imported Recipe",
    description,
    source,
    url,
    prepTime,
    cookTime,
    totalTime,
    yield: yieldVal,
    ingredients: ingredientLines.join("\n"),
    instructions: instructionLines.join("\n"),
    notes: notesLines.join("\n"),
    nutrition: nutritionLines.join("\n"),
    labelTitles,
  };
}

export function parsePlainTextRecipes(rawText: string): RecipeInput[] {
  const chunks = rawText
    .split(/\n(?:---+|===+)\n/)
    .map((c) => c.trim())
    .filter(Boolean);

  return chunks.map((chunk) => {
    if (isStandardizedFormatText(chunk)) {
      return parseStandardizedRecipeChunk(chunk);
    }

    const lines = chunk.split(/\r?\n/);
    const title = lines[0]?.replace(/^#+\s*/, "").trim() || "Imported Recipe";
    let section: "meta" | "ingredients" | "instructions" | "notes" | "nutrition" = "meta";
    const ingredients: string[] = [];
    const instructions: string[] = [];
    const notes: string[] = [];
    const nutrition: string[] = [];
    const desc: string[] = [];

    let prepTime = "";
    let cookTime = "";
    let totalTime = "";
    let yieldVal = "";
    let source = "";
    let url = "";

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (/^#{0,3}\s*ingredients\s*:?$/i.test(line)) {
        section = "ingredients";
        continue;
      }
      if (/^#{0,3}\s*(instructions|directions|steps|method)\s*:?$/i.test(line)) {
        section = "instructions";
        continue;
      }
      if (/^#{0,3}\s*notes?\s*:?$/i.test(line)) {
        section = "notes";
        continue;
      }
      if (/^#{0,3}\s*nutrition\s*:?$/i.test(line)) {
        section = "nutrition";
        continue;
      }
      if (!line) continue;

      if (section === "ingredients") {
        ingredients.push(line.replace(/^[-*•]\s*/, ""));
      } else if (section === "instructions") {
        instructions.push(line.replace(/^\d+[.)]\s*/, "").replace(/^[-*•]\s*/, ""));
      } else if (section === "notes") {
        notes.push(line.replace(/^[-*•]\s*/, ""));
      } else if (section === "nutrition") {
        nutrition.push(line.replace(/^[-*•]\s*/, ""));
      } else {
        const kv = line.match(/^([A-Za-z ]+?):\s*(.+)$/);
        if (kv) {
          const k = kv[1].trim().toLowerCase();
          const v = kv[2].trim();
          if (k === "prep time" || k === "prep") prepTime = v;
          else if (k === "cooking time" || k === "cook time" || k === "cook") cookTime = v;
          else if (k === "total time" || k === "total") totalTime = v;
          else if (k === "serves" || k === "servings" || k === "yield") yieldVal = v;
          else if (k === "source") source = v;
          else if (k === "source url" || k === "url") url = v;
          else desc.push(line);
        } else {
          desc.push(line);
        }
      }
    }

    if (!totalTime) totalTime = computeTotalTime(prepTime, cookTime);

    return {
      title,
      description: desc.join("\n"),
      prepTime,
      cookTime,
      totalTime,
      yield: yieldVal,
      source,
      url,
      ingredients: classifyIngredientsOffline(ingredients.join("\n")),
      instructions: classifyInstructionsOffline(instructions.join("\n")),
      notes: notes.join("\n"),
      nutrition: nutrition.join("\n"),
    };
  });
}

export function recipeInputToDraft(input: RecipeInput): ClippedRecipeDraft {
  return {
    title: input.title || "Imported Recipe",
    description: input.description || "",
    yield: input.yield || "",
    prepTime: input.prepTime || "",
    cookTime: input.cookTime || "",
    totalTime: input.totalTime || "",
    source: input.source || "",
    url: input.url || "",
    ingredients: input.ingredients || "",
    instructions: input.instructions || "",
    notes: input.notes || "",
    nutrition: input.nutrition || "",
    imageUrl: input.images?.[0] ?? null,
  };
}

export function exportRecipesAsJsonLd(recipes: Recipe[]) {
  return recipes.map((r) => ({
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: r.title,
    description: r.description,
    recipeYield: r.yield,
    prepTime: r.prepTime,
    cookTime: r.cookTime,
    totalTime: r.totalTime,
    url: r.url,
    source: r.source,
    recipeCategory: r.labels.map((l) => l.title).join(", "),
    recipeIngredient: r.ingredients
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean),
    recipeInstructions: r.instructions
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((text) => ({ "@type": "HowToStep", text })),
    notes: r.notes,
    nutrition: r.nutrition || "",
  }));
}

export function exportRecipesAsText(recipes: Recipe[]): string {
  return recipes
    .map((r) => {
      const details = [
        "[Recipe Details]",
        `Name: ${r.title}`,
        r.description ? `Description: ${r.description}` : "",
        r.source ? `Source: ${r.source}` : "",
        r.url ? `Source URL: ${r.url}` : "",
        r.prepTime ? `Prep Time: ${r.prepTime}` : "",
        r.cookTime ? `Cooking Time: ${r.cookTime}` : "",
        r.totalTime ? `Total Time: ${r.totalTime}` : "",
        r.yield ? `Serves: ${r.yield}` : "",
        r.labels.length ? `Labels: ${r.labels.map((l) => l.title).join(", ")}` : "",
      ].filter(Boolean);

      const parts = [
        details.join("\n"),
        r.ingredients.trim() ? `\n${r.ingredients.trim()}` : "",
        r.instructions.trim() ? `\n${r.instructions.trim()}` : "",
        r.notes.trim() ? `\n[Notes]\n${r.notes.trim()}` : "",
        (r.nutrition || "").trim() ? `\n[Nutrition]\n${(r.nutrition || "").trim()}` : "",
      ];
      return parts.filter(Boolean).join("\n");
    })
    .join("\n\n---\n\n");
}
