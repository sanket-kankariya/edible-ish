export type RecipeFolder = "main" | "inbox";

export interface Label {
  id: string;
  title: string;
  groupId: string | null;
  color: string | null;
  recipeCount?: number;
}

export interface LabelGroup {
  id: string;
  title: string;
  warnWhenNotPresent: boolean;
}

export interface Recipe {
  id: string;
  title: string;
  description: string;
  yield: string;
  prepTime: string;
  cookTime: string;
  totalTime: string;
  source: string;
  url: string;
  folder: RecipeFolder;
  rating: number | null;
  lastMadeAt: string | null;
  pinned: boolean;
  ingredients: string;
  instructions: string;
  notes: string;
  nutrition?: string;
  images: string[];
  labels: Label[];
  createdAt: string;
  updatedAt: string;
}

export interface RecipeInput {
  title: string;
  description?: string;
  yield?: string;
  prepTime?: string;
  cookTime?: string;
  totalTime?: string;
  source?: string;
  url?: string;
  folder?: RecipeFolder;
  rating?: number | null;
  lastMadeAt?: string | null;
  pinned?: boolean;
  ingredients?: string;
  instructions?: string;
  notes?: string;
  nutrition?: string;
  images?: string[];
  labelTitles?: string[];
}

export interface MealPlan {
  id: string;
  title: string;
  mealOrder: string[];
  createdAt: string;
}

export interface MealPlanItem {
  id: string;
  mealPlanId: string;
  title: string;
  scheduledDate: string; // YYYY-MM-DD
  meal: string; // breakfast | lunch | dinner | snacks | custom
  recipeId: string | null;
  recipeTitle?: string | null;
  recipeImage?: string | null;
  notes: string;
  createdAt: string;
}

export interface ShoppingList {
  id: string;
  title: string;
  categoryOrder: string[];
  ignoredItems: string[];
  createdAt: string;
}

export interface ShoppingListItem {
  id: string;
  shoppingListId: string;
  title: string;
  quantityText: string;
  category: string;
  completed: boolean;
  recipeId: string | null;
  recipeTitle?: string | null;
  createdAt: string;
}

export interface IngredientMatchResult {
  recipe: Recipe;
  matchScore: number; // 0..100
  matchedCount: number;
  totalIngredients: number;
  matchedIngredients: string[];
  missingIngredients: string[];
}

export interface ClippedRecipeDraft {
  title: string;
  description: string;
  yield: string;
  prepTime: string;
  cookTime: string;
  totalTime: string;
  source: string;
  url: string;
  ingredients: string;
  instructions: string;
  notes: string;
  nutrition?: string;
  imageUrl: string | null;
}
