import { DEFAULT_CATEGORY_ORDER, categorizeGroceryItem } from "@shared/grocery";
import type {
  IngredientMatchResult,
  Label,
  LabelGroup,
  MealPlan,
  MealPlanItem,
  Recipe,
  RecipeFolder,
  RecipeInput,
  ShoppingList,
  ShoppingListItem,
} from "@shared/types";
import { cleanIngredientName, parseIngredientLines } from "@shared/units";

const DB_NAME = "edible-ish-local";
export const CURRENT_DB_VERSION = 1;

type StoredRecipe = Omit<Recipe, "labels"> & {
  labelIds: string[];
  schemaVersion?: number;
};

type StoreName =
  | "recipes"
  | "labels"
  | "labelGroups"
  | "mealPlans"
  | "mealPlanItems"
  | "shoppingLists"
  | "shoppingListItems"
  | "settings";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, CURRENT_DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      const oldVersion = event.oldVersion || 0;

      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains("recipes")) {
          db.createObjectStore("recipes", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("labels")) {
          db.createObjectStore("labels", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("labelGroups")) {
          db.createObjectStore("labelGroups", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("mealPlans")) {
          db.createObjectStore("mealPlans", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("mealPlanItems")) {
          db.createObjectStore("mealPlanItems", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("shoppingLists")) {
          db.createObjectStore("shoppingLists", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("shoppingListItems")) {
          db.createObjectStore("shoppingListItems", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings", { keyPath: "key" });
        }
      }

      // Future migrations (oldVersion < 2, oldVersion < 3, ...) run automatically here
      // without ever deleting existing user recipes, meal plans, or shopping lists.
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function getAll<T>(storeName: StoreName): Promise<T[]> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve((req.result || []) as T[]);
        req.onerror = () => reject(req.error);
      })
  );
}

function getOne<T>(storeName: StoreName, key: string): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      })
  );
}

function putOne<T>(storeName: StoreName, value: T): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
}

function deleteMany(storeName: StoreName, keys: string[]): Promise<void> {
  if (keys.length === 0) return Promise.resolve();
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        for (const k of keys) store.delete(k);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
}

function newId(): string {
  return crypto.randomUUID();
}

function nowIso(): string {
  return new Date().toISOString();
}

// Defensive record normalizer ensures records created in older app versions always have all fields
function normalizeStoredRecipe(raw: StoredRecipe, labelMap: Map<string, Label>): Recipe {
  const labels = (raw.labelIds || [])
    .map((lid) => labelMap.get(lid))
    .filter((l): l is Label => Boolean(l))
    .sort((a, b) => a.title.localeCompare(b.title));

  return {
    id: raw.id,
    title: raw.title || "Untitled Recipe",
    description: raw.description || "",
    yield: raw.yield || "",
    prepTime: raw.prepTime || "",
    cookTime: raw.cookTime || "",
    totalTime: raw.totalTime || "",
    source: raw.source || "",
    url: raw.url || "",
    folder: raw.folder === "inbox" ? "inbox" : "main",
    rating: typeof raw.rating === "number" ? raw.rating : null,
    lastMadeAt: raw.lastMadeAt || null,
    pinned: Boolean(raw.pinned),
    ingredients: raw.ingredients || "",
    instructions: raw.instructions || "",
    notes: raw.notes || "",
    nutrition: raw.nutrition || "",
    images: Array.isArray(raw.images) ? raw.images : [],
    labels,
    createdAt: raw.createdAt || nowIso(),
    updatedAt: raw.updatedAt || nowIso(),
  };
}

let seedPromise: Promise<void> | null = null;
export function ensureInitialized(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const seeded = await getOne<{ key: string; value: boolean }>("settings", "seeded");
    const existingRecipes = await getAll<StoredRecipe>("recipes");
    const existingPlans = await getAll<MealPlan>("mealPlans");
    const existingLists = await getAll<ShoppingList>("shoppingLists");

    if (!seeded && existingRecipes.length === 0) {
      await createRecipeInternal({
        title: "Quick Garlic Butter Pasta",
        description: "Simple 15-minute weeknight pantry pasta with garlic, parmesan, and parsley.",
        yield: "2 servings",
        prepTime: "5 mins",
        cookTime: "10 mins",
        totalTime: "15 mins",
        source: "Starter Kitchen",
        rating: 5,
        ingredients: [
          "[Must Have]",
          "8 oz spaghetti",
          "3 tbsp butter",
          "4 cloves garlic, minced",
          "",
          "[Common]",
          "1/2 tsp salt",
          "1/2 cup parmesan cheese, grated",
          "",
          "[Optional]",
          "1/4 tsp red pepper flakes",
          "2 tbsp fresh parsley, chopped",
        ].join("\n"),
        instructions: [
          "[Pre Prep]",
          "Mince garlic and chop fresh parsley.",
          "",
          "[Cooking]",
          "Boil salted water and cook spaghetti for 8 minutes until al dente, reserving 1/2 cup pasta water.",
          "Melt butter over medium-low heat and sauté garlic and red pepper flakes for 2 minutes until fragrant.",
          "Toss drained pasta with garlic butter, parmesan, and a splash of pasta water until glossy.",
          "",
          "[Garnishing]",
          "Top with chopped parsley and serve immediately.",
        ].join("\n"),
        notes: "Try adding lemon zest or sautéed spinach if you have it on hand.",
        nutrition: "Calories: 540 kcal\nProtein: 19g\nCarbs: 68g\nFat: 21g",
        labelTitles: ["Quick", "Pasta", "Vegetarian"],
      });

      await createRecipeInternal({
        title: "Crispy Chickpea & Veggie Sheet Pan",
        description: "Roast whatever vegetables you have with spiced chickpeas on one tray.",
        yield: "4 servings",
        prepTime: "10 mins",
        cookTime: "25 mins",
        totalTime: "35 mins",
        source: "Starter Kitchen",
        rating: 4,
        ingredients: [
          "[Must Have]",
          "2 cans chickpeas, drained and patted dry",
          "1 bell pepper, sliced",
          "1 zucchini, chopped",
          "1 red onion, wedged",
          "",
          "[Common]",
          "2 tbsp olive oil",
          "1/2 tsp salt",
          "",
          "[Optional]",
          "1 tsp smoked paprika",
          "1 tsp cumin",
        ].join("\n"),
        instructions: [
          "[Pre Prep]",
          "Preheat oven to 425°F.",
          "Drain and pat dry chickpeas; slice bell pepper, zucchini, and red onion.",
          "",
          "[Cooking]",
          "Toss chickpeas and vegetables on a baking sheet with olive oil, smoked paprika, cumin, and salt.",
          "Roast for 25 minutes until chickpeas are crisp and veggies are browned.",
          "",
          "[Garnishing]",
          "Finish with a squeeze of fresh lemon or a dollop of yogurt sauce before serving.",
        ].join("\n"),
        notes: "Great over rice or tucked into warm pita with yogurt sauce.",
        nutrition: "Calories: 310 kcal\nProtein: 12g\nCarbs: 42g\nFat: 10g",
        labelTitles: ["Dinner", "Vegetarian", "Meal Prep"],
      });
    }

    if (existingPlans.length === 0) {
      await createMealPlan("Weekly Meal Plan");
    }
    if (existingLists.length === 0) {
      await createShoppingList("Groceries");
    }
    if (!seeded) {
      await putOne("settings", { key: "seeded", value: true });
      await putOne("settings", { key: "schemaVersion", value: CURRENT_DB_VERSION });
    }
  })();
  return seedPromise;
}

async function resolveLabelIds(labelTitles: string[]): Promise<string[]> {
  const existing = await getAll<Label>("labels");
  const cleanTitles = [...new Set(labelTitles.map((t) => t.trim()).filter(Boolean))];
  const ids: string[] = [];

  for (const title of cleanTitles) {
    let found = existing.find((l) => l.title.toLowerCase() === title.toLowerCase());
    if (!found) {
      found = { id: newId(), title, groupId: null, color: null };
      await putOne("labels", found);
      existing.push(found);
    }
    ids.push(found.id);
  }
  return ids;
}

// Settings helpers
export async function getSetting<T>(key: string): Promise<T | undefined> {
  await ensureInitialized();
  const row = await getOne<{ key: string; value: T }>("settings", key);
  return row?.value;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  await putOne("settings", { key, value });
}

// Recipes
export async function listRecipes(opts?: {
  search?: string;
  folder?: RecipeFolder | "all";
  labelIds?: string[];
  pinnedOnly?: boolean;
  sort?: "newest" | "oldest" | "title" | "rating";
}): Promise<Recipe[]> {
  await ensureInitialized();
  const [rawRecipes, allLabels] = await Promise.all([
    getAll<StoredRecipe>("recipes"),
    getAll<Label>("labels"),
  ]);
  const labelMap = new Map(allLabels.map((l) => [l.id, l]));
  let recipes = rawRecipes.map((r) => normalizeStoredRecipe(r, labelMap));

  if (opts?.folder && opts.folder !== "all") {
    recipes = recipes.filter((r) => r.folder === opts.folder);
  }
  if (opts?.pinnedOnly) {
    recipes = recipes.filter((r) => r.pinned);
  }
  if (opts?.labelIds && opts.labelIds.length > 0) {
    recipes = recipes.filter((r) =>
      opts.labelIds!.every((lid) => r.labels.some((l) => l.id === lid))
    );
  }
  if (opts?.search && opts.search.trim()) {
    const tokens = opts.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    recipes = recipes.filter((r) => {
      const haystack = [
        r.title,
        r.description,
        r.ingredients,
        r.instructions,
        r.notes,
        r.source,
        r.labels.map((l) => l.title).join(" "),
      ]
        .join("\n")
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }

  const sort = opts?.sort || "newest";
  recipes.sort((a, b) => {
    if (sort === "oldest") return a.createdAt.localeCompare(b.createdAt);
    if (sort === "title") return a.title.localeCompare(b.title);
    if (sort === "rating") {
      return (b.rating ?? 0) - (a.rating ?? 0) || b.updatedAt.localeCompare(a.updatedAt);
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return recipes;
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  await ensureInitialized();
  const raw = await getOne<StoredRecipe>("recipes", id);
  if (!raw) return null;
  const labels = await getAll<Label>("labels");
  return normalizeStoredRecipe(raw, new Map(labels.map((l) => [l.id, l])));
}

async function createRecipeInternal(input: RecipeInput): Promise<Recipe> {
  const id = newId();
  const ts = nowIso();
  const labelIds = input.labelTitles ? await resolveLabelIds(input.labelTitles) : [];
  const stored: StoredRecipe = {
    id,
    title: input.title.trim(),
    description: input.description ?? "",
    yield: input.yield ?? "",
    prepTime: input.prepTime ?? "",
    cookTime: input.cookTime ?? "",
    totalTime: input.totalTime ?? "",
    source: input.source ?? "",
    url: input.url ?? "",
    folder: input.folder ?? "main",
    rating: input.rating ?? null,
    lastMadeAt: input.lastMadeAt ?? null,
    pinned: Boolean(input.pinned),
    ingredients: input.ingredients ?? "",
    instructions: input.instructions ?? "",
    notes: input.notes ?? "",
    nutrition: input.nutrition ?? "",
    images: input.images ?? [],
    labelIds,
    createdAt: ts,
    updatedAt: ts,
    schemaVersion: CURRENT_DB_VERSION,
  };
  await putOne("recipes", stored);
  const labels = await getAll<Label>("labels");
  return normalizeStoredRecipe(stored, new Map(labels.map((l) => [l.id, l])));
}

export async function createRecipe(input: RecipeInput): Promise<Recipe> {
  await ensureInitialized();
  return createRecipeInternal(input);
}

export async function updateRecipe(id: string, input: Partial<RecipeInput>): Promise<Recipe> {
  await ensureInitialized();
  const existing = await getOne<StoredRecipe>("recipes", id);
  if (!existing) throw new Error("Recipe not found");
  const labelIds =
    input.labelTitles !== undefined
      ? await resolveLabelIds(input.labelTitles)
      : existing.labelIds || [];
  const updated: StoredRecipe = {
    ...existing,
    title: (input.title ?? existing.title).trim(),
    description: input.description ?? existing.description,
    yield: input.yield ?? existing.yield,
    prepTime: input.prepTime ?? existing.prepTime,
    cookTime: input.cookTime ?? existing.cookTime,
    totalTime: input.totalTime ?? existing.totalTime,
    source: input.source ?? existing.source,
    url: input.url ?? existing.url,
    folder: input.folder ?? existing.folder,
    rating: input.rating !== undefined ? input.rating : existing.rating,
    lastMadeAt: input.lastMadeAt !== undefined ? input.lastMadeAt : existing.lastMadeAt,
    pinned: input.pinned !== undefined ? input.pinned : existing.pinned,
    ingredients: input.ingredients ?? existing.ingredients,
    instructions: input.instructions ?? existing.instructions,
    notes: input.notes ?? existing.notes,
    nutrition: input.nutrition ?? existing.nutrition,
    images: input.images ?? existing.images,
    labelIds,
    updatedAt: nowIso(),
    schemaVersion: CURRENT_DB_VERSION,
  };
  await putOne("recipes", updated);
  return (await getRecipe(id))!;
}

export async function cloneRecipe(id: string): Promise<Recipe> {
  const existing = await getRecipe(id);
  if (!existing) throw new Error("Recipe not found");
  return createRecipe({
    title: `${existing.title} (Copy)`,
    description: existing.description,
    yield: existing.yield,
    prepTime: existing.prepTime,
    cookTime: existing.cookTime,
    totalTime: existing.totalTime,
    source: existing.source,
    url: existing.url,
    folder: "main",
    rating: existing.rating,
    ingredients: existing.ingredients,
    instructions: existing.instructions,
    notes: existing.notes,
    nutrition: existing.nutrition,
    images: existing.images,
    labelTitles: existing.labels.map((l) => l.title),
  });
}

export async function deleteRecipes(ids: string[]): Promise<{ deleted: number }> {
  await ensureInitialized();
  await deleteMany("recipes", ids);
  return { deleted: ids.length };
}

// Labels & Groups
export async function listLabels(): Promise<Label[]> {
  await ensureInitialized();
  const [labels, recipes] = await Promise.all([
    getAll<Label>("labels"),
    getAll<StoredRecipe>("recipes"),
  ]);
  const counts = new Map<string, number>();
  for (const r of recipes) {
    for (const lid of r.labelIds || []) {
      counts.set(lid, (counts.get(lid) || 0) + 1);
    }
  }
  return labels
    .map((l) => ({ ...l, recipeCount: counts.get(l.id) || 0 }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function createLabel(
  title: string,
  groupId: string | null = null,
  color: string | null = null
): Promise<Label> {
  await ensureInitialized();
  const clean = title.trim();
  const labels = await getAll<Label>("labels");
  const existing = labels.find((l) => l.title.toLowerCase() === clean.toLowerCase());
  if (existing) {
    const next = {
      ...existing,
      groupId: groupId ?? existing.groupId,
      color: color ?? existing.color,
    };
    await putOne("labels", next);
    return (await listLabels()).find((l) => l.id === existing.id)!;
  }
  const created: Label = { id: newId(), title: clean, groupId, color };
  await putOne("labels", created);
  return (await listLabels()).find((l) => l.id === created.id)!;
}

export async function updateLabel(
  id: string,
  updates: { title?: string; groupId?: string | null; color?: string | null }
): Promise<Label> {
  await ensureInitialized();
  const existing = await getOne<Label>("labels", id);
  if (!existing) throw new Error("Label not found");
  const updated: Label = {
    ...existing,
    title: (updates.title ?? existing.title).trim(),
    groupId: updates.groupId !== undefined ? updates.groupId : existing.groupId,
    color: updates.color !== undefined ? updates.color : existing.color,
  };
  await putOne("labels", updated);
  return (await listLabels()).find((l) => l.id === id)!;
}

export async function mergeLabels(sourceId: string, targetId: string): Promise<void> {
  await ensureInitialized();
  const recipes = await getAll<StoredRecipe>("recipes");
  for (const r of recipes) {
    if (r.labelIds?.includes(sourceId)) {
      const nextIds = [...new Set(r.labelIds.map((id) => (id === sourceId ? targetId : id)))];
      await putOne("recipes", { ...r, labelIds: nextIds });
    }
  }
  await deleteMany("labels", [sourceId]);
}

export async function deleteLabel(id: string): Promise<void> {
  await ensureInitialized();
  const recipes = await getAll<StoredRecipe>("recipes");
  for (const r of recipes) {
    if (r.labelIds?.includes(id)) {
      await putOne("recipes", { ...r, labelIds: r.labelIds.filter((x) => x !== id) });
    }
  }
  await deleteMany("labels", [id]);
}

export async function listLabelGroups(): Promise<LabelGroup[]> {
  await ensureInitialized();
  const groups = await getAll<LabelGroup>("labelGroups");
  return groups.sort((a, b) => a.title.localeCompare(b.title));
}

export async function createLabelGroup(
  title: string,
  warnWhenNotPresent = false
): Promise<LabelGroup> {
  await ensureInitialized();
  const created: LabelGroup = { id: newId(), title: title.trim(), warnWhenNotPresent };
  await putOne("labelGroups", created);
  return created;
}

export async function deleteLabelGroup(id: string): Promise<void> {
  await ensureInitialized();
  const labels = await getAll<Label>("labels");
  for (const l of labels) {
    if (l.groupId === id) await putOne("labels", { ...l, groupId: null });
  }
  await deleteMany("labelGroups", [id]);
}

// Meal Plans
export async function listMealPlans(): Promise<MealPlan[]> {
  await ensureInitialized();
  const plans = await getAll<MealPlan>("mealPlans");
  return plans.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function createMealPlan(title: string, mealOrder?: string[]): Promise<MealPlan> {
  const created: MealPlan = {
    id: newId(),
    title: title.trim(),
    mealOrder: mealOrder?.length ? mealOrder : ["Breakfast", "Lunch", "Dinner", "Snacks"],
    createdAt: nowIso(),
  };
  await putOne("mealPlans", created);
  return created;
}

export async function updateMealPlan(
  id: string,
  updates: { title?: string; mealOrder?: string[] }
): Promise<MealPlan> {
  const existing = await getOne<MealPlan>("mealPlans", id);
  if (!existing) throw new Error("Meal plan not found");
  const updated: MealPlan = {
    ...existing,
    title: (updates.title ?? existing.title).trim(),
    mealOrder: updates.mealOrder ?? existing.mealOrder,
  };
  await putOne("mealPlans", updated);
  return updated;
}

export async function deleteMealPlan(id: string): Promise<void> {
  const items = await getAll<MealPlanItem>("mealPlanItems");
  await deleteMany(
    "mealPlanItems",
    items.filter((i) => i.mealPlanId === id).map((i) => i.id)
  );
  await deleteMany("mealPlans", [id]);
}

export async function listMealPlanItems(
  mealPlanId: string,
  startDate?: string,
  endDate?: string
): Promise<MealPlanItem[]> {
  await ensureInitialized();
  const [items, recipes] = await Promise.all([
    getAll<MealPlanItem>("mealPlanItems"),
    getAll<StoredRecipe>("recipes"),
  ]);
  const recipeMap = new Map(recipes.map((r) => [r.id, r]));

  return items
    .filter((i) => {
      if (i.mealPlanId !== mealPlanId) return false;
      if (startDate && i.scheduledDate < startDate) return false;
      if (endDate && i.scheduledDate > endDate) return false;
      return true;
    })
    .map((i) => {
      const linked = i.recipeId ? recipeMap.get(i.recipeId) : undefined;
      return {
        ...i,
        recipeTitle: linked?.title ?? null,
        recipeImage: linked?.images?.[0] ?? null,
      };
    })
    .sort(
      (a, b) =>
        a.scheduledDate.localeCompare(b.scheduledDate) || a.createdAt.localeCompare(b.createdAt)
    );
}

export async function createMealPlanItem(
  mealPlanId: string,
  input: { title: string; scheduledDate: string; meal: string; recipeId?: string | null; notes?: string }
): Promise<MealPlanItem> {
  const item: MealPlanItem = {
    id: newId(),
    mealPlanId,
    title: input.title.trim(),
    scheduledDate: input.scheduledDate,
    meal: input.meal,
    recipeId: input.recipeId ?? null,
    notes: input.notes ?? "",
    createdAt: nowIso(),
  };
  await putOne("mealPlanItems", item);
  return item;
}

export async function updateMealPlanItem(
  id: string,
  updates: Partial<{ title: string; scheduledDate: string; meal: string; notes: string }>
): Promise<MealPlanItem> {
  const existing = await getOne<MealPlanItem>("mealPlanItems", id);
  if (!existing) throw new Error("Meal plan item not found");
  const updated: MealPlanItem = {
    ...existing,
    title: (updates.title ?? existing.title).trim(),
    scheduledDate: updates.scheduledDate ?? existing.scheduledDate,
    meal: updates.meal ?? existing.meal,
    notes: updates.notes ?? existing.notes,
  };
  await putOne("mealPlanItems", updated);
  return updated;
}

export async function deleteMealPlanItem(id: string): Promise<void> {
  await deleteMany("mealPlanItems", [id]);
}

export async function exportMealPlanAsIcal(mealPlanId: string): Promise<{ filename: string; content: string }> {
  const plans = await listMealPlans();
  const plan = plans.find((p) => p.id === mealPlanId);
  if (!plan) throw new Error("Meal plan not found");
  const items = await listMealPlanItems(mealPlanId);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Edible-ish//Meal Plan//EN",
    `X-WR-CALNAME:${plan.title}`,
  ];
  for (const item of items) {
    const dt = item.scheduledDate.replace(/-/g, "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${item.id}@edible-ish`,
      `DTSTART;VALUE=DATE:${dt}`,
      `DTEND;VALUE=DATE:${dt}`,
      `SUMMARY:[${item.meal}] ${item.title}`,
      item.notes ? `DESCRIPTION:${item.notes.replace(/\n/g, "\\n")}` : "",
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return {
    filename: `${plan.title.replace(/[^a-z0-9-_]+/gi, "_")}.ics`,
    content: lines.filter(Boolean).join("\r\n"),
  };
}

// Shopping Lists
export async function listShoppingLists(): Promise<ShoppingList[]> {
  await ensureInitialized();
  const lists = await getAll<ShoppingList>("shoppingLists");
  return lists.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function createShoppingList(title: string): Promise<ShoppingList> {
  const created: ShoppingList = {
    id: newId(),
    title: title.trim(),
    categoryOrder: [...DEFAULT_CATEGORY_ORDER],
    ignoredItems: ["water"],
    createdAt: nowIso(),
  };
  await putOne("shoppingLists", created);
  return created;
}

export async function updateShoppingList(
  id: string,
  updates: { title?: string; categoryOrder?: string[]; ignoredItems?: string[] }
): Promise<ShoppingList> {
  const existing = await getOne<ShoppingList>("shoppingLists", id);
  if (!existing) throw new Error("Shopping list not found");
  const updated: ShoppingList = {
    ...existing,
    title: (updates.title ?? existing.title).trim(),
    categoryOrder: updates.categoryOrder ?? existing.categoryOrder,
    ignoredItems: updates.ignoredItems ?? existing.ignoredItems,
  };
  await putOne("shoppingLists", updated);
  return updated;
}

export async function deleteShoppingList(id: string): Promise<void> {
  const items = await getAll<ShoppingListItem>("shoppingListItems");
  await deleteMany(
    "shoppingListItems",
    items.filter((i) => i.shoppingListId === id).map((i) => i.id)
  );
  await deleteMany("shoppingLists", [id]);
}

export async function listShoppingListItems(shoppingListId: string): Promise<ShoppingListItem[]> {
  await ensureInitialized();
  const [items, recipes] = await Promise.all([
    getAll<ShoppingListItem>("shoppingListItems"),
    getAll<StoredRecipe>("recipes"),
  ]);
  const recipeMap = new Map(recipes.map((r) => [r.id, r]));
  return items
    .filter((i) => i.shoppingListId === shoppingListId)
    .map((i) => ({
      ...i,
      recipeTitle: i.recipeId ? recipeMap.get(i.recipeId)?.title ?? null : null,
    }))
    .sort(
      (a, b) => Number(a.completed) - Number(b.completed) || a.createdAt.localeCompare(b.createdAt)
    );
}

export async function addShoppingListItem(
  shoppingListId: string,
  input: { title: string; quantityText?: string; category?: string; recipeId?: string | null }
): Promise<ShoppingListItem> {
  const cleanTitle = input.title.trim();
  const category = input.category?.trim() || categorizeGroceryItem(cleanTitle);
  const items = await listShoppingListItems(shoppingListId);

  const existing = items.find(
    (i) => !i.completed && i.title.toLowerCase() === cleanTitle.toLowerCase()
  );
  if (existing) {
    const prevQty = existing.quantityText.trim();
    const nextQty = input.quantityText?.trim() || "";
    const mergedQty = prevQty && nextQty ? `${prevQty} + ${nextQty}` : prevQty || nextQty;
    const updated: ShoppingListItem = { ...existing, quantityText: mergedQty };
    await putOne("shoppingListItems", updated);
    return updated;
  }

  const created: ShoppingListItem = {
    id: newId(),
    shoppingListId,
    title: cleanTitle,
    quantityText: input.quantityText?.trim() || "",
    category,
    completed: false,
    recipeId: input.recipeId ?? null,
    createdAt: nowIso(),
  };
  await putOne("shoppingListItems", created);
  return created;
}

export async function addRecipeToShoppingList(
  shoppingListId: string,
  recipeId: string,
  selectedLines?: string[]
): Promise<ShoppingListItem[]> {
  const [list, recipe] = await Promise.all([
    getOne<ShoppingList>("shoppingLists", shoppingListId),
    getRecipe(recipeId),
  ]);
  if (!list || !recipe) return [];

  const ignored = new Set((list.ignoredItems || []).map((i) => i.toLowerCase().trim()));
  const parsed = parseIngredientLines(selectedLines ? selectedLines.join("\n") : recipe.ingredients);
  const added: ShoppingListItem[] = [];
  for (const item of parsed) {
    if (item.isHeader || !item.name) continue;
    if (ignored.has(item.name.toLowerCase())) continue;
    added.push(
      await addShoppingListItem(shoppingListId, {
        title: item.name,
        quantityText: item.quantityText,
        recipeId: recipe.id,
      })
    );
  }
  return added;
}

export async function updateShoppingListItem(
  id: string,
  updates: Partial<{ title: string; quantityText: string; category: string; completed: boolean }>
): Promise<ShoppingListItem> {
  const existing = await getOne<ShoppingListItem>("shoppingListItems", id);
  if (!existing) throw new Error("Shopping item not found");
  const updated: ShoppingListItem = {
    ...existing,
    title: (updates.title ?? existing.title).trim(),
    quantityText: updates.quantityText ?? existing.quantityText,
    category: updates.category ?? existing.category,
    completed: updates.completed !== undefined ? updates.completed : existing.completed,
  };
  await putOne("shoppingListItems", updated);
  return updated;
}

export async function deleteShoppingListItems(ids: string[]): Promise<void> {
  await deleteMany("shoppingListItems", ids);
}

export async function clearCompletedShoppingItems(shoppingListId: string): Promise<void> {
  const items = await getAll<ShoppingListItem>("shoppingListItems");
  await deleteMany(
    "shoppingListItems",
    items.filter((i) => i.shoppingListId === shoppingListId && i.completed).map((i) => i.id)
  );
}

// Search by Ingredients
export async function searchByIngredients(
  pantryItems: string[],
  includePartial = true
): Promise<IngredientMatchResult[]> {
  const pantry = pantryItems.map((p) => cleanIngredientName(p).toLowerCase()).filter(Boolean);
  if (pantry.length === 0) return [];

  const allRecipes = await listRecipes({ folder: "all" });
  const results: IngredientMatchResult[] = [];

  for (const recipe of allRecipes) {
    const parsed = parseIngredientLines(recipe.ingredients).filter((i) => !i.isHeader && i.name);
    if (parsed.length === 0) continue;

    const matchedIngredients: string[] = [];
    const missingIngredients: string[] = [];

    for (const ing of parsed) {
      const ingLower = ing.name.toLowerCase();
      const hit = pantry.some((p) => ingLower.includes(p) || p.includes(ingLower));
      if (hit) matchedIngredients.push(ing.raw);
      else missingIngredients.push(ing.raw);
    }

    if (matchedIngredients.length === 0) continue;
    if (!includePartial && missingIngredients.length > 0) continue;

    const matchScore = Math.round((matchedIngredients.length / parsed.length) * 100);
    results.push({
      recipe,
      matchScore,
      matchedCount: matchedIngredients.length,
      totalIngredients: parsed.length,
      matchedIngredients,
      missingIngredients,
    });
  }

  return results.sort(
    (a, b) =>
      b.matchScore - a.matchScore ||
      a.missingIngredients.length - b.missingIngredients.length ||
      b.matchedCount - a.matchedCount
  );
}

// Full Local-First Backup & Restore (versioned)
export async function exportFullBackupJson(): Promise<string> {
  await ensureInitialized();
  const [recipes, labels, labelGroups, mealPlans, mealPlanItems, shoppingLists, shoppingListItems] =
    await Promise.all([
      getAll<StoredRecipe>("recipes"),
      getAll<Label>("labels"),
      getAll<LabelGroup>("labelGroups"),
      getAll<MealPlan>("mealPlans"),
      getAll<MealPlanItem>("mealPlanItems"),
      getAll<ShoppingList>("shoppingLists"),
      getAll<ShoppingListItem>("shoppingListItems"),
    ]);

  return JSON.stringify(
    {
      app: "Edible-ish",
      schemaVersion: CURRENT_DB_VERSION,
      exportedAt: nowIso(),
      data: {
        recipes,
        labels,
        labelGroups,
        mealPlans,
        mealPlanItems,
        shoppingLists,
        shoppingListItems,
      },
    },
    null,
    2
  );
}

export async function restoreFullBackupJson(rawText: string): Promise<{ recipesRestored: number }> {
  const parsed = JSON.parse(rawText);
  if (parsed?.app !== "Edible-ish" || !parsed?.data) {
    throw new Error("Not an Edible-ish full backup file");
  }
  const d = parsed.data;
  for (const g of d.labelGroups || []) await putOne("labelGroups", g);
  for (const l of d.labels || []) await putOne("labels", l);
  for (const r of d.recipes || []) await putOne("recipes", r);
  for (const mp of d.mealPlans || []) await putOne("mealPlans", mp);
  for (const mpi of d.mealPlanItems || []) await putOne("mealPlanItems", mpi);
  for (const sl of d.shoppingLists || []) await putOne("shoppingLists", sl);
  for (const sli of d.shoppingListItems || []) await putOne("shoppingListItems", sli);
  return { recipesRestored: (d.recipes || []).length };
}

// Local image compression -> compact Data URL stored inside IndexedDB
export function compressImageToDataUrl(file: File, maxWidth = 1200): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(String(reader.result));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
