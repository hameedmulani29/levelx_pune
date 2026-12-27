/**
 * Centralized product visual mapping & asset registry (Phase D1).
 *
 * Honesty policy:
 * - Only verified, licensed local assets stored under `public/products/` belong in
 *   `VERIFIED_PRODUCT_IMAGES`. Never add unverified URLs, random stock photos, or
 *   fabricated packaging imagery.
 * - Products without a verified photo use a deliberate, product-accurate icon
 *   resolver (`resolveProductEmoji`) instead of generic mismatched subcategory emojis.
 */

/** Verified local product photography (`product name lowercase` -> `/products/<file>.jpg`). */
export const VERIFIED_PRODUCT_IMAGES: Record<string, string> = {
  "toned milk": "/products/toned-milk.jpg",
  "greek yogurt plain": "/products/greek-yogurt-plain.jpg",
  "fresh paneer": "/products/fresh-paneer.jpg",
  "farm eggs": "/products/farm-eggs.jpg",
  "multigrain bread": "/products/multigrain-bread.jpg",
  tomato: "/products/tomato.jpg",
};

const PRODUCT_ICON_RULES: [RegExp, string][] = [
  // Produce — Vegetables
  [/\btomato/i, "🍅"],
  [/\bonion/i, "🧅"],
  [/\bpotato/i, "🥔"],
  [/\bcarrot/i, "🥕"],
  [/\bcapsicum|bell pepper/i, "🫑"],
  [/\bcucumber/i, "🥒"],
  [/\bspinach|palak|coriander|dhania|mint|pudina|methi|curry leaf/i, "🌿"],
  [/\bgarlic/i, "🧄"],
  [/\bginger/i, "🫚"],
  [/\blemon|lime/i, "🍋"],
  [/\bchill?i|mirch/i, "🌶️"],
  [/\bbroccoli/i, "🥦"],
  [/\bcauliflower|gobi|cabbage/i, "🥬"],
  [/\bpeas|matar/i, "🫛"],
  [/\bmushroom/i, "🍄"],
  [/\bcorn|sweet corn/i, "🌽"],
  [/\beggplant|brinjal|baingan/i, "🍆"],
  [/\bavocado/i, "🥑"],
  // Produce — Fruits
  [/\bapple/i, "🍎"],
  [/\bbanana/i, "🍌"],
  [/\bmango/i, "🥭"],
  [/\borange|mosambi|mandarin/i, "🍊"],
  [/\bgrapes/i, "🍇"],
  [/\bwatermelon/i, "🍉"],
  [/\bstrawberr/i, "🍓"],
  [/\bblueberr/i, "🫐"],
  [/\bpomegranate|anar/i, "🍎"],
  [/\bpineapple/i, "🍍"],
  [/\bkiwi/i, "🥝"],
  [/\bpapaya|guava/i, "🍈"],
  [/\bcoconut/i, "🥥"],
  // Spice mixes & curries checked before dairy words (e.g. "Paneer Butter Masala Mix")
  [/\bmasala|curry mix|spice mix|turmeric|haldi|cumin|jeera|black pepper/i, "🍛"],
  // Dairy, Bread & Eggs
  [/\begg/i, "🥚"],
  [/\bbutter\b/i, "🧈"],
  [/\bcheese|cheddar|mozzarella/i, "🧀"],
  [/\bpaneer|tofu/i, "🧊"],
  [/\byogurt|curd|dahi|greek|lassi|buttermilk|chaas/i, "🥣"],
  [/\bmilk\b/i, "🥛"],
  [/\bbread|pav|bun|bagel|wrap|roti/i, "🍞"],
  // Grains, Dal & Cooking
  [/\brice|basmati|poha|quinoa|idli rava/i, "🍚"],
  [/\boats|muesli|granola|cornflake|cereal/i, "🥣"],
  [/\batta|flour|besan|maida|suji|sooji/i, "🌾"],
  [/\bdal|lentil|chana|rajma|moong|toor|urad|masoor/i, "🫘"],
  [/\boil\b|ghee/i, "🫙"],
  [/\bhoney/i, "🍯"],
  [/\bsalt|sugar|jaggery|gur/i, "🧂"],
  [/\bsauce|ketchup|mayo|chutney|pickle|achar|jam|spread/i, "🥫"],
  // Nuts & Snacks
  [/\bpeanut|almond|cashew|walnut|pistachio|badam|kaju|nut\b|makhana/i, "🥜"],
  [/\bchocolate|cocoa|brownie/i, "🍫"],
  [/\bbiscuit|cookie|rusk|wafer/i, "🍪"],
  [/\bchips|nachos|bhujia|namkeen|mixture|sev|popcorn/i, "🍿"],
  [/\bcake|muffin|pastry/i, "🧁"],
  // Beverages & Breakfast
  [/\bcoffee|espresso|cappuccino/i, "☕"],
  [/\btea\b|chai|green tea/i, "🍵"],
  [/\bjuice|smoothie|mango drink/i, "🧃"],
  [/\bwater|soda|sparkling|cola|tonic/i, "🥤"],
  // Instant & Frozen
  [/\bnoodle|ramen|maggi|pasta|spaghetti|vermicelli/i, "🍜"],
  [/\bice cream|kulfi|gelato/i, "🍨"],
  [/\bfrozen|fries|nugget|paratha|samosa/i, "🥟"],
  // Meat & Fish
  [/\bchicken/i, "🍗"],
  [/\bfish|salmon|prawn|seafood/i, "🐟"],
  [/\bmutton|lamb|meat/i, "🥩"],
  // Baby, Personal Care, Cleaning, Pet, Stationery
  [/\bdiaper|wipes|baby/i, "🍼"],
  [/\btoothpaste|toothbrush|mouthwash/i, "🪥"],
  [/\bshampoo|conditioner|hair/i, "🧴"],
  [/\bsoap|body wash|face wash|lotion|cream|sunscreen|deo/i, "🧼"],
  [/\bdetergent|dishwash|cleaner|floor|bleach|scrub|sponge/i, "🧽"],
  [/\btissue|toilet|napkin|towel/i, "🧻"],
  [/\bdog|cat|pet/i, "🐾"],
  [/\bbattery|charger|cable|bulb/i, "🔋"],
  [/\bpen\b|notebook|tape|scissor|glue/i, "✏️"],
];

/** Resolve a verified local image path if one exists in `VERIFIED_PRODUCT_IMAGES`. */
export function getVerifiedProductImage(name: string): string | null {
  const key = name.trim().toLowerCase();
  return VERIFIED_PRODUCT_IMAGES[key] ?? null;
}

/**
 * Resolve an accurate, product-specific icon/emoji for fallback display.
 * Prevents mismatched subcategory emojis (e.g., Tomato showing carrot).
 */
export function resolveProductEmoji(name: string, fallbackEmoji = "🛒"): string {
  for (const [pattern, icon] of PRODUCT_ICON_RULES) {
    if (pattern.test(name)) return icon;
  }
  return fallbackEmoji || "🛒";
}

/** Subtle Zuno-palette surface tint derived from the product type (never distracting). */
export function getProductSurfaceClass(name: string): string {
  if (/milk|curd|dahi|yogurt|paneer|butter|cheese|egg|bread|pav|bun/i.test(name)) {
    return "bg-[#F3F8EC] group-hover:bg-mint";
  }
  if (/apple|banana|mango|orange|grape|tomato|onion|potato|carrot|spinach|coriander|lemon|cucumber|capsicum|broccoli|peas|fruit|veg/i.test(name)) {
    return "bg-[#EDF6E6] group-hover:bg-mint";
  }
  if (/chocolate|cookie|biscuit|chips|nachos|popcorn|peanut|almond|cashew|masala|chili|chilli|sauce|ketchup/i.test(name)) {
    return "bg-[#F8F4EC] group-hover:bg-[#F3EDE0]";
  }
  if (/shampoo|soap|face|toothpaste|lotion|cream|cleaner|detergent|dishwash|tissue|baby|diaper/i.test(name)) {
    return "bg-[#F3F2FA] group-hover:bg-lavender-50";
  }
  return "bg-surface-sunk group-hover:bg-mint";
}

/** Return visual coverage statistics for reporting. */
export function getVisualCoverageStats(productNames: string[]) {
  let verifiedCount = 0;
  for (const n of productNames) {
    if (getVerifiedProductImage(n)) verifiedCount++;
  }
  return {
    total: productNames.length,
    verifiedCount,
    fallbackCount: productNames.length - verifiedCount,
  };
}
