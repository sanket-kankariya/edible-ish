import express from "express";
import cors from "cors";
import multer from "multer";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  addRecipeToShoppingList,
  addShoppingListItem,
  clearCompletedShoppingListItems,
  cloneRecipe,
  createLabelGroup,
  createMealPlan,
  createMealPlanItem,
  createRecipe,
  createShoppingList,
  deleteLabel,
  deleteLabelGroup,
  deleteMealPlan,
  deleteMealPlanItem,
  deleteRecipes,
  deleteShoppingList,
  deleteShoppingListItems,
  getRecipeById,
  listLabelGroups,
  listLabels,
  listMealPlanItems,
  listMealPlans,
  listRecipes,
  listShoppingListItems,
  listShoppingLists,
  mergeLabels,
  searchRecipesByIngredients,
  updateLabel,
  updateMealPlan,
  updateMealPlanItem,
  updateRecipe,
  updateShoppingList,
  updateShoppingListItem,
  upsertLabel,
  UPLOADS_DIR,
} from "./db.js";
import { clipRecipeFromUrl } from "./clipper.js";
import {
  exportRecipesAsJsonLd,
  exportRecipesAsText,
  parseJsonImport,
  parsePaprikaArchive,
  parsePlainTextRecipes,
} from "./importers.js";
import { buildCookbookPdf } from "./pdf.js";

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use("/uploads", express.static(UPLOADS_DIR));

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase() || ".jpg";
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});
const uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
});
const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, name: "Edible-ish" });
});

// Recipes
app.get("/api/recipes", (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const folder =
    req.query.folder === "inbox" || req.query.folder === "main" || req.query.folder === "all"
      ? req.query.folder
      : undefined;
  const labelIds =
    typeof req.query.labelIds === "string" && req.query.labelIds
      ? req.query.labelIds.split(",").filter(Boolean)
      : undefined;
  const pinnedOnly = req.query.pinnedOnly === "true";
  const sort =
    req.query.sort === "oldest" || req.query.sort === "title" || req.query.sort === "rating"
      ? req.query.sort
      : "newest";

  res.json(listRecipes({ search, folder, labelIds, pinnedOnly, sort }));
});

app.get("/api/recipes/:id", (req, res) => {
  const recipe = getRecipeById(req.params.id);
  if (!recipe) return res.status(404).json({ error: "Recipe not found" });
  res.json(recipe);
});

app.post("/api/recipes", (req, res) => {
  if (!req.body?.title || typeof req.body.title !== "string") {
    return res.status(400).json({ error: "Title is required" });
  }
  const created = createRecipe(req.body);
  res.status(201).json(created);
});

app.put("/api/recipes/:id", (req, res) => {
  const updated = updateRecipe(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: "Recipe not found" });
  res.json(updated);
});

app.post("/api/recipes/:id/clone", (req, res) => {
  const cloned = cloneRecipe(req.params.id);
  if (!cloned) return res.status(404).json({ error: "Recipe not found" });
  res.status(201).json(cloned);
});

app.post("/api/recipes/bulk-delete", (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  const deleted = deleteRecipes(ids);
  res.json({ deleted });
});

// Image uploads (local or downloaded from clipped URL)
app.post("/api/uploads", uploadImage.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No image uploaded" });
  res.json({ url: `/uploads/${req.file.filename}` });
});

app.post("/api/uploads/from-url", async (req, res) => {
  try {
    const imageUrl = String(req.body?.imageUrl || "");
    const u = new URL(imageUrl);
    if (!["http:", "https:"].includes(u.protocol)) {
      return res.status(400).json({ error: "Invalid URL protocol" });
    }
    const resp = await fetch(imageUrl);
    if (!resp.ok) return res.status(400).json({ error: "Could not download image" });
    const ct = resp.headers.get("content-type") || "image/jpeg";
    if (!ct.startsWith("image/")) {
      return res.status(400).json({ error: "Remote URL is not an image" });
    }
    const ext = ct.includes("png") ? ".png" : ct.includes("webp") ? ".webp" : ".jpg";
    const filename = `${crypto.randomUUID()}${ext}`;
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length > 10 * 1024 * 1024) {
      return res.status(400).json({ error: "Image too large" });
    }
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
    res.json({ url: `/uploads/${filename}` });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Image download failed" });
  }
});

// Labels & Label Groups
app.get("/api/labels", (_req, res) => res.json(listLabels()));
app.post("/api/labels", (req, res) => {
  if (!req.body?.title) return res.status(400).json({ error: "Title required" });
  res.status(201).json(upsertLabel(req.body.title, req.body.groupId ?? null, req.body.color ?? null));
});
app.put("/api/labels/:id", (req, res) => {
  const updated = updateLabel(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: "Label not found" });
  res.json(updated);
});
app.post("/api/labels/merge", (req, res) => {
  if (!req.body?.sourceId || !req.body?.targetId) {
    return res.status(400).json({ error: "sourceId and targetId required" });
  }
  mergeLabels(String(req.body.sourceId), String(req.body.targetId));
  res.json({ ok: true });
});
app.delete("/api/labels/:id", (req, res) => {
  deleteLabel(req.params.id);
  res.json({ ok: true });
});

app.get("/api/label-groups", (_req, res) => res.json(listLabelGroups()));
app.post("/api/label-groups", (req, res) => {
  if (!req.body?.title) return res.status(400).json({ error: "Title required" });
  res.status(201).json(createLabelGroup(req.body.title, Boolean(req.body.warnWhenNotPresent)));
});
app.delete("/api/label-groups/:id", (req, res) => {
  deleteLabelGroup(req.params.id);
  res.json({ ok: true });
});

// Meal Plans
app.get("/api/meal-plans", (_req, res) => res.json(listMealPlans()));
app.post("/api/meal-plans", (req, res) => {
  if (!req.body?.title) return res.status(400).json({ error: "Title required" });
  res.status(201).json(createMealPlan(req.body.title, req.body.mealOrder));
});
app.put("/api/meal-plans/:id", (req, res) => {
  const updated = updateMealPlan(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: "Meal plan not found" });
  res.json(updated);
});
app.delete("/api/meal-plans/:id", (req, res) => {
  deleteMealPlan(req.params.id);
  res.json({ ok: true });
});

app.get("/api/meal-plans/:id/items", (req, res) => {
  const startDate = typeof req.query.startDate === "string" ? req.query.startDate : undefined;
  const endDate = typeof req.query.endDate === "string" ? req.query.endDate : undefined;
  res.json(listMealPlanItems(req.params.id, startDate, endDate));
});
app.post("/api/meal-plans/:id/items", (req, res) => {
  if (!req.body?.title || !req.body?.scheduledDate || !req.body?.meal) {
    return res.status(400).json({ error: "title, scheduledDate, and meal required" });
  }
  const item = createMealPlanItem({
    mealPlanId: req.params.id,
    title: req.body.title,
    scheduledDate: req.body.scheduledDate,
    meal: req.body.meal,
    recipeId: req.body.recipeId ?? null,
    notes: req.body.notes ?? "",
  });
  res.status(201).json(item);
});
app.put("/api/meal-plan-items/:id", (req, res) => {
  const updated = updateMealPlanItem(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: "Item not found" });
  res.json(updated);
});
app.delete("/api/meal-plan-items/:id", (req, res) => {
  deleteMealPlanItem(req.params.id);
  res.json({ ok: true });
});

app.get("/api/meal-plans/:id/ical", (req, res) => {
  const plan = listMealPlans().find((p) => p.id === req.params.id);
  if (!plan) return res.status(404).json({ error: "Meal plan not found" });
  const items = listMealPlanItems(plan.id);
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
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${plan.title.replace(/[^a-z0-9-_]+/gi, "_")}.ics"`);
  res.send(lines.filter(Boolean).join("\r\n"));
});

// Shopping Lists
app.get("/api/shopping-lists", (_req, res) => res.json(listShoppingLists()));
app.post("/api/shopping-lists", (req, res) => {
  if (!req.body?.title) return res.status(400).json({ error: "Title required" });
  res.status(201).json(createShoppingList(req.body.title));
});
app.put("/api/shopping-lists/:id", (req, res) => {
  const updated = updateShoppingList(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: "Shopping list not found" });
  res.json(updated);
});
app.delete("/api/shopping-lists/:id", (req, res) => {
  deleteShoppingList(req.params.id);
  res.json({ ok: true });
});

app.get("/api/shopping-lists/:id/items", (req, res) => {
  res.json(listShoppingListItems(req.params.id));
});
app.post("/api/shopping-lists/:id/items", (req, res) => {
  if (!req.body?.title) return res.status(400).json({ error: "Title required" });
  const item = addShoppingListItem({
    shoppingListId: req.params.id,
    title: req.body.title,
    quantityText: req.body.quantityText,
    category: req.body.category,
    recipeId: req.body.recipeId,
  });
  res.status(201).json(item);
});
app.post("/api/shopping-lists/:id/add-recipe", (req, res) => {
  if (!req.body?.recipeId) return res.status(400).json({ error: "recipeId required" });
  const added = addRecipeToShoppingList(
    req.params.id,
    String(req.body.recipeId),
    Array.isArray(req.body.selectedLines) ? req.body.selectedLines.map(String) : undefined
  );
  res.status(201).json(added);
});
app.post("/api/shopping-lists/:id/clear-completed", (req, res) => {
  clearCompletedShoppingListItems(req.params.id);
  res.json({ ok: true });
});
app.put("/api/shopping-list-items/:id", (req, res) => {
  const updated = updateShoppingListItem(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: "Item not found" });
  res.json(updated);
});
app.post("/api/shopping-list-items/bulk-delete", (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  deleteShoppingListItems(ids);
  res.json({ ok: true });
});

// Search by Ingredients
app.post("/api/search/by-ingredients", (req, res) => {
  const ingredients = Array.isArray(req.body?.ingredients)
    ? req.body.ingredients.map(String)
    : [];
  const includePartial = req.body?.includePartial !== false;
  res.json(searchRecipesByIngredients(ingredients, includePartial));
});

// URL Clipper
app.post("/api/clip", async (req, res) => {
  try {
    const url = String(req.body?.url || "").trim();
    if (!url) return res.status(400).json({ error: "URL is required" });
    const draft = await clipRecipeFromUrl(url);
    res.json(draft);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to clip URL" });
  }
});

// Importers
app.post("/api/import/json", (req, res) => {
  try {
    const text =
      typeof req.body?.content === "string"
        ? req.body.content
        : JSON.stringify(req.body?.data ?? req.body);
    const inputs = parseJsonImport(text);
    const created = inputs.map((inp) => createRecipe(inp));
    res.json({ imported: created.length, recipes: created });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Invalid JSON / JSON-LD" });
  }
});

app.post("/api/import/text", (req, res) => {
  try {
    const content = String(req.body?.content || "");
    if (!content.trim()) return res.status(400).json({ error: "Text content is empty" });
    const inputs = parsePlainTextRecipes(content);
    const created = inputs.map((inp) => createRecipe(inp));
    res.json({ imported: created.length, recipes: created });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to parse text" });
  }
});

app.post("/api/import/paprika", uploadMemory.single("file"), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "File required" });
    const inputs = parsePaprikaArchive(req.file.buffer);
    const created = inputs.map((inp) => createRecipe(inp));
    res.json({ imported: created.length, recipes: created });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Invalid Paprika archive" });
  }
});

// Exporters & Cookbook PDF Generator
app.get("/api/export/jsonld", (req, res) => {
  const ids =
    typeof req.query.ids === "string" && req.query.ids
      ? req.query.ids.split(",").filter(Boolean)
      : null;
  const recipes = ids
    ? ids.map((id) => getRecipeById(id)).filter((r): r is NonNullable<typeof r> => Boolean(r))
    : listRecipes({ folder: "all" });
  const payload = exportRecipesAsJsonLd(recipes);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="edible-ish-export.json"');
  res.send(JSON.stringify(payload, null, 2));
});

app.get("/api/export/text", (req, res) => {
  const ids =
    typeof req.query.ids === "string" && req.query.ids
      ? req.query.ids.split(",").filter(Boolean)
      : null;
  const recipes = ids
    ? ids.map((id) => getRecipeById(id)).filter((r): r is NonNullable<typeof r> => Boolean(r))
    : listRecipes({ folder: "all" });
  const txt = exportRecipesAsText(recipes);
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="edible-ish-export.txt"');
  res.send(txt);
});

app.post("/api/export/pdf", async (req, res) => {
  try {
    const recipeIds: string[] | undefined = Array.isArray(req.body?.recipeIds)
      ? req.body.recipeIds.map(String)
      : undefined;
    const labelIds: string[] | undefined = Array.isArray(req.body?.labelIds)
      ? req.body.labelIds.map(String)
      : undefined;

    let recipes = recipeIds?.length
      ? recipeIds
          .map((id) => getRecipeById(id))
          .filter((r): r is NonNullable<typeof r> => Boolean(r))
      : listRecipes({ folder: "main", labelIds: labelIds?.length ? labelIds : undefined });

    if (recipes.length === 0) {
      return res.status(400).json({ error: "No matching recipes to export" });
    }

    const pdfBuffer = await buildCookbookPdf(recipes, {
      title: req.body?.title,
      subtitle: req.body?.subtitle,
      includeImages: req.body?.includeImages !== false,
    });

    const filename =
      recipes.length === 1
        ? `${recipes[0].title.replace(/[^a-z0-9-_]+/gi, "_")}.pdf`
        : `${(req.body?.title || "cookbook").replace(/[^a-z0-9-_]+/gi, "_")}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to generate PDF" });
  }
});

// Serve production Vite build when --prod is passed or dist exists in production
const distDir = path.resolve(process.cwd(), "dist");
if (process.argv.includes("--prod") && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get("*splat", (_req, res) => {
    res.sendFile(path.join(distDir, "index.html"));
  });
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Edible-ish API listening on http://localhost:${PORT}`);
});
