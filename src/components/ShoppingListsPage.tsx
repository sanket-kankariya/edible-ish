import React, { useEffect, useState } from "react";
import { Check, Plus, Settings2, ShoppingCart, Trash2 } from "lucide-react";
import type { Recipe, ShoppingList, ShoppingListItem } from "@shared/types";
import { api } from "../api";

export const ShoppingListsPage: React.FC<{
  shoppingLists: ShoppingList[];
  recipes: Recipe[];
  onRefreshLists: () => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ shoppingLists, recipes, onRefreshLists, onNotify }) => {
  const [selectedListId, setSelectedListId] = useState(shoppingLists[0]?.id ?? "");
  const [items, setItems] = useState<ShoppingListItem[]>([]);
  const [newItemTitle, setNewItemTitle] = useState("");
  const [newItemQty, setNewItemQty] = useState("");
  const [newListName, setNewListName] = useState("");
  const [showNewList, setShowNewList] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [ignoredText, setIgnoredText] = useState("");
  const [categoryText, setCategoryText] = useState("");
  const [addRecipeId, setAddRecipeId] = useState("");

  useEffect(() => {
    if (!selectedListId && shoppingLists[0]) setSelectedListId(shoppingLists[0].id);
  }, [shoppingLists, selectedListId]);

  const activeList = shoppingLists.find((l) => l.id === selectedListId) ?? shoppingLists[0];

  const loadItems = async () => {
    if (!activeList) return;
    const data = await api.listShoppingListItems(activeList.id);
    setItems(data);
  };

  useEffect(() => {
    loadItems();
  }, [activeList?.id]);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeList || !newItemTitle.trim()) return;
    await api.addShoppingListItem(activeList.id, {
      title: newItemTitle.trim(),
      quantityText: newItemQty.trim(),
    });
    setNewItemTitle("");
    setNewItemQty("");
    await loadItems();
  };

  const handleAddRecipe = async () => {
    if (!activeList || !addRecipeId) return;
    const added = await api.addRecipeToShoppingList(activeList.id, addRecipeId);
    setAddRecipeId("");
    await loadItems();
    onNotify(`Added ${added.length} ingredients`);
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    const created = await api.createShoppingList(newListName.trim());
    setNewListName("");
    setShowNewList(false);
    await onRefreshLists();
    setSelectedListId(created.id);
  };

  const openSettings = () => {
    if (!activeList) return;
    setIgnoredText(activeList.ignoredItems.join(", "));
    setCategoryText(activeList.categoryOrder.join("\n"));
    setShowSettings(true);
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeList) return;
    await api.updateShoppingList(activeList.id, {
      ignoredItems: ignoredText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      categoryOrder: categoryText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setShowSettings(false);
    await onRefreshLists();
    onNotify("Shopping list settings saved");
  };

  const grouped = new Map<string, ShoppingListItem[]>();
  const order = activeList?.categoryOrder || [];
  for (const cat of order) grouped.set(cat, []);
  for (const item of items) {
    const cat = item.category || "Other";
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat)!.push(item);
  }

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <ShoppingCart className="w-5 h-5 text-emerald-600" />
          <select
            value={activeList?.id ?? ""}
            onChange={(e) => setSelectedListId(e.target.value)}
            className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-sm font-semibold"
          >
            {shoppingLists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowNewList(!showNewList)}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            + List
          </button>
          <button
            onClick={openSettings}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1 cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" /> Categories & Ignored
          </button>
          {shoppingLists.length > 1 && activeList && (
            <button
              onClick={async () => {
                if (!confirm(`Delete list "${activeList.title}"?`)) return;
                await api.deleteShoppingList(activeList.id);
                setSelectedListId("");
                await onRefreshLists();
              }}
              className="p-1.5 rounded-xl text-stone-400 hover:text-red-500 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          onClick={async () => {
            if (!activeList) return;
            await api.clearCompletedShoppingItems(activeList.id);
            await loadItems();
          }}
          className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
        >
          Clear Checked ({items.filter((i) => i.completed).length})
        </button>
      </div>

      {showNewList && (
        <form onSubmit={handleCreateList} className="flex gap-2 max-w-sm">
          <input
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="List title..."
            className="flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-sm"
          />
          <button className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-medium cursor-pointer">
            Create
          </button>
        </form>
      )}

      {/* Quick Add Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-white dark:bg-stone-900 p-4 rounded-2xl border border-stone-200 dark:border-stone-800">
        <form onSubmit={handleAddItem} className="flex flex-wrap sm:flex-nowrap gap-2">
          <input
            value={newItemQty}
            onChange={(e) => setNewItemQty(e.target.value)}
            placeholder="Qty"
            className="w-20 sm:w-28 shrink-0 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-2.5 py-2.5 sm:py-2 text-sm"
          />
          <input
            value={newItemTitle}
            onChange={(e) => setNewItemTitle(e.target.value)}
            placeholder="Add item (auto-categorized)..."
            className="min-w-0 flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
          />
          <button className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-1 shrink-0 cursor-pointer">
            <Plus className="w-4 h-4" /> Add
          </button>
        </form>

        <div className="flex gap-2 min-w-0">
          <select
            value={addRecipeId}
            onChange={(e) => setAddRecipeId(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
          >
            <option value="">Add ingredients from a recipe...</option>
            {recipes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
          <button
            onClick={handleAddRecipe}
            disabled={!addRecipeId}
            className="px-3 py-2 rounded-xl bg-stone-800 dark:bg-stone-200 text-white dark:text-stone-900 text-sm font-semibold disabled:opacity-40 shrink-0 cursor-pointer"
          >
            Add Recipe
          </button>
        </div>
      </div>

      {/* Categorized Items */}
      <div className="space-y-4">
        {[...grouped.entries()]
          .filter(([, listItems]) => listItems.length > 0)
          .map(([category, listItems]) => (
            <div
              key={category}
              className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden"
            >
              <div className="px-4 py-2 bg-stone-50 dark:bg-stone-800/60 border-b border-stone-200 dark:border-stone-800 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                {category} ({listItems.length})
              </div>
              <div className="divide-y divide-stone-100 dark:divide-stone-800">
                {listItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 sm:py-2.5 text-sm"
                  >
                    <button
                      onClick={async () => {
                        await api.updateShoppingListItem(item.id, {
                          completed: !item.completed,
                        });
                        await loadItems();
                      }}
                      className="flex items-center gap-3 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          item.completed
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "border-stone-300 dark:border-stone-600"
                        }`}
                      >
                        {item.completed && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <span className={item.completed ? "line-through opacity-50" : ""}>
                        {item.quantityText && (
                          <span className="font-semibold mr-1.5 text-stone-600 dark:text-stone-300">
                            {item.quantityText}
                          </span>
                        )}
                        {item.title}
                        {item.recipeTitle && (
                          <span className="ml-2 text-xs text-stone-400">
                            ({item.recipeTitle})
                          </span>
                        )}
                      </span>
                    </button>

                    <button
                      onClick={async () => {
                        await api.deleteShoppingListItems([item.id]);
                        await loadItems();
                      }}
                      className="text-stone-400 hover:text-red-500 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}

        {items.length === 0 && (
          <div className="text-center py-12 text-stone-500 text-sm bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800">
            Your shopping list is empty. Add items above or push ingredients from any recipe!
          </div>
        )}
      </div>

      {/* Settings modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={saveSettings}
            className="bg-white dark:bg-stone-900 rounded-2xl p-5 w-full max-w-md border border-stone-200 dark:border-stone-800 space-y-4"
          >
            <h3 className="font-bold">Shopping List Settings</h3>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                Ignored Ingredients (comma-separated, skipped when adding recipes)
              </label>
              <input
                value={ignoredText}
                onChange={(e) => setIgnoredText(e.target.value)}
                placeholder="water, ice, salt"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                Aisle / Category Order (one per line)
              </label>
              <textarea
                rows={8}
                value={categoryText}
                onChange={(e) => setCategoryText(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
