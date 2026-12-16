import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  GripVertical,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Shuffle,
  Trash2,
  X,
} from "lucide-react";
import type { MealPlan, MealPlanItem, Recipe, ShoppingList } from "@shared/types";
import { api } from "../api";

function formatLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function todayLocalIso(): string {
  return formatLocalIso(new Date());
}

function getWeekDates(anchorDate: string): string[] {
  const d = new Date(`${anchorDate}T00:00:00`);
  const day = d.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + mondayOffset);
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(d);
    cur.setDate(d.getDate() + i);
    dates.push(formatLocalIso(cur));
  }
  return dates;
}

function formatDayLabel(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function addDaysIso(startIso: string, offsetDays: number): string {
  const d = new Date(`${startIso}T00:00:00`);
  d.setDate(d.getDate() + offsetDays);
  return formatLocalIso(d);
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createDeckPicker(pool: Recipe[], avoidBackToBack: boolean) {
  let deck = shuffleArray(pool);
  return (avoidIds?: Set<string>): Recipe => {
    if (deck.length === 0) {
      deck = shuffleArray(pool);
    }
    if (avoidBackToBack && avoidIds && avoidIds.size > 0 && pool.length > 1) {
      const idxInDeck = deck.findIndex((r) => !avoidIds.has(r.id));
      if (idxInDeck > 0) {
        [deck[0], deck[idxInDeck]] = [deck[idxInDeck], deck[0]];
      } else if (idxInDeck === -1) {
        const fallback = pool.find((r) => !avoidIds.has(r.id));
        if (fallback) return fallback;
      }
    }
    return deck.shift()!;
  };
}

function matchRecipesForMealSlot(slot: string, pool: Recipe[]): string[] {
  const lower = slot.toLowerCase();
  const patterns: Record<string, RegExp> = {
    breakfast: /breakfast|brunch|morning|eggs|pancake|toast|coffee|tea/i,
    lunch: /lunch|salad|soup|sandwich|wrap|bowl|taco|pasta|quick/i,
    dinner: /dinner|main|entree|entrée|pasta|curry|roast|sheet pan|rice|grill/i,
    snacks: /snack|starter|appetizer|drink|smoothie|dessert|sweet/i,
  };
  const regex =
    patterns[lower] || new RegExp(lower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

  return pool
    .filter(
      (r) =>
        regex.test(r.title) || r.labels.some((l) => regex.test(l.title))
    )
    .map((r) => r.id);
}

export const MealPlannerPage: React.FC<{
  mealPlans: MealPlan[];
  recipes: Recipe[];
  shoppingLists: ShoppingList[];
  onRefreshPlans: () => Promise<void>;
  onOpenRecipeById: (id: string) => void;
  onNotify: (msg: string) => void;
}> = ({
  mealPlans,
  recipes,
  shoppingLists,
  onRefreshPlans,
  onOpenRecipeById,
  onNotify,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState(mealPlans[0]?.id ?? "");
  const [anchorDate, setAnchorDate] = useState(() => todayLocalIso());
  const [items, setItems] = useState<MealPlanItem[]>([]);
  const [addingSlot, setAddingSlot] = useState<{ date: string; meal: string } | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [newPlanName, setNewPlanName] = useState("");
  const [showNewPlan, setShowNewPlan] = useState(false);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [draggedRecipe, setDraggedRecipe] = useState<Recipe | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);
  const [allRecipes, setAllRecipes] = useState<Recipe[]>(recipes);
  const [recipeSearch, setRecipeSearch] = useState("");
  const [quickAddRecipe, setQuickAddRecipe] = useState<Recipe | null>(null);
  const [quickAddDate, setQuickAddDate] = useState(() => todayLocalIso());
  const [quickAddMeal, setQuickAddMeal] = useState("");
  const [mobileDay, setMobileDay] = useState(() => todayLocalIso());
  const [movingItem, setMovingItem] = useState<MealPlanItem | null>(null);
  const [moveDate, setMoveDate] = useState("");
  const [moveMeal, setMoveMeal] = useState("");

  // Randomizer modal state
  const [showRandomizer, setShowRandomizer] = useState(false);
  const [randomRange, setRandomRange] = useState<"week" | "month">("week");
  const [randomStartDate, setRandomStartDate] = useState(() => getWeekDates(todayLocalIso())[0]);
  const [randomOverwrite, setRandomOverwrite] = useState(false);
  const [avoidBackToBack, setAvoidBackToBack] = useState(true);
  const [randomActiveTab, setRandomActiveTab] = useState("Breakfast");
  const [randomSlotPools, setRandomSlotPools] = useState<Record<string, string[]>>({});
  const [randomSearch, setRandomSearch] = useState("");
  const [randomizing, setRandomizing] = useState(false);

  // Print preview modal state
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printRange, setPrintRange] = useState<"week" | "month">("week");
  const [printStartDate, setPrintStartDate] = useState(() => getWeekDates(todayLocalIso())[0]);
  const [printItems, setPrintItems] = useState<MealPlanItem[]>([]);
  const [loadingPrint, setLoadingPrint] = useState(false);

  useEffect(() => {
    if (!selectedPlanId && mealPlans[0]) setSelectedPlanId(mealPlans[0].id);
  }, [mealPlans, selectedPlanId]);

  const activePlan = mealPlans.find((p) => p.id === selectedPlanId) ?? mealPlans[0];
  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);
  const printDates = useMemo(() => {
    const base = printStartDate || weekDates[0];
    const firstMonday = getWeekDates(base)[0];
    const totalDays = printRange === "month" ? 35 : 7;
    return Array.from({ length: totalDays }, (_, i) => addDaysIso(firstMonday, i));
  }, [printRange, printStartDate, weekDates]);

  useEffect(() => {
    if (!showPrintModal || !activePlan || printDates.length === 0) return;
    let active = true;
    setLoadingPrint(true);
    api
      .listMealPlanItems(activePlan.id, printDates[0], printDates[printDates.length - 1])
      .then((data) => {
        if (active) setPrintItems(data);
      })
      .finally(() => {
        if (active) setLoadingPrint(false);
      });
    return () => {
      active = false;
    };
  }, [showPrintModal, activePlan?.id, printDates[0], printDates[printDates.length - 1], items]);

  const loadItems = async () => {
    if (!activePlan) return;
    const data = await api.listMealPlanItems(activePlan.id, weekDates[0], weekDates[6]);
    setItems(data);
  };

  useEffect(() => {
    loadItems();
  }, [activePlan?.id, weekDates[0]]);

  useEffect(() => {
    let active = true;
    api.listRecipes({ folder: "all", sort: "title" }).then((list) => {
      if (active) setAllRecipes(list);
    });
    return () => {
      active = false;
    };
  }, [recipes]);

  const plannedCountsByRecipe = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (item.recipeId) {
        counts.set(item.recipeId, (counts.get(item.recipeId) ?? 0) + 1);
      }
    }
    return counts;
  }, [items]);

  const filteredPaletteRecipes = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase();
    if (!q) return allRecipes;
    return allRecipes.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.labels.some((l) => l.title.toLowerCase().includes(q))
    );
  }, [allRecipes, recipeSearch]);

  useEffect(() => {
    if (!weekDates.includes(mobileDay)) {
      const today = todayLocalIso();
      setMobileDay(weekDates.includes(today) ? today : weekDates[0]);
    }
  }, [weekDates.join(",")]);

  const shiftWeek = (deltaDays: number) => {
    const d = new Date(`${anchorDate}T00:00:00`);
    d.setDate(d.getDate() + deltaDays);
    setAnchorDate(formatLocalIso(d));
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !addingSlot) return;
    const chosenRecipe = allRecipes.find((r) => r.id === selectedRecipeId);
    const title = (customTitle.trim() || chosenRecipe?.title || "").trim();
    if (!title) return;

    await api.createMealPlanItem(activePlan.id, {
      title,
      scheduledDate: addingSlot.date,
      meal: addingSlot.meal,
      recipeId: chosenRecipe?.id ?? null,
    });
    setAddingSlot(null);
    setCustomTitle("");
    setSelectedRecipeId("");
    await loadItems();
  };

  const handleDrop = async (targetDate: string, targetMeal: string) => {
    setDragOverSlot(null);
    if (!activePlan) return;

    if (draggedRecipe) {
      await api.createMealPlanItem(activePlan.id, {
        title: draggedRecipe.title,
        scheduledDate: targetDate,
        meal: targetMeal,
        recipeId: draggedRecipe.id,
      });
      setDraggedRecipe(null);
      await loadItems();
      return;
    }

    if (!draggedItemId) return;
    await api.updateMealPlanItem(draggedItemId, {
      scheduledDate: targetDate,
      meal: targetMeal,
    });
    setDraggedItemId(null);
    await loadItems();
  };

  const handleQuickAddConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !quickAddRecipe) return;
    const meal =
      quickAddMeal ||
      (activePlan.mealOrder && activePlan.mealOrder[0]) ||
      "Dinner";
    await api.createMealPlanItem(activePlan.id, {
      title: quickAddRecipe.title,
      scheduledDate: quickAddDate,
      meal,
      recipeId: quickAddRecipe.id,
    });
    setQuickAddRecipe(null);
    await loadItems();
    onNotify(`Added "${quickAddRecipe.title}" to ${meal}`);
  };

  const openRandomizerModal = () => {
    const mealOrder = activePlan?.mealOrder || ["Breakfast", "Lunch", "Dinner", "Snacks"];
    setRandomStartDate(weekDates[0]);
    setRandomActiveTab(mealOrder[0] || "Breakfast");
    setRandomSearch("");
    setRandomSlotPools((prev) => {
      const next: Record<string, string[]> = {};
      for (const slot of mealOrder) {
        if (prev[slot] !== undefined) {
          // Keep user's previous choices, filtering out deleted recipes
          const valid = new Set(allRecipes.map((r) => r.id));
          next[slot] = prev[slot].filter((id) => valid.has(id));
        } else {
          next[slot] = matchRecipesForMealSlot(slot, allRecipes);
        }
      }
      return next;
    });
    setShowRandomizer(true);
  };

  const handleGenerateRandomPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan) return;
    const mealOrder = activePlan.mealOrder || ["Breakfast", "Lunch", "Dinner", "Snacks"];
    const activeSlots = mealOrder.filter((slot) => (randomSlotPools[slot]?.length ?? 0) > 0);
    if (activeSlots.length === 0) {
      onNotify("Select at least one dish for a meal slot.");
      return;
    }

    const totalDays = randomRange === "month" ? 30 : 7;
    const startDate = randomStartDate || weekDates[0];
    const endDate = addDaysIso(startDate, totalDays - 1);

    setRandomizing(true);
    try {
      const existing = await api.listMealPlanItems(activePlan.id, startDate, endDate);
      if (randomOverwrite && existing.length > 0) {
        await Promise.all(existing.map((it) => api.deleteMealPlanItem(it.id)));
      }

      const occupiedIds = new Map<string, string[]>();
      if (!randomOverwrite) {
        for (const it of existing) {
          const k = `${it.scheduledDate}|${it.meal}`;
          const list = occupiedIds.get(k) ?? [];
          if (it.recipeId) list.push(it.recipeId);
          occupiedIds.set(k, list);
        }
      }

      const recipeById = new Map(allRecipes.map((r) => [r.id, r]));
      const pickers = new Map<string, (avoidIds?: Set<string>) => Recipe>();
      for (const slot of activeSlots) {
        const pool = (randomSlotPools[slot] || [])
          .map((id) => recipeById.get(id))
          .filter((r): r is Recipe => Boolean(r));
        if (pool.length > 0) {
          pickers.set(slot, createDeckPicker(pool, avoidBackToBack));
        }
      }

      const lastChosenBySlot = new Map<string, string[]>();
      let createdCount = 0;
      for (let dayOffset = 0; dayOffset < totalDays; dayOffset++) {
        const dateStr = addDaysIso(startDate, dayOffset);
        const nextDateStr = addDaysIso(startDate, dayOffset + 1);
        for (const slot of activeSlots) {
          const picker = pickers.get(slot);
          if (!picker) continue;
          const cellKey = `${dateStr}|${slot}`;
          if (occupiedIds.has(cellKey)) {
            lastChosenBySlot.set(slot, occupiedIds.get(cellKey)!);
            continue;
          }
          const avoid = new Set<string>([
            ...(lastChosenBySlot.get(slot) || []),
            ...(occupiedIds.get(`${nextDateStr}|${slot}`) || []),
          ]);
          const chosen = picker(avoid);
          await api.createMealPlanItem(activePlan.id, {
            title: chosen.title,
            scheduledDate: dateStr,
            meal: slot,
            recipeId: chosen.id,
          });
          lastChosenBySlot.set(slot, [chosen.id]);
          createdCount += 1;
        }
      }

      setAnchorDate(startDate);
      setShowRandomizer(false);
      await loadItems();
      onNotify(
        `Scheduled ${createdCount} meal${createdCount === 1 ? "" : "s"} across ${totalDays} days!`
      );
    } finally {
      setRandomizing(false);
    }
  };

  const handleSendWeekToShoppingList = async () => {
    const targetList = shoppingLists[0];
    if (!targetList) return;
    const recipeIds = [...new Set(items.map((i) => i.recipeId).filter((x): x is string => Boolean(x)))];
    if (recipeIds.length === 0) {
      onNotify("No linked recipes in this week's meal plan.");
      return;
    }
    let total = 0;
    for (const rid of recipeIds) {
      const added = await api.addRecipeToShoppingList(targetList.id, rid);
      total += added.length;
    }
    onNotify(`Added ${total} ingredients to "${targetList.title}"`);
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanName.trim()) return;
    const created = await api.createMealPlan(newPlanName.trim());
    setNewPlanName("");
    setShowNewPlan(false);
    await onRefreshPlans();
    setSelectedPlanId(created.id);
  };

  const handleCustomizeMeals = async () => {
    if (!activePlan) return;
    const raw = prompt(
      "Comma-separated meal slots in display order:",
      activePlan.mealOrder.join(", ")
    );
    if (!raw) return;
    const nextOrder = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (nextOrder.length > 0) {
      await api.updateMealPlan(activePlan.id, { mealOrder: nextOrder });
      await onRefreshPlans();
    }
  };

  return (
    <div className="space-y-4">
      <div className={showPrintModal ? "space-y-4 print:hidden" : "space-y-4"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-5 h-5 text-emerald-600" />
          <select
            value={activePlan?.id ?? ""}
            onChange={(e) => setSelectedPlanId(e.target.value)}
            className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-sm font-semibold"
          >
            {mealPlans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>

          <button
            onClick={() => setShowNewPlan(!showNewPlan)}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            + Plan
          </button>
          <button
            onClick={handleCustomizeMeals}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            Meal Slots
          </button>
          {mealPlans.length > 1 && activePlan && (
            <button
              onClick={async () => {
                if (!confirm(`Delete meal plan "${activePlan.title}"?`)) return;
                await api.deleteMealPlan(activePlan.id);
                setSelectedPlanId("");
                await onRefreshPlans();
              }}
              className="p-1.5 rounded-xl text-stone-400 hover:text-red-500 cursor-pointer"
              title="Delete meal plan"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => shiftWeek(-7)}
            className="p-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setAnchorDate(todayLocalIso())}
            className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            This Week
          </button>
          <button
            onClick={() => shiftWeek(7)}
            className="p-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            onClick={openRandomizerModal}
            className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" /> Randomize
          </button>

          <button
            onClick={handleSendWeekToShoppingList}
            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5" /> Add Week to Groceries
          </button>
          {activePlan && (
            <>
              <button
                onClick={() => {
                  setPrintStartDate(weekDates[0]);
                  setShowPrintModal(true);
                }}
                className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button
                onClick={async () => {
                  const { filename, content } = await api.exportMealPlanIcal(activePlan.id);
                  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = filename;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> iCal (.ics)
              </button>
            </>
          )}
        </div>
      </div>

      {showNewPlan && (
        <form onSubmit={handleCreatePlan} className="flex gap-2 max-w-sm">
          <input
            value={newPlanName}
            onChange={(e) => setNewPlanName(e.target.value)}
            placeholder="Plan title..."
            className="flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-sm"
          />
          <button className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-medium cursor-pointer">
            Create
          </button>
        </form>
      )}

      {/* Mobile Day-by-Day Meal Planner */}
      <div className="md:hidden space-y-3">
        <div className="grid grid-cols-7 gap-1 bg-white dark:bg-stone-900 p-1.5 rounded-2xl border border-stone-200 dark:border-stone-800">
          {weekDates.map((dateStr) => {
            const d = new Date(`${dateStr}T00:00:00`);
            const shortDay = d.toLocaleDateString(undefined, { weekday: "narrow" });
            const dayNum = d.getDate();
            const count = items.filter((i) => i.scheduledDate === dateStr).length;
            const active = mobileDay === dateStr;
            const isToday = dateStr === todayLocalIso();
            return (
              <button
                key={dateStr}
                onClick={() => setMobileDay(dateStr)}
                className={`py-2 rounded-xl flex flex-col items-center justify-center text-xs cursor-pointer ${
                  active
                    ? "bg-emerald-600 text-white font-bold"
                    : isToday
                      ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold"
                      : "text-stone-600 dark:text-stone-300"
                }`}
              >
                <span className="text-[10px] opacity-80">{shortDay}</span>
                <span>{dayNum}</span>
                <span
                  className={`mt-0.5 w-1.5 h-1.5 rounded-full ${
                    count > 0 ? (active ? "bg-white" : "bg-emerald-500") : "bg-transparent"
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="text-xs font-semibold text-stone-500 px-1">
          {formatDayLabel(mobileDay)}
        </div>

        <div className="space-y-2.5">
          {(activePlan?.mealOrder || ["Breakfast", "Lunch", "Dinner", "Snacks"]).map((meal) => {
            const slotItems = items.filter(
              (i) => i.scheduledDate === mobileDay && i.meal === meal
            );
            return (
              <div
                key={meal}
                className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                    {meal}
                  </span>
                  <button
                    onClick={() => setAddingSlot({ date: mobileDay, meal })}
                    className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>

                {slotItems.length === 0 ? (
                  <p className="text-xs text-stone-400">Nothing planned</p>
                ) : (
                  <div className="space-y-1.5">
                    {slotItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 px-3 py-2 text-sm"
                      >
                        <button
                          onClick={() => item.recipeId && onOpenRecipeById(item.recipeId)}
                          className={`text-left flex-1 ${
                            item.recipeId
                              ? "text-emerald-700 dark:text-emerald-400 font-medium underline-offset-2 hover:underline cursor-pointer"
                              : ""
                          }`}
                        >
                          {item.title}
                        </button>
                        <button
                          onClick={() => {
                            setMovingItem(item);
                            setMoveDate(item.scheduledDate);
                            setMoveMeal(item.meal);
                          }}
                          className="text-xs px-2 py-1 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 cursor-pointer"
                        >
                          Move
                        </button>
                        <button
                          onClick={async () => {
                            await api.deleteMealPlanItem(item.id);
                            await loadItems();
                          }}
                          title="Delete meal"
                          className="p-1 text-stone-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Desktop drag and drop weekly grid */}
      <div className="hidden md:block overflow-x-auto pb-2">
        <div className="min-w-[780px] grid grid-cols-7 gap-2">
          {weekDates.map((dateStr) => {
            const isToday = dateStr === todayLocalIso();
            return (
              <div
                key={dateStr}
                className={`rounded-2xl border p-2.5 flex flex-col gap-2 min-h-72 ${
                  isToday
                    ? "bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-400 dark:border-emerald-800"
                    : "bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800"
                }`}
              >
                <div className="text-xs font-bold text-center pb-1.5 border-b border-stone-200 dark:border-stone-800">
                  {formatDayLabel(dateStr)}
                </div>

                {(activePlan?.mealOrder || ["Breakfast", "Lunch", "Dinner", "Snacks"]).map(
                  (meal) => {
                    const slotItems = items.filter(
                      (i) => i.scheduledDate === dateStr && i.meal === meal
                    );
                    const slotKey = `${dateStr}|${meal}`;
                    const isOver = dragOverSlot === slotKey;
                    return (
                      <div
                        key={meal}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverSlot !== slotKey) setDragOverSlot(slotKey);
                        }}
                        onDragLeave={() => {
                          if (dragOverSlot === slotKey) setDragOverSlot(null);
                        }}
                        onDrop={() => handleDrop(dateStr, meal)}
                        className={`rounded-xl p-1.5 border min-h-16 flex flex-col gap-1 transition ${
                          isOver
                            ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 border-dashed ring-2 ring-emerald-500/30"
                            : "bg-stone-50 dark:bg-stone-950/60 border-stone-200/70 dark:border-stone-800/80"
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500 px-1">
                          <span>{meal}</span>
                          <button
                            onClick={() => setAddingSlot({ date: dateStr, meal })}
                            className="hover:text-emerald-600 cursor-pointer"
                            title={`Add to ${meal}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {slotItems.map((item) => (
                          <div
                            key={item.id}
                            draggable
                            onDragStart={() => {
                              setDraggedRecipe(null);
                              setDraggedItemId(item.id);
                            }}
                            onDragEnd={() => {
                              setDraggedItemId(null);
                              setDragOverSlot(null);
                            }}
                            className="group flex items-start justify-between gap-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 px-2 py-1 text-xs shadow-2xs cursor-grab active:cursor-grabbing"
                          >
                            <button
                              onClick={() => item.recipeId && onOpenRecipeById(item.recipeId)}
                              className={`text-left leading-snug ${
                                item.recipeId
                                  ? "text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                  : "text-stone-800 dark:text-stone-200"
                              }`}
                            >
                              {item.title}
                            </button>
                            <button
                              onClick={async () => {
                                await api.deleteMealPlanItem(item.id);
                                await loadItems();
                              }}
                              title="Delete meal"
                              className="opacity-0 group-hover:opacity-100 text-stone-400 hover:text-red-500 shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  }
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Draggable All-Recipes Cards Palette */}
      <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              All Recipes ({allRecipes.length})
            </h2>
            <p className="text-xs text-stone-500">
              <span className="hidden md:inline">
                Drag any recipe card onto a day &amp; meal slot above. Highlighted cards are already in this week&apos;s plan—you can still drag them to additional days.
              </span>
              <span className="md:hidden">
                Tap + on any recipe card to schedule it. Highlighted cards are already planned this week.
              </span>
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" />
            <input
              value={recipeSearch}
              onChange={(e) => setRecipeSearch(e.target.value)}
              placeholder="Search recipes..."
              className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {filteredPaletteRecipes.length === 0 ? (
          <p className="text-xs text-stone-400 py-4 text-center">
            No recipes match your search.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {filteredPaletteRecipes.map((recipe) => {
              const plannedCount = plannedCountsByRecipe.get(recipe.id) ?? 0;
              const isPlanned = plannedCount > 0;
              return (
                <div
                  key={recipe.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggedItemId(null);
                    setDraggedRecipe(recipe);
                    e.dataTransfer.effectAllowed = "copy";
                    e.dataTransfer.setData("text/plain", recipe.title);
                  }}
                  onDragEnd={() => {
                    setDraggedRecipe(null);
                    setDragOverSlot(null);
                  }}
                  className={`group rounded-xl border p-2.5 flex items-start justify-between gap-2 transition select-none cursor-grab active:cursor-grabbing ${
                    isPlanned
                      ? "bg-emerald-50/80 dark:bg-emerald-950/45 border-emerald-400 dark:border-emerald-700 ring-1 ring-emerald-500/20"
                      : "bg-stone-50/70 dark:bg-stone-950/60 border-stone-200 dark:border-stone-800 hover:border-emerald-400"
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <GripVertical className="hidden md:block w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <button
                        type="button"
                        onClick={() => onOpenRecipeById(recipe.id)}
                        className="text-left text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 hover:text-emerald-700 dark:hover:text-emerald-300 line-clamp-1 cursor-pointer"
                        title={recipe.title}
                      >
                        {recipe.title}
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {isPlanned && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white font-semibold text-[10px]">
                            <Check className="w-2.5 h-2.5" />
                            Planned{plannedCount > 1 ? ` (${plannedCount}×)` : ""}
                          </span>
                        )}
                        {recipe.totalTime && (
                          <span className="inline-flex items-center gap-0.5 text-stone-500 dark:text-stone-400">
                            <Clock className="w-3 h-3" /> {recipe.totalTime}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickAddRecipe(recipe);
                      setQuickAddDate(mobileDay || weekDates[0]);
                      setQuickAddMeal(
                        (activePlan?.mealOrder && activePlan.mealOrder[2]) ||
                          activePlan?.mealOrder?.[0] ||
                          "Dinner"
                      );
                    }}
                    title={`Add "${recipe.title}" to a day`}
                    className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:border-emerald-500 hover:text-emerald-600 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Move item modal (mobile friendly) */}
      {movingItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.updateMealPlanItem(movingItem.id, {
                scheduledDate: moveDate,
                meal: moveMeal,
              });
              setMovingItem(null);
              await loadItems();
            }}
            className="bg-white dark:bg-stone-900 rounded-2xl p-5 w-full max-w-sm border border-stone-200 dark:border-stone-800 space-y-3"
          >
            <h3 className="font-bold">Move &ldquo;{movingItem.title}&rdquo;</h3>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Date</label>
              <input
                type="date"
                value={moveDate}
                onChange={(e) => setMoveDate(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Meal Slot</label>
              <select
                value={moveMeal}
                onChange={(e) => setMoveMeal(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              >
                {(activePlan?.mealOrder || ["Breakfast", "Lunch", "Dinner", "Snacks"]).map(
                  (m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  )
                )}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMovingItem(null)}
                className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer">
                Move
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add item modal */}
      {addingSlot && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddItem}
            className="bg-white dark:bg-stone-900 rounded-2xl p-5 w-full max-w-md border border-stone-200 dark:border-stone-800 space-y-3"
          >
            <h3 className="font-bold">
              Add Meal — {addingSlot.meal} ({formatDayLabel(addingSlot.date)})
            </h3>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Pick a Recipe</label>
              <select
                value={selectedRecipeId}
                onChange={(e) => {
                  setSelectedRecipeId(e.target.value);
                  const r = recipes.find((x) => x.id === e.target.value);
                  if (r && !customTitle) setCustomTitle(r.title);
                }}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              >
                <option value="">-- Optional: choose recipe --</option>
                {allRecipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Or Custom Meal Note</label>
              <input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g. Leftovers / Tacos / Restaurant"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAddingSlot(null);
                  setCustomTitle("");
                  setSelectedRecipeId("");
                }}
                className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer">
                Add
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick-add recipe to a day modal */}
      {quickAddRecipe && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleQuickAddConfirm}
            className="bg-white dark:bg-stone-900 rounded-2xl p-5 w-full max-w-sm border border-stone-200 dark:border-stone-800 space-y-3"
          >
            <h3 className="font-bold">Schedule &ldquo;{quickAddRecipe.title}&rdquo;</h3>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Day</label>
              <select
                value={quickAddDate}
                onChange={(e) => setQuickAddDate(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              >
                {weekDates.map((d) => (
                  <option key={d} value={d}>
                    {formatDayLabel(d)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Meal Slot</label>
              <select
                value={quickAddMeal}
                onChange={(e) => setQuickAddMeal(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              >
                {(activePlan?.mealOrder || ["Breakfast", "Lunch", "Dinner", "Snacks"]).map(
                  (m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  )
                )}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQuickAddRecipe(null)}
                className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer">
                Add to Plan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Meal Plan Randomizer Modal */}
      {showRandomizer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Randomize meal plan"
          onClick={() => !randomizing && setShowRandomizer(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleGenerateRandomPlan}
            className="bg-white dark:bg-stone-900 sm:border border-stone-200 dark:border-stone-800 rounded-none sm:rounded-2xl w-full h-full sm:h-auto max-w-2xl sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-center gap-2">
                <Shuffle className="w-5 h-5 text-emerald-600" />
                <div>
                  <h3 className="font-bold text-base">Meal Plan Randomizer</h3>
                  <p className="text-xs text-stone-500">
                    Choose which dishes can be picked for each meal slot
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRandomizer(false)}
                disabled={randomizing}
                aria-label="Close randomizer"
                className="p-1.5 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Duration & Start Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1.5">
                    Duration
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRandomRange("week")}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                        randomRange === "week"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300"
                      }`}
                    >
                      1 Week (7 days)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRandomRange("month")}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                        randomRange === "month"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300"
                      }`}
                    >
                      1 Month (30 days)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1.5">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={randomStartDate}
                    onChange={(e) => setRandomStartDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              {/* Options */}
              <div className="flex flex-wrap gap-4 text-xs text-stone-600 dark:text-stone-300 bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 rounded-xl p-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!randomOverwrite}
                    onChange={(e) => setRandomOverwrite(!e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  Keep existing meals (only fill empty slots)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={avoidBackToBack}
                    onChange={(e) => setAvoidBackToBack(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  Avoid repeating same dish back-to-back
                </label>
              </div>

              {/* Meal Slot Tabs */}
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5 border-b border-stone-200 dark:border-stone-800 pb-2">
                  {(activePlan?.mealOrder || ["Breakfast", "Lunch", "Dinner", "Snacks"]).map(
                    (slot) => {
                      const count = randomSlotPools[slot]?.length ?? 0;
                      const active = randomActiveTab === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setRandomActiveTab(slot)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition flex items-center gap-1.5 ${
                            active
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-emerald-500"
                          }`}
                        >
                          <span>{slot}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                              active
                                ? "bg-white/20 text-white"
                                : count > 0
                                  ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                                  : "bg-stone-100 dark:bg-stone-800 text-stone-400"
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    }
                  )}
                </div>

                {/* Controls for active meal slot */}
                {(() => {
                  const selectedSet = new Set(randomSlotPools[randomActiveTab] || []);
                  const q = randomSearch.trim().toLowerCase();
                  const visibleRecipes = q
                    ? allRecipes.filter(
                        (r) =>
                          r.title.toLowerCase().includes(q) ||
                          r.labels.some((l) => l.title.toLowerCase().includes(q))
                      )
                    : allRecipes;

                  const uniqueLabels = Array.from(
                    new Set(allRecipes.flatMap((r) => r.labels.map((l) => l.title)))
                  ).sort((a, b) => a.localeCompare(b));

                  const setSlotIds = (ids: string[]) =>
                    setRandomSlotPools((prev) => ({ ...prev, [randomActiveTab]: ids }));

                  return (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="relative flex-1 min-w-[180px]">
                          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" />
                          <input
                            value={randomSearch}
                            onChange={(e) => setRandomSearch(e.target.value)}
                            placeholder={`Filter dishes for ${randomActiveTab}...`}
                            className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSlotIds(allRecipes.map((r) => r.id))}
                            className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                          >
                            Select All
                          </button>
                          <button
                            type="button"
                            onClick={() => setSlotIds([])}
                            className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>

                      {uniqueLabels.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[11px] text-stone-400 mr-1">Add by tag:</span>
                          {uniqueLabels.map((lbl) => (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() => {
                                const matchingIds = allRecipes
                                  .filter((r) =>
                                    r.labels.some(
                                      (l) => l.title.toLowerCase() === lbl.toLowerCase()
                                    )
                                  )
                                  .map((r) => r.id);
                                const merged = Array.from(
                                  new Set([...(randomSlotPools[randomActiveTab] || []), ...matchingIds])
                                );
                                setSlotIds(merged);
                              }}
                              className="px-2 py-0.5 rounded-full text-[11px] border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-emerald-500 hover:text-emerald-600 cursor-pointer"
                            >
                              + {lbl}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-1">
                        {visibleRecipes.map((r) => {
                          const checked = selectedSet.has(r.id);
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => {
                                if (checked) {
                                  setSlotIds(
                                    (randomSlotPools[randomActiveTab] || []).filter(
                                      (id) => id !== r.id
                                    )
                                  );
                                } else {
                                  setSlotIds([...(randomSlotPools[randomActiveTab] || []), r.id]);
                                }
                              }}
                              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left text-xs transition cursor-pointer ${
                                checked
                                  ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 text-stone-900 dark:text-stone-100"
                                  : "bg-white dark:bg-stone-950/40 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:border-stone-400"
                              }`}
                            >
                              <span
                                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                  checked
                                    ? "bg-emerald-600 border-emerald-600 text-white"
                                    : "border-stone-300 dark:border-stone-600"
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" />}
                              </span>
                              <span className="truncate font-medium flex-1">{r.title}</span>
                              {r.totalTime && (
                                <span className="text-[10px] text-stone-400 shrink-0">
                                  {r.totalTime}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/40">
              <span className="text-xs text-stone-500">
                {(() => {
                  const mealOrder = activePlan?.mealOrder || [
                    "Breakfast",
                    "Lunch",
                    "Dinner",
                    "Snacks",
                  ];
                  const activeSlots = mealOrder.filter(
                    (s) => (randomSlotPools[s]?.length ?? 0) > 0
                  );
                  const days = randomRange === "month" ? 30 : 7;
                  return activeSlots.length === 0
                    ? "Select dishes in at least 1 meal slot (slots with 0 are skipped)"
                    : `Randomizing ${activeSlots.join(", ")} across ${days} days`;
                })()}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRandomizer(false)}
                  disabled={randomizing}
                  className="px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={randomizing}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  {randomizing
                    ? "Generating..."
                    : randomRange === "month"
                      ? "Generate 30-Day Plan"
                      : "Generate 7-Day Plan"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      </div>

      {/* Print Meal Plan Preview Modal & Print-Only Sheet */}
      {showPrintModal && (() => {
        const mealSlots = activePlan?.mealOrder || ["Breakfast", "Lunch", "Dinner", "Snacks"];
        const printBySlot = new Map<string, MealPlanItem[]>();
        for (const it of printItems) {
          const key = `${it.scheduledDate}|${it.meal}`;
          const arr = printBySlot.get(key) ?? [];
          arr.push(it);
          printBySlot.set(key, arr);
        }
        const monthWeeks: string[][] = [];
        for (let i = 0; i < printDates.length; i += 7) {
          monthWeeks.push(printDates.slice(i, i + 7));
        }

        const printableSheet = (
          <div className="bg-white text-stone-900">
            <div className="flex items-end justify-between border-b-2 border-stone-800 pb-2 mb-3">
              <div>
                <h1 className="text-lg font-bold tracking-tight text-stone-900">
                  {activePlan?.title || "Meal Plan"}
                </h1>
                <p className="text-xs text-stone-600">
                  {printRange === "month" ? "Monthly Schedule (5 Weeks)" : "Weekly Schedule"} •{" "}
                  {formatDayLabel(printDates[0])} – {formatDayLabel(printDates[printDates.length - 1])}
                </p>
              </div>
              <div className="text-right text-[11px] text-stone-500">
                <span className="font-semibold text-stone-800">Edible-ish</span> •{" "}
                {printItems.length} {printItems.length === 1 ? "meal" : "meals"}
              </div>
            </div>

            {printRange === "week" ? (
              <table className="w-full border-collapse border border-stone-400 table-fixed text-xs">
                <thead>
                  <tr className="bg-stone-100">
                    <th className="w-24 border border-stone-400 px-2 py-2 text-left font-bold text-stone-800">
                      Meal
                    </th>
                    {printDates.map((d) => (
                      <th
                        key={d}
                        className="border border-stone-400 px-2 py-2 text-left font-bold text-stone-800"
                      >
                        {formatDayLabel(d)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {mealSlots.map((meal) => (
                    <tr key={meal} className="break-inside-avoid">
                      <td className="border border-stone-300 bg-stone-50 px-2 py-2 align-top font-semibold text-stone-800">
                        {meal}
                      </td>
                      {printDates.map((d) => {
                        const cellItems = printBySlot.get(`${d}|${meal}`) ?? [];
                        return (
                          <td
                            key={d}
                            className="border border-stone-300 px-2 py-2 align-top min-h-[64px]"
                          >
                            {cellItems.length === 0 ? (
                              <span className="text-stone-300">—</span>
                            ) : (
                              <ul className="space-y-1">
                                {cellItems.map((it) => (
                                  <li key={it.id} className="leading-snug text-stone-900">
                                    • {it.title}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full border-collapse border border-stone-400 table-fixed text-[11px]">
                <thead>
                  <tr className="bg-stone-100">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((dayName) => (
                      <th
                        key={dayName}
                        className="border border-stone-400 px-2 py-1.5 text-left font-bold text-stone-800"
                      >
                        {dayName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {monthWeeks.map((week, wIdx) => (
                    <tr key={week[0] ?? wIdx} className="break-inside-avoid">
                      {week.map((d) => {
                        const dateObj = new Date(`${d}T00:00:00`);
                        const shortDate = dateObj.toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        });
                        const filledSlots = mealSlots
                          .map((meal) => ({
                            meal,
                            list: printBySlot.get(`${d}|${meal}`) ?? [],
                          }))
                          .filter((entry) => entry.list.length > 0);
                        return (
                          <td
                            key={d}
                            className="border border-stone-300 px-1.5 py-1.5 align-top h-24"
                          >
                            <div className="font-bold text-[10px] text-stone-700 border-b border-stone-200 pb-0.5 mb-1">
                              {shortDate}
                            </div>
                            {filledSlots.length === 0 ? (
                              <span className="text-[10px] text-stone-300">—</span>
                            ) : (
                              <div className="space-y-0.5">
                                {filledSlots.map(({ meal, list }) => (
                                  <div key={meal} className="leading-tight">
                                    <span className="font-semibold text-[9px] uppercase tracking-wide text-stone-600">
                                      {meal}:{" "}
                                    </span>
                                    <span className="text-stone-900">
                                      {list.map((it) => it.title).join(", ")}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );

        return (
          <>
            <div
              className="no-print fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
              onClick={() => setShowPrintModal(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-stone-200 dark:border-stone-800">
                  <div className="flex items-center gap-2">
                    <Printer className="w-4 h-4 text-emerald-600" />
                    <h3 className="font-semibold text-sm">Print Meal Plan</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl border border-stone-200 dark:border-stone-700 overflow-hidden text-xs">
                      <button
                        type="button"
                        onClick={() => setPrintRange("week")}
                        className={`px-3 py-1.5 font-medium cursor-pointer ${
                          printRange === "week"
                            ? "bg-emerald-600 text-white"
                            : "hover:bg-stone-100 dark:hover:bg-stone-800"
                        }`}
                      >
                        Weekly (7 Days)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintRange("month")}
                        className={`px-3 py-1.5 font-medium cursor-pointer ${
                          printRange === "month"
                            ? "bg-emerald-600 text-white"
                            : "hover:bg-stone-100 dark:hover:bg-stone-800"
                        }`}
                      >
                        Monthly (5 Weeks)
                      </button>
                    </div>

                    <label className="flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-300">
                      <span>From</span>
                      <input
                        type="date"
                        value={printStartDate}
                        onChange={(e) => setPrintStartDate(e.target.value)}
                        className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1 text-xs"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      disabled={loadingPrint}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      {loadingPrint ? "Loading..." : "Print / Save PDF"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowPrintModal(false)}
                      className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                      aria-label="Close print preview"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-auto bg-stone-100 dark:bg-stone-950 p-4 sm:p-6">
                  <div className="mx-auto max-w-4xl rounded-xl bg-white p-5 sm:p-7 shadow-md border border-stone-200">
                    {loadingPrint ? (
                      <div className="py-12 text-center text-xs text-stone-500">
                        Loading scheduled meals...
                      </div>
                    ) : (
                      printableSheet
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="hidden print:block">{printableSheet}</div>
          </>
        );
      })()}
    </div>
  );
};
