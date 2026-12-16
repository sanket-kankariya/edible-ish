import React, { useState } from "react";
import { X, Upload, Plus, Trash2, Star } from "lucide-react";
import type { ClippedRecipeDraft, Label, Recipe, RecipeInput } from "@shared/types";
import {
  INGREDIENT_SECTIONS,
  INSTRUCTION_SECTIONS,
  parseStructuredText,
  serializeStructuredText,
} from "@shared/recipeSections";
import { api } from "../api";

export const RecipeEditorModal: React.FC<{
  recipe?: Recipe | null;
  draft?: ClippedRecipeDraft | null;
  allLabels: Label[];
  onOpenLabelsModal?: () => void;
  onClose: () => void;
  onSaved: (saved: Recipe) => void;
}> = ({ recipe, draft, allLabels, onOpenLabelsModal, onClose, onSaved }) => {
  const [title, setTitle] = useState(recipe?.title ?? draft?.title ?? "");
  const [description, setDescription] = useState(
    recipe?.description ?? draft?.description ?? ""
  );
  const [yieldVal, setYieldVal] = useState(recipe?.yield ?? draft?.yield ?? "");
  const [prepTime, setPrepTime] = useState(recipe?.prepTime ?? draft?.prepTime ?? "");
  const [cookTime, setCookTime] = useState(recipe?.cookTime ?? draft?.cookTime ?? "");
  const [totalTime, setTotalTime] = useState(recipe?.totalTime ?? draft?.totalTime ?? "");
  const [source, setSource] = useState(recipe?.source ?? draft?.source ?? "");
  const [url, setUrl] = useState(recipe?.url ?? draft?.url ?? "");
  const [rating, setRating] = useState<number | null>(recipe?.rating ?? null);

  const initialIngs = parseStructuredText(
    recipe?.ingredients ?? draft?.ingredients ?? "",
    INGREDIENT_SECTIONS,
    "Must Have"
  );
  const initialSteps = parseStructuredText(
    recipe?.instructions ?? draft?.instructions ?? "",
    INSTRUCTION_SECTIONS,
    "Cooking"
  );

  const [ingBuckets, setIngBuckets] = useState<Record<string, string>>(() => ({
    "Must Have": (initialIngs.buckets["Must Have"] || []).join("\n"),
    Common: (initialIngs.buckets["Common"] || []).join("\n"),
    Optional: (initialIngs.buckets["Optional"] || []).join("\n"),
  }));
  const [stepBuckets, setStepBuckets] = useState<Record<string, string>>(() => ({
    "Pre Prep": (initialSteps.buckets["Pre Prep"] || []).join("\n"),
    Cooking: (initialSteps.buckets["Cooking"] || []).join("\n"),
    Garnishing: (initialSteps.buckets["Garnishing"] || []).join("\n"),
  }));
  const [notes, setNotes] = useState(recipe?.notes ?? draft?.notes ?? "");
  const [nutrition, setNutrition] = useState(recipe?.nutrition ?? draft?.nutrition ?? "");
  const [images, setImages] = useState<string[]>(
    recipe?.images ?? (draft?.imageUrl ? [draft.imageUrl] : [])
  );
  const [selectedLabels, setSelectedLabels] = useState<string[]>(
    recipe?.labels.map((l) => l.title) ?? []
  );
  const [newLabel, setNewLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { url: uploadedUrl } = await api.uploadImage(file);
      setImages((prev) => [...prev, uploadedUrl]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const addLabel = () => {
    const clean = newLabel.trim();
    if (!clean) return;
    if (!selectedLabels.some((l) => l.toLowerCase() === clean.toLowerCase())) {
      setSelectedLabels((prev) => [...prev, clean]);
    }
    setNewLabel("");
  };

  const toggleExistingLabel = (labelTitle: string) => {
    setSelectedLabels((prev) =>
      prev.some((l) => l.toLowerCase() === labelTitle.toLowerCase())
        ? prev.filter((l) => l.toLowerCase() !== labelTitle.toLowerCase())
        : [...prev, labelTitle]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Recipe title is required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const finalizedImages = [...images];

      const ingredients = serializeStructuredText(
        {
          "Must Have": (ingBuckets["Must Have"] || "").split(/\r?\n/),
          Common: (ingBuckets["Common"] || "").split(/\r?\n/),
          Optional: (ingBuckets["Optional"] || "").split(/\r?\n/),
        },
        INGREDIENT_SECTIONS,
        initialIngs.extras
      );
      const instructions = serializeStructuredText(
        {
          "Pre Prep": (stepBuckets["Pre Prep"] || "").split(/\r?\n/),
          Cooking: (stepBuckets["Cooking"] || "").split(/\r?\n/),
          Garnishing: (stepBuckets["Garnishing"] || "").split(/\r?\n/),
        },
        INSTRUCTION_SECTIONS,
        initialSteps.extras
      );

      const payload: RecipeInput = {
        title: title.trim(),
        description,
        yield: yieldVal,
        prepTime,
        cookTime,
        totalTime,
        source,
        url,
        folder: "main",
        rating,
        ingredients,
        instructions,
        notes,
        nutrition,
        images: finalizedImages,
        labelTitles: selectedLabels,
      };
      const saved = recipe
        ? await api.updateRecipe(recipe.id, payload)
        : await api.createRecipe(payload);
      onSaved(saved);
    } catch (err: any) {
      setError(err.message || "Failed to save recipe");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-stone-900 sm:border border-stone-200 dark:border-stone-800 rounded-none sm:rounded-2xl w-full h-full sm:h-auto max-w-3xl sm:max-h-[92vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-stone-200 dark:border-stone-800">
          <h2 className="text-lg font-bold">
            {recipe ? "Edit Recipe" : draft ? "Review Clipped Recipe" : "New Recipe"}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                Title *
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Classic Margherita Pizza"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                Yield / Servings
              </label>
              <input
                value={yieldVal}
                onChange={(e) => setYieldVal(e.target.value)}
                placeholder="4 servings"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                  Prep
                </label>
                <input
                  value={prepTime}
                  onChange={(e) => setPrepTime(e.target.value)}
                  placeholder="10m"
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                  Cook
                </label>
                <input
                  value={cookTime}
                  onChange={(e) => setCookTime(e.target.value)}
                  placeholder="20m"
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                  Total
                </label>
                <input
                  value={totalTime}
                  onChange={(e) => setTotalTime(e.target.value)}
                  placeholder="30m"
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-2.5 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                Source
              </label>
              <input
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Grandma / Serious Eats"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                URL
              </label>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                Rating
              </label>
              <div className="flex items-center gap-1 py-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    type="button"
                    key={n}
                    onClick={() => setRating(rating === n ? null : n)}
                    className="cursor-pointer p-0.5"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        rating && n <= rating
                          ? "fill-amber-400 text-amber-400"
                          : "text-stone-300 dark:text-stone-600"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Images */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-2">
              Photos
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {images.map((img, i) => (
                <div key={i} className="relative w-24 h-24 rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700">
                  <img src={img} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                    className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
              <label className="w-24 h-24 rounded-xl border-2 border-dashed border-stone-300 dark:border-stone-700 flex flex-col items-center justify-center text-xs text-stone-500 hover:border-emerald-500 hover:text-emerald-600 cursor-pointer">
                <Upload className="w-5 h-5 mb-1" />
                {uploading ? "..." : "Upload"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Labels */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500">
                Labels / Tags
              </label>
              {onOpenLabelsModal && (
                <button
                  type="button"
                  onClick={onOpenLabelsModal}
                  className="text-xs font-medium text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 cursor-pointer"
                >
                  Manage labels & groups
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {selectedLabels.map((title) => (
                <span
                  key={title}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 text-xs font-medium"
                >
                  {title}
                  <button
                    type="button"
                    onClick={() => toggleExistingLabel(title)}
                    className="cursor-pointer hover:text-red-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 mb-2">
              <input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLabel();
                  }
                }}
                placeholder="Add label (e.g. Dinner, Quick, Vegan)..."
                className="flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={addLabel}
                className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-sm font-medium flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
            {allLabels.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {allLabels
                  .filter(
                    (l) => !selectedLabels.some((s) => s.toLowerCase() === l.title.toLowerCase())
                  )
                  .slice(0, 14)
                  .map((l) => (
                    <button
                      type="button"
                      key={l.id}
                      onClick={() => toggleExistingLabel(l.title)}
                      className="text-xs px-2 py-0.5 rounded-full border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:border-emerald-500 hover:text-emerald-600 cursor-pointer"
                    >
                      + {l.title}
                    </button>
                  ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                Ingredients (one per line)
              </p>
              {INGREDIENT_SECTIONS.map((sec) => (
                <div key={sec}>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    {sec}
                  </label>
                  <textarea
                    rows={sec === "Must Have" ? 4 : 3}
                    value={ingBuckets[sec] || ""}
                    onChange={(e) =>
                      setIngBuckets((prev) => ({ ...prev, [sec]: e.target.value }))
                    }
                    placeholder={
                      sec === "Must Have"
                        ? "8 oz spaghetti\n3 tbsp butter\n4 cloves garlic, minced"
                        : sec === "Common"
                        ? "1/2 tsp salt\n2 tbsp olive oil"
                        : "1/4 tsp red pepper flakes\n2 tbsp fresh parsley"
                    }
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                Instructions (one step per line)
              </p>
              {INSTRUCTION_SECTIONS.map((sec) => (
                <div key={sec}>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    {sec}
                  </label>
                  <textarea
                    rows={sec === "Cooking" ? 4 : 3}
                    value={stepBuckets[sec] || ""}
                    onChange={(e) =>
                      setStepBuckets((prev) => ({ ...prev, [sec]: e.target.value }))
                    }
                    placeholder={
                      sec === "Pre Prep"
                        ? "Mince garlic and chop herbs.\nPreheat oven to 425°F."
                        : sec === "Cooking"
                        ? "Boil pasta until al dente.\nSauté garlic in butter for 2 minutes."
                        : "Top with fresh parsley and serve immediately."
                    }
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                Notes
              </label>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Substitutions, storage tips, or pairing notes..."
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                Nutrition (one per line)
              </label>
              <textarea
                rows={4}
                value={nutrition}
                onChange={(e) => setNutrition(e.target.value)}
                placeholder={"Calories: 420 kcal\nProtein: 18g\nCarbs: 48g\nFat: 16g"}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-stone-200 dark:border-stone-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-stone-300 dark:border-stone-700 text-sm font-medium hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Saving..." : recipe ? "Save Changes" : "Create Recipe"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
