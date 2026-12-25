import "server-only";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { z } from "zod";
import { aiEnabled, chatModel } from "./model";

export interface RecipeIngredient {
  item: string;
  search_term: string;
  quantity_note: string;
  pantry_staple: boolean;
}

export interface RecipePlan {
  dish: string;
  servings: number;
  tip: string;
  ingredients: RecipeIngredient[];
}

export const RecipeIngredientSchema = z.strictObject({
  item: z.string().min(1).describe("Human-readable ingredient name, e.g. 'Fresh Paneer'"),
  search_term: z
    .string()
    .min(1)
    .max(40)
    .describe("1-3 simple words a grocery store would sell, e.g. 'paneer', 'basmati rice', 'garam masala'. No quantities or adjectives."),
  quantity_note: z.string().min(1).describe("Amount scaled for the given servings, e.g. '400 g', '2 medium', '1 tbsp'"),
  pantry_staple: z
    .boolean()
    .describe("true for salt, cooking oil, water, sugar, and basic everyday spices most Indian kitchens already have"),
});

export const RecipePlanSchema = z.strictObject({
  is_valid_dish: z.boolean().describe("false if the request is not an edible dish/drink or is too unclear to plan ingredients"),
  error_message: z.string().nullable().describe("If is_valid_dish is false, a short friendly message explaining why"),
  dish: z.string().describe("Cleaned display name of the dish"),
  servings: z.number().int().min(1).max(30),
  tip: z.string().describe("One short, practical cooking tip"),
  ingredients: z.array(RecipeIngredientSchema).describe("Complete ingredient list scaled to servings, respecting diet"),
});

const recipePrompt = ChatPromptTemplate.fromMessages([
  [
    "system",
    "You are a practical Indian home-cooking recipe planner for a quick-commerce grocery app. " +
      "Given a dish name, number of servings, and dietary preference, return every ingredient needed for home cooking in India.\n" +
      "Rules:\n" +
      "- Scale quantities accurately to the requested servings.\n" +
      "- Strictly respect the diet (e.g. veg means no meat/fish/egg; vegan means no dairy/ghee/paneer/honey; jain means no onion/garlic/root vegetables).\n" +
      "- For each ingredient, `search_term` MUST be 1-3 simple grocery words (no quantities, no adjectives like 'fresh' or 'chopped'), e.g. 'paneer', 'tomato', 'butter', 'cashew', 'cream', 'garam masala'.\n" +
      "- Mark `pantry_staple: true` for salt, cooking oil, water, sugar, turmeric, chilli powder, cumin, and other basic spices most Indian kitchens already have.\n" +
      "- Keep `tip` to one short helpful sentence.\n" +
      "- If the input is not food/drink or is unclear, set `is_valid_dish: false` and give a short `error_message`.",
  ],
  ["human", "Dish: {dish}\nServings: {servings}\nDiet: {diet}"],
]);

/** Clean fallback recipe templates used only when no LLM API key is configured. */
const FALLBACK_RECIPES: Record<string, { dish: string; tip: string; ingredients: RecipeIngredient[] }> = {
  "paneer butter masala": {
    dish: "Paneer Butter Masala",
    tip: "Soak cashews in warm water for 15 minutes before blending for a silky gravy.",
    ingredients: [
      { item: "Paneer", search_term: "paneer", quantity_note: "100 g/serving", pantry_staple: false },
      { item: "Tomatoes", search_term: "tomato", quantity_note: "1 medium/serving", pantry_staple: false },
      { item: "Onions", search_term: "onion", quantity_note: "0.5 medium/serving", pantry_staple: false },
      { item: "Butter", search_term: "butter", quantity_note: "1 tbsp/serving", pantry_staple: false },
      { item: "Fresh Cream", search_term: "cream", quantity_note: "1.5 tbsp/serving", pantry_staple: false },
      { item: "Cashews", search_term: "cashew", quantity_note: "4-5 nuts/serving", pantry_staple: false },
      { item: "Ginger Garlic Paste", search_term: "ginger garlic paste", quantity_note: "0.5 tbsp/serving", pantry_staple: false },
      { item: "Garam Masala", search_term: "garam masala", quantity_note: "0.5 tsp/serving", pantry_staple: true },
      { item: "Salt", search_term: "salt", quantity_note: "to taste", pantry_staple: true },
      { item: "Sugar", search_term: "sugar", quantity_note: "pinch", pantry_staple: true },
    ],
  },
  "dal tadka": {
    dish: "Dal Tadka",
    tip: "Pour the hot ghee tadka over the dal right before serving to lock in the aroma.",
    ingredients: [
      { item: "Toor Dal", search_term: "toor dal", quantity_note: "50 g/serving", pantry_staple: false },
      { item: "Tomato", search_term: "tomato", quantity_note: "0.5 medium/serving", pantry_staple: false },
      { item: "Onion", search_term: "onion", quantity_note: "0.5 medium/serving", pantry_staple: false },
      { item: "Ghee", search_term: "ghee", quantity_note: "1 tbsp/serving", pantry_staple: false },
      { item: "Green Chilli", search_term: "green chilli", quantity_note: "1/serving", pantry_staple: false },
      { item: "Garlic", search_term: "garlic", quantity_note: "2 cloves/serving", pantry_staple: false },
      { item: "Coriander Leaves", search_term: "coriander", quantity_note: "1 tbsp/serving", pantry_staple: false },
      { item: "Turmeric Powder", search_term: "turmeric", quantity_note: "0.25 tsp/serving", pantry_staple: true },
      { item: "Cumin Seeds", search_term: "cumin", quantity_note: "0.5 tsp/serving", pantry_staple: true },
      { item: "Salt", search_term: "salt", quantity_note: "to taste", pantry_staple: true },
    ],
  },
  poha: {
    dish: "Kanda Poha",
    tip: "Rinse poha gently in a colander and let it drain well so it stays fluffy, not mushy.",
    ingredients: [
      { item: "Flattened Rice (Poha)", search_term: "poha", quantity_note: "60 g/serving", pantry_staple: false },
      { item: "Onion", search_term: "onion", quantity_note: "0.5 medium/serving", pantry_staple: false },
      { item: "Peanuts", search_term: "peanuts", quantity_note: "1 tbsp/serving", pantry_staple: false },
      { item: "Lemon", search_term: "lemon", quantity_note: "0.25/serving", pantry_staple: false },
      { item: "Green Chilli", search_term: "green chilli", quantity_note: "0.5/serving", pantry_staple: false },
      { item: "Coriander Leaves", search_term: "coriander", quantity_note: "1 tbsp/serving", pantry_staple: false },
      { item: "Mustard Seeds", search_term: "mustard seeds", quantity_note: "0.25 tsp/serving", pantry_staple: true },
      { item: "Turmeric Powder", search_term: "turmeric", quantity_note: "pinch", pantry_staple: true },
      { item: "Cooking Oil", search_term: "oil", quantity_note: "1 tsp/serving", pantry_staple: true },
      { item: "Salt", search_term: "salt", quantity_note: "to taste", pantry_staple: true },
    ],
  },
};

function sanitizeTerm(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .split(" ")
    .slice(0, 3)
    .join(" ");
}

function validateAndNormalize(dish: string, servings: number, raw: z.infer<typeof RecipePlanSchema>): RecipePlan {
  if (!raw.is_valid_dish || raw.ingredients.length === 0) {
    throw new Error(raw.error_message?.trim() || `I couldn't plan a recipe for "${dish}". Please try a specific dish name.`);
  }
  const seen = new Set<string>();
  const ingredients: RecipeIngredient[] = [];
  for (const ing of raw.ingredients) {
    const search_term = sanitizeTerm(ing.search_term);
    if (!search_term || seen.has(search_term)) continue;
    seen.add(search_term);
    ingredients.push({
      item: ing.item.trim(),
      search_term,
      quantity_note: ing.quantity_note.trim(),
      pantry_staple: Boolean(ing.pantry_staple),
    });
  }
  if (ingredients.length === 0) {
    throw new Error(`No usable ingredients were found for "${dish}". Please try another dish.`);
  }
  return {
    dish: raw.dish.trim() || dish.trim(),
    servings,
    tip: raw.tip.trim(),
    ingredients,
  };
}

export function fallbackRecipePlan(dish: string, servings: number): RecipePlan | null {
  const key = dish.trim().toLowerCase();
  const match = Object.entries(FALLBACK_RECIPES).find(([k]) => key.includes(k));
  if (!match) return null;
  const [, tpl] = match;
  return {
    dish: tpl.dish,
    servings,
    tip: tpl.tip,
    ingredients: tpl.ingredients.map((i) => ({
      ...i,
      quantity_note: i.quantity_note.includes("/serving")
        ? `${i.quantity_note.replace("/serving", "")} × ${servings}`
        : i.quantity_note,
    })),
  };
}

export async function planRecipe(dish: string, servings: number, diet: string): Promise<RecipePlan> {
  const cleanDish = dish.trim();
  if (cleanDish.length < 2) {
    throw new Error("Please tell me which dish you want to cook.");
  }
  const safeServings = Math.max(1, Math.min(30, Math.round(servings || 2)));
  const cleanDiet = diet?.trim() || "none";

  if (!aiEnabled()) {
    const fallback = fallbackRecipePlan(cleanDish, safeServings);
    if (fallback) return fallback;
    throw new Error("AI recipe planning is not configured yet. Add ANTHROPIC_API_KEY to plan custom dishes.");
  }

  const chain = recipePrompt.pipe(
    chatModel({ effort: "low", maxTokens: 3000 }).withStructuredOutput(RecipePlanSchema, {
      method: "jsonSchema",
      name: "recipe_plan",
    }),
  );

  const raw = await chain.invoke(
    { dish: cleanDish, servings: safeServings, diet: cleanDiet },
    { timeout: 45_000 },
  );
  return validateAndNormalize(cleanDish, safeServings, raw);
}
