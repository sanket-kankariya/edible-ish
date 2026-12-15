import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Calendar,
  ChefHat,
  Clock,
  Moon,
  Pin,
  Plus,
  RefreshCw,
  Refrigerator,
  Search,
  ShoppingCart,
  Star,
  Sun,
  Tag,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import type {
  ClippedRecipeDraft,
  Label,
  LabelGroup,
  MealPlan,
  Recipe,
  ShoppingList,
} from "@shared/types";
import { api } from "./api";
import { CookingToolbar, type ActiveTimer } from "./components/CookingToolbar";
import { RecipeViewModal } from "./components/RecipeViewModal";
import { RecipeEditorModal } from "./components/RecipeEditorModal";
import { LabelsModal } from "./components/LabelsModal";
import { MealPlannerPage } from "./components/MealPlannerPage";
import { ShoppingListsPage } from "./components/ShoppingListsPage";
import { ImportExportCookbookPage } from "./components/ImportExportCookbookPage";
import { SearchByIngredientsPage } from "./components/SearchByIngredientsPage";
import { InstallGatePage } from "./components/InstallGatePage";

type Tab = "recipes" | "meal-plan" | "shopping" | "fridge" | "import-cookbook";

export default function App() {
  const [tab, setTab] = useState<Tab>("recipes");
  const [dark, setDark] = useState(() => localStorage.getItem("rs_dark") === "true");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [labelGroups, setLabelGroups] = useState<LabelGroup[]>([]);
  const [mealPlans, setMealPlans] = useState<MealPlan[]>([]);
  const [shoppingLists, setShoppingLists] = useState<ShoppingList[]>([]);

  // Recipe browser filters
  const [search, setSearch] = useState("");
  const [folder, setFolder] = useState<"main" | "inbox" | "all">("main");
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [sort, setSort] = useState<"newest" | "oldest" | "title" | "rating">("newest");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals & Cooking bar
  const [viewingRecipe, setViewingRecipe] = useState<Recipe | null>(null);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [creatingRecipe, setCreatingRecipe] = useState(false);
  const [clippedDraft, setClippedDraft] = useState<ClippedRecipeDraft | null>(null);
  const [showLabelsModal, setShowLabelsModal] = useState(false);
  const [timers, setTimers] = useState<ActiveTimer[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(() => !navigator.onLine);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as any).standalone === true
  );
  const [isMobileViewport, setIsMobileViewport] = useState(() => window.innerWidth < 768);
  const bypassGate = new URLSearchParams(window.location.search).get("app") === "1";

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, reg) {
      if (reg) {
        setInterval(() => {
          reg.update().catch(() => {});
        }, 60 * 60 * 1000);
      }
    },
  });

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    const media = window.matchMedia("(display-mode: standalone)");
    const onDisplayChange = () =>
      setIsStandalone(media.matches || (navigator as any).standalone === true);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("resize", onResize);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    media.addEventListener("change", onDisplayChange);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      media.removeEventListener("change", onDisplayChange);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    localStorage.setItem("rs_dark", String(dark));

    const themeColor = dark ? "#1c1917" : "#ffffff";
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", themeColor);
    document
      .querySelector('meta[name="color-scheme"]')
      ?.setAttribute("content", dark ? "dark" : "light");
  }, [dark]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const refreshMetadata = async () => {
    const [lbls, grps, plans, lists] = await Promise.all([
      api.listLabels(),
      api.listLabelGroups(),
      api.listMealPlans(),
      api.listShoppingLists(),
    ]);
    setLabels(lbls);
    setLabelGroups(grps);
    setMealPlans(plans);
    setShoppingLists(lists);
  };

  const refreshRecipes = async () => {
    const data = await api.listRecipes({
      search,
      folder,
      labelIds: selectedLabelIds,
      pinnedOnly,
      sort,
    });
    setRecipes(data);
  };

  useEffect(() => {
    refreshMetadata();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      refreshRecipes();
    }, 150);
    return () => clearTimeout(t);
  }, [search, folder, selectedLabelIds.join(","), pinnedOnly, sort]);

  const pinnedRecipes = recipes.filter((r) => r.pinned);

  const startTimer = (label: string, seconds: number) => {
    setTimers((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        label,
        totalSeconds: seconds,
        remainingSeconds: seconds,
        running: true,
      },
    ]);
    notify(`Started timer: ${label}`);
  };

  const toggleSelectBulk = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`Delete ${selectedIds.length} selected recipe(s)?`)) return;
    await api.deleteRecipes(selectedIds);
    setSelectedIds([]);
    await Promise.all([refreshRecipes(), refreshMetadata()]);
    notify("Deleted selected recipes");
  };

  const navItems: Array<{ id: Tab; label: string; shortLabel: string; icon: React.ReactNode }> = [
    { id: "recipes", label: "Recipes", shortLabel: "Recipes", icon: <ChefHat className="w-4 h-4" /> },
    { id: "meal-plan", label: "Meal Plan", shortLabel: "Plan", icon: <Calendar className="w-4 h-4" /> },
    { id: "shopping", label: "Shopping List", shortLabel: "Shop", icon: <ShoppingCart className="w-4 h-4" /> },
    { id: "fridge", label: "By Ingredients", shortLabel: "Fridge", icon: <Refrigerator className="w-4 h-4" /> },
    {
      id: "import-cookbook",
      label: "Import & Cookbook",
      shortLabel: "Import",
      icon: <BookOpen className="w-4 h-4" />,
    },
  ];

  if (isMobileViewport && !isStandalone && !bypassGate) {
    return (
      <InstallGatePage
        deferredPrompt={deferredInstallPrompt}
        onClearPrompt={() => setDeferredInstallPrompt(null)}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col pb-24 md:pb-20">
      {/* Header */}
      <header className="no-print sticky top-0 z-30 bg-white/90 dark:bg-stone-900/90 backdrop-blur border-b border-stone-200 dark:border-stone-800">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <ChefHat className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-base leading-tight truncate">Edible-ish</h1>
              <p className="text-[11px] text-stone-500 hidden sm:block">Personal Kitchen Hub</p>
            </div>
          </div>

          <nav className="hidden md:flex flex-wrap items-center gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-xl text-sm font-medium flex items-center gap-1.5 transition cursor-pointer ${
                  tab === item.id
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isOffline && (
              <span
                title="Working offline — all changes saved locally"
                className="px-2 py-1 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[11px] font-semibold flex items-center gap-1"
              >
                <WifiOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Offline</span>
              </span>
            )}
            <button
              onClick={() => {
                setEditingRecipe(null);
                setClippedDraft(null);
                setCreatingRecipe(true);
              }}
              className="px-3 py-2 sm:py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden xs:inline sm:inline">New Recipe</span>
              <span className="sm:hidden">New</span>
            </button>
            <button
              onClick={() => setDark(!dark)}
              title="Toggle theme"
              className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-4 py-4 sm:py-6">
        {needRefresh && (
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-600 text-white px-4 py-3 shadow-md">
            <div className="flex items-center gap-2 text-sm font-medium">
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>
                A new version of <strong>Edible-ish</strong> is ready! Your local recipes stay safe.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => updateServiceWorker(true)}
                className="px-3.5 py-1.5 rounded-xl bg-white text-emerald-700 text-xs font-bold hover:bg-emerald-50 cursor-pointer"
              >
                Update Now
              </button>
              <button
                onClick={() => setNeedRefresh(false)}
                title="Dismiss"
                className="p-1 rounded-lg hover:bg-emerald-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        {tab === "recipes" && (
          <div className="space-y-4 sm:space-y-5">
            {/* Search & Filters */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-3.5 sm:p-4 space-y-3">
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                <div className="relative col-span-2 sm:flex-1 sm:min-w-56">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3 sm:top-2.5" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search recipes, ingredients, instructions, notes..."
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 pl-9 pr-3 py-2.5 sm:py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <select
                  value={folder}
                  onChange={(e) => setFolder(e.target.value as any)}
                  className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2.5 sm:py-2 text-sm"
                >
                  <option value="main">My Recipes</option>
                  <option value="inbox">Inbox</option>
                  <option value="all">All Folders</option>
                </select>

                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as any)}
                  className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2.5 sm:py-2 text-sm"
                >
                  <option value="newest">Newest Updated</option>
                  <option value="oldest">Oldest First</option>
                  <option value="title">Title (A-Z)</option>
                  <option value="rating">Highest Rated</option>
                </select>

                <button
                  onClick={() => setPinnedOnly(!pinnedOnly)}
                  className={`px-3 py-2.5 sm:py-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1 cursor-pointer ${
                    pinnedOnly
                      ? "bg-amber-100 dark:bg-amber-950 border-amber-400 text-amber-900 dark:text-amber-200"
                      : "border-stone-300 dark:border-stone-700"
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" /> Pinned
                </button>

                <button
                  onClick={() => setShowLabelsModal(true)}
                  className="px-3 py-2.5 sm:py-2 rounded-xl text-xs font-medium border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5" /> Manage Labels
                </button>
              </div>

              {/* Label filter pills */}
              {labels.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {labels.map((l) => {
                    const active = selectedLabelIds.includes(l.id);
                    return (
                      <button
                        key={l.id}
                        onClick={() =>
                          setSelectedLabelIds((prev) =>
                            active ? prev.filter((x) => x !== l.id) : [...prev, l.id]
                          )
                        }
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium border cursor-pointer transition ${
                          active
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:border-emerald-500"
                        }`}
                      >
                        {l.title} ({l.recipeCount ?? 0})
                      </button>
                    );
                  })}
                  {selectedLabelIds.length > 0 && (
                    <button
                      onClick={() => setSelectedLabelIds([])}
                      className="text-xs text-stone-400 hover:text-stone-600 px-2 cursor-pointer"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              )}

              {selectedIds.length > 0 && (
                <div className="flex items-center justify-between pt-2 border-t border-stone-200 dark:border-stone-800 text-xs">
                  <span className="font-semibold">{selectedIds.length} selected</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setSelectedIds([])}
                      className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-stone-700 cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      onClick={handleBulkDelete}
                      className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Selected
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Recipe Grid */}
            {recipes.length === 0 ? (
              <div className="text-center py-16 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3">
                <ChefHat className="w-10 h-10 text-stone-300 mx-auto" />
                <p className="text-stone-500 text-sm">
                  No recipes match your current view. Create one or clip a recipe from a URL!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {recipes.map((r) => {
                  const selected = selectedIds.includes(r.id);
                  return (
                    <div
                      key={r.id}
                      className={`group bg-white dark:bg-stone-900 rounded-2xl border overflow-hidden flex flex-col transition shadow-2xs hover:shadow-md ${
                        selected
                          ? "border-emerald-500 ring-2 ring-emerald-500/30"
                          : "border-stone-200 dark:border-stone-800"
                      }`}
                    >
                      <div
                        onClick={() => setViewingRecipe(r)}
                        className="relative h-40 bg-stone-100 dark:bg-stone-800 cursor-pointer overflow-hidden"
                      >
                        {r.images[0] ? (
                          <img
                            src={r.images[0]}
                            alt={r.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-stone-300 dark:text-stone-700">
                            <ChefHat className="w-12 h-12" />
                          </div>
                        )}
                        <input
                          type="checkbox"
                          checked={selected}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelectBulk(r.id)}
                          title="Select for bulk action"
                          className="absolute top-3 left-3 w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                        />
                        {r.pinned && (
                          <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center gap-1">
                            <Pin className="w-3 h-3" /> Pinned
                          </span>
                        )}
                      </div>

                      <div
                        onClick={() => setViewingRecipe(r)}
                        className="p-4 flex-1 flex flex-col justify-between gap-2 cursor-pointer"
                      >
                        <div>
                          <h3 className="font-bold text-base leading-snug group-hover:text-emerald-600 transition">
                            {r.title}
                          </h3>
                          {r.description && (
                            <p className="text-xs text-stone-500 line-clamp-2 mt-1">
                              {r.description}
                            </p>
                          )}
                        </div>

                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between text-xs text-stone-500">
                            <span className="flex items-center gap-1">
                              {r.totalTime && (
                                <>
                                  <Clock className="w-3.5 h-3.5" /> {r.totalTime}
                                </>
                              )}
                            </span>
                            {r.rating && (
                              <span className="flex items-center gap-0.5 text-amber-500 font-semibold">
                                <Star className="w-3.5 h-3.5 fill-amber-400" /> {r.rating}
                              </span>
                            )}
                          </div>
                          {r.labels.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {r.labels.slice(0, 4).map((l) => (
                                <span
                                  key={l.id}
                                  className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium"
                                >
                                  {l.title}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === "meal-plan" && (
          <MealPlannerPage
            mealPlans={mealPlans}
            recipes={recipes}
            shoppingLists={shoppingLists}
            onRefreshPlans={refreshMetadata}
            onOpenRecipeById={async (id) => {
              const r = await api.getRecipe(id);
              setViewingRecipe(r);
            }}
            onNotify={notify}
          />
        )}

        {tab === "shopping" && (
          <ShoppingListsPage
            shoppingLists={shoppingLists}
            recipes={recipes}
            onRefreshLists={refreshMetadata}
            onNotify={notify}
          />
        )}

        {tab === "fridge" && (
          <SearchByIngredientsPage
            shoppingLists={shoppingLists}
            onOpenRecipe={(r) => setViewingRecipe(r)}
            onNotify={notify}
          />
        )}

        {tab === "import-cookbook" && (
          <ImportExportCookbookPage
            recipes={recipes}
            labels={labels}
            onRecipesImported={async () => {
              await Promise.all([refreshRecipes(), refreshMetadata()]);
            }}
            onEditClippedDraft={(draft) => {
              setClippedDraft(draft);
              setEditingRecipe(null);
              setCreatingRecipe(true);
            }}
            onNotify={notify}
          />
        )}
      </main>

      {/* Modals */}
      {viewingRecipe && (
        <RecipeViewModal
          recipe={viewingRecipe}
          shoppingLists={shoppingLists}
          mealPlans={mealPlans}
          onClose={() => setViewingRecipe(null)}
          onEdit={(r) => {
            setViewingRecipe(null);
            setEditingRecipe(r);
            setCreatingRecipe(true);
          }}
          onUpdated={async (updated) => {
            setViewingRecipe(updated);
            await Promise.all([refreshRecipes(), refreshMetadata()]);
          }}
          onDeleted={async () => {
            setViewingRecipe(null);
            await Promise.all([refreshRecipes(), refreshMetadata()]);
            notify("Recipe deleted");
          }}
          onCloned={async (cloned) => {
            setViewingRecipe(cloned);
            await Promise.all([refreshRecipes(), refreshMetadata()]);
          }}
          onStartTimer={startTimer}
          onNotify={notify}
        />
      )}

      {creatingRecipe && (
        <RecipeEditorModal
          recipe={editingRecipe}
          draft={clippedDraft}
          allLabels={labels}
          onClose={() => {
            setCreatingRecipe(false);
            setEditingRecipe(null);
            setClippedDraft(null);
          }}
          onSaved={async (saved) => {
            setCreatingRecipe(false);
            setEditingRecipe(null);
            setClippedDraft(null);
            setViewingRecipe(saved);
            await Promise.all([refreshRecipes(), refreshMetadata()]);
            notify("Recipe saved!");
          }}
        />
      )}

      {showLabelsModal && (
        <LabelsModal
          labels={labels}
          groups={labelGroups}
          onClose={() => setShowLabelsModal(false)}
          onRefresh={async () => {
            await Promise.all([refreshMetadata(), refreshRecipes()]);
          }}
        />
      )}

      {/* Persistent Cooking Bar */}
      <CookingToolbar
        pinnedRecipes={pinnedRecipes}
        onOpenRecipe={(r) => setViewingRecipe(r)}
        onUnpinRecipe={async (r) => {
          await api.updateRecipe(r.id, { pinned: false });
          await refreshRecipes();
        }}
        timers={timers}
        setTimers={setTimers}
      />

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
                  active
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-stone-500 dark:text-stone-400"
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-full ${
                    active ? "bg-emerald-100 dark:bg-emerald-950/70" : ""
                  }`}
                >
                  {item.icon}
                </span>
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast */}
      {toast && (
        <div className="no-print fixed bottom-20 left-4 right-4 sm:bottom-auto sm:top-16 sm:left-auto sm:right-4 z-70 bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium text-center sm:text-left">
          {toast}
        </div>
      )}
    </div>
  );
}
