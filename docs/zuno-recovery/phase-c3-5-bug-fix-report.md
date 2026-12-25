# Phase C3.5 — Bug Fix Report

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)

## Verified Visual/UX Defects Found & Fixed

### 1. `/assistant` jumped the entire page down on load
- **Symptom:** Observed in `assistant-1440x900.png` — reloading a conversation with messages triggered `endRef.current?.scrollIntoView({ behavior: "smooth" })`, scrolling the browser viewport past the header and conversation sidebar down to the footer.
- **Root cause:** `scrollIntoView()` scrolls *all* scrollable ancestors, including the main window.
- **Fix:** Replaced `endRef` + `scrollIntoView()` in [chat.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/components/chat.tsx) with a ref on the message list container (`listRef.current.scrollTop = listRef.current.scrollHeight`), keeping scrolling strictly inside the chat panel.

### 2. Double period in Footer tagline
- **Symptom:** Observed in `assistant-1440x900.png`, `restock-1440x900.png`, and `notifications-1440x900.png` — rendered `"Your goals. Your basket. Your budget.. Fresh produce..."`.
- **Root cause:** `APP_TAGLINE` already ends with a period, and [footer.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/components/footer.tsx) appended another period (`{APP_TAGLINE}.`).
- **Fix:** Removed the duplicate period in [footer.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/components/footer.tsx).

## Files Modified in Phase C3.5
- [chat.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/components/chat.tsx)
- [footer.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/components/footer.tsx)
