import { describe, expect, it } from "vitest";
import { CATALOG } from "../../scripts/catalog-data";
import {
  getProductSurfaceClass,
  getVerifiedProductImage,
  getVisualCoverageStats,
  resolveProductEmoji,
} from "./product-visuals";

describe("Phase D1 — Product Visual Mapping & Honesty", () => {
  it("resolves accurate product-specific icons instead of mismatched subcategory emojis", () => {
    expect(resolveProductEmoji("Tomato", "🥕")).toBe("🍅");
    expect(resolveProductEmoji("Onion", "🥕")).toBe("🧅");
    expect(resolveProductEmoji("Potato", "🥕")).toBe("🥔");
    expect(resolveProductEmoji("Roasted Peanuts", "🥔")).toBe("🥜");
    expect(resolveProductEmoji("Paneer Butter Masala Mix", "🌶️")).toBe("🍛");
    expect(resolveProductEmoji("Greek Yogurt Plain", "🥛")).toBe("🥣");
    expect(resolveProductEmoji("Toned Milk", "🥛")).toBe("🥛");
    expect(resolveProductEmoji("Brown Bread", "🥛")).toBe("🍞");
    expect(resolveProductEmoji("Farm Eggs", "🥛")).toBe("🥚");
    expect(resolveProductEmoji("Green Tea", "☕")).toBe("🍵");
    expect(resolveProductEmoji("Instant Coffee", "☕")).toBe("☕");
    expect(resolveProductEmoji("Unknown Mystery Widget", "📦")).toBe("📦");
  });

  it("assigns cohesive Zuno-palette surface tints safely", () => {
    expect(getProductSurfaceClass("Toned Milk")).toContain("#F3F8EC");
    expect(getProductSurfaceClass("Tomato")).toContain("#EDF6E6");
    expect(getProductSurfaceClass("Roasted Peanuts")).toContain("#F8F4EC");
    expect(getProductSurfaceClass("Shampoo")).toContain("#F3F2FA");
  });

  it("tracks visual coverage honestly without fabricated image paths", () => {
    const allNames: string[] = [];
    for (const c of CATALOG) {
      for (const s of c.subs) {
        for (const line of s.items) {
          allNames.push(line.split("|")[0].trim());
        }
      }
    }
    const stats = getVisualCoverageStats(allNames);
    expect(stats.total).toBe(191);
    expect(stats.verifiedCount).toBe(6);
    expect(stats.fallbackCount).toBe(185);
    expect(getVerifiedProductImage("Toned Milk")).toBe("/products/toned-milk.jpg");
    expect(getVerifiedProductImage("Unknown Mystery Widget")).toBeNull();
  });
});
