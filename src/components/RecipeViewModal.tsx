import React, { useEffect, useState } from "react";
import {
  CalendarPlus,
  Check,
  ChefHat,
  ChevronDown,
  Copy,
  Edit,
  ExternalLink,
  FileDown,
  Pin,
  Printer,
  ShoppingCart,
  Star,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import type { MealPlan, Recipe, ShoppingList } from "@shared/types";
import {
  convertInstructionTemperatures,
  extractTimersFromText,
  scaleAndConvertIngredientLine,
  type UnitSystem,
} from "@shared/units";
import {
  INGREDIENT_SECTIONS,
  INSTRUCTION_SECTIONS,
  extractSectionTitle,
  isSectionHeaderLine,
  parseStructuredText,
} from "@shared/recipeSections";
import { api } from "../api";

export const RecipeViewModal: React.FC<{
  recipe: Recipe;
  shoppingLists: ShoppingList[];
  mealPlans: MealPlan[];
  onClose: () => void;
  onEdit: (r: Recipe) => void;
  onUpdated: (r: Recipe) => void;
  onDeleted: (id: string) => void;
  onCloned: (r: Recipe) => void;
  onStartTimer: (label: string, seconds: number) => void;
  onNotify: (msg: string) => void;
}> = ({
  recipe,
  shoppingLists,
  mealPlans,
  onClose,
  onEdit,
  onUpdated,
  onDeleted,
  onCloned,
  onStartTimer,
  onNotify,
}) => {
  const [scale, setScale] = useState(1);
  const [unitSystem, setUnitSystem] = useState<UnitSystem>("original");
  const [preferFractions, setPreferFractions] = useState(true);
  const [stacked, setStacked] = useState(false);
  const [showScaleUnits, setShowScaleUnits] = useState(false);
  const [cookMode, setCookMode] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [checkedIngs, setCheckedIngs] = useState<Record<string, boolean>>({});
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [showShoppingModal, setShowShoppingModal] = useState(false);
  const [targetListId, setTargetListId] = useState(shoppingLists[0]?.id ?? "");
  const [showMealModal, setShowMealModal] = useState(false);
  const [targetPlanId, setTargetPlanId] = useState(mealPlans[0]?.id ?? "");
  const [mealDate, setMealDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mealSlot, setMealSlot] = useState(mealPlans[0]?.mealOrder[2] || "Dinner");
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  useEffect(() => {
    let sentinel: any = null;
    async function enableWakeLock() {
      if (cookMode && "wakeLock" in navigator) {
        try {
          sentinel = await (navigator as any).wakeLock.request("screen");
          setWakeLockActive(true);
        } catch {
          setWakeLockActive(false);
        }
      } else {
        setWakeLockActive(false);
      }
    }
    enableWakeLock();
    return () => {
      sentinel?.release?.();
    };
  }, [cookMode]);

  const ingredientLines = recipe.ingredients
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedIngredients = parseStructuredText(
    recipe.ingredients,
    INGREDIENT_SECTIONS,
    "Must Have"
  );
  const parsedInstructions = parseStructuredText(
    recipe.instructions,
    INSTRUCTION_SECTIONS,
    "Cooking"
  );

  const ingredientGroups: Array<{ title: string; items: string[] }> = [
    ...INGREDIENT_SECTIONS.map((sec) => ({
      title: sec,
      items: parsedIngredients.buckets[sec] || [],
    })),
    ...parsedIngredients.extras,
  ].filter((g) => g.items.length > 0);

  const instructionGroups: Array<{ title: string; items: string[] }> = [
    ...INSTRUCTION_SECTIONS.map((sec) => ({
      title: sec,
      items: parsedInstructions.buckets[sec] || [],
    })),
    ...parsedInstructions.extras,
  ].filter((g) => g.items.length > 0);

  const nutritionLines = (recipe.nutrition || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const handleRating = async (n: number) => {
    const next = recipe.rating === n ? null : n;
    const updated = await api.updateRecipe(recipe.id, { rating: next });
    onUpdated(updated);
  };

  const handleTogglePin = async () => {
    const updated = await api.updateRecipe(recipe.id, { pinned: !recipe.pinned });
    onUpdated(updated);
    onNotify(updated.pinned ? "Pinned to cooking bar" : "Unpinned");
  };

  const handleMadeToday = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const updated = await api.updateRecipe(recipe.id, { lastMadeAt: today });
    onUpdated(updated);
    onNotify("Marked as made today!");
  };

  const handleClone = async () => {
    const cloned = await api.cloneRecipe(recipe.id);
    onCloned(cloned);
    onNotify("Created a copy");
  };

  const handleDelete = async () => {
    if (!confirm(`Delete "${recipe.title}"?`)) return;
    await api.deleteRecipes([recipe.id]);
    onDeleted(recipe.id);
  };

  const handleExportPdf = async () => {
    const blob = await api.downloadPdf({ recipeIds: [recipe.id] });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${recipe.title.replace(/[^a-z0-9-_]+/gi, "_")}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddToShoppingList = async () => {
    if (!targetListId) return;
    const scaledLines = ingredientLines.map((line) =>
      scaleAndConvertIngredientLine(line, scale, unitSystem, preferFractions)
    );
    const added = await api.addRecipeToShoppingList(targetListId, recipe.id, scaledLines);
    setShowShoppingModal(false);
    onNotify(`Added ${added.length} ingredients to shopping list`);
  };

  const handleAddToMealPlan = async () => {
    if (!targetPlanId) return;
    await api.createMealPlanItem(targetPlanId, {
      title: recipe.title,
      scheduledDate: mealDate,
      meal: mealSlot,
      recipeId: recipe.id,
    });
    setShowMealModal(false);
    onNotify(`Added to ${mealSlot} on ${mealDate}`);
  };

  return (
    <div
      className={`fixed inset-0 z-50 ${
        cookMode
          ? "bg-stone-50 dark:bg-stone-950"
          : "bg-black/55 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4 md:p-6"
      }`}
    >
      <div
        className={`bg-white dark:bg-stone-900 flex flex-col overflow-hidden ${
          cookMode
            ? "w-full h-full"
            : "w-full h-full sm:h-auto max-w-5xl sm:max-h-[93vh] rounded-none sm:rounded-2xl sm:border border-stone-200 dark:border-stone-800 shadow-2xl"
        }`}
      >
        {/* Scrollable Content */}
        <div className={`overflow-y-auto p-4 sm:p-6 pb-28 ${cookMode ? "max-w-5xl mx-auto w-full text-lg" : ""}`}>
          {/* Recipe Details */}
          <section className="mb-6 rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/40 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Recipe Details
              </p>
              <div className="no-print flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCookMode(!cookMode)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                    cookMode
                      ? "bg-emerald-600 text-white"
                      : "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                  }`}
                >
                  <ChefHat className="w-3.5 h-3.5" />
                  {cookMode ? `Exit Cook Mode${wakeLockActive ? " (Screen On)" : ""}` : "Cook Mode"}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  title="Close"
                  aria-label="Close recipe"
                  className="p-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-200/70 dark:hover:bg-stone-800 cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex flex-col md:flex-row gap-6">
              {recipe.images.length > 0 && (
                <div className="md:w-72 shrink-0 space-y-2">
                  <img
                    src={recipe.images[0]}
                    alt={recipe.title}
                    onClick={() => setLightboxImg(recipe.images[0])}
                    className="w-full h-52 object-cover rounded-2xl border border-stone-200 dark:border-stone-800 cursor-zoom-in"
                  />
                  {recipe.images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto">
                      {recipe.images.slice(1).map((img, i) => (
                        <img
                          key={i}
                          src={img}
                          alt=""
                          onClick={() => setLightboxImg(img)}
                          className="w-14 h-14 rounded-lg object-cover border border-stone-200 dark:border-stone-800 cursor-zoom-in"
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex-1 min-w-0">
                <h1 className="font-menu-serif text-2xl md:text-3xl font-bold tracking-tight mb-2">
                  {recipe.title}
                </h1>

                <div className="flex flex-wrap items-center gap-3 text-sm text-stone-600 dark:text-stone-400 mb-3">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        onClick={() => handleRating(n)}
                        className="cursor-pointer p-0.5"
                        title={`Rate ${n}/5`}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            recipe.rating && n <= recipe.rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-stone-300 dark:text-stone-600"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  {recipe.yield && <span>Yield: <strong>{recipe.yield}</strong></span>}
                  {recipe.prepTime && <span>Prep: <strong>{recipe.prepTime}</strong></span>}
                  {recipe.cookTime && <span>Cook: <strong>{recipe.cookTime}</strong></span>}
                  {recipe.totalTime && <span>Total: <strong>{recipe.totalTime}</strong></span>}
                  {recipe.lastMadeAt && (
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Last made: {recipe.lastMadeAt}
                    </span>
                  )}
                  <button
                    onClick={handleMadeToday}
                    className="no-print text-xs px-2 py-0.5 rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                  >
                    Made today
                  </button>
                </div>

                {recipe.description && (
                  <p className="text-stone-700 dark:text-stone-300 mb-3 text-sm md:text-base">
                    {recipe.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {recipe.labels.map((l) => (
                    <span
                      key={l.id}
                      className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800"
                    >
                      {l.title}
                    </span>
                  ))}
                  {(recipe.source || recipe.url) && (
                    <span className="text-xs text-stone-500 flex items-center gap-1">
                      {recipe.source}
                      {recipe.url && (
                        <a
                          href={recipe.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-600 hover:underline inline-flex items-center gap-0.5"
                        >
                          Source <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Ingredients & Instructions */}
          <div className={`grid gap-8 ${stacked ? "grid-cols-1" : "grid-cols-1 md:grid-cols-12"}`}>
            <div className={stacked ? "" : "md:col-span-5"}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  Ingredients
                </h2>
                <button
                  type="button"
                  onClick={() => setShowScaleUnits((v) => !v)}
                  aria-expanded={showScaleUnits}
                  title="Tap to change scale and units"
                  className="no-print inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 hover:border-emerald-500 text-xs font-medium text-stone-700 dark:text-stone-200 cursor-pointer transition"
                >
                  <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {scale}x
                  </span>
                  <span className="text-stone-300 dark:text-stone-600">·</span>
                  <span className="capitalize">{unitSystem}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-stone-400 transition-transform ${
                      showScaleUnits ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>

              {showScaleUnits && (
                <div className="no-print mb-4 p-3 rounded-xl bg-stone-100/90 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-stone-600 dark:text-stone-300 mr-1">
                      Scale:
                    </span>
                    {[0.5, 1, 1.5, 2, 3].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setScale(val)}
                        className={`px-2 py-1 rounded-lg font-medium cursor-pointer ${
                          scale === val
                            ? "bg-emerald-600 text-white"
                            : "bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                        }`}
                      >
                        {val}x
                      </button>
                    ))}
                    <input
                      type="number"
                      min="0.1"
                      step="0.25"
                      value={scale}
                      onChange={(e) => setScale(Math.max(0.1, Number(e.target.value) || 1))}
                      aria-label="Custom scale"
                      className="w-14 px-1.5 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-center"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-stone-600 dark:text-stone-300 mr-1">
                      Units:
                    </span>
                    {(["original", "imperial", "metric"] as UnitSystem[]).map((sys) => (
                      <button
                        key={sys}
                        type="button"
                        onClick={() => setUnitSystem(sys)}
                        className={`px-2 py-1 rounded-lg capitalize font-medium cursor-pointer ${
                          unitSystem === sys
                            ? "bg-emerald-600 text-white"
                            : "bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                        }`}
                      >
                        {sys}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setPreferFractions(!preferFractions)}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 cursor-pointer"
                    >
                      {preferFractions ? "Fractions" : "Decimals"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStacked(!stacked)}
                      className="hidden md:inline-flex px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 cursor-pointer"
                    >
                      {stacked ? "Stacked" : "Side-by-Side"}
                    </button>
                  </div>
                </div>
              )}
              <div className="space-y-4">
                {ingredientGroups.map((group) => (
                  <div
                    key={group.title}
                    className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/40 dark:bg-stone-950/30 p-3"
                  >
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-800 pb-1.5 mb-2">
                      {group.title}
                    </h3>
                    {group.items.length === 0 ? (
                      <p className="text-xs italic text-stone-400 dark:text-stone-500 py-0.5">
                        None listed
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {group.items.map((line, idx) => {
                          if (isSectionHeaderLine(line)) {
                            return (
                              <li
                                key={`${group.title}-hdr-${idx}`}
                                className="pt-2 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400"
                              >
                                {extractSectionTitle(line)}
                              </li>
                            );
                          }
                          const key = `${group.title}-${idx}`;
                          const display = scaleAndConvertIngredientLine(
                            line,
                            scale,
                            unitSystem,
                            preferFractions
                          );
                          const checked = Boolean(checkedIngs[key]);
                          return (
                            <li
                              key={key}
                              onClick={() =>
                                setCheckedIngs((prev) => ({ ...prev, [key]: !prev[key] }))
                              }
                              className={`flex items-start gap-2.5 p-1.5 rounded-lg cursor-pointer transition ${
                                checked
                                  ? "opacity-50 line-through bg-stone-100/70 dark:bg-stone-800/40"
                                  : "hover:bg-stone-100 dark:hover:bg-stone-800/60"
                              }`}
                            >
                              <span
                                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                  checked
                                    ? "bg-emerald-600 border-emerald-600 text-white"
                                    : "border-stone-300 dark:border-stone-600"
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" />}
                              </span>
                              <span className="text-sm sm:text-[15px]">{display}</span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className={stacked ? "" : "md:col-span-7"}>
              <h2 className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mb-3">
                Instructions
              </h2>
              <div className="space-y-4">
                {(() => {
                  let stepCounter = 0;
                  return instructionGroups.map((group) => (
                    <div
                      key={group.title}
                      className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/40 dark:bg-stone-950/30 p-3"
                    >
                      <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-800 pb-1.5 mb-2.5">
                        {group.title}
                      </h3>
                      {group.items.length === 0 ? (
                        <p className="text-xs italic text-stone-400 dark:text-stone-500 py-0.5">
                          None listed
                        </p>
                      ) : (
                        <ol className="space-y-2.5">
                          {group.items.map((line, idx) => {
                            if (isSectionHeaderLine(line)) {
                              return (
                                <li
                                  key={`${group.title}-hdr-${idx}`}
                                  className="pt-2 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 list-none"
                                >
                                  {extractSectionTitle(line)}
                                </li>
                              );
                            }
                            stepCounter += 1;
                            const stepNumber = stepCounter;
                            const key = `${group.title}-${idx}`;
                            const display = convertInstructionTemperatures(line, unitSystem);
                            const timers = extractTimersFromText(display);
                            const checked = Boolean(checkedSteps[key]);
                            return (
                              <li
                                key={key}
                                className={`p-3 rounded-xl border transition ${
                                  checked
                                    ? "opacity-50 bg-stone-50 dark:bg-stone-800/40 border-stone-200 dark:border-stone-800"
                                    : "bg-white dark:bg-stone-900/60 border-stone-200/80 dark:border-stone-800"
                                }`}
                              >
                                <div
                                  onClick={() =>
                                    setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }))
                                  }
                                  className="flex items-start gap-3 cursor-pointer"
                                >
                                  <span
                                    className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                                      checked
                                        ? "bg-emerald-600 text-white"
                                        : "bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200"
                                    }`}
                                  >
                                    {checked ? <Check className="w-3.5 h-3.5" /> : stepNumber}
                                  </span>
                                  <p className={checked ? "line-through" : ""}>{display}</p>
                                </div>
                                {timers.length > 0 && (
                                  <div className="no-print flex flex-wrap gap-2 mt-2 pl-9">
                                    {timers.map((t, ti) => (
                                      <button
                                        key={ti}
                                        onClick={() =>
                                          onStartTimer(`${recipe.title}: ${t.label}`, t.seconds)
                                        }
                                        className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 hover:bg-amber-200 dark:hover:bg-amber-900 cursor-pointer"
                                      >
                                        <Timer className="w-3 h-3" /> Start {t.label} timer
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </div>
                  ));
                })()}
              </div>
            </div>
          </div>

          {/* Notes & Nutrition (only shown when present) */}
          {(recipe.notes.trim() || nutritionLines.length > 0) && (
            <div
              className={`grid gap-4 mt-8 ${
                recipe.notes.trim() && nutritionLines.length > 0
                  ? "grid-cols-1 md:grid-cols-2"
                  : "grid-cols-1"
              }`}
            >
              {recipe.notes.trim() && (
                <section className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/60">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300 mb-2">
                    Notes
                  </h3>
                  <p className="text-sm whitespace-pre-wrap text-stone-700 dark:text-stone-300">
                    {recipe.notes}
                  </p>
                </section>
              )}

              {nutritionLines.length > 0 && (
                <section className="p-4 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/60">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-2">
                    Nutrition
                  </h3>
                  <ul className="space-y-1.5 text-sm">
                    {nutritionLines.map((line, i) => {
                      const colonIdx = line.indexOf(":");
                      if (colonIdx > 0 && colonIdx < line.length - 1) {
                        const label = line.slice(0, colonIdx).trim();
                        const val = line.slice(colonIdx + 1).trim();
                        return (
                          <li
                            key={i}
                            className="flex items-center justify-between gap-2 border-b border-emerald-200/50 dark:border-emerald-900/40 pb-1 last:border-b-0 last:pb-0"
                          >
                            <span className="text-stone-600 dark:text-stone-400">{label}</span>
                            <span className="font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                              {val}
                            </span>
                          </li>
                        );
                      }
                      return (
                        <li key={i} className="text-stone-700 dark:text-stone-300">
                          {line}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* Bottom Recipe Actions */}
          <div className="no-print mt-8 pt-5 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePin}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 border cursor-pointer transition ${
                  recipe.pinned
                    ? "bg-amber-50 dark:bg-amber-950/60 border-amber-300 text-amber-800 dark:text-amber-300"
                    : "border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                }`}
              >
                <Pin className="w-3.5 h-3.5" /> {recipe.pinned ? "Pinned" : "Pin"}
              </button>

              <button
                type="button"
                onClick={() => setShowShoppingModal(true)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" /> Shopping List
              </button>

              <button
                type="button"
                onClick={() => setShowMealModal(true)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" /> Meal Plan
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                className="px-3 py-1.5 rounded-xl text-xs font-medium border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" /> PDF
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-xl text-xs font-medium border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onEdit(recipe)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" /> Edit
              </button>

              <button
                type="button"
                onClick={handleClone}
                className="px-3 py-1.5 rounded-xl text-xs font-medium border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Duplicate
              </button>

              <button
                type="button"
                onClick={handleDelete}
                className="px-3 py-1.5 rounded-xl text-xs font-medium border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Add to Shopping List Modal */}
      {showShoppingModal && (
        <div className="fixed inset-0 z-60 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 w-full max-w-sm border border-stone-200 dark:border-stone-800 space-y-4">
            <h3 className="font-bold">Add Ingredients to Shopping List</h3>
            <select
              value={targetListId}
              onChange={(e) => setTargetListId(e.target.value)}
              className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
            >
              {shoppingLists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowShoppingModal(false)}
                className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddToShoppingList}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
              >
                Add All ({scale}x)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add to Meal Plan Modal */}
      {showMealModal && (
        <div className="fixed inset-0 z-60 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 w-full max-w-sm border border-stone-200 dark:border-stone-800 space-y-3">
            <h3 className="font-bold">Schedule in Meal Plan</h3>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Meal Plan</label>
              <select
                value={targetPlanId}
                onChange={(e) => setTargetPlanId(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              >
                {mealPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Date</label>
              <input
                type="date"
                value={mealDate}
                onChange={(e) => setMealDate(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Meal</label>
              <select
                value={mealSlot}
                onChange={(e) => setMealSlot(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              >
                {(mealPlans.find((p) => p.id === targetPlanId)?.mealOrder || [
                  "Breakfast",
                  "Lunch",
                  "Dinner",
                  "Snacks",
                ]).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowMealModal(false)}
                className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddToMealPlan}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
              >
                Schedule
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-70 bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img src={lightboxImg} alt="" className="max-w-full max-h-full rounded-xl" />
        </div>
      )}
    </div>
  );
};
