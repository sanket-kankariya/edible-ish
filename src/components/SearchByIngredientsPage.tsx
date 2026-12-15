import React, { useState } from "react";
import { Plus, Refrigerator, Search, ShoppingCart, X } from "lucide-react";
import type { IngredientMatchResult, Recipe, ShoppingList } from "@shared/types";
import { api } from "../api";

const COMMON_STAPLES = [
  "garlic",
  "onion",
  "olive oil",
  "butter",
  "eggs",
  "milk",
  "parmesan",
  "chicken",
  "chickpeas",
  "bell pepper",
  "zucchini",
  "tomato",
  "pasta",
  "rice",
  "flour",
];

export const SearchByIngredientsPage: React.FC<{
  shoppingLists: ShoppingList[];
  onOpenRecipe: (r: Recipe) => void;
  onNotify: (msg: string) => void;
}> = ({ shoppingLists, onOpenRecipe, onNotify }) => {
  const [fridgeItems, setFridgeItems] = useState<string[]>(["garlic", "butter", "pasta"]);
  const [inputVal, setInputVal] = useState("");
  const [includePartial, setIncludePartial] = useState(true);
  const [results, setResults] = useState<IngredientMatchResult[] | null>(null);
  const [loading, setLoading] = useState(false);

  const addIngredient = (raw: string) => {
    const items = raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (items.length === 0) return;
    setFridgeItems((prev) => [...new Set([...prev, ...items])]);
    setInputVal("");
  };

  const runSearch = async (itemsToSearch = fridgeItems, partial = includePartial) => {
    if (itemsToSearch.length === 0) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const data = await api.searchByIngredients(itemsToSearch, partial);
      setResults(data);
    } finally {
      setLoading(false);
    }
  };

  const addMissingToShoppingList = async (match: IngredientMatchResult) => {
    const list = shoppingLists[0];
    if (!list) return;
    const added = await api.addRecipeToShoppingList(
      list.id,
      match.recipe.id,
      match.missingIngredients
    );
    onNotify(`Added ${added.length} missing ingredients to "${list.title}"`);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Refrigerator className="w-5 h-5 text-emerald-600" />
          <h2 className="text-lg font-bold">What Can I Cook With What&apos;s in My Fridge?</h2>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const next = inputVal.trim()
              ? [...new Set([...fridgeItems, ...inputVal.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)])]
              : fridgeItems;
            if (inputVal.trim()) {
              setFridgeItems(next);
              setInputVal("");
            }
            runSearch(next, includePartial);
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder="Type ingredients (e.g. chickpeas, garlic, spinach)..."
            className="flex-1 min-w-60 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => addIngredient(inputVal)}
            className="px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 text-sm font-medium flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Search className="w-4 h-4" /> {loading ? "Searching..." : "Find Recipes"}
          </button>
        </form>

        {/* Active chips */}
        <div className="flex flex-wrap gap-1.5">
          {fridgeItems.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-xs font-medium"
            >
              {item}
              <button
                onClick={() => setFridgeItems((prev) => prev.filter((x) => x !== item))}
                className="hover:text-red-500 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {fridgeItems.length > 0 && (
            <button
              onClick={() => {
                setFridgeItems([]);
                setResults([]);
              }}
              className="text-xs text-stone-400 hover:text-stone-600 px-2 cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>

        {/* Quick add staples */}
        <div className="pt-1">
          <span className="text-xs text-stone-500 mr-2">Quick add:</span>
          <div className="inline-flex flex-wrap gap-1">
            {COMMON_STAPLES.filter((s) => !fridgeItems.includes(s)).map((s) => (
              <button
                key={s}
                onClick={() => addIngredient(s)}
                className="text-xs px-2 py-0.5 rounded-full border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:border-emerald-500 cursor-pointer"
              >
                + {s}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-stone-600 dark:text-stone-400 cursor-pointer">
          <input
            type="checkbox"
            checked={includePartial}
            onChange={(e) => {
              setIncludePartial(e.target.checked);
              if (results !== null) runSearch(fridgeItems, e.target.checked);
            }}
          />
          Include partial matches (recipes missing a few ingredients)
        </label>
      </div>

      {/* Results */}
      {results !== null && (
        <div className="space-y-3">
          {results.length === 0 ? (
            <div className="text-center py-10 text-sm text-stone-500 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800">
              No matching recipes found for those ingredients.
            </div>
          ) : (
            results.map((m) => (
              <div
                key={m.recipe.id}
                className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        m.matchScore === 100
                          ? "bg-emerald-600 text-white"
                          : m.matchScore >= 60
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                      }`}
                    >
                      {m.matchScore}% match ({m.matchedCount}/{m.totalIngredients})
                    </span>
                    <button
                      onClick={() => onOpenRecipe(m.recipe)}
                      className="text-base font-bold hover:text-emerald-600 text-left cursor-pointer"
                    >
                      {m.recipe.title}
                    </button>
                  </div>

                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    <strong>Have:</strong> {m.matchedIngredients.join(", ")}
                  </p>
                  {m.missingIngredients.length > 0 && (
                    <p className="text-xs text-stone-500">
                      <strong>Missing ({m.missingIngredients.length}):</strong>{" "}
                      {m.missingIngredients.join(", ")}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {m.missingIngredients.length > 0 && shoppingLists.length > 0 && (
                    <button
                      onClick={() => addMissingToShoppingList(m)}
                      className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" /> Add Missing
                    </button>
                  )}
                  <button
                    onClick={() => onOpenRecipe(m.recipe)}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Open Recipe
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
