export const DEFAULT_CATEGORY_ORDER = [
  "Produce",
  "Meat & Seafood",
  "Dairy & Eggs",
  "Bakery & Bread",
  "Pantry & Dry Goods",
  "Canned & Jarred",
  "Spices & Condiments",
  "Frozen",
  "Beverages",
  "Other",
];

const CATEGORY_KEYWORDS: Array<[string, string[]]> = [
  [
    "Produce",
    [
      "apple", "avocado", "banana", "basil", "bell pepper", "berry", "berries", "broccoli",
      "cabbage", "carrot", "cauliflower", "celery", "cilantro", "cucumber", "eggplant",
      "garlic", "ginger", "grape", "green bean", "greens", "herb", "jalapeno", "kale",
      "leek", "lemon", "lettuce", "lime", "mango", "mint", "mushroom", "onion", "orange",
      "parsley", "peach", "pear", "peas", "pepper", "pineapple", "potato", "radish",
      "rosemary", "scallion", "shallot", "spinach", "squash", "strawberry", "sweet potato",
      "thyme", "tomato", "zucchini",
    ],
  ],
  [
    "Meat & Seafood",
    [
      "bacon", "beef", "breast", "chicken", "chorizo", "cod", "crab", "duck", "fish",
      "ground beef", "ground turkey", "ham", "lamb", "lobster", "meat", "pork", "prosciutto",
      "salmon", "sausage", "shrimp", "steak", "thigh", "tilapia", "tuna", "turkey",
    ],
  ],
  [
    "Dairy & Eggs",
    [
      "butter", "buttermilk", "cheddar", "cheese", "cream", "cream cheese", "egg", "eggs",
      "feta", "ghee", "goat cheese", "half and half", "milk", "mozzarella", "parmesan",
      "ricotta", "sour cream", "yogurt",
    ],
  ],
  [
    "Bakery & Bread",
    [
      "bagel", "baguette", "bread", "brioche", "bun", "buns", "ciabatta", "croissant",
      "naan", "pita", "roll", "sourdough", "tortilla", "wrap",
    ],
  ],
  [
    "Frozen",
    ["frozen", "ice cream", "sorbet", "edamame", "tater tots", "phyllo"],
  ],
  [
    "Canned & Jarred",
    [
      "beans", "black beans", "broth", "canned", "chickpea", "coconut milk", "marinara",
      "olives", "paste", "pickles", "salsa", "stock", "tomato paste", "tomato sauce",
    ],
  ],
  [
    "Spices & Condiments",
    [
      "allspice", "balsamic", "bay leaf", "bbq", "black pepper", "cardamom", "cayenne",
      "chili powder", "cinnamon", "clove", "coriander", "cumin", "curry", "dijon",
      "hot sauce", "ketchup", "mayo", "mayonnaise", "mustard", "nutmeg", "oil", "olive oil",
      "oregano", "paprika", "red pepper flakes", "salt", "sesame oil", "soy sauce",
      "sriracha", "turmeric", "vanilla", "vinegar", "worcestershire",
    ],
  ],
  [
    "Pantry & Dry Goods",
    [
      "almond", "baking powder", "baking soda", "brown sugar", "cereal", "chocolate",
      "cocoa", "cornstarch", "couscous", "flour", "honey", "lentil", "maple syrup",
      "noodle", "nut", "oat", "oats", "pasta", "peanut butter", "pecan", "quinoa",
      "rice", "spaghetti", "sugar", "walnut", "yeast",
    ],
  ],
  [
    "Beverages",
    ["beer", "coffee", "espresso", "juice", "soda", "tea", "water", "wine"],
  ],
];

export function categorizeGroceryItem(itemTitle: string): string {
  const normalized = itemTitle.toLowerCase();
  for (const [category, keywords] of CATEGORY_KEYWORDS) {
    for (const kw of keywords) {
      if (normalized.includes(kw)) {
        return category;
      }
    }
  }
  return "Other";
}
