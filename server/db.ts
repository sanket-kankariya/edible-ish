import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_CATEGORY_ORDER, categorizeGroceryItem } from "../shared/grocery.js";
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
} from "../shared/types.js";
import { cleanIngredientName, parseIngredientLines } from "../shared/units.js";

const DATA_DIR = path.resolve(process.cwd(), "data");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, "edible-ish.db"));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS recipes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    yield TEXT NOT NULL DEFAULT '',
    prep_time TEXT NOT NULL DEFAULT '',
    cook_time TEXT NOT NULL DEFAULT '',
    total_time TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    folder TEXT NOT NULL DEFAULT 'main',
    rating INTEGER,
    last_made_at TEXT,
    pinned INTEGER NOT NULL DEFAULT 0,
    ingredients TEXT NOT NULL DEFAULT '',
    instructions TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    images_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE VIRTUAL TABLE IF NOT EXISTS recipes_fts USING fts5(
    recipe_id UNINDEXED,
    title,
    description,
    ingredients,
    instructions,
    notes,
    source
  );

  CREATE TABLE IF NOT EXISTS label_groups (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL UNIQUE,
    warn_when_not_present INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS labels (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL UNIQUE COLLATE NOCASE,
    group_id TEXT REFERENCES label_groups(id) ON DELETE SET NULL,
    color TEXT
  );

  CREATE TABLE IF NOT EXISTS recipe_labels (
    recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
    PRIMARY KEY (recipe_id, label_id)
  );

  CREATE TABLE IF NOT EXISTS meal_plans (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    meal_order_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS meal_plan_items (
    id TEXT PRIMARY KEY,
    meal_plan_id TEXT NOT NULL REFERENCES meal_plans(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    scheduled_date TEXT NOT NULL,
    meal TEXT NOT NULL,
    recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shopping_lists (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category_order_json TEXT NOT NULL,
    ignored_items_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shopping_list_items (
    id TEXT PRIMARY KEY,
    shopping_list_id TEXT NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    quantity_text TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Other',
    completed INTEGER NOT NULL DEFAULT 0,
    recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  );
`);

function newId(): string {
  return crypto.randomUUID();
}

function nowIso(): string {
  return new Date().toISOString();
}

function syncRecipeFts(recipeId: string) {
  const row = db
    .prepare(
      "SELECT id, title, description, ingredients, instructions, notes, source FROM recipes WHERE id = ?"
    )
    .get(recipeId) as Record<string, string> | undefined;
  db.prepare("DELETE FROM recipes_fts WHERE recipe_id = ?").run(recipeId);
  if (row) {
    db.prepare(
      "INSERT INTO recipes_fts (recipe_id, title, description, ingredients, instructions, notes, source) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(
      row.id,
      row.title,
      row.description,
      row.ingredients,
      row.instructions,
      row.notes,
      row.source
    );
  }
}

function getLabelsForRecipe(recipeId: string): Label[] {
  const rows = db
    .prepare(
      `SELECT l.id, l.title, l.group_id, l.color
       FROM labels l
       JOIN recipe_labels rl ON rl.label_id = l.id
       WHERE rl.recipe_id = ?
       ORDER BY l.title COLLATE NOCASE ASC`
    )
    .all(recipeId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    groupId: r.group_id ? String(r.group_id) : null,
    color: r.color ? String(r.color) : null,
  }));
}

function hydrateRecipe(row: Record<string, unknown>): Recipe {
  let images: string[] = [];
  try {
    images = JSON.parse(String(row.images_json || "[]"));
  } catch {
    images = [];
  }
  const id = String(row.id);
  return {
    id,
    title: String(row.title),
    description: String(row.description || ""),
    yield: String(row.yield || ""),
    prepTime: String(row.prep_time || ""),
    cookTime: String(row.cook_time || ""),
    totalTime: String(row.total_time || ""),
    source: String(row.source || ""),
    url: String(row.url || ""),
    folder: (row.folder === "inbox" ? "inbox" : "main") as RecipeFolder,
    rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : null,
    lastMadeAt: row.last_made_at ? String(row.last_made_at) : null,
    pinned: Boolean(row.pinned),
    ingredients: String(row.ingredients || ""),
    instructions: String(row.instructions || ""),
    notes: String(row.notes || ""),
    images,
    labels: getLabelsForRecipe(id),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function setRecipeLabels(recipeId: string, labelTitles: string[]) {
  db.prepare("DELETE FROM recipe_labels WHERE recipe_id = ?").run(recipeId);
  const cleanTitles = [...new Set(labelTitles.map((t) => t.trim()).filter(Boolean))];
  for (const title of cleanTitles) {
    let label = db
      .prepare("SELECT id FROM labels WHERE title = ? COLLATE NOCASE")
      .get(title) as { id: string } | undefined;
    if (!label) {
      const lid = newId();
      db.prepare("INSERT INTO labels (id, title) VALUES (?, ?)").run(lid, title);
      label = { id: lid };
    }
    db.prepare(
      "INSERT OR IGNORE INTO recipe_labels (recipe_id, label_id) VALUES (?, ?)"
    ).run(recipeId, label.id);
  }
}

export function listRecipes(opts?: {
  search?: string;
  folder?: RecipeFolder | "all";
  labelIds?: string[];
  pinnedOnly?: boolean;
  sort?: "newest" | "oldest" | "title" | "rating";
}): Recipe[] {
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (opts?.folder && opts.folder !== "all") {
    where.push("r.folder = ?");
    params.push(opts.folder);
  }
  if (opts?.pinnedOnly) {
    where.push("r.pinned = 1");
  }
  if (opts?.labelIds && opts.labelIds.length > 0) {
    const placeholders = opts.labelIds.map(() => "?").join(",");
    where.push(
      `r.id IN (SELECT recipe_id FROM recipe_labels WHERE label_id IN (${placeholders}) GROUP BY recipe_id HAVING COUNT(DISTINCT label_id) = ?)`
    );
    params.push(...opts.labelIds, opts.labelIds.length);
  }

  let joinFts = "";
  if (opts?.search && opts.search.trim()) {
    const tokens = opts.search
      .trim()
      .replace(/["'*]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => `"${t}"*`);
    if (tokens.length > 0) {
      joinFts = "JOIN recipes_fts f ON f.recipe_id = r.id";
      where.push("recipes_fts MATCH ?");
      params.push(tokens.join(" AND "));
    }
  }

  let orderBy = "r.updated_at DESC";
  if (opts?.sort === "oldest") orderBy = "r.created_at ASC";
  else if (opts?.sort === "title") orderBy = "r.title COLLATE NOCASE ASC";
  else if (opts?.sort === "rating") orderBy = "COALESCE(r.rating, 0) DESC, r.updated_at DESC";

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const sql = `SELECT r.* FROM recipes r ${joinFts} ${whereSql} ORDER BY ${orderBy}`;
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map(hydrateRecipe);
}

export function getRecipeById(id: string): Recipe | null {
  const row = db
    .prepare("SELECT * FROM recipes WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  return row ? hydrateRecipe(row) : null;
}

export function createRecipe(input: RecipeInput): Recipe {
  const id = newId();
  const ts = nowIso();
  db.prepare(
    `INSERT INTO recipes (
      id, title, description, yield, prep_time, cook_time, total_time,
      source, url, folder, rating, last_made_at, pinned,
      ingredients, instructions, notes, images_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.title.trim(),
    input.description ?? "",
    input.yield ?? "",
    input.prepTime ?? "",
    input.cookTime ?? "",
    input.totalTime ?? "",
    input.source ?? "",
    input.url ?? "",
    input.folder ?? "main",
    input.rating ?? null,
    input.lastMadeAt ?? null,
    input.pinned ? 1 : 0,
    input.ingredients ?? "",
    input.instructions ?? "",
    input.notes ?? "",
    JSON.stringify(input.images ?? []),
    ts,
    ts
  );
  if (input.labelTitles) {
    setRecipeLabels(id, input.labelTitles);
  }
  syncRecipeFts(id);
  return getRecipeById(id)!;
}

export function updateRecipe(id: string, input: Partial<RecipeInput>): Recipe | null {
  const existing = getRecipeById(id);
  if (!existing) return null;
  const ts = nowIso();
  db.prepare(
    `UPDATE recipes SET
      title = ?, description = ?, yield = ?, prep_time = ?, cook_time = ?, total_time = ?,
      source = ?, url = ?, folder = ?, rating = ?, last_made_at = ?, pinned = ?,
      ingredients = ?, instructions = ?, notes = ?, images_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    (input.title ?? existing.title).trim(),
    input.description ?? existing.description,
    input.yield ?? existing.yield,
    input.prepTime ?? existing.prepTime,
    input.cookTime ?? existing.cookTime,
    input.totalTime ?? existing.totalTime,
    input.source ?? existing.source,
    input.url ?? existing.url,
    input.folder ?? existing.folder,
    input.rating !== undefined ? input.rating : existing.rating,
    input.lastMadeAt !== undefined ? input.lastMadeAt : existing.lastMadeAt,
    input.pinned !== undefined ? (input.pinned ? 1 : 0) : existing.pinned ? 1 : 0,
    input.ingredients ?? existing.ingredients,
    input.instructions ?? existing.instructions,
    input.notes ?? existing.notes,
    JSON.stringify(input.images ?? existing.images),
    ts,
    id
  );
  if (input.labelTitles !== undefined) {
    setRecipeLabels(id, input.labelTitles);
  }
  syncRecipeFts(id);
  return getRecipeById(id);
}

export function deleteRecipes(ids: string[]): number {
  let deleted = 0;
  for (const id of ids) {
    const res = db.prepare("DELETE FROM recipes WHERE id = ?").run(id);
    db.prepare("DELETE FROM recipes_fts WHERE recipe_id = ?").run(id);
    deleted += Number(res.changes || 0);
  }
  return deleted;
}

export function cloneRecipe(id: string): Recipe | null {
  const existing = getRecipeById(id);
  if (!existing) return null;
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
    images: existing.images,
    labelTitles: existing.labels.map((l) => l.title),
  });
}

// Labels & Groups
export function listLabels(): Label[] {
  const rows = db
    .prepare(
      `SELECT l.id, l.title, l.group_id, l.color, COUNT(rl.recipe_id) AS recipe_count
       FROM labels l
       LEFT JOIN recipe_labels rl ON rl.label_id = l.id
       GROUP BY l.id
       ORDER BY l.title COLLATE NOCASE ASC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    groupId: r.group_id ? String(r.group_id) : null,
    color: r.color ? String(r.color) : null,
    recipeCount: Number(r.recipe_count || 0),
  }));
}

export function upsertLabel(title: string, groupId?: string | null, color?: string | null): Label {
  const clean = title.trim();
  const existing = db
    .prepare("SELECT id FROM labels WHERE title = ? COLLATE NOCASE")
    .get(clean) as { id: string } | undefined;
  if (existing) {
    db.prepare("UPDATE labels SET group_id = COALESCE(?, group_id), color = COALESCE(?, color) WHERE id = ?").run(
      groupId ?? null,
      color ?? null,
      existing.id
    );
    return listLabels().find((l) => l.id === existing.id)!;
  }
  const id = newId();
  db.prepare("INSERT INTO labels (id, title, group_id, color) VALUES (?, ?, ?, ?)").run(
    id,
    clean,
    groupId ?? null,
    color ?? null
  );
  return listLabels().find((l) => l.id === id)!;
}

export function updateLabel(
  id: string,
  updates: { title?: string; groupId?: string | null; color?: string | null }
): Label | null {
  const existing = db.prepare("SELECT * FROM labels WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!existing) return null;
  db.prepare("UPDATE labels SET title = ?, group_id = ?, color = ? WHERE id = ?").run(
    (updates.title ?? String(existing.title)).trim(),
    updates.groupId !== undefined ? updates.groupId : (existing.group_id as string | null),
    updates.color !== undefined ? updates.color : (existing.color as string | null),
    id
  );
  return listLabels().find((l) => l.id === id) ?? null;
}

export function mergeLabels(sourceId: string, targetId: string) {
  db.prepare(
    "INSERT OR IGNORE INTO recipe_labels (recipe_id, label_id) SELECT recipe_id, ? FROM recipe_labels WHERE label_id = ?"
  ).run(targetId, sourceId);
  db.prepare("DELETE FROM labels WHERE id = ?").run(sourceId);
}

export function deleteLabel(id: string) {
  db.prepare("DELETE FROM labels WHERE id = ?").run(id);
}

export function listLabelGroups(): LabelGroup[] {
  const rows = db
    .prepare("SELECT * FROM label_groups ORDER BY title COLLATE NOCASE ASC")
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    warnWhenNotPresent: Boolean(r.warn_when_not_present),
  }));
}

export function createLabelGroup(title: string, warnWhenNotPresent = false): LabelGroup {
  const id = newId();
  db.prepare(
    "INSERT INTO label_groups (id, title, warn_when_not_present) VALUES (?, ?, ?)"
  ).run(id, title.trim(), warnWhenNotPresent ? 1 : 0);
  return { id, title: title.trim(), warnWhenNotPresent };
}

export function deleteLabelGroup(id: string) {
  db.prepare("DELETE FROM label_groups WHERE id = ?").run(id);
}

// Meal Plans
export function listMealPlans(): MealPlan[] {
  const rows = db
    .prepare("SELECT * FROM meal_plans ORDER BY created_at ASC")
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    mealOrder: JSON.parse(String(r.meal_order_json)),
    createdAt: String(r.created_at),
  }));
}

export function createMealPlan(title: string, mealOrder?: string[]): MealPlan {
  const id = newId();
  const ts = nowIso();
  const order = mealOrder?.length ? mealOrder : ["Breakfast", "Lunch", "Dinner", "Snacks"];
  db.prepare(
    "INSERT INTO meal_plans (id, title, meal_order_json, created_at) VALUES (?, ?, ?, ?)"
  ).run(id, title.trim(), JSON.stringify(order), ts);
  return { id, title: title.trim(), mealOrder: order, createdAt: ts };
}

export function updateMealPlan(id: string, updates: { title?: string; mealOrder?: string[] }): MealPlan | null {
  const existing = listMealPlans().find((m) => m.id === id);
  if (!existing) return null;
  const nextTitle = (updates.title ?? existing.title).trim();
  const nextOrder = updates.mealOrder ?? existing.mealOrder;
  db.prepare("UPDATE meal_plans SET title = ?, meal_order_json = ? WHERE id = ?").run(
    nextTitle,
    JSON.stringify(nextOrder),
    id
  );
  return { ...existing, title: nextTitle, mealOrder: nextOrder };
}

export function deleteMealPlan(id: string) {
  db.prepare("DELETE FROM meal_plans WHERE id = ?").run(id);
}

export function listMealPlanItems(mealPlanId: string, startDate?: string, endDate?: string): MealPlanItem[] {
  const where = ["mpi.meal_plan_id = ?"];
  const params: string[] = [mealPlanId];
  if (startDate) {
    where.push("mpi.scheduled_date >= ?");
    params.push(startDate);
  }
  if (endDate) {
    where.push("mpi.scheduled_date <= ?");
    params.push(endDate);
  }
  const rows = db
    .prepare(
      `SELECT mpi.*, r.title AS recipe_title, r.images_json AS recipe_images_json
       FROM meal_plan_items mpi
       LEFT JOIN recipes r ON r.id = mpi.recipe_id
       WHERE ${where.join(" AND ")}
       ORDER BY mpi.scheduled_date ASC, mpi.created_at ASC`
    )
    .all(...params) as Array<Record<string, unknown>>;
  return rows.map((r) => {
    let recipeImage: string | null = null;
    try {
      const imgs = JSON.parse(String(r.recipe_images_json || "[]"));
      recipeImage = imgs[0] || null;
    } catch {
      recipeImage = null;
    }
    return {
      id: String(r.id),
      mealPlanId: String(r.meal_plan_id),
      title: String(r.title),
      scheduledDate: String(r.scheduled_date),
      meal: String(r.meal),
      recipeId: r.recipe_id ? String(r.recipe_id) : null,
      recipeTitle: r.recipe_title ? String(r.recipe_title) : null,
      recipeImage,
      notes: String(r.notes || ""),
      createdAt: String(r.created_at),
    };
  });
}

export function createMealPlanItem(input: {
  mealPlanId: string;
  title: string;
  scheduledDate: string;
  meal: string;
  recipeId?: string | null;
  notes?: string;
}): MealPlanItem {
  const id = newId();
  const ts = nowIso();
  db.prepare(
    `INSERT INTO meal_plan_items (id, meal_plan_id, title, scheduled_date, meal, recipe_id, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.mealPlanId,
    input.title.trim(),
    input.scheduledDate,
    input.meal,
    input.recipeId ?? null,
    input.notes ?? "",
    ts
  );
  return listMealPlanItems(input.mealPlanId).find((i) => i.id === id)!;
}

export function updateMealPlanItem(
  id: string,
  updates: Partial<{ title: string; scheduledDate: string; meal: string; notes: string }>
): MealPlanItem | null {
  const row = db.prepare("SELECT * FROM meal_plan_items WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  db.prepare(
    "UPDATE meal_plan_items SET title = ?, scheduled_date = ?, meal = ?, notes = ? WHERE id = ?"
  ).run(
    (updates.title ?? String(row.title)).trim(),
    updates.scheduledDate ?? String(row.scheduled_date),
    updates.meal ?? String(row.meal),
    updates.notes ?? String(row.notes || ""),
    id
  );
  return listMealPlanItems(String(row.meal_plan_id)).find((i) => i.id === id) ?? null;
}

export function deleteMealPlanItem(id: string) {
  db.prepare("DELETE FROM meal_plan_items WHERE id = ?").run(id);
}

// Shopping Lists
export function listShoppingLists(): ShoppingList[] {
  const rows = db
    .prepare("SELECT * FROM shopping_lists ORDER BY created_at ASC")
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    categoryOrder: JSON.parse(String(r.category_order_json)),
    ignoredItems: JSON.parse(String(r.ignored_items_json || "[]")),
    createdAt: String(r.created_at),
  }));
}

export function createShoppingList(title: string): ShoppingList {
  const id = newId();
  const ts = nowIso();
  db.prepare(
    "INSERT INTO shopping_lists (id, title, category_order_json, ignored_items_json, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(id, title.trim(), JSON.stringify(DEFAULT_CATEGORY_ORDER), JSON.stringify(["water"]), ts);
  return listShoppingLists().find((s) => s.id === id)!;
}

export function updateShoppingList(
  id: string,
  updates: { title?: string; categoryOrder?: string[]; ignoredItems?: string[] }
): ShoppingList | null {
  const existing = listShoppingLists().find((s) => s.id === id);
  if (!existing) return null;
  const next = {
    title: (updates.title ?? existing.title).trim(),
    categoryOrder: updates.categoryOrder ?? existing.categoryOrder,
    ignoredItems: updates.ignoredItems ?? existing.ignoredItems,
  };
  db.prepare(
    "UPDATE shopping_lists SET title = ?, category_order_json = ?, ignored_items_json = ? WHERE id = ?"
  ).run(
    next.title,
    JSON.stringify(next.categoryOrder),
    JSON.stringify(next.ignoredItems),
    id
  );
  return { ...existing, ...next };
}

export function deleteShoppingList(id: string) {
  db.prepare("DELETE FROM shopping_lists WHERE id = ?").run(id);
}

export function listShoppingListItems(shoppingListId: string): ShoppingListItem[] {
  const rows = db
    .prepare(
      `SELECT sli.*, r.title AS recipe_title
       FROM shopping_list_items sli
       LEFT JOIN recipes r ON r.id = sli.recipe_id
       WHERE sli.shopping_list_id = ?
       ORDER BY sli.completed ASC, sli.created_at ASC`
    )
    .all(shoppingListId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    shoppingListId: String(r.shopping_list_id),
    title: String(r.title),
    quantityText: String(r.quantity_text || ""),
    category: String(r.category || "Other"),
    completed: Boolean(r.completed),
    recipeId: r.recipe_id ? String(r.recipe_id) : null,
    recipeTitle: r.recipe_title ? String(r.recipe_title) : null,
    createdAt: String(r.created_at),
  }));
}

export function addShoppingListItem(input: {
  shoppingListId: string;
  title: string;
  quantityText?: string;
  category?: string;
  recipeId?: string | null;
}): ShoppingListItem {
  const list = listShoppingLists().find((s) => s.id === input.shoppingListId);
  const cleanTitle = input.title.trim();
  const category = input.category?.trim() || categorizeGroceryItem(cleanTitle);

  // Combine matching uncompleted item on the same list
  const existing = db
    .prepare(
      `SELECT * FROM shopping_list_items
       WHERE shopping_list_id = ? AND completed = 0 AND LOWER(title) = LOWER(?)`
    )
    .get(input.shoppingListId, cleanTitle) as Record<string, unknown> | undefined;

  if (existing && list) {
    const prevQty = String(existing.quantity_text || "").trim();
    const nextQty = input.quantityText?.trim() || "";
    const mergedQty =
      prevQty && nextQty ? `${prevQty} + ${nextQty}` : prevQty || nextQty;
    db.prepare("UPDATE shopping_list_items SET quantity_text = ? WHERE id = ?").run(
      mergedQty,
      String(existing.id)
    );
    return listShoppingListItems(input.shoppingListId).find(
      (i) => i.id === String(existing.id)
    )!;
  }

  const id = newId();
  const ts = nowIso();
  db.prepare(
    `INSERT INTO shopping_list_items (id, shopping_list_id, title, quantity_text, category, completed, recipe_id, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(
    id,
    input.shoppingListId,
    cleanTitle,
    input.quantityText?.trim() || "",
    category,
    input.recipeId ?? null,
    ts
  );
  return listShoppingListItems(input.shoppingListId).find((i) => i.id === id)!;
}

export function addRecipeToShoppingList(
  shoppingListId: string,
  recipeId: string,
  selectedLines?: string[]
): ShoppingListItem[] {
  const list = listShoppingLists().find((s) => s.id === shoppingListId);
  const recipe = getRecipeById(recipeId);
  if (!list || !recipe) return [];

  const ignored = new Set(list.ignoredItems.map((i) => i.toLowerCase().trim()));
  const parsed = parseIngredientLines(
    selectedLines ? selectedLines.join("\n") : recipe.ingredients
  );
  const added: ShoppingListItem[] = [];
  for (const item of parsed) {
    if (item.isHeader || !item.name) continue;
    const lower = item.name.toLowerCase();
    if (ignored.has(lower)) continue;
    added.push(
      addShoppingListItem({
        shoppingListId,
        title: item.name,
        quantityText: item.quantityText,
        recipeId: recipe.id,
      })
    );
  }
  return added;
}

export function updateShoppingListItem(
  id: string,
  updates: Partial<{ title: string; quantityText: string; category: string; completed: boolean }>
): ShoppingListItem | null {
  const row = db.prepare("SELECT * FROM shopping_list_items WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  db.prepare(
    "UPDATE shopping_list_items SET title = ?, quantity_text = ?, category = ?, completed = ? WHERE id = ?"
  ).run(
    (updates.title ?? String(row.title)).trim(),
    updates.quantityText ?? String(row.quantity_text || ""),
    updates.category ?? String(row.category || "Other"),
    updates.completed !== undefined ? (updates.completed ? 1 : 0) : Number(row.completed),
    id
  );
  return (
    listShoppingListItems(String(row.shopping_list_id)).find((i) => i.id === id) ?? null
  );
}

export function deleteShoppingListItems(ids: string[]) {
  for (const id of ids) {
    db.prepare("DELETE FROM shopping_list_items WHERE id = ?").run(id);
  }
}

export function clearCompletedShoppingListItems(shoppingListId: string) {
  db.prepare(
    "DELETE FROM shopping_list_items WHERE shopping_list_id = ? AND completed = 1"
  ).run(shoppingListId);
}

// Search by Ingredients ("What's in my fridge?")
export function searchRecipesByIngredients(
  pantryItems: string[],
  includePartial = true
): IngredientMatchResult[] {
  const pantry = pantryItems
    .map((p) => cleanIngredientName(p).toLowerCase())
    .filter(Boolean);
  if (pantry.length === 0) return [];

  const allRecipes = listRecipes({ folder: "main" });
  const results: IngredientMatchResult[] = [];

  for (const recipe of allRecipes) {
    const parsed = parseIngredientLines(recipe.ingredients).filter(
      (i) => !i.isHeader && i.name
    );
    if (parsed.length === 0) continue;

    const matchedIngredients: string[] = [];
    const missingIngredients: string[] = [];

    for (const ing of parsed) {
      const ingLower = ing.name.toLowerCase();
      const hit = pantry.some(
        (p) => ingLower.includes(p) || p.includes(ingLower)
      );
      if (hit) {
        matchedIngredients.push(ing.raw);
      } else {
        missingIngredients.push(ing.raw);
      }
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

// Seed initial starter data if empty
export function ensureSeedData() {
  const recipeCount = (
    db.prepare("SELECT COUNT(*) AS cnt FROM recipes").get() as { cnt: number }
  ).cnt;
  if (recipeCount === 0) {
    createRecipe({
      title: "Quick Garlic Butter Pasta",
      description: "Simple 15-minute weeknight pantry pasta with garlic, parmesan, and parsley.",
      yield: "2 servings",
      prepTime: "5 mins",
      cookTime: "10 mins",
      totalTime: "15 mins",
      source: "Starter Kitchen",
      rating: 5,
      ingredients: [
        "8 oz spaghetti",
        "3 tbsp butter",
        "4 cloves garlic, minced",
        "1/4 tsp red pepper flakes",
        "1/2 cup parmesan cheese, grated",
        "2 tbsp fresh parsley, chopped",
        "1/2 tsp salt",
      ].join("\n"),
      instructions: [
        "Boil salted water and cook spaghetti for 8 minutes until al dente, reserving 1/2 cup pasta water.",
        "Melt butter over medium-low heat and sauté garlic and red pepper flakes for 2 minutes until fragrant.",
        "Toss drained pasta with garlic butter, parmesan, and a splash of pasta water until glossy.",
        "Top with parsley and serve immediately.",
      ].join("\n"),
      notes: "Try adding lemon zest or sautéed spinach if you have it on hand.",
      labelTitles: ["Quick", "Pasta", "Vegetarian"],
    });

    createRecipe({
      title: "Crispy Chickpea & Veggie Sheet Pan",
      description: "Roast whatever vegetables you have with spiced chickpeas on one tray.",
      yield: "4 servings",
      prepTime: "10 mins",
      cookTime: "25 mins",
      totalTime: "35 mins",
      source: "Starter Kitchen",
      rating: 4,
      ingredients: [
        "2 cans chickpeas, drained and patted dry",
        "2 tbsp olive oil",
        "1 tsp smoked paprika",
        "1 tsp cumin",
        "1 bell pepper, sliced",
        "1 zucchini, chopped",
        "1 red onion, wedged",
        "1/2 tsp salt",
      ].join("\n"),
      instructions: [
        "Preheat oven to 425°F.",
        "Toss chickpeas and vegetables on a baking sheet with olive oil, smoked paprika, cumin, and salt.",
        "Roast for 25 minutes until chickpeas are crisp and veggies are browned.",
      ].join("\n"),
      notes: "Great over rice or tucked into warm pita with yogurt sauce.",
      labelTitles: ["Dinner", "Vegetarian", "Meal Prep"],
    });
  }

  if (listMealPlans().length === 0) {
    createMealPlan("Weekly Meal Plan");
  }
  if (listShoppingLists().length === 0) {
    createShoppingList("Groceries");
  }
}

ensureSeedData();
