# Phase C3.1 — Remaining Risks & Known Limitations

**Date:** 2026-12-25

## Known Limitations

1. **Interactive browser verification not run:**
   - Chrome remote debugging (`DevToolsActivePort`) and Playwright/Puppeteer are unavailable on this host, so visual verification across `390×844`, `768×1024`, `1024×768`, `1280×800`, and `1440×900` could not be executed.
2. **Legacy `user-${userId}` conversations:**
   - Existing pre-C3.1 messages stored under `user-${userId}` remain readable (and now live alongside new UUID-based conversations), though their old plain-text turns naturally lack `metadata` JSON and won't retroactively display product cards from before C3.1.
3. **Drawer `ShoppingAssistant` uses ephemeral session UI:**
   - The floating quick-chat sheet (`ShoppingAssistant`) persists turns for signed-in users via `/api/ai/chat` (so they appear in `/assistant` history), while `/assistant` provides the full multi-conversation sidebar/drawer, rename, switch, and delete UI.
4. **Regex-based follow-up resolution in deterministic mode:**
   - When `ANTHROPIC_API_KEY` is absent, follow-up comparisons rely on deterministic intent patterns (e.g. *"Which one is cheaper?"*, *"cheapest option"*, *"compare them"*). More open-ended pronouns require the LLM mode.
5. **No semantic/vector search over old messages:**
   - Intentionally out of scope for Phase C3.1; context uses a bounded chronological sliding window (`DEFAULT_CONTEXT_WINDOW = 12`).
