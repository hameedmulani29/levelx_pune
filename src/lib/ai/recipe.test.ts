import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { fallbackRecipePlan, planRecipe, RecipePlanSchema } from "./recipe";

describe("planRecipe", () => {
  it("returns scaled fallback ingredients for paneer butter masala when AI key is absent", () => {
    const plan = fallbackRecipePlan("paneer butter masala", 4);
    expect(plan).not.toBeNull();
    expect(plan?.dish).toBe("Paneer Butter Masala");
    expect(plan?.servings).toBe(4);
    expect(plan?.ingredients.some((i) => i.search_term === "paneer")).toBe(true);
    expect(plan?.ingredients.some((i) => i.pantry_staple)).toBe(true);
    expect(plan?.ingredients.every((i) => i.quantity_note.length > 0)).toBe(true);
  });

  it("rejects empty or single-character dish names", async () => {
    await expect(planRecipe(" ", 2, "veg")).rejects.toThrow("which dish");
    await expect(planRecipe("a", 2, "veg")).rejects.toThrow("which dish");
  });

  it("validates structured recipe output schema", () => {
    const parsed = RecipePlanSchema.parse({
      is_valid_dish: true,
      error_message: null,
      dish: "Dal Tadka",
      servings: 4,
      tip: "Serve hot with jeera rice.",
      ingredients: [
        { item: "Toor Dal", search_term: "toor dal", quantity_note: "200 g", pantry_staple: false },
        { item: "Salt", search_term: "salt", quantity_note: "to taste", pantry_staple: true },
      ],
    });
    expect(parsed.ingredients).toHaveLength(2);
  });
});
