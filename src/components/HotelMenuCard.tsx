import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type { Label, LabelGroup, Recipe } from "@shared/types";

interface MenuSection {
  category: string;
  recipes: Recipe[];
}

interface MenuPageBlock {
  category: string;
  continued: boolean;
  recipes: Recipe[];
}

interface MenuPageData {
  pageNumber: number;
  showCrest?: boolean;
  coverOnly?: boolean;
  blocks: MenuPageBlock[];
}

interface SpreadData {
  left: MenuPageData;
  right: MenuPageData | null;
}

const COURSE_RANK_GROUPS: Array<{ rank: number; keywords: string[] }> = [
  { rank: 10, keywords: ["breakfast", "brunch", "morning", "eggs", "pancake"] },
  {
    rank: 20,
    keywords: [
      "starter",
      "starters",
      "appetizer",
      "appetizers",
      "small plates",
      "tapas",
      "snack",
      "snacks",
    ],
  },
  { rank: 30, keywords: ["soup", "soups", "salad", "salads"] },
  {
    rank: 40,
    keywords: ["lunch", "sandwich", "sandwiches", "wrap", "wraps", "taco", "tacos", "burger"],
  },
  {
    rank: 50,
    keywords: ["pasta", "noodle", "noodles", "rice", "risotto", "bowl", "bowls", "pizza"],
  },
  {
    rank: 60,
    keywords: [
      "main",
      "mains",
      "entree",
      "entrees",
      "entrée",
      "entrées",
      "dinner",
      "seafood",
      "fish",
      "chicken",
      "poultry",
      "beef",
      "pork",
      "lamb",
      "curry",
      "grill",
      "bbq",
      "roast",
    ],
  },
  {
    rank: 70,
    keywords: ["side", "sides", "bread", "breads", "sauce", "sauces", "dip", "dips", "condiment"],
  },
  {
    rank: 80,
    keywords: [
      "dessert",
      "desserts",
      "sweet",
      "sweets",
      "cake",
      "cakes",
      "pastry",
      "pastries",
      "baking",
      "bakery",
      "cookie",
      "cookies",
      "pie",
    ],
  },
  {
    rank: 90,
    keywords: [
      "drink",
      "drinks",
      "beverage",
      "beverages",
      "cocktail",
      "cocktails",
      "mocktail",
      "smoothie",
      "coffee",
      "tea",
    ],
  },
];

function getCourseRank(labelTitle: string, isCourseGroup: boolean): number {
  const lower = labelTitle.trim().toLowerCase();
  for (const group of COURSE_RANK_GROUPS) {
    if (group.keywords.some((kw) => lower === kw || lower.includes(kw))) {
      return isCourseGroup ? group.rank - 5 : group.rank;
    }
  }
  return isCourseGroup ? 95 : 200;
}

function pickPrimaryCategory(
  recipe: Recipe,
  courseGroupIds: Set<string>,
  anyGroupIds: Set<string>
): string {
  if (recipe.labels.length === 0) return "Chef's Specials";

  const ranked = [...recipe.labels].sort((a, b) => {
    const aCourseGroup = a.groupId ? courseGroupIds.has(a.groupId) : false;
    const bCourseGroup = b.groupId ? courseGroupIds.has(b.groupId) : false;
    const rankDiff = getCourseRank(a.title, aCourseGroup) - getCourseRank(b.title, bCourseGroup);
    if (rankDiff !== 0) return rankDiff;

    const aGrouped = a.groupId && anyGroupIds.has(a.groupId) ? 0 : 1;
    const bGrouped = b.groupId && anyGroupIds.has(b.groupId) ? 0 : 1;
    if (aGrouped !== bGrouped) return aGrouped - bGrouped;

    return a.title.localeCompare(b.title);
  });

  return ranked[0].title;
}

function buildMenuSections(recipes: Recipe[], labelGroups: LabelGroup[]): MenuSection[] {
  const courseGroupIds = new Set(
    labelGroups
      .filter((g) => /course|category|menu|meal|section|type/i.test(g.title))
      .map((g) => g.id)
  );
  const anyGroupIds = new Set(labelGroups.map((g) => g.id));

  const buckets = new Map<string, Recipe[]>();
  for (const recipe of recipes) {
    const category = pickPrimaryCategory(recipe, courseGroupIds, anyGroupIds);
    const list = buckets.get(category) ?? [];
    list.push(recipe);
    buckets.set(category, list);
  }

  return Array.from(buckets.entries())
    .map(([category, items]) => ({ category, recipes: items }))
    .sort((a, b) => {
      if (a.category === "Chef's Specials") return 1;
      if (b.category === "Chef's Specials") return -1;
      const rankDiff = getCourseRank(a.category, false) - getCourseRank(b.category, false);
      if (rankDiff !== 0) return rankDiff;
      return a.category.localeCompare(b.category);
    });
}

function paginateSections(
  sections: MenuSection[],
  pageCapacity = 12.5,
  crestCost = 3.5,
  headerCost = 1.65
): MenuPageData[] {
  if (sections.length === 0) return [];

  const PAGE_CAPACITY = pageCapacity;
  const CREST_COST = crestCost;
  const HEADER_COST = headerCost;
  const ITEM_COST = 1.0;

  const pages: MenuPageData[] = [];
  let currentBlocks: MenuPageBlock[] = [];
  let used = CREST_COST;
  let isFirstPage = true;

  const pushPage = () => {
    pages.push({
      pageNumber: pages.length + 1,
      showCrest: isFirstPage,
      blocks: currentBlocks,
    });
    currentBlocks = [];
    used = 0;
    isFirstPage = false;
  };

  for (const section of sections) {
    let idx = 0;
    let continued = false;

    while (idx < section.recipes.length) {
      if (used + HEADER_COST + ITEM_COST > PAGE_CAPACITY && currentBlocks.length > 0) {
        pushPage();
      }

      used += HEADER_COST;
      const chunk: Recipe[] = [];

      while (idx < section.recipes.length) {
        if (used + ITEM_COST > PAGE_CAPACITY && chunk.length > 0) {
          break;
        }
        chunk.push(section.recipes[idx]);
        used += ITEM_COST;
        idx++;
      }

      currentBlocks.push({
        category: section.category,
        continued,
        recipes: chunk,
      });

      if (idx < section.recipes.length) {
        continued = true;
        pushPage();
      }
    }
  }

  if (currentBlocks.length > 0) {
    pushPage();
  }

  return pages;
}

function buildDesktopSpreads(pages: MenuPageData[]): SpreadData[] {
  if (pages.length === 0) return [];

  if (pages.length === 1) {
    const blocks = pages[0].blocks;
    if (blocks.length >= 2) {
      const mid = Math.ceil(blocks.length / 2);
      return [
        {
          left: {
            pageNumber: 1,
            showCrest: true,
            blocks: blocks.slice(0, mid),
          },
          right: {
            pageNumber: 2,
            showCrest: false,
            blocks: blocks.slice(mid),
          },
        },
      ];
    }

    return [
      {
        left: {
          pageNumber: 1,
          showCrest: true,
          coverOnly: true,
          blocks: [],
        },
        right: {
          pageNumber: 2,
          showCrest: false,
          blocks,
        },
      },
    ];
  }

  const spreads: SpreadData[] = [];
  for (let i = 0; i < pages.length; i += 2) {
    spreads.push({
      left: pages[i],
      right: pages[i + 1] ?? null,
    });
  }
  return spreads;
}

function toRoman(num: number): string {
  const numerals: Array<[number, string]> = [
    [10, "x"],
    [9, "ix"],
    [5, "v"],
    [4, "iv"],
    [1, "i"],
  ];
  let n = Math.max(1, num);
  let out = "";
  for (const [val, sym] of numerals) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

interface HotelMenuCardProps {
  recipes: Recipe[];
  labels: Label[];
  labelGroups: LabelGroup[];
  search: string;
  onSearchChange: (v: string) => void;
  sort: "newest" | "oldest" | "title" | "rating";
  onSortChange: (v: "newest" | "oldest" | "title" | "rating") => void;
  pinnedOnly: boolean;
  onTogglePinnedOnly: () => void;
  selectedLabelIds: string[];
  onToggleLabelId: (id: string) => void;
  onClearLabelIds: () => void;
  selectedIds: string[];
  onToggleSelectBulk: (id: string) => void;
  onClearSelectedIds: () => void;
  onBulkDelete: () => void;
  onOpenRecipe: (recipe: Recipe) => void;
  onCreateRecipe: () => void;
  filterMenuOpen?: boolean;
  onFilterMenuOpenChange?: (open: boolean) => void;
}

export const HotelMenuCard: React.FC<HotelMenuCardProps> = ({
  recipes,
  labels,
  labelGroups,
  search,
  onSearchChange,
  sort,
  onSortChange,
  pinnedOnly,
  onTogglePinnedOnly,
  selectedLabelIds,
  onToggleLabelId,
  onClearLabelIds,
  selectedIds,
  onToggleSelectBulk,
  onClearSelectedIds,
  onBulkDelete,
  onOpenRecipe,
  onCreateRecipe,
  filterMenuOpen,
  onFilterMenuOpenChange,
}) => {
  const [internalShowFilterMenu, setInternalShowFilterMenu] = useState(false);
  const showFilterMenu =
    filterMenuOpen !== undefined ? filterMenuOpen : internalShowFilterMenu;
  const setShowFilterMenu = (open: boolean) => {
    if (onFilterMenuOpenChange) onFilterMenuOpenChange(open);
    else setInternalShowFilterMenu(open);
  };
  const [selectMode, setSelectMode] = useState(false);
  const [highlightedCategory, setHighlightedCategory] = useState<string | null>(null);
  const [spreadIndex, setSpreadIndex] = useState(0);
  const [mobilePageIndex, setMobilePageIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );

  const [desktopFlip, setDesktopFlip] = useState<{
    direction: "next" | "prev";
    from: number;
    to: number;
    phase: "ready" | "turning";
  } | null>(null);

  const [mobileFlip, setMobileFlip] = useState<{
    direction: "next" | "prev";
    from: number;
    to: number;
    phase: "ready" | "turning";
  } | null>(null);

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const desktopStageRef = useRef<HTMLDivElement | null>(null);
  const mobileStageRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [stageHeight, setStageHeight] = useState<number>(560);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const updateFromStages = () => {
      const h =
        (mobileStageRef.current?.clientHeight || 0) > 0
          ? mobileStageRef.current!.clientHeight
          : desktopStageRef.current?.clientHeight || 0;
      if (h > 0) {
        setStageHeight((prev) => (Math.abs(prev - h) >= 8 ? h : prev));
      }
    };

    updateFromStages();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateFromStages);
    if (desktopStageRef.current) observer.observe(desktopStageRef.current);
    if (mobileStageRef.current) observer.observe(mobileStageRef.current);
    return () => observer.disconnect();
  }, [recipes.length, isMobile]);

  const paginationMetrics = useMemo(() => {
    const unitPx = isMobile ? 30 : 34;
    const chromePx = isMobile ? 92 : 124;
    const pageCapacity = Math.max(
      7.5,
      Math.floor(((stageHeight - chromePx) / unitPx) * 2) / 2
    );
    return {
      pageCapacity,
      crestCost: isMobile ? 3.55 : 3.75,
      headerCost: isMobile ? 1.65 : 1.75,
    };
  }, [stageHeight, isMobile]);

  const sections = useMemo(() => buildMenuSections(recipes, labelGroups), [recipes, labelGroups]);
  const mobilePages = useMemo(
    () =>
      paginateSections(
        sections,
        paginationMetrics.pageCapacity,
        paginationMetrics.crestCost,
        paginationMetrics.headerCost
      ),
    [sections, paginationMetrics]
  );
  const desktopSpreads = useMemo(() => buildDesktopSpreads(mobilePages), [mobilePages]);

  useEffect(() => {
    setDesktopFlip(null);
    setMobileFlip(null);
    setSpreadIndex((cur) =>
      desktopSpreads.length === 0 ? 0 : Math.min(cur, desktopSpreads.length - 1)
    );
    setMobilePageIndex((cur) =>
      mobilePages.length === 0 ? 0 : Math.min(cur, mobilePages.length - 1)
    );
  }, [desktopSpreads.length, mobilePages.length]);

  useEffect(() => {
    if (!selectMode && selectedIds.length > 0) {
      onClearSelectedIds();
    }
  }, [selectMode]);

  useEffect(() => {
    if (!showFilterMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowFilterMenu(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showFilterMenu]);

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const turnDesktopSpread = (targetIndex: number) => {
    if (
      desktopFlip ||
      targetIndex < 0 ||
      targetIndex >= desktopSpreads.length ||
      targetIndex === spreadIndex
    ) {
      return;
    }

    if (prefersReducedMotion()) {
      setSpreadIndex(targetIndex);
      return;
    }

    const direction = targetIndex > spreadIndex ? "next" : "prev";
    const from = spreadIndex;
    setDesktopFlip({ direction, from, to: targetIndex, phase: "ready" });

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setDesktopFlip((cur) => (cur ? { ...cur, phase: "turning" } : null));
      });
    });
  };

  useEffect(() => {
    if (!desktopFlip || desktopFlip.phase !== "turning") return;
    const timer = setTimeout(() => {
      setSpreadIndex(desktopFlip.to);
      setDesktopFlip(null);
    }, 640);
    return () => clearTimeout(timer);
  }, [desktopFlip]);

  const turnMobilePage = (targetIndex: number) => {
    if (
      mobileFlip ||
      targetIndex < 0 ||
      targetIndex >= mobilePages.length ||
      targetIndex === mobilePageIndex
    ) {
      return;
    }

    if (prefersReducedMotion()) {
      setMobilePageIndex(targetIndex);
      return;
    }

    const direction = targetIndex > mobilePageIndex ? "next" : "prev";
    setMobileFlip({ direction, from: mobilePageIndex, to: targetIndex, phase: "ready" });

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setMobileFlip((cur) => (cur ? { ...cur, phase: "turning" } : null));
      });
    });
  };

  useEffect(() => {
    if (!mobileFlip || mobileFlip.phase !== "turning") return;
    const timer = setTimeout(() => {
      setMobilePageIndex(mobileFlip.to);
      setMobileFlip(null);
    }, 480);
    return () => clearTimeout(timer);
  }, [mobileFlip]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (showFilterMenu || document.querySelector('[role="dialog"]')) return;

      if (e.key === "ArrowRight") {
        if (isMobile) turnMobilePage(mobilePageIndex + 1);
        else turnDesktopSpread(spreadIndex + 1);
      } else if (e.key === "ArrowLeft") {
        if (isMobile) turnMobilePage(mobilePageIndex - 1);
        else turnDesktopSpread(spreadIndex - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isMobile,
    mobilePageIndex,
    spreadIndex,
    desktopSpreads.length,
    mobilePages.length,
    desktopFlip,
    mobileFlip,
    showFilterMenu,
  ]);

  const jumpToCategory = (category: string) => {
    setShowFilterMenu(false);
    setHighlightedCategory(category);
    setTimeout(() => {
      setHighlightedCategory((cur) => (cur === category ? null : cur));
    }, 1400);

    if (isMobile) {
      const idx = mobilePages.findIndex((p) =>
        p.blocks.some((b) => b.category === category)
      );
      if (idx !== -1) turnMobilePage(idx);
    } else {
      const idx = desktopSpreads.findIndex(
        (s) =>
          s.left.blocks.some((b) => b.category === category) ||
          (s.right?.blocks.some((b) => b.category === category) ?? false)
      );
      if (idx !== -1) turnDesktopSpread(idx);
    }
  };

  const focusSearchOnFirstPage = () => {
    if (isMobile) {
      if (mobilePageIndex !== 0) turnMobilePage(0);
    } else {
      if (spreadIndex !== 0) turnDesktopSpread(0);
    }
    setTimeout(() => searchInputRef.current?.focus(), isMobile ? 250 : 350);
  };

  const activeFilterCount =
    selectedLabelIds.length + (pinnedOnly ? 1 : 0) + (sort !== "newest" ? 1 : 0);

  const renderInlineSearchFilter = (withRef = false) => (
    <div className="mt-2 mx-auto max-w-xs w-full flex items-center rounded-full border border-stone-300/85 dark:border-stone-700/85 bg-white/75 dark:bg-stone-950/60 px-3 py-1 shadow-2xs focus-within:border-emerald-600/70 focus-within:ring-2 focus-within:ring-emerald-500/20 transition">
      <Search className="w-3.5 h-3.5 text-stone-400 shrink-0" />
      <input
        ref={withRef ? searchInputRef : undefined}
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Search menu..."
        aria-label="Search menu"
        className="w-full min-w-0 bg-transparent px-2 py-0.5 text-xs sm:text-[13px] text-stone-800 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none"
      />
      {search && (
        <button
          type="button"
          onClick={() => onSearchChange("")}
          aria-label="Clear search"
          className="p-0.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      <span
        aria-hidden="true"
        className="mx-1.5 h-3.5 w-px bg-stone-300/80 dark:bg-stone-700/80 shrink-0"
      />
      <button
        type="button"
        onClick={() => setShowFilterMenu(true)}
        aria-label="Filter and sort menu"
        className={`relative inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-medium cursor-pointer transition shrink-0 ${
          activeFilterCount > 0 || selectMode
            ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70"
            : "text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span>Filter</span>
        {activeFilterCount > 0 && (
          <span className="inline-flex items-center justify-center min-w-[15px] h-[15px] px-1 rounded-full bg-emerald-600 text-white text-[9px] font-bold">
            {activeFilterCount}
          </span>
        )}
      </button>
    </div>
  );

  const renderPageContent = (
    page: MenuPageData | null,
    side: "left" | "right" | "single",
    isInteractive = true
  ) => {
    if (!page) {
      return (
        <div className="h-full flex-1 flex flex-col items-center justify-center text-center px-6 py-10 select-none">
          <div className="w-10 h-10 rounded-full border border-stone-200 dark:border-stone-800 flex items-center justify-center text-emerald-700/60 dark:text-emerald-400/60 mb-3">
            <UtensilsCrossed className="w-4 h-4" />
          </div>
          <p className="font-menu-serif italic text-sm text-stone-400 dark:text-stone-500">
            Fin de la Carte
          </p>
          <p className="text-[11px] text-stone-400 dark:text-stone-600 mt-1">
            Add more recipes to continue your menu
          </p>
        </div>
      );
    }

    if (page.coverOnly) {
      return (
        <div className="h-full flex-1 flex flex-col justify-between px-7 py-8 sm:px-9 sm:py-9">
          <div />
          <div className="text-center space-y-4 my-auto">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-full border border-emerald-700/30 dark:border-emerald-400/30 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <p className="text-[11px] tracking-[0.22em] uppercase text-emerald-700 dark:text-emerald-400 font-medium">
                La Carte Maison
              </p>
              <h2 className="font-menu-serif text-3xl text-stone-900 dark:text-stone-100 tracking-tight">
                Edible-ish
              </h2>
              <p className="font-menu-serif italic text-sm text-stone-500 dark:text-stone-400">
                Personal Kitchen Menu
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 py-1">
              <span className="h-px w-10 bg-stone-300 dark:bg-stone-700" />
              <span className="text-emerald-600 dark:text-emerald-400 text-[10px]">◆</span>
              <span className="h-px w-10 bg-stone-300 dark:bg-stone-700" />
            </div>
            {renderInlineSearchFilter(isInteractive)}
          </div>
          <div className="text-center text-[11px] font-menu-serif italic text-stone-500 dark:text-stone-400">
            {toRoman(page.pageNumber)}
          </div>
        </div>
      );
    }

    const showCornerQuickTools = !page.showCrest && (side === "single" || side === "left");

    return (
      <div className="relative h-full flex-1 min-h-0 flex flex-col justify-between px-4 py-4 sm:px-8 sm:py-7 overflow-hidden">
        {showCornerQuickTools && (
          <div className="absolute top-3 right-3.5 sm:top-4 sm:right-5 z-10 flex items-center gap-1">
            <button
              type="button"
              onClick={focusSearchOnFirstPage}
              title="Search menu"
              aria-label="Search menu"
              className="p-1.5 rounded-full text-stone-400 hover:text-stone-800 dark:hover:text-stone-100 hover:bg-stone-200/60 dark:hover:bg-stone-800/70 cursor-pointer transition"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowFilterMenu(true)}
              title="Filter and sort menu"
              aria-label="Filter and sort menu"
              className={`relative p-1.5 rounded-full cursor-pointer transition ${
                activeFilterCount > 0 || selectMode
                  ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70"
                  : "text-stone-400 hover:text-stone-800 dark:hover:text-stone-100 hover:bg-stone-200/60 dark:hover:bg-stone-800/70"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {activeFilterCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-600" />
              )}
            </button>
          </div>
        )}

        <div className="space-y-3.5 sm:space-y-5 overflow-y-auto no-scrollbar pr-0.5">
          {page.showCrest && (
            <div className="text-center pb-3 border-b border-stone-200/90 dark:border-stone-800">
              <div className="flex items-center justify-center gap-2 text-emerald-700 dark:text-emerald-400 mb-1">
                <span className="h-px w-6 bg-emerald-600/40 dark:bg-emerald-400/40" />
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span className="h-px w-6 bg-emerald-600/40 dark:bg-emerald-400/40" />
              </div>
              <h2 className="font-menu-serif text-xl sm:text-[26px] text-stone-900 dark:text-stone-100 leading-tight">
                House Menu
              </h2>
              {renderInlineSearchFilter(isInteractive)}
            </div>
          )}

          {selectMode && (page.showCrest || side === "single" || side === "left") && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-100/80 dark:bg-stone-800/70 px-3 py-1.5 text-xs">
              <span className="text-stone-600 dark:text-stone-300 font-medium truncate">
                {selectedIds.length === 0
                  ? "Tap dishes to select"
                  : `${selectedIds.length} selected`}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {selectedIds.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={onClearSelectedIds}
                      className="px-2 py-0.5 rounded-md border border-stone-300 dark:border-stone-600 cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={onBulkDelete}
                      className="px-2 py-0.5 rounded-md bg-red-600 text-white font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelectMode(false)}
                  className="px-2 py-0.5 rounded-md bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-medium cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3.5 sm:space-y-5">
            {page.blocks.map((block, bIdx) => {
              const isHighlighted = highlightedCategory === block.category;
              return (
                <section
                  key={`${block.category}-${bIdx}`}
                  className={`transition-colors duration-500 rounded-lg ${
                    isHighlighted ? "bg-emerald-50/70 dark:bg-emerald-950/30 -mx-2 px-2 py-1" : ""
                  }`}
                >
                  <div
                    className={`flex items-baseline justify-between border-b border-stone-300/80 dark:border-stone-700/80 pb-1 mb-1.5 sm:mb-2.5 ${
                      showCornerQuickTools && bIdx === 0 ? "pr-14" : ""
                    }`}
                  >
                    <h3 className="font-menu-serif text-base sm:text-[17px] font-semibold text-emerald-800 dark:text-emerald-300 tracking-tight">
                      {block.category}
                      {block.continued && (
                        <span className="ml-1.5 text-[11px] font-normal italic text-stone-500 dark:text-stone-400">
                          (cont.)
                        </span>
                      )}
                    </h3>
                    <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                      {block.recipes.length}
                    </span>
                  </div>

                  <ul className="space-y-1 sm:space-y-1.5">
                    {block.recipes.map((recipe) => {
                      const isSelected = selectedIds.includes(recipe.id);
                      const rightMeta = recipe.totalTime
                        ? recipe.totalTime
                        : recipe.rating
                        ? `★ ${recipe.rating}`
                        : "";

                      return (
                        <li key={recipe.id} className="flex items-center gap-2 min-w-0">
                          {selectMode && (
                            <button
                              type="button"
                              onClick={() => onToggleSelectBulk(recipe.id)}
                              aria-label={`Select ${recipe.title}`}
                              className="text-stone-400 hover:text-emerald-600 shrink-0 cursor-pointer"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              selectMode ? onToggleSelectBulk(recipe.id) : onOpenRecipe(recipe)
                            }
                            title={recipe.title}
                            className="group flex-1 min-w-0 flex items-baseline text-left py-0.5 cursor-pointer rounded focus:outline-none focus-visible:ring-1 focus-visible:ring-emerald-600"
                          >
                            <span className="flex items-center gap-1.5 min-w-0 shrink">
                              {recipe.pinned && (
                                <Pin
                                  className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0"
                                  aria-label="Pinned dish"
                                />
                              )}
                              <span className="font-menu-serif text-[15px] sm:text-[15.5px] text-stone-900 dark:text-stone-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors truncate">
                                {recipe.title}
                              </span>
                            </span>

                            <span
                              aria-hidden="true"
                              className="flex-1 min-w-4 mx-2.5 border-b border-dotted border-stone-300 dark:border-stone-700 group-hover:border-emerald-400/70 transition-colors -translate-y-[3px]"
                            />

                            <span className="shrink-0 flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                              {recipe.totalTime && <span>{recipe.totalTime}</span>}
                              {recipe.rating && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-medium"
                                  title={`Rated ${recipe.rating}/5`}
                                >
                                  <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                                  {recipe.rating}
                                </span>
                              )}
                              {!rightMeta && (
                                <span className="text-stone-300 dark:text-stone-700">—</span>
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>

        {/* Page Number Footer */}
        <div
          className={`pt-4 flex items-center text-[11px] font-menu-serif italic text-stone-500 dark:text-stone-400 ${
            side === "left"
              ? "justify-start"
              : side === "right"
              ? "justify-end"
              : "justify-center"
          }`}
        >
          <span>{toRoman(page.pageNumber)}</span>
        </div>
      </div>
    );
  };

  const currentSpread = desktopSpreads[spreadIndex] ?? null;
  let desktopLeftStatic: MenuPageData | null = currentSpread?.left ?? null;
  let desktopRightStatic: MenuPageData | null = currentSpread?.right ?? null;

  if (desktopFlip) {
    const fromSpread = desktopSpreads[desktopFlip.from];
    const toSpread = desktopSpreads[desktopFlip.to];
    if (desktopFlip.direction === "next") {
      desktopLeftStatic = fromSpread?.left ?? null;
      desktopRightStatic = toSpread?.right ?? null;
    } else {
      desktopLeftStatic = toSpread?.left ?? null;
      desktopRightStatic = fromSpread?.right ?? null;
    }
  }

  const sortOptions: Array<{ id: "newest" | "oldest" | "title" | "rating"; label: string }> = [
    { id: "newest", label: "Newest" },
    { id: "oldest", label: "Oldest" },
    { id: "title", label: "Title (A–Z)" },
    { id: "rating", label: "Top Rated" },
  ];

  const hasAnyFilter =
    Boolean(search) ||
    pinnedOnly ||
    selectedLabelIds.length > 0 ||
    sort !== "newest";

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Hotel Menu Folio (Full Screen) */}
      {recipes.length === 0 ? (
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div className="relative mx-auto w-full max-w-3xl h-full max-h-[600px] rounded-2xl bg-[#FDFCF9] dark:bg-[#171412] border border-stone-200 dark:border-stone-800 shadow-lg p-4 sm:p-8 flex flex-col">
            <div className="flex-1 border border-stone-300/70 dark:border-stone-700/70 rounded-xl py-10 px-6 flex flex-col items-center justify-center text-center space-y-5">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full border border-emerald-700/25 dark:border-emerald-400/25 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <div className="space-y-1 w-full max-w-xs">
                <h2 className="font-menu-serif text-2xl text-stone-900 dark:text-stone-100">
                  House Menu
                </h2>
                {renderInlineSearchFilter(true)}
              </div>
              <p className="text-sm text-stone-500 dark:text-stone-400 max-w-md">
                {hasAnyFilter
                  ? "No dishes match your current search or filter."
                  : "Your menu is empty. Compose a dish to feature it here."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange("");
                      if (pinnedOnly) onTogglePinnedOnly();
                      onClearLabelIds();
                      onSortChange("newest");
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-sm font-medium cursor-pointer transition hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    Clear Search & Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCreateRecipe}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium cursor-pointer transition"
                >
                  <Plus className="w-4 h-4" /> Add Dish to Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Desktop / Tablet Two-Page Menu Folio */}
          <div className="hidden md:flex md:flex-col flex-1 min-h-0 overflow-hidden">
            <div className="relative flex-1 min-h-0 mx-auto w-full max-w-6xl pt-1 pb-2 overflow-hidden">
              {/* Subtle stacked paper edges underneath */}
              <div
                aria-hidden="true"
                className="absolute inset-x-3 bottom-0.5 h-3 rounded-b-2xl bg-stone-200/80 dark:bg-stone-800/80 border border-stone-300/70 dark:border-stone-700/60"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-1.5 bottom-1.5 h-3 rounded-b-2xl bg-[#F6F4EF] dark:bg-[#1E1A17] border border-stone-300/80 dark:border-stone-700/70"
              />

              <div
                ref={desktopStageRef}
                className="menu-book-stage relative grid grid-cols-2 h-full min-h-[300px] rounded-2xl bg-[#FDFCF9] dark:bg-[#171412] border border-stone-300/90 dark:border-stone-800 shadow-[0_18px_45px_-20px_rgba(28,25,23,0.22)] dark:shadow-[0_22px_50px_-18px_rgba(0,0,0,0.75)]"
              >
                {/* Inner double-hairline frame (Left Page) */}
                <div className="relative h-full min-h-0 p-3 sm:p-4 rounded-l-2xl border-r border-stone-200/90 dark:border-stone-800 bg-[#FDFCF9] dark:bg-[#171412]">
                  <div className="h-full min-h-0 flex flex-col rounded-xl border border-stone-300/75 dark:border-stone-700/70 ring-1 ring-inset ring-emerald-700/10 dark:ring-emerald-400/10 bg-[#FDFCF9] dark:bg-[#171412] overflow-hidden">
                    {renderPageContent(desktopLeftStatic, "left", true)}
                  </div>
                </div>

                {/* Inner double-hairline frame (Right Page) */}
                <div className="relative h-full min-h-0 p-3 sm:p-4 rounded-r-2xl bg-[#FDFCF9] dark:bg-[#171412]">
                  <div className="h-full min-h-0 flex flex-col rounded-xl border border-stone-300/75 dark:border-stone-700/70 ring-1 ring-inset ring-emerald-700/10 dark:ring-emerald-400/10 bg-[#FDFCF9] dark:bg-[#171412] overflow-hidden">
                    {renderPageContent(desktopRightStatic, "right", true)}
                  </div>
                </div>

                {/* Center Book Spine Crease */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-10 bg-gradient-to-r from-transparent via-stone-900/[0.06] dark:via-black/45 to-transparent z-10"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-3 left-1/2 w-px bg-stone-300/80 dark:bg-stone-700/80 z-10"
                />

                {/* 3D Turning Leaf Overlay */}
                {desktopFlip && (
                  <div
                    className={`menu-leaf-3d pointer-events-none absolute top-0 bottom-0 w-1/2 z-20 ${
                      desktopFlip.direction === "next"
                        ? "right-0 origin-left"
                        : "left-0 origin-right"
                    }`}
                    style={{
                      transform:
                        desktopFlip.phase === "turning"
                          ? desktopFlip.direction === "next"
                            ? "rotateY(-180deg)"
                            : "rotateY(180deg)"
                          : "rotateY(0deg)",
                    }}
                  >
                    {/* Front Face of turning leaf */}
                    <div
                      className={`menu-face-front absolute inset-0 p-3 sm:p-4 bg-[#FDFCF9] dark:bg-[#171412] shadow-xl overflow-hidden ${
                        desktopFlip.direction === "next" ? "rounded-r-2xl" : "rounded-l-2xl"
                      }`}
                    >
                      <div className="h-full flex flex-col rounded-xl border border-stone-300/75 dark:border-stone-700/70 ring-1 ring-inset ring-emerald-700/10 dark:ring-emerald-400/10 bg-[#FDFCF9] dark:bg-[#171412] overflow-hidden">
                        {renderPageContent(
                          desktopFlip.direction === "next"
                            ? desktopSpreads[desktopFlip.from]?.right ?? null
                            : desktopSpreads[desktopFlip.from]?.left ?? null,
                          desktopFlip.direction === "next" ? "right" : "left",
                          false
                        )}
                      </div>
                      <div
                        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                          desktopFlip.phase === "turning" ? "opacity-100" : "opacity-0"
                        } bg-gradient-to-l from-stone-900/10 dark:from-black/40 to-transparent`}
                      />
                    </div>

                    {/* Back Face of turning leaf */}
                    <div
                      className={`menu-face-back absolute inset-0 p-3 sm:p-4 bg-[#FDFCF9] dark:bg-[#171412] shadow-xl overflow-hidden ${
                        desktopFlip.direction === "next" ? "rounded-l-2xl" : "rounded-r-2xl"
                      }`}
                    >
                      <div className="h-full flex flex-col rounded-xl border border-stone-300/75 dark:border-stone-700/70 ring-1 ring-inset ring-emerald-700/10 dark:ring-emerald-400/10 bg-[#FDFCF9] dark:bg-[#171412] overflow-hidden">
                        {renderPageContent(
                          desktopFlip.direction === "next"
                            ? desktopSpreads[desktopFlip.to]?.left ?? null
                            : desktopSpreads[desktopFlip.to]?.right ?? null,
                          desktopFlip.direction === "next" ? "left" : "right",
                          false
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Desktop Page Turn Controls */}
            <div className="shrink-0 flex items-center justify-between max-w-6xl w-full mx-auto pt-3 px-1">
              <button
                type="button"
                disabled={spreadIndex <= 0 || Boolean(desktopFlip)}
                onClick={() => turnDesktopSpread(spreadIndex - 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-emerald-500 disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition"
              >
                <ChevronLeft className="w-4 h-4" /> Previous Page
              </button>

              <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-menu-serif italic">
                <Sparkles className="w-3 h-3 text-emerald-600/70 dark:text-emerald-400/70" />
                <span>
                  Spread {spreadIndex + 1} of {desktopSpreads.length}
                </span>
              </div>

              <button
                type="button"
                disabled={spreadIndex >= desktopSpreads.length - 1 || Boolean(desktopFlip)}
                onClick={() => turnDesktopSpread(spreadIndex + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-emerald-500 disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition"
              >
                Next Page <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Single-Page Menu Card (with touch swipe & 3D page flip) */}
          <div className="md:hidden flex-1 min-h-0 flex flex-col overflow-hidden">
            <div
              ref={mobileStageRef}
              className="menu-book-stage relative flex-1 min-h-[240px] rounded-2xl bg-[#FDFCF9] dark:bg-[#171412] border border-stone-300/90 dark:border-stone-800 shadow-[0_14px_35px_-16px_rgba(28,25,23,0.22)] dark:shadow-[0_16px_36px_-14px_rgba(0,0,0,0.75)] overflow-hidden overscroll-contain touch-pan-y p-2.5"
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0]?.clientX ?? null;
                touchStartY.current = e.touches[0]?.clientY ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null || touchStartY.current === null) return;
                const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
                const dy = (e.changedTouches[0]?.clientY ?? 0) - touchStartY.current;
                touchStartX.current = null;
                touchStartY.current = null;
                if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
                if (dx < 0) turnMobilePage(mobilePageIndex + 1);
                else turnMobilePage(mobilePageIndex - 1);
              }}
            >
              {/* Left subtle binding accent */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-stone-900/[0.05] dark:from-black/40 to-transparent z-10"
              />

              {/* Base Static Page */}
              <div className="h-full flex flex-col rounded-xl border border-stone-300/75 dark:border-stone-700/70 ring-1 ring-inset ring-emerald-700/10 dark:ring-emerald-400/10 bg-[#FDFCF9] dark:bg-[#171412] overflow-hidden">
                <div className="flex-1 min-h-0 flex flex-col">
                  {renderPageContent(
                    mobileFlip
                      ? mobileFlip.direction === "next"
                        ? mobilePages[mobileFlip.to] ?? null
                        : mobilePages[mobileFlip.from] ?? null
                      : mobilePages[mobilePageIndex] ?? null,
                    "single",
                    true
                  )}
                </div>
              </div>

              {/* Mobile 3D Flipping Sheet */}
              {mobileFlip && (
                <div
                  className="menu-mobile-leaf pointer-events-none absolute inset-2.5 flex flex-col rounded-xl border border-stone-300/75 dark:border-stone-700/70 ring-1 ring-inset ring-emerald-700/10 dark:ring-emerald-400/10 bg-[#FDFCF9] dark:bg-[#171412] shadow-2xl z-20 overflow-hidden"
                  style={
                    mobileFlip.direction === "next"
                      ? {
                          transform:
                            mobileFlip.phase === "turning"
                              ? "rotateY(-108deg)"
                              : "rotateY(0deg)",
                          opacity: mobileFlip.phase === "turning" ? 0 : 1,
                        }
                      : {
                          transform:
                            mobileFlip.phase === "turning"
                              ? "rotateY(0deg)"
                              : "rotateY(-108deg)",
                          opacity: mobileFlip.phase === "turning" ? 1 : 0,
                        }
                  }
                >
                  {renderPageContent(
                    mobileFlip.direction === "next"
                      ? mobilePages[mobileFlip.from] ?? null
                      : mobilePages[mobileFlip.to] ?? null,
                    "single",
                    false
                  )}
                </div>
              )}
            </div>

            {/* Mobile Page Turn Controls */}
            <div className="shrink-0 flex items-center justify-between pt-2.5 pb-1 px-1">
              <button
                type="button"
                disabled={mobilePageIndex <= 0 || Boolean(mobileFlip)}
                onClick={() => turnMobilePage(mobilePageIndex - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" /> Prev
              </button>

              <span className="text-xs text-stone-500 dark:text-stone-400 font-menu-serif italic">
                Page {mobilePageIndex + 1} of {mobilePages.length}
              </span>

              <button
                type="button"
                disabled={mobilePageIndex >= mobilePages.length - 1 || Boolean(mobileFlip)}
                onClick={() => turnMobilePage(mobilePageIndex + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 disabled:opacity-40 cursor-pointer"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Menu Card Filter, Sort & Section Menu Modal */}
      {showFilterMenu && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter and sort menu"
          onClick={() => setShowFilterMenu(false)}
          className="fixed inset-0 z-50 bg-stone-950/35 dark:bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#FDFCF9] dark:bg-[#171412] border border-stone-300 dark:border-stone-700 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <h3 className="font-menu-serif text-lg text-stone-900 dark:text-stone-100">
                  Menu Filter & Sort
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFilterMenu(false)}
                aria-label="Close filter menu"
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-200/60 dark:hover:bg-stone-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Sort */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Sort Dishes
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {sortOptions.map((opt) => {
                    const active = sort === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSortChange(opt.id)}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium border cursor-pointer transition ${
                          active
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-emerald-500/60"
                        }`}
                      >
                        <span>{opt.label}</span>
                        {active && <Check className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pinned & Selection Mode */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Options
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onTogglePinnedOnly}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition ${
                      pinnedOnly
                        ? "bg-amber-100 dark:bg-amber-950/70 border-amber-400 text-amber-900 dark:text-amber-200"
                        : "border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-amber-400"
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                    Pinned dishes only
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectMode((v) => !v);
                      setShowFilterMenu(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition ${
                      selectMode
                        ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 border-stone-900 dark:border-stone-100"
                        : "border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400"
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    {selectMode ? "Exit selection mode" : "Select dishes"}
                  </button>
                </div>
              </div>

              {/* Labels */}
              {labels.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Filter by Label
                    </p>
                    {selectedLabelIds.length > 0 && (
                      <button
                        type="button"
                        onClick={onClearLabelIds}
                        className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Clear labels
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {labels.map((l) => {
                      const active = selectedLabelIds.includes(l.id);
                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => onToggleLabelId(l.id)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer transition ${
                            active
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:border-emerald-500"
                          }`}
                        >
                          {l.title} ({l.recipeCount ?? 0})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Jump to Section */}
              {sections.length > 1 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Jump to Section
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {sections.map((sec) => (
                      <button
                        key={sec.category}
                        type="button"
                        onClick={() => jumpToCategory(sec.category)}
                        className="px-2.5 py-1 rounded-lg text-xs border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer transition"
                      >
                        {sec.category}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between px-5 py-3 border-t border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40">
              {activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    onSortChange("newest");
                    if (pinnedOnly) onTogglePinnedOnly();
                    onClearLabelIds();
                  }}
                  className="text-xs font-medium text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
                >
                  Reset all
                </button>
              ) : (
                <span className="text-xs text-stone-400 dark:text-stone-500">
                  {recipes.length} {recipes.length === 1 ? "dish" : "dishes"} shown
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowFilterMenu(false)}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
