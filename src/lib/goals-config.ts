export interface GoalDefinition {
  id: string;
  label: string;
  icon: string;
  description: string;
  keywords: string[];
  suggestedCategories: string[];
  maxPriceHint?: number;
}

export const GOAL_DEFINITIONS: GoalDefinition[] = [
  {
    id: "build_muscle",
    label: "Build muscle",
    icon: "💪",
    description: "Protein-forward staples, dairy, eggs, pulses, and easy recovery snacks.",
    keywords: ["protein", "egg", "paneer", "greek", "yogurt", "oats", "peanut", "milk", "dal", "chicken", "fish", "chana"],
    suggestedCategories: ["Dairy, Bread & Eggs", "Atta, Rice & Dal", "Meat, Fish & Eggs", "Tea, Coffee & Breakfast"],
  },
  {
    id: "eat_healthier",
    label: "Eat healthier",
    icon: "🥗",
    description: "Fresh vegetables, fruits, whole grains, and lighter everyday staples.",
    keywords: ["fresh", "fruit", "vegetable", "oat", "brown", "multigrain", "curd", "yogurt", "apple", "banana", "spinach", "dal"],
    suggestedCategories: ["Fruits & Vegetables", "Dairy, Bread & Eggs", "Tea, Coffee & Breakfast"],
  },
  {
    id: "save_money",
    label: "Save money",
    icon: "💸",
    description: "Value packs, everyday discounts, and budget-friendly essentials.",
    keywords: ["dal", "rice", "atta", "potato", "onion", "tomato", "toned", "bread", "egg", "poha"],
    suggestedCategories: ["Atta, Rice & Dal", "Fruits & Vegetables", "Dairy, Bread & Eggs"],
    maxPriceHint: 120,
  },
  {
    id: "busy_student",
    label: "Busy student lifestyle",
    icon: "🎒",
    description: "Quick breakfasts, 5-minute meals, coffee, and desk snacks that stretch your rupee.",
    keywords: ["noodle", "oats", "poha", "bread", "egg", "milk", "coffee", "tea", "peanut", "banana", "biscuit", "maggie", "pasta"],
    suggestedCategories: ["Tea, Coffee & Breakfast", "Instant & Frozen Food", "Snacks & Munchies", "Dairy, Bread & Eggs"],
    maxPriceHint: 150,
  },
  {
    id: "daily_nutrition",
    label: "Improve daily nutrition",
    icon: "🌿",
    description: "Balanced staples across produce, dairy, grains, nuts, and hydration.",
    keywords: ["fruit", "vegetable", "milk", "curd", "nut", "almond", "cashew", "dal", "oats", "honey", "lemon"],
    suggestedCategories: ["Fruits & Vegetables", "Atta, Rice & Dal", "Dairy, Bread & Eggs", "Tea, Coffee & Breakfast"],
  },
  {
    id: "better_snacking",
    label: "Better snacking habits",
    icon: "🥜",
    description: "Nuts, makhana, fruit, yogurt, and smarter swaps for 4 PM cravings.",
    keywords: ["makhana", "almond", "cashew", "peanut", "yogurt", "fruit", "apple", "banana", "granola", "dark", "oat"],
    suggestedCategories: ["Snacks & Munchies", "Fruits & Vegetables", "Tea, Coffee & Breakfast"],
  },
  {
    id: "self_care",
    label: "Self-care & essentials",
    icon: "✨",
    description: "Skincare, bath, oral care, and personal essentials worth staying stocked on.",
    keywords: ["shampoo", "soap", "face", "wash", "toothpaste", "brush", "deo", "lotion", "body", "skin", "hair", "tissue"],
    suggestedCategories: ["Personal Care", "Cleaning & Household"],
  },
  {
    id: "everyday_convenience",
    label: "Convenient everyday shopping",
    icon: "⚡",
    description: "Fast top-ups on milk, bread, veggies, and household basics.",
    keywords: ["milk", "bread", "egg", "onion", "tomato", "potato", "tea", "sugar", "salt", "oil"],
    suggestedCategories: ["Dairy, Bread & Eggs", "Fruits & Vegetables", "Cleaning & Household"],
  },
  {
    id: "custom",
    label: "Other / custom goal",
    icon: "🎯",
    description: "Tell Zuno your own routine and we'll adapt your basket suggestions.",
    keywords: [],
    suggestedCategories: [],
  },
];

export const GOAL_BY_ID = new Map(GOAL_DEFINITIONS.map((g) => [g.id, g]));

export const DIET_OPTIONS = [
  { id: "none", label: "No preference" },
  { id: "veg", label: "Vegetarian" },
  { id: "vegan", label: "Vegan" },
  { id: "non_veg", label: "Non-vegetarian" },
] as const;

export const SHOPPING_FREQUENCIES = [
  { id: "daily", label: "Every 1–2 days" },
  { id: "weekly", label: "Weekly" },
  { id: "biweekly", label: "Every 2 weeks" },
  { id: "monthly", label: "Monthly stock-up" },
] as const;

export const MOTIVATIONAL_MESSAGES = [
  "Small habits. Big progress.",
  "Your future self says thanks.",
  "One good choice at a time.",
  "Your routine deserves a little consistency.",
  "Stocked kitchen, calmer week.",
  "Smart basket. Less guesswork.",
  "Steady beats perfect.",
  "Taking care of the basics counts.",
  "Plan once, stress less all week.",
  "Good groceries make busy days easier.",
] as const;

export const BUDGET_MESSAGES = [
  "Budget under control. Keep it going.",
  "Every planned basket counts.",
  "Spending with intention feels good.",
] as const;

/** Rotate tastefully by day-of-year + seed so users don't see the exact same message repeatedly. */
export function pickMotivationalMessage(seed: number, budgetHealthy?: boolean): string {
  const pool = budgetHealthy ? [...MOTIVATIONAL_MESSAGES, ...BUDGET_MESSAGES] : MOTIVATIONAL_MESSAGES;
  const day = Math.floor(Date.now() / 86_400_000);
  const idx = Math.abs(day + seed) % pool.length;
  return pool[idx];
}

/**
 * Initial restock cycle heuristics (days).
 * ALWAYS labeled as `initial_estimate` until the user has repeat orders or overrides the frequency.
 */
export function estimateInitialRestockDays(productName: string, unitLabel: string): number {
  const text = `${productName} ${unitLabel}`.toLowerCase();
  if (/milk|coriander|spinach|palak|leaf|pav|bun|bread/.test(text)) return 3;
  if (/curd|dahi|yogurt|lassi|buttermilk|paneer|banana|berry|tomato/.test(text)) return 5;
  if (/egg|apple|orange|onion|potato|carrot|capsicum|cucumber|lemon/.test(text)) return 7;
  if (/oats|muesli|cornflake|poha|noodle|pasta|biscuit|chips|makhana|peanut butter/.test(text)) return 14;
  if (/dal|rice|atta|flour|sugar|oil|ghee|tea|coffee|detergent|dishwash|soap|tissue/.test(text)) return 21;
  if (/shampoo|conditioner|toothpaste|deodorant|lotion|face wash|masala|spice|salt/.test(text)) return 30;
  return 14;
}

/** Keywords to exclude when filtering by explicit user dietary preference. */
export function matchesDiet(
  product: { name: string; brand: string; tags: string },
  diet: string,
  allergies: string[],
): boolean {
  const text = `${product.name} ${product.brand} ${product.tags}`.toLowerCase();
  if (diet === "veg" && /\b(chicken|mutton|fish|prawn|seafood|meat|beef|pork|bacon|sausage|ham)\b/.test(text)) {
    return false;
  }
  if (
    diet === "vegan" &&
    /\b(milk|curd|dahi|yogurt|paneer|cheese|butter|ghee|cream|lassi|buttermilk|whey|egg|eggs|chicken|mutton|fish|prawn|seafood|meat|honey)\b/.test(
      text,
    )
  ) {
    return false;
  }
  for (const allergy of allergies) {
    const clean = allergy.trim().toLowerCase();
    if (clean.length >= 2 && text.includes(clean)) return false;
  }
  return true;
}
