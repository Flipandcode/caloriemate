# CalorieMate — Milestones 4–8 Continuation Prompt

You are continuing development of **CalorieMate**, an AI-powered nutrition and calorie tracking application. The first three milestones are complete. Continue from Milestone 4.

## Current state

**Repository:** https://github.com/Flipandcode/caloriemate

**Tech stack:**
- Next.js 16.5.3, React 19, TypeScript 5.9 (strict), Tailwind CSS 3.4
- Supabase (PostgreSQL + Auth + Storage), `@supabase/ssr` 0.12.7
- shadcn/ui (new-york style, neutral base), Lucide icons, Recharts
- Zod 4.6.7, `@google/generative-ai` (Gemini), `openai` package (used for Groq + Ollama)
- Next.js 16 uses `proxy.ts` at root (not `middleware.ts`) for session middleware

**AI providers (all configured and working):**
- `AI_PROVIDER=production` → Groq (text, `llama-3.3-70b-versatile`) + Gemini 2.0 Flash (vision)
- `AI_PROVIDER=ollama` → local Ollama for development
- Provider abstraction in `lib/ai/` — business logic never imports a concrete provider

**What exists:**
- Full database schema with RLS (`supabase/migrations/001_initial_schema.sql`) — 11 tables, triggers, storage bucket
- Auth: email/password + Google OAuth, onboarding wizard (4 steps), session middleware
- Calorie target engine: Mifflin-St Jeor BMR, activity multipliers, macro splits
- Dashboard: calorie ring, macro bars, meal sections, water tracker, date navigation
- App shell: sidebar (desktop) + bottom nav (mobile), all 5 routes scaffolded
- AI layer: `POST /api/food/analyze`, `POST /api/assistant/chat`, `GET /api/ai/health`
- Food analysis: `FoodRecognitionService`, `NutritionAssistantService`, Zod-validated responses, rate limiting, portion bounds check

**Directory structure:**
```
app/
  dashboard/        ← complete
  onboarding/       ← complete
  diary/            ← placeholder
  progress/         ← placeholder
  assistant/        ← placeholder
  profile/          ← placeholder
  api/
    dashboard/      ← complete
    food/analyze/   ← complete
    food/search/    ← missing
    meals/          ← missing
    meals/[id]/     ← missing
    assistant/chat/ ← complete
    profile/        ← missing
    weight/         ← missing
    progress/       ← missing
    ai/health/      ← complete
lib/
  ai/               ← complete
  nutrition/
    targets.ts      ← complete
    calculator.ts   ← missing
  services/
    profile.ts      ← complete
    dashboard.ts    ← complete
    meals.ts        ← missing
    food-search.ts  ← missing
  validations/
    auth.ts         ← complete
    profile.ts      ← complete
    meals.ts        ← complete
  supabase/         ← complete
components/
  dashboard/        ← complete
  onboarding/       ← complete
  food/             ← empty
  progress/         ← empty
  layout/           ← complete
```

**Key patterns already established — follow them exactly:**
- Server components use `Suspense` wrappers with async inner components (no `dynamic = "force-dynamic"` — incompatible with `cacheComponents: true`)
- All API routes return `ApiResponse<T>` shape: `{ data: T, error: null }` or `{ data: null, error: { message, code } }`
- RLS is never bypassed — all Supabase queries run with the authenticated user's session
- No mock data in production paths
- Auth key: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (not `ANON_KEY`)

---

## Milestone 4 — Nutrition database, food search, calculation engine

### 4A. Nutrition calculation engine

Create `lib/nutrition/calculator.ts`:

```
calculateNutrition(foodItem: FoodItem, quantityGrams: number): MealItemNutrition
```

Formula: `nutrient = (per_100g_value × quantity_g) / 100`

Calculate: calories, protein, carbs, fat, fiber, sugar, saturated fat, sodium.
Round to 2 decimal places. Never return negative values. Handle zero quantity as an error.

### 4B. Indian food database seed

Create `supabase/migrations/002_indian_food_seed.sql`.

Seed at minimum 60 Indian foods with accurate nutritional values per 100g. Source values from verified nutrition databases (IFCT 2017, NIN India).

Required foods:
- Roti/chapati (plain whole wheat), Phulka, Paratha (plain, aloo, paneer)
- Dal (toor, moong, masoor, chana), Rajma, Chole
- Rice (cooked white, cooked brown, basmati), Khichdi, Biryani (veg, chicken)
- Paneer (raw), Paneer bhurji, Palak paneer, Paneer tikka, Shahi paneer
- Dosa (plain), Masala dosa, Idli, Sambar, Coconut chutney
- Poha, Upma, Pongal
- Vegetable sabzi (aloo, gobi, bhindi, baingan)
- Chicken curry, Butter chicken, Mutton curry
- Curd/yogurt (plain), Buttermilk (chaas), Lassi (sweet)
- Common snacks: Samosa, Pakora, Bhel puri, Pav bhaji
- Sweets: Gulab jamun, Jalebi, Kheer
- Common ingredients: Ghee, Mustard oil, Refined oil, Butter

All rows: `is_public = true`, `source = 'curated_indian'`.

### 4C. USDA food search integration

Create `lib/services/food-search.ts`.

Implement:
1. `searchUSDA(query: string): Promise<FoodSearchResult[]>` — calls USDA FoodData Central API
2. `searchLocalDatabase(supabase, query: string): Promise<FoodItem[]>` — full-text search on `food_items` table
3. `searchFood(supabase, query: string): Promise<FoodSearchResult[]>` — tries local DB first, falls back to USDA

USDA endpoint: `https://api.nal.usda.gov/fdc/v1/foods/search?query={q}&api_key={key}&pageSize=10`

Map USDA response to our `FoodItem` shape. Store USDA results in `food_items` table on first lookup (cache) so repeat searches are free. `source = 'usda'`, `source_id = fdcId`.

### 4D. Food search API route

`POST /api/food/search` — body: `{ query: string }`. Returns up to 15 results from local DB + USDA, deduplicated.

### 4E. Meal CRUD API routes

Implement the following routes with full auth, Zod validation, RLS-safe queries:

```
POST   /api/meals                        — create meal with items, calculate nutrition per item
GET    /api/meals                        — list meals for ?date=YYYY-MM-DD
GET    /api/meals/[id]                   — single meal with items
PUT    /api/meals/[id]                   — update meal metadata
DELETE /api/meals/[id]                   — delete meal (cascades to items via FK)
POST   /api/meals/[id]/items             — add item to existing meal
DELETE /api/meals/[id]/items/[itemId]    — remove item
```

When creating meal items, use `calculateNutrition()` to compute all nutrient values server-side. Never trust client-submitted nutrition values.

---

## Milestone 5 — AI food recognition UI, photo upload, food logging

### 5A. Food image upload

Implement image upload to Supabase Storage bucket `food-images`.
- Path: `{userId}/{date}/{uuid}.{ext}`
- Validate: file type (jpeg/png/webp only), max 10 MB
- Generate signed URL after upload for display
- Delete from storage if analysis is rejected by user

Create `lib/services/image-upload.ts` with `uploadFoodImage()` and `deleteFoodImage()`.

### 5B. Food log modal

Create `components/food/food-log-modal.tsx` — a full-screen modal/sheet (mobile-first) with three tabs:

**Tab 1: Photo**
- Camera capture button (mobile) + file upload (desktop)
- Image preview
- "Analyse with AI" button — calls `POST /api/food/analyze`
- Loading state with progress indicator
- Displays AI results for user review

**Tab 2: Text/describe**
- Textarea: "Describe what you ate..."
- Example placeholder: "2 rotis, 1 bowl dal, 100g paneer bhurji"
- Calls `POST /api/food/analyze` with `type: "text"`

**Tab 3: Search**
- Search input → calls `POST /api/food/search` with debounce (300ms)
- Shows results list with food name, calories per 100g, source badge
- Tap to add with quantity input (grams or serving)

### 5C. AI result review screen

After AI analysis, show each identified food item in an editable list:
- Food name (editable)
- Weight in grams (editable number input)
- Confidence badge (colour-coded: green ≥0.8, amber 0.5–0.8, red <0.5)
- Preparation method (editable)
- Per-item calorie estimate (calculated from nutrition DB, not AI)
- Portion warnings from `checkPortions()` shown inline
- Missing info questions from AI shown as amber callouts
- "Remove item" button per row
- "Add another item" button

**Confirm flow:**
- "Log meal" button → `POST /api/meals`
- Never save without explicit user confirmation
- On success: close modal, refresh dashboard

### 5D. Portion warning UI

Show flagged items (from `checkPortions()`) with an amber warning and suggested weight. User can accept suggestion or keep their own value.

### 5E. Connect dashboard

Wire the "Photo" and "Type food" buttons in `DashboardView` to open `FoodLogModal` with the correct meal type pre-selected.

---

## Milestone 6 — Food diary, meal history, saved meals

### 6A. Diary page (`app/diary/page.tsx`)

Replace placeholder. Show full day history with date navigation (reuse `DateNavigator`).

Display:
- All meals for the selected day grouped by meal type
- Each meal's items with full nutrition
- Day total calories and macros summary at top
- Empty state when no meals logged

### 6B. Meal editing

Allow editing an existing meal:
- Change food quantities
- Remove individual items
- Add more items (opens food log modal)
- Change meal type (breakfast ↔ lunch etc.)
- Uses `PUT /api/meals/[id]` and item endpoints

### 6C. Saved meals

- "Save meal" button on any logged meal → `POST /api/saved-meals`
- Saved meals tab in food log modal — shows saved meals list
- Tap to re-log a saved meal to any date/meal type
- Delete saved meal

### 6D. Recently logged foods

Show last 10 distinct foods the user has logged in the search tab of food log modal. Query from `meal_items` grouped by `food_item_id`, ordered by most recent.

---

## Milestone 7 — Progress tracking, analytics, AI assistant UI

### 7A. Progress page (`app/progress/page.tsx`)

Replace placeholder. Use Recharts for all charts.

Sections:

**Weight tracking:**
- Line chart: weight over time (last 90 days)
- Current weight, starting weight, target weight markers
- Log today's weight button (quick input)
- `POST /api/weight` to save

**Calorie history:**
- Bar chart: daily calories for last 7 days vs target line
- Colour bars: green = at/under target, red = over

**Macro consistency:**
- Stacked bar or area chart: protein/carbs/fat split over last 7 days
- Weekly average macros vs targets

**Weekly summary card:**
- Average daily calories this week
- Days on target / days over
- Best streak

**Progress API route:** `GET /api/progress?range=7d|30d|90d` — returns weight logs, daily calorie totals, weekly summaries.

### 7B. AI nutrition assistant (`app/assistant/page.tsx`)

Replace placeholder with a full chat UI.

Design:
- Chat bubble layout (user right, assistant left)
- System message at top explaining what the assistant knows
- Message input at bottom, send on Enter or button
- Loading indicator while assistant responds
- Assistant messages support markdown (bold, lists, line breaks)
- Conversation persists in component state (not database)

Suggested starter prompts shown when conversation is empty:
- "How many calories do I have left today?"
- "Suggest a high-protein dinner within my remaining budget"
- "How's my protein intake been this week?"
- "What should I eat to hit my protein target today?"

Connect to `POST /api/assistant/chat`.

Error handling: show retry button if request fails.

### 7C. Weight API route

`POST /api/weight` — body `{ weight_kg: number, date?: string }`. Upserts into `weight_logs`. Returns updated entry.

---

## Milestone 8 — Profile page, security review, testing, Vercel deployment

### 8A. Profile page (`app/profile/page.tsx`)

Replace placeholder. Sections:

**Personal info:**
- Display and edit: first name, date of birth, biological sex (optional), unit system
- Uses `PUT /api/profile`

**Body stats:**
- Current height, current weight
- When weight is updated here, also adds a `weight_log` entry

**Goal settings:**
- Current active goal (lose/gain/maintain)
- Activity level
- Change goal → recalculates and saves new `daily_targets`
- Warning: "Changing your goal will update your calorie target"

**Calorie target:**
- Show current targets (calories, protein, carbs, fat)
- Manual override option with a note: "These are estimates — adjust if needed"

**Dietary preferences:**
- Same tag chips from onboarding, editable

**Account:**
- Change password link → `/auth/update-password`
- Sign out button

**Profile API routes:**
```
GET /api/profile   — returns profile + active goal + current targets
PUT /api/profile   — partial update, recalculates targets if weight/goal changes
```

### 8B. Security review

Verify:
- Every API route checks `getClaims()` before any data access
- No `user_id` accepted from client body — always taken from session
- All inputs validated with Zod before hitting the database
- RLS policies are the last line of defence — verify they cannot be bypassed
- Image uploads validate MIME type server-side, not just client-side
- Rate limiting is applied to AI endpoints
- No secrets in any committed files
- Error messages don't leak internal implementation details

### 8C. Testing

Implement tests using Vitest.

Required test files:
- `lib/nutrition/calculator.test.ts` — zero quantities, negative values, missing fields, known values
- `lib/nutrition/targets.test.ts` — Mifflin-St Jeor formula verification, activity multipliers, goal adjustments, safety floor
- `lib/ai/schemas/food-analysis.schema.test.ts` — valid responses pass, missing fields fail, confidence out of range fails
- `app/api/food/analyze/route.test.ts` — unauthenticated returns 401, rate limit returns 429, invalid body returns 422, mock AI response validates correctly
- `app/api/meals/route.test.ts` — create meal calculates nutrition correctly, wrong user_id rejected

Install Vitest and configure with Next.js path aliases.

### 8D. Vercel deployment

Create `docs/deployment.md` with step-by-step instructions covering:

1. Supabase production project setup (separate from dev)
2. Running migration on production DB
3. Google OAuth redirect URL configuration
4. All required Vercel environment variables (complete list)
5. Vercel project settings (framework: Next.js, root directory: /)
6. GitHub auto-deploy configuration
7. Custom domain setup (optional)
8. Post-deploy verification checklist

Create `.github/workflows/ci.yml`:
- Trigger on push to main and PRs
- Run `npm run build` and `npx tsc --noEmit`
- Run tests with `npx vitest run`

---

## Standing requirements (apply to all milestones)

- **Never** use `dynamic = "force-dynamic"` — use Suspense with async inner components instead
- **Always** use `ApiResponse<T>` for API route responses
- **Never** accept `user_id` from request body — always read from `getClaims()`
- **Never** trust AI-generated nutritional values — AI identifies food, nutrition comes from the database
- All new server pages with dynamic data must use the Suspense pattern from existing pages
- Follow existing code style exactly — no reformatting of untouched files
- Run `npx tsc --noEmit` and `npm run build` at the end of every milestone and fix all errors before reporting completion
- Commit and push to `main` at the end of every milestone with a descriptive message
- Ask before any decision that affects product behaviour, privacy, security, or significant architecture

## Milestone delivery format

At the end of each milestone:
1. List every file created or modified
2. Show TypeScript check output (must be 0 errors)
3. Show build output (must succeed)
4. Report any unresolved issues
5. Ask for approval before proceeding to the next milestone
