# Product Requirements — Zuno

## Vision & Positioning
**“Your goals. Your basket. Your budget.”**

Zuno is a Gen Z-focused, goal-based AI grocery and lifestyle shopping companion designed to help students and young professionals buy intentionally according to their routine, preferences, and budget.

## Target Audience
- College students managing tight weekly or monthly food budgets.
- Young professionals balancing busy schedules, fitness goals, and everyday essentials.

## Core User Journey
**Choose goals → Set budget & preferences → Get personalized recommendations → Shop → Track consumption → Receive smart in-app restock reminders.**

## Implemented MVP Features
1. **Goal-based onboarding (`/onboarding`):** Multi-select from 9 goals (*Build muscle*, *Eat healthier*, *Save money*, *Busy student lifestyle*, *Improve daily nutrition*, *Better snacking habits*, *Self-care & essentials*, *Convenient everyday shopping*, *Custom goal*), optional diet (`none`, `veg`, `vegan`, `non_veg`), optional sensitive allergies list (never inferred), shopping frequency, and budget.
2. **Personalized AI shopping assistant:** Catalog-grounded recommendations honoring goals, budget remaining, diet, and allergies. Runs LangGraph Claude agent when `ANTHROPIC_API_KEY` is set or deterministic SQLite fallback otherwise. Never adds items to the cart without explicit user action/confirmation.
3. **Budget tracking (`/budget`):** Deterministic weekly/monthly budget, spent, remaining, % used, category breakdown, recent purchases, and savings target calculated strictly from non-cancelled orders.
4. **Smart replenishment (`/restock`):** Records purchased items and estimates restock cycles with transparent labels (`initial_estimate`, `history`, `user`). Supports snooze, dismiss, disable, frequency override, and add to basket.
5. **Quick-commerce storefront:** Location → nearest dark store (`haversineMeters`), server-priced cart with stock caps & fees, unavailable-item substitute swaps, atomic mock checkout, simulated order tracking, cancel-before-packing with inventory restock.
6. **Tasteful motivational nudges:** Curated daily-rotating messages with zero guilt, body shaming, or medical claims.

## Out of Scope
- Wallets, UPI balances, bank linking, loans, investments.
- External push notifications, SMS, or WhatsApp delivery alerts.
- Medical/prescription advice or unverified nutritional macro claims.
- Restaurant food delivery, print-outs, or multi-vendor marketplace.
