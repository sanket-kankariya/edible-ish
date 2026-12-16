import * as localDb from "./local/db";
import {
  classifyDraftOffline,
  exportRecipesAsJsonLd,
  exportRecipesAsText,
  parseJsonImport,
  parsePaprikaArchive,
  parsePlainTextRecipes,
  recipeInputToDraft,
} from "./local/importers";
import { clipRecipeFromUrlClient, parseRecipeFromHtml } from "./local/clipper";
import {
  DEFAULT_AI_SETTINGS,
  draftToRawRecipeText,
  formatRecipeWithAi,
  type AiFormatterSettings,
} from "./local/aiFormatter";
import { buildCookbookPdfBlob } from "./local/pdf";
import type { ClippedRecipeDraft, RecipeInput } from "@shared/types";

export const api = {
  // Recipes
  listRecipes: (params?: {
    search?: string;
    folder?: "main" | "inbox" | "all";
    labelIds?: string[];
    pinnedOnly?: boolean;
    sort?: "newest" | "oldest" | "title" | "rating";
  }) => localDb.listRecipes(params),
  getRecipe: async (id: string) => {
    const r = await localDb.getRecipe(id);
    if (!r) throw new Error("Recipe not found");
    return r;
  },
  createRecipe: (input: RecipeInput) => localDb.createRecipe(input),
  updateRecipe: (id: string, input: Partial<RecipeInput>) => localDb.updateRecipe(id, input),
  cloneRecipe: (id: string) => localDb.cloneRecipe(id),
  deleteRecipes: (ids: string[]) => localDb.deleteRecipes(ids),

  // Images (stored offline inside IndexedDB)
  uploadImage: async (file: File) => ({
    url: await localDb.compressImageToDataUrl(file),
  }),

  // Labels
  listLabels: () => localDb.listLabels(),
  createLabel: (title: string, groupId?: string | null, color?: string | null) =>
    localDb.createLabel(title, groupId ?? null, color ?? null),
  updateLabel: (id: string, updates: { title?: string; groupId?: string | null; color?: string | null }) =>
    localDb.updateLabel(id, updates),
  mergeLabels: async (sourceId: string, targetId: string) => {
    await localDb.mergeLabels(sourceId, targetId);
    return { ok: true };
  },
  deleteLabel: async (id: string) => {
    await localDb.deleteLabel(id);
    return { ok: true };
  },
  listLabelGroups: () => localDb.listLabelGroups(),
  createLabelGroup: (title: string) => localDb.createLabelGroup(title),
  deleteLabelGroup: async (id: string) => {
    await localDb.deleteLabelGroup(id);
    return { ok: true };
  },

  // Meal Plans
  listMealPlans: () => localDb.listMealPlans(),
  createMealPlan: (title: string, mealOrder?: string[]) =>
    localDb.createMealPlan(title, mealOrder),
  updateMealPlan: (id: string, updates: { title?: string; mealOrder?: string[] }) =>
    localDb.updateMealPlan(id, updates),
  deleteMealPlan: async (id: string) => {
    await localDb.deleteMealPlan(id);
    return { ok: true };
  },
  listMealPlanItems: (id: string, startDate?: string, endDate?: string) =>
    localDb.listMealPlanItems(id, startDate, endDate),
  createMealPlanItem: (
    mealPlanId: string,
    input: { title: string; scheduledDate: string; meal: string; recipeId?: string | null; notes?: string }
  ) => localDb.createMealPlanItem(mealPlanId, input),
  updateMealPlanItem: (
    id: string,
    updates: Partial<{ title: string; scheduledDate: string; meal: string; notes: string }>
  ) => localDb.updateMealPlanItem(id, updates),
  deleteMealPlanItem: async (id: string) => {
    await localDb.deleteMealPlanItem(id);
    return { ok: true };
  },
  exportMealPlanIcal: (id: string) => localDb.exportMealPlanAsIcal(id),

  // Shopping Lists
  listShoppingLists: () => localDb.listShoppingLists(),
  createShoppingList: (title: string) => localDb.createShoppingList(title),
  updateShoppingList: (
    id: string,
    updates: { title?: string; categoryOrder?: string[]; ignoredItems?: string[] }
  ) => localDb.updateShoppingList(id, updates),
  deleteShoppingList: async (id: string) => {
    await localDb.deleteShoppingList(id);
    return { ok: true };
  },
  listShoppingListItems: (id: string) => localDb.listShoppingListItems(id),
  addShoppingListItem: (
    id: string,
    input: { title: string; quantityText?: string; category?: string }
  ) => localDb.addShoppingListItem(id, input),
  addRecipeToShoppingList: (id: string, recipeId: string, selectedLines?: string[]) =>
    localDb.addRecipeToShoppingList(id, recipeId, selectedLines),
  clearCompletedShoppingItems: async (id: string) => {
    await localDb.clearCompletedShoppingItems(id);
    return { ok: true };
  },
  updateShoppingListItem: (
    id: string,
    updates: Partial<{ title: string; quantityText: string; category: string; completed: boolean }>
  ) => localDb.updateShoppingListItem(id, updates),
  deleteShoppingListItems: async (ids: string[]) => {
    await localDb.deleteShoppingListItems(ids);
    return { ok: true };
  },

  // Search by Ingredients
  searchByIngredients: (ingredients: string[], includePartial = true) =>
    localDb.searchByIngredients(ingredients, includePartial),

  // Settings (stored locally)
  getClipperRelayUrl: () => localDb.getSetting<string>("clipperRelayUrl"),
  setClipperRelayUrl: (url: string) => localDb.setSetting("clipperRelayUrl", url),
  getAiSettings: async (): Promise<AiFormatterSettings> => {
    const saved = await localDb.getSetting<Partial<AiFormatterSettings>>("aiSettings");
    return { ...DEFAULT_AI_SETTINGS, ...(saved || {}) };
  },
  setAiSettings: (settings: AiFormatterSettings) => localDb.setSetting("aiSettings", settings),

  // Clip / Import / Export / Backup (100% client-side)
  clipUrl: async (url: string): Promise<ClippedRecipeDraft> => {
    const relay = await localDb.getSetting<string>("clipperRelayUrl");
    const rawDraft = await clipRecipeFromUrlClient(url, relay);
    const ai = await api.getAiSettings();
    if (ai.apiKey.trim() && ai.autoFormatOnImport) {
      try {
        const formatted = await formatRecipeWithAi(draftToRawRecipeText(rawDraft), ai);
        const parsed = parsePlainTextRecipes(formatted)[0];
        if (parsed) {
          const aiDraft = recipeInputToDraft(parsed);
          return {
            ...aiDraft,
            url: aiDraft.url || rawDraft.url,
            imageUrl: rawDraft.imageUrl,
          };
        }
      } catch {
        // Fallback silently to offline smart classification
      }
    }
    return classifyDraftOffline(rawDraft);
  },
  clipHtml: (html: string, url = "") => classifyDraftOffline(parseRecipeFromHtml(html, url)),

  formatDraftWithAi: async (rawDraft: ClippedRecipeDraft): Promise<ClippedRecipeDraft> => {
    const ai = await api.getAiSettings();
    const formatted = await formatRecipeWithAi(draftToRawRecipeText(rawDraft), ai);
    const parsed = parsePlainTextRecipes(formatted)[0];
    if (!parsed) throw new Error("Could not parse AI-formatted recipe.");
    const aiDraft = recipeInputToDraft(parsed);
    return {
      ...aiDraft,
      url: aiDraft.url || rawDraft.url,
      imageUrl: rawDraft.imageUrl,
    };
  },

  importJson: async (content: string) => {
    const parsed = JSON.parse(content);
    if (parsed?.app === "Edible-ish" && parsed?.data) {
      const res = await localDb.restoreFullBackupJson(content);
      return { imported: res.recipesRestored, recipes: await localDb.listRecipes({ folder: "all" }) };
    }
    const inputs = parseJsonImport(content);
    const created = [];
    for (const inp of inputs) created.push(await localDb.createRecipe(inp));
    return { imported: created.length, recipes: created };
  },
  importText: async (content: string, opts?: { useAi?: boolean }) => {
    let textToParse = content;
    if (opts?.useAi) {
      const ai = await api.getAiSettings();
      textToParse = await formatRecipeWithAi(content, ai);
    }
    const inputs = parsePlainTextRecipes(textToParse);
    const created = [];
    for (const inp of inputs) created.push(await localDb.createRecipe(inp));
    return { imported: created.length, recipes: created };
  },
  importPaprika: async (file: File) => {
    const inputs = await parsePaprikaArchive(file);
    const created = [];
    for (const inp of inputs) created.push(await localDb.createRecipe(inp));
    return { imported: created.length, recipes: created };
  },
  exportJsonLdString: async () => {
    const recipes = await localDb.listRecipes({ folder: "all" });
    return JSON.stringify(exportRecipesAsJsonLd(recipes), null, 2);
  },
  exportTextString: async () => {
    const recipes = await localDb.listRecipes({ folder: "all" });
    return exportRecipesAsText(recipes);
  },
  exportFullBackupString: () => localDb.exportFullBackupJson(),

  downloadPdf: async (body: {
    recipeIds?: string[];
    labelIds?: string[];
    title?: string;
    subtitle?: string;
    includeImages?: boolean;
  }) => {
    let recipes = body.recipeIds?.length
      ? (await Promise.all(body.recipeIds.map((id) => localDb.getRecipe(id)))).filter(
          (r): r is NonNullable<typeof r> => Boolean(r)
        )
      : await localDb.listRecipes({
          folder: "all",
          labelIds: body.labelIds?.length ? body.labelIds : undefined,
        });
    if (recipes.length === 0) throw new Error("No matching recipes to export");
    return buildCookbookPdfBlob(recipes, {
      title: body.title,
      subtitle: body.subtitle,
      includeImages: body.includeImages !== false,
    });
  },
};
