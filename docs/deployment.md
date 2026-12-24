# CalorieMate — Vercel Deployment Guide

## 1. Supabase production project

1. Go to [supabase.com](https://supabase.com) → New project (keep this separate from your dev project)
2. Note the **Project URL** and **anon/publishable key** from Settings → API
3. Note the **service role key** (keep this secret)
4. Go to SQL Editor → paste and run `supabase/migrations/001_initial_schema.sql`
5. Then run `supabase/migrations/002_indian_food_seed.sql`

## 2. Google OAuth setup

1. Go to [Google Cloud Console](https://console.cloud.google.com) → APIs & Services → Credentials
2. Create an OAuth 2.0 Client ID (Web application)
3. Add these **Authorized redirect URIs**:
   ```
   https://[your-supabase-project-ref].supabase.co/auth/v1/callback
   ```
4. Copy the Client ID and Client Secret
5. In Supabase: Authentication → Providers → Google → paste Client ID and Secret → Enable

## 3. Vercel project setup

1. Go to [vercel.com](https://vercel.com) → Add New Project
2. Import your GitHub repository (`Flipandcode/caloriemate`)
3. Framework: **Next.js** (auto-detected)
4. Root directory: `/` (default)
5. Build command: `npm run build` (default)
6. Output directory: `.next` (default)

## 4. Environment variables in Vercel

Go to your Vercel project → Settings → Environment Variables. Add all of these:

| Variable | Value | Environment |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Your prod Supabase URL | Production, Preview, Development |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Your prod anon key | Production, Preview, Development |
| `SUPABASE_SERVICE_ROLE_KEY` | Your prod service role key | Production, Preview |
| `AI_PROVIDER` | `production` | Production |
| `GROQ_API_KEY` | Your Groq API key | Production, Preview |
| `GROQ_TEXT_MODEL` | `llama-3.3-70b-versatile` | Production, Preview |
| `GEMINI_API_KEY` | Your Gemini API key | Production, Preview |
| `GEMINI_TEXT_MODEL` | `gemini-2.0-flash` | Production, Preview |
| `GEMINI_VISION_MODEL` | `gemini-2.0-flash` | Production, Preview |
| `USDA_API_KEY` | Your USDA API key (optional) | Production, Preview |

## 5. OAuth redirect URL in Supabase

In your production Supabase project → Authentication → URL Configuration:

- **Site URL**: `https://your-vercel-domain.vercel.app`
- **Redirect URLs** (add all): 
  ```
  https://your-vercel-domain.vercel.app/auth/confirm
  https://your-vercel-domain.vercel.app/**
  ```

## 6. GitHub auto-deploy

Vercel automatically deploys on every push to `main`. Pull requests get preview deployments.

The CI workflow (`.github/workflows/ci.yml`) runs TypeScript checks, tests, and a build on every push and PR.

## 7. Custom domain (optional)

Vercel project → Settings → Domains → Add your domain → Follow DNS instructions.

After adding a custom domain, update:
- Supabase Site URL to your custom domain
- Google OAuth redirect URI to include your custom domain

## 8. Post-deploy verification checklist

- [ ] Landing page loads at your domain
- [ ] Sign up with email works and sends verification email
- [ ] Google OAuth login works
- [ ] Onboarding wizard completes and redirects to dashboard
- [ ] Dashboard loads and shows calorie targets
- [ ] `GET /api/ai/health` returns `{ available: true, provider: "groq+gemini" }`
- [ ] Food search returns results
- [ ] Text food description analysis works
- [ ] Food photo analysis works (upload a test image)
- [ ] AI assistant responds to a question
- [ ] Progress page shows charts
- [ ] Weight logging works
- [ ] Profile page saves changes

## Free tier limits (Groq + Gemini)

| Service | Free limit | Notes |
|---|---|---|
| Groq | 14,400 req/day | Resets daily |
| Gemini 2.0 Flash | 1,500 req/day | Resets daily |
| Supabase | 500 MB DB, 1 GB storage | Free tier |
| Vercel | 100 GB bandwidth/month | Hobby plan |

For early-stage production, these limits are sufficient for hundreds of daily active users.
