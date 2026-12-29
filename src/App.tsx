import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Calendar,
  ChefHat,
  Moon,
  Plus,
  RefreshCw,
  Refrigerator,
  ShoppingCart,
  Sun,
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
import { NewRecipeMenuModal } from "./components/NewRecipeMenuModal";
import { LabelsModal } from "./components/LabelsModal";
import { MealPlannerPage } from "./components/MealPlannerPage";
import { ShoppingListsPage } from "./components/ShoppingListsPage";
import { ImportExportCookbookPage } from "./components/ImportExportCookbookPage";
import { SearchByIngredientsPage } from "./components/SearchByIngredientsPage";
import { InstallGatePage } from "./components/InstallGatePage";
import { HotelMenuCard } from "./components/HotelMenuCard";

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
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [sort, setSort] = useState<"newest" | "oldest" | "title" | "rating">("newest");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals & Cooking bar
  const [viewingRecipe, setViewingRecipe] = useState<Recipe | null>(null);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [creatingRecipe, setCreatingRecipe] = useState(false);
  const [showNewRecipeMenu, setShowNewRecipeMenu] = useState(false);
  const [clippedDraft, setClippedDraft] = useState<ClippedRecipeDraft | null>(null);
  const [showLabelsModal, setShowLabelsModal] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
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
      folder: "all",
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
  }, [search, selectedLabelIds.join(","), pinnedOnly, sort]);

  const pinnedRecipes = recipes.filter((r) => r.pinned);
  const hasCookingBar = pinnedRecipes.length > 0 || timers.length > 0;

  // Browser / Android hardware Back button support for modals, filter dialog, and tabs
  const hasPrimaryOverlay = Boolean(
    viewingRecipe || creatingRecipe || showNewRecipeMenu || showFilterMenu
  );
  const desiredHistoryDepth =
    (tab !== "recipes" ? 1 : 0) +
    (hasPrimaryOverlay ? 1 : 0) +
    (showLabelsModal ? 1 : 0);

  const historyDepthRef = useRef(0);
  const pendingBackRef = useRef(0);
  const navStateRef = useRef({
    tab,
    showFilterMenu,
    showNewRecipeMenu,
    viewingRecipe,
    creatingRecipe,
    showLabelsModal,
  });
  navStateRef.current = {
    tab,
    showFilterMenu,
    showNewRecipeMenu,
    viewingRecipe,
    creatingRecipe,
    showLabelsModal,
  };

  useEffect(() => {
    if (desiredHistoryDepth > historyDepthRef.current) {
      while (historyDepthRef.current < desiredHistoryDepth) {
        historyDepthRef.current += 1;
        window.history.pushState({ edibleDepth: historyDepthRef.current }, "");
      }
    } else if (desiredHistoryDepth < historyDepthRef.current) {
      const diff = historyDepthRef.current - desiredHistoryDepth;
      historyDepthRef.current = desiredHistoryDepth;
      pendingBackRef.current += 1;
      window.history.go(-diff);
    }
  }, [desiredHistoryDepth]);

  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      if (pendingBackRef.current > 0) {
        pendingBackRef.current -= 1;
        return;
      }

      const targetDepth =
        typeof e.state?.edibleDepth === "number" ? e.state.edibleDepth : 0;
      const cur = navStateRef.current;
      const curDepth =
        (cur.tab !== "recipes" ? 1 : 0) +
        (cur.viewingRecipe || cur.creatingRecipe || cur.showNewRecipeMenu || cur.showFilterMenu ? 1 : 0) +
        (cur.showLabelsModal ? 1 : 0);

      historyDepthRef.current = targetDepth;

      let stepsToClose = Math.max(1, curDepth - targetDepth);
      let labelsOpen = cur.showLabelsModal;
      let editorOpen = cur.creatingRecipe;
      let newMenuOpen = cur.showNewRecipeMenu;
      let viewOpen = Boolean(cur.viewingRecipe);
      let filterOpen = cur.showFilterMenu;
      let activeTab = cur.tab;

      while (stepsToClose > 0) {
        if (labelsOpen) {
          labelsOpen = false;
          setShowLabelsModal(false);
        } else if (editorOpen) {
          editorOpen = false;
          setCreatingRecipe(false);
          setEditingRecipe(null);
          setClippedDraft(null);
        } else if (newMenuOpen) {
          newMenuOpen = false;
          setShowNewRecipeMenu(false);
        } else if (viewOpen) {
          viewOpen = false;
          setViewingRecipe(null);
        } else if (filterOpen) {
          filterOpen = false;
          setShowFilterMenu(false);
        } else if (activeTab !== "recipes") {
          activeTab = "recipes";
          setTab("recipes");
        }
        stepsToClose -= 1;
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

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
    <div
      className={
        tab === "recipes"
          ? `fixed inset-0 flex flex-col overflow-hidden print:static print:h-auto print:overflow-visible ${
              hasCookingBar
                ? "pb-32 md:pb-16"
                : "pb-[calc(4rem+env(safe-area-inset-bottom,0px))] md:pb-2"
            }`
          : "min-h-dvh flex flex-col pb-24 md:pb-20"
      }
    >
      {/* Header */}
      <header className="no-print shrink-0 sticky top-0 z-30 bg-white/90 dark:bg-stone-900/90 backdrop-blur border-b border-stone-200 dark:border-stone-800">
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
              onClick={() => setShowNewRecipeMenu(true)}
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
      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-3 sm:px-4 ${
          tab === "recipes"
            ? "min-h-0 flex flex-col overflow-hidden py-2.5 sm:py-4"
            : "py-4 sm:py-6"
        }`}
      >
        {needRefresh && (
          <div className="no-print shrink-0 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-600 text-white px-4 py-3 shadow-md">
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
          <HotelMenuCard
            recipes={recipes}
            labels={labels}
            labelGroups={labelGroups}
            search={search}
            onSearchChange={setSearch}
            sort={sort}
            onSortChange={setSort}
            pinnedOnly={pinnedOnly}
            onTogglePinnedOnly={() => setPinnedOnly((p) => !p)}
            selectedLabelIds={selectedLabelIds}
            onToggleLabelId={(id) =>
              setSelectedLabelIds((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
              )
            }
            onClearLabelIds={() => setSelectedLabelIds([])}
            selectedIds={selectedIds}
            onToggleSelectBulk={toggleSelectBulk}
            onClearSelectedIds={() => setSelectedIds([])}
            onBulkDelete={handleBulkDelete}
            onOpenRecipe={(r) => setViewingRecipe(r)}
            onCreateRecipe={() => setShowNewRecipeMenu(true)}
            filterMenuOpen={showFilterMenu}
            onFilterMenuOpenChange={setShowFilterMenu}
          />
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
            onOpenLabelsModal={() => setShowLabelsModal(true)}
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

      {showNewRecipeMenu && (
        <NewRecipeMenuModal
          onClose={() => setShowNewRecipeMenu(false)}
          onWriteRecipe={() => {
            setShowNewRecipeMenu(false);
            setEditingRecipe(null);
            setClippedDraft(null);
            setCreatingRecipe(true);
          }}
          onClippedDraft={(draft) => {
            setShowNewRecipeMenu(false);
            setEditingRecipe(null);
            setClippedDraft(draft);
            setCreatingRecipe(true);
          }}
          onImportedRecipes={async (imported, usedAi) => {
            setShowNewRecipeMenu(false);
            await Promise.all([refreshRecipes(), refreshMetadata()]);
            if (imported.length === 1) {
              setViewingRecipe(imported[0]);
            }
            notify(
              usedAi
                ? `Formatted with AI & imported ${imported.length} recipe(s)`
                : `Imported ${imported.length} recipe(s) from text`
            );
          }}
          onNotify={notify}
        />
      )}

      {creatingRecipe && (
        <RecipeEditorModal
          recipe={editingRecipe}
          draft={clippedDraft}
          allLabels={labels}
          onOpenLabelsModal={() => setShowLabelsModal(true)}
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
