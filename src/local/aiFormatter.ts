import type { ClippedRecipeDraft } from "@shared/types";

export type AiProvider = "gemini" | "openai";

export interface AiFormatterSettings {
  provider: AiProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
  autoFormatOnImport: boolean;
}

export const DEFAULT_AI_SETTINGS: AiFormatterSettings = {
  provider: "gemini",
  apiKey: "",
  model: "gemini-2.5-flash",
  baseUrl: "https://api.openai.com/v1",
  autoFormatOnImport: true,
};

export const RECIPE_FORMAT_PROMPT = `When I provide a recipe, convert it into the following standardized format.

Rules
- Keep the recipe minimal, clean, and easy to scan.
- Preserve the original recipe exactly. Do not change ingredient quantities, cooking methods, timings, temperatures, flame levels, cooking sequence, or other recipe details unless required by these formatting rules.
- Output only the formatted recipe. Do not include introductions, conclusions, commentary, promotional text, personal opinions, or unnecessary explanations.
- Omit any section or field that would otherwise be empty.
- Do not use bullets or numbering in the recipe output.
- Use "[]" for section headers in this exact order:
  [Recipe Details]
  [Must Have]
  [Common]
  [Optional]
  [Pre Prep]
  [Cooking]
  [Garnishing]
  [Notes]
  [Nutrition]

[Recipe Details]
Name:
Description: (1 brief sentence; preserve original wording or generate one if missing)
Source: (only if provided)
Source URL: (only if provided)
Prep Time: (only if provided)
Cooking Time: (only if provided)
Total Time: (calculate only when both Prep Time and Cooking Time are available)
Serves: (only if provided)

[Must Have]
- Essential ingredients with quantities always included.
- If an ingredient is prepared within the recipe (paneer, dough, batter, paste, puree, sauce, stock, marinade, spice mix, slurry, cooked rice, etc.), list only its raw ingredients here.
- List each ingredient once; sum and combine duplicate ingredients across components.

[Common]
- Pantry staples (oil, butter, ghee, salt, sugar, spices, herbs, sauces, condiments, water, everyday pantry items).
- List only the ingredient name here without quantities.

[Optional]
- Optional ingredients, garnishes, and variations with quantities.

[Pre Prep]
- All preparation completed before cooking begins (washing, peeling, cutting, chopping, slicing, dicing, grating, crushing, grinding, roasting, blending, pre-boiling, soaking, measuring, mixing, kneading, marinating, straining, making puree/slurry/batter/dough/sauce/paneer).
- Combine similar preparation into one line whenever practical.
- Create custom [Subheader] lines (like [Making Paneer], [Making Marinade]) only when a separate component is prepared independently.
- Prefix optional preparation with (Optional).

[Cooking]
- Heat/cooking steps only, one logical cooking action per line.
- Create custom [Subheader] lines (like [Making Gravy], [Cooking Rice]) only for separate cooking processes.
- Refer to ingredients in their prepared form from Pre Prep without instructing prep inside Cooking.
- Mention ingredient quantities every time they are added during cooking.
- Preserve all timings, temperatures, flame levels, whistles, and resting times.
- Prefix optional cooking steps with (Optional).

[Garnishing]
- Final garnish, assembly, finishing, and serving steps.
- Prefix optional garnish steps with (Optional).

[Notes]
- Only critical tips, warnings, storage/make-ahead advice, or ingredient cautions not already in the instructions.

[Nutrition]
- Exact nutritional values if provided, or estimated values per serving (Calories, Protein, Carbohydrates, Fat, Fiber, Sugar, Sodium).`;

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:text|markdown|md)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function draftToRawRecipeText(draft: ClippedRecipeDraft): string {
  const lines: string[] = [];
  if (draft.title) lines.push(`Name: ${draft.title}`);
  if (draft.description) lines.push(`Description: ${draft.description}`);
  if (draft.source) lines.push(`Source: ${draft.source}`);
  if (draft.url) lines.push(`Source URL: ${draft.url}`);
  if (draft.prepTime) lines.push(`Prep Time: ${draft.prepTime}`);
  if (draft.cookTime) lines.push(`Cooking Time: ${draft.cookTime}`);
  if (draft.totalTime) lines.push(`Total Time: ${draft.totalTime}`);
  if (draft.yield) lines.push(`Serves: ${draft.yield}`);
  if (draft.ingredients) lines.push("", "Ingredients:", draft.ingredients);
  if (draft.instructions) lines.push("", "Instructions:", draft.instructions);
  if (draft.notes) lines.push("", "Notes:", draft.notes);
  if (draft.nutrition) lines.push("", "Nutrition:", draft.nutrition);
  return lines.join("\n");
}

export async function formatRecipeWithAi(
  rawRecipeText: string,
  settings: AiFormatterSettings
): Promise<string> {
  const apiKey = settings.apiKey.trim();
  if (!apiKey) {
    throw new Error("No AI API key configured.");
  }

  const input = rawRecipeText.trim();
  if (!input) {
    throw new Error("Recipe text is empty.");
  }

  if (settings.provider === "gemini") {
    const model = (settings.model || "gemini-2.5-flash").trim();
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: RECIPE_FORMAT_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: input }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Gemini API error (${res.status}): ${errBody.slice(0, 180) || res.statusText}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const out = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim();
    if (!out) throw new Error("Gemini returned an empty response.");
    return stripCodeFences(out);
  }

  // OpenAI-compatible chat completions
  const baseUrl = (settings.baseUrl || "https://api.openai.com/v1").trim().replace(/\/+$/, "");
  const model = (settings.model || "gpt-4o-mini").trim();
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      messages: [
        { role: "system", content: RECIPE_FORMAT_PROMPT },
        { role: "user", content: input },
      ],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`AI API error (${res.status}): ${errBody.slice(0, 180) || res.statusText}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const out = data.choices?.[0]?.message?.content?.trim();
  if (!out) throw new Error("AI returned an empty response.");
  return stripCodeFences(out);
}
