import JSZip from "jszip";
import type { Recipe, RecipeInput } from "@shared/types";

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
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

  let instructions = "";
  const rawInst = obj.recipeInstructions ?? obj.instructions;
  if (typeof rawInst === "string") {
    instructions = rawInst.trim();
  } else if (Array.isArray(rawInst)) {
    instructions = rawInst
      .map((step) => {
        if (typeof step === "string") return step.trim();
        if (step && typeof step === "object") {
          const s = step as Record<string, unknown>;
          return String(s.text || s.name || "").trim();
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }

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

  return {
    title: name,
    description: String(obj.description || "").trim(),
    yield: Array.isArray(obj.recipeYield)
      ? String(obj.recipeYield[0] || "")
      : String(obj.recipeYield || ""),
    prepTime: String(obj.prepTime || ""),
    cookTime: String(obj.cookTime || ""),
    totalTime: String(obj.totalTime || ""),
    source: String(
      obj.author && typeof obj.author === "object"
        ? (obj.author as Record<string, unknown>).name || ""
        : obj.source || ""
    ),
    url: String(obj.url || ""),
    ingredients,
    instructions,
    notes: String(obj.notes || ""),
    labelTitles,
  };
}

export function parseJsonImport(rawText: string): RecipeInput[] {
  const parsed = JSON.parse(rawText);
  const items: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.recipes)
      ? parsed.recipes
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
      ingredients: String(data.ingredients || "").trim(),
      instructions: String(data.directions || "").trim(),
      notes: String(data.notes || "").trim(),
      labelTitles: Array.isArray(data.categories)
        ? data.categories.map(String).filter(Boolean)
        : [],
    });
  }
  return results;
}

export function parsePlainTextRecipes(rawText: string): RecipeInput[] {
  const chunks = rawText
    .split(/\n(?:---+|===+)\n/)
    .map((c) => c.trim())
    .filter(Boolean);

  return chunks.map((chunk) => {
    const lines = chunk.split(/\r?\n/);
    const title = lines[0]?.replace(/^#+\s*/, "").trim() || "Imported Recipe";
    let section: "meta" | "ingredients" | "instructions" | "notes" = "meta";
    const ingredients: string[] = [];
    const instructions: string[] = [];
    const notes: string[] = [];
    const desc: string[] = [];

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
      if (!line) continue;
      if (section === "ingredients") ingredients.push(line.replace(/^[-*•]\s*/, ""));
      else if (section === "instructions") instructions.push(line.replace(/^\d+[.)]\s*/, ""));
      else if (section === "notes") notes.push(line);
      else desc.push(line);
    }

    return {
      title,
      description: desc.join("\n"),
      ingredients: ingredients.join("\n"),
      instructions: instructions.join("\n"),
      notes: notes.join("\n"),
    };
  });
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
  }));
}

export function exportRecipesAsText(recipes: Recipe[]): string {
  return recipes
    .map((r) => {
      const parts = [
        `# ${r.title}`,
        r.description ? `\n${r.description}` : "",
        r.yield ? `Servings: ${r.yield}` : "",
        r.prepTime || r.cookTime || r.totalTime
          ? `Time: ${[
              r.prepTime && `Prep ${r.prepTime}`,
              r.cookTime && `Cook ${r.cookTime}`,
              r.totalTime && `Total ${r.totalTime}`,
            ]
              .filter(Boolean)
              .join(" | ")}`
          : "",
        r.labels.length ? `Labels: ${r.labels.map((l) => l.title).join(", ")}` : "",
        `\nIngredients:\n${r.ingredients || "(none)"}`,
        `\nInstructions:\n${r.instructions || "(none)"}`,
        r.notes ? `\nNotes:\n${r.notes}` : "",
      ];
      return parts.filter(Boolean).join("\n");
    })
    .join("\n\n---\n\n");
}
