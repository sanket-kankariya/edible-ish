import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import type { MealPlan, MealPlanItem, Recipe, ShoppingList } from "@shared/types";
import { api } from "../api";

function getWeekDates(anchorDate: string): string[] {
  const d = new Date(`${anchorDate}T00:00:00`);
  const day = d.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + mondayOffset);
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(d);
    cur.setDate(d.getDate() + i);
    dates.push(cur.toISOString().slice(0, 10));
  }
  return dates;
}

function formatDayLabel(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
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
  const [anchorDate, setAnchorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<MealPlanItem[]>([]);
  const [addingSlot, setAddingSlot] = useState<{ date: string; meal: string } | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [newPlanName, setNewPlanName] = useState("");
  const [showNewPlan, setShowNewPlan] = useState(false);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [mobileDay, setMobileDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [movingItem, setMovingItem] = useState<MealPlanItem | null>(null);
  const [moveDate, setMoveDate] = useState("");
  const [moveMeal, setMoveMeal] = useState("");

  useEffect(() => {
    if (!selectedPlanId && mealPlans[0]) setSelectedPlanId(mealPlans[0].id);
  }, [mealPlans, selectedPlanId]);

  const activePlan = mealPlans.find((p) => p.id === selectedPlanId) ?? mealPlans[0];
  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);

  const loadItems = async () => {
    if (!activePlan) return;
    const data = await api.listMealPlanItems(activePlan.id, weekDates[0], weekDates[6]);
    setItems(data);
  };

  useEffect(() => {
    loadItems();
  }, [activePlan?.id, weekDates[0]]);

  useEffect(() => {
    if (!weekDates.includes(mobileDay)) {
      const today = new Date().toISOString().slice(0, 10);
      setMobileDay(weekDates.includes(today) ? today : weekDates[0]);
    }
  }, [weekDates.join(",")]);

  const shiftWeek = (deltaDays: number) => {
    const d = new Date(`${anchorDate}T00:00:00`);
    d.setDate(d.getDate() + deltaDays);
    setAnchorDate(d.toISOString().slice(0, 10));
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !addingSlot) return;
    const chosenRecipe = recipes.find((r) => r.id === selectedRecipeId);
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
    if (!draggedItemId) return;
    await api.updateMealPlanItem(draggedItemId, {
      scheduledDate: targetDate,
      meal: targetMeal,
    });
    setDraggedItemId(null);
    await loadItems();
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
            onClick={() => setAnchorDate(new Date().toISOString().slice(0, 10))}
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
            onClick={handleSendWeekToShoppingList}
            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5" /> Add Week to Groceries
          </button>
          {activePlan && (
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
            const isToday = dateStr === new Date().toISOString().slice(0, 10);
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
        <div className="min-w-[900px] grid grid-cols-7 gap-2.5">
          {weekDates.map((dateStr) => {
            const isToday = dateStr === new Date().toISOString().slice(0, 10);
            return (
              <div
                key={dateStr}
                className={`rounded-2xl border p-2.5 flex flex-col gap-2 min-h-80 ${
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
                    return (
                      <div
                        key={meal}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDrop(dateStr, meal)}
                        className="rounded-xl bg-stone-50 dark:bg-stone-950/60 p-1.5 border border-stone-200/70 dark:border-stone-800/80 min-h-16 flex flex-col gap-1"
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
                            onDragStart={() => setDraggedItemId(item.id)}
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
                {recipes.map((r) => (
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
    </div>
  );
};
