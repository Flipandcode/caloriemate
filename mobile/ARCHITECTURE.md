# CalorieMate: architecture and mobile integration plan

## Existing web application

- **Next.js App Router** on Vercel. UI in `app/` and `components/`, logic in `lib/`.
- **Supabase**: Auth (email and Google), PostgreSQL with Row Level Security, private `food-images` bucket. Schema: `supabase/migrations/001_initial_schema.sql`.
- **Sessions**: cookies via `@supabase/ssr`; `proxy.ts` protects pages.
- **Nutrition**: targets in `lib/nutrition/targets.ts`; per-item values resolved server-side when a meal is saved (food database, then AI estimate).
- **AI**: provider factory in `lib/ai/` for recognition and the assistant. Keys stay on the server.

## How the mobile app uses it

| Feature | Path |
|---|---|
| Sign-up, login, reset, Google, Apple | Supabase Auth (PKCE, deep links) |
| Onboarding and goal changes | `POST /api/profile/onboarding` |
| Profile and targets | `GET /api/profile`; the onboarding gate reads `profiles` directly |
| Dashboard and diary | `GET /api/dashboard?date=` |
| Food search | `POST /api/food/search` |
| Photo and text recognition | `POST /api/food/analyze` |
| Save, edit, delete meals | `/api/meals`, `/api/meals/[id]`, `/api/meals/[id]/items[/itemId]` |
| Weight and progress | `POST /api/weight`, `GET /api/progress?range=` |
| Assistant | `POST /api/assistant/chat` |
| Water | `water_logs` directly under RLS (as the web does) |
| Saved and frequent foods | `saved_meals`, `meal_items` directly under RLS |

State: React Query for server data, one small Zustand store for the session. No nutrition logic is duplicated; search and portion previews are labelled estimates and the server's values are what get stored.

## Gaps and the backend patch (`backend-patch/mobile-api.patch`)

1. **APIs accept only cookies.** The patch makes `lib/supabase/server.ts` also accept `Authorization: Bearer <access token>`. Cookie requests take the same code path as before. RLS still applies.
2. **No account deletion.** The patch adds `DELETE /api/account`. It uses the existing `SUPABASE_SERVICE_ROLE_KEY` on the server, deletes only the verified user, their storage files and private foods; other rows cascade.

No database migration is needed.

## Where mobile differs from the web

- **Saved meals and frequent foods** are new: the table existed, but the web has no screen or API for it.
- **Insights** are a summary of `/api/progress` data on the Progress tab.
- **Photos are not stored.** As in the web logging flow, the image is sent for analysis only. So the app does not upload to Supabase Storage.
- **Editing a portion** adds the new item and then deletes the old one, so the server recalculates.

## Issues found in the existing backend (not changed)

1. **USDA search results can be logged with different values.** `cacheUsdaFood` in `lib/services/food-search.ts` is never called, so the save step looks the food up again by name or asks the AI. (RLS would also block caching a public row with the user's client.)
2. **Zero-calorie entries.** If neither the database nor the AI can price an item, it is saved as 0 kcal. The mobile app warns about this.
3. **"Today" is UTC on the server.** `/api/progress` and the assistant can show the wrong day near midnight (before 05:30 in India). The dashboard, meals and weight calls send the phone's local date.
4. **Editing height, date of birth or sex** through `PUT /api/profile` does not recalculate targets. Mobile edits go through onboarding, which does.
5. **The analyze route returns the raw provider error** in `error.detail`. Consider removing it.
6. **Rate limits are held in memory**, so they are not shared between Vercel instances.
7. **Corrected ingredients** are saved as preparation notes. They do not change the values of a food matched in the database.
