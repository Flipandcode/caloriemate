import Link from "next/link";
import {
  Camera,
  ChartLine,
  MessageCircle,
  ShieldCheck,
  Utensils,
  Zap,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeSwitcher } from "@/components/theme-switcher";

// ─── Static data ──────────────────────────────────────────────────────────────

const features = [
  {
    icon: Camera,
    title: "AI Food Recognition",
    description:
      "Photograph any meal and our AI instantly identifies every ingredient, estimates portions, and calculates calories.",
  },
  {
    icon: Utensils,
    title: "Indian Food Intelligence",
    description:
      "Deep knowledge of dal, roti, paneer, biryani, dosa and hundreds more. Understands homemade vs restaurant portions.",
  },
  {
    icon: ChartLine,
    title: "Macro Tracking",
    description:
      "Track protein, carbs, fat, fiber and more. Visualize daily and weekly trends with clean, readable charts.",
  },
  {
    icon: MessageCircle,
    title: "AI Nutrition Assistant",
    description:
      "Ask anything: meal suggestions within your calorie budget, protein targets, weekly eating patterns analysis.",
  },
  {
    icon: Zap,
    title: "Smart Daily Targets",
    description:
      "Personalized calorie and macro goals calculated from your body stats, activity level, and fitness goal.",
  },
  {
    icon: ShieldCheck,
    title: "Private by Design",
    description:
      "Your nutrition data stays yours. Secure authentication, encrypted storage, and no data sharing.",
  },
];

const steps = [
  {
    step: "1",
    title: "Take a photo",
    description:
      "Point your camera at any meal. Our vision AI identifies every food item and estimates the quantity.",
  },
  {
    step: "2",
    title: "Review and confirm",
    description:
      "Check the AI's food list and adjust anything that looks off — portion sizes, ingredients, cooking method.",
  },
  {
    step: "3",
    title: "Log and track",
    description:
      "Confirm the meal and watch your daily calories, protein, carbs and fat update in real time.",
  },
];

const goals = ["Lose weight", "Gain muscle", "Maintain weight"];

// ─── Components ───────────────────────────────────────────────────────────────

function LandingNav() {
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2">
          <span className="text-xl font-bold text-primary">CalorieMate</span>
        </Link>

        {/* Nav links — hidden on mobile */}
        <div className="hidden items-center gap-6 text-sm font-medium md:flex">
          <Link href="#features" className="text-muted-foreground hover:text-foreground transition-colors">
            Features
          </Link>
          <Link href="#how-it-works" className="text-muted-foreground hover:text-foreground transition-colors">
            How it works
          </Link>
        </div>

        {/* Auth actions */}
        <div className="flex items-center gap-3">
          <ThemeSwitcher />
          <Link href="/auth/login">
            <Button variant="ghost" size="sm">
              Sign in
            </Button>
          </Link>
          <Link href="/auth/sign-up">
            <Button size="sm">Get started</Button>
          </Link>
        </div>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden py-20 md:py-32">
      {/* Background gradient blob */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/2 h-[600px] w-[600px] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 text-center">
        {/* Badge */}
        <div className="mb-6 inline-flex items-center rounded-full border bg-secondary px-4 py-1.5 text-sm font-medium text-secondary-foreground">
          <Zap className="mr-2 h-3.5 w-3.5 text-primary" />
          AI-powered nutrition tracking
        </div>

        {/* Headline */}
        <h1 className="mb-6 text-4xl font-bold leading-tight tracking-tight sm:text-5xl md:text-6xl">
          Eat Smart.{" "}
          <span className="text-primary">Track Better.</span>
        </h1>

        {/* Subheading */}
        <p className="mx-auto mb-10 max-w-2xl text-lg text-muted-foreground sm:text-xl">
          Photograph any meal and CalorieMate identifies every food item, estimates
          portions, and calculates your macros instantly — including Indian home-cooked
          meals.
        </p>

        {/* CTA */}
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Link href="/auth/sign-up">
            <Button size="lg" className="gap-2 px-8">
              Start tracking free
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/auth/login">
            <Button size="lg" variant="outline" className="px-8">
              Sign in
            </Button>
          </Link>
        </div>

        {/* Social proof */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-sm text-muted-foreground">
          {goals.map((goal) => (
            <span key={goal} className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              {goal}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-14 text-center">
          <h2 className="mb-3 text-3xl font-bold tracking-tight sm:text-4xl">
            Everything you need to eat smarter
          </h2>
          <p className="mx-auto max-w-xl text-muted-foreground">
            From AI food recognition to personalized insights, CalorieMate gives
            you the full picture of your nutrition.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-xl border bg-card p-6 card-hover"
            >
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <Icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="mb-2 font-semibold">{title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="bg-muted/40 py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-14 text-center">
          <h2 className="mb-3 text-3xl font-bold tracking-tight sm:text-4xl">
            How AI food tracking works
          </h2>
          <p className="mx-auto max-w-xl text-muted-foreground">
            Three steps from plate to logged — no manual searching required.
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-3">
          {steps.map(({ step, title, description }) => (
            <div key={step} className="relative text-center">
              {/* Step number */}
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
                {step}
              </div>
              {/* Connector line */}
              {parseInt(step) < steps.length && (
                <div
                  aria-hidden
                  className="absolute left-[calc(50%+2.5rem)] right-0 top-7 hidden h-px bg-border md:block"
                  style={{ left: "calc(50% + 2.5rem)", right: "-50%" }}
                />
              )}
              <h3 className="mb-2 text-lg font-semibold">{title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Benefits() {
  const items = [
    "Know exactly what you ate, not just a rough estimate",
    "Understand your macros — protein, carbs, fat — not just calories",
    "Build consistent habits with daily check-ins",
    "Make informed choices without obsessing over food",
    "Track progress toward your actual goal — loss, gain, or maintenance",
    "Get AI suggestions tailored to your remaining daily budget",
  ];

  return (
    <section className="py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-12 md:grid-cols-2 md:items-center">
          {/* Text */}
          <div>
            <h2 className="mb-4 text-3xl font-bold tracking-tight sm:text-4xl">
              Why nutrition tracking works
            </h2>
            <p className="mb-8 text-muted-foreground">
              Research consistently shows that people who track what they eat are
              more successful at reaching their goals — not because tracking is
              magic, but because awareness changes decisions.
            </p>
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Visual placeholder — daily dashboard preview */}
          <div className="rounded-2xl border bg-card p-6 shadow-sm">
            <p className="mb-4 text-sm font-medium text-muted-foreground">Today's summary</p>
            <div className="space-y-4">
              {/* Calorie ring mockup */}
              <div className="flex items-center gap-4">
                <div className="relative h-20 w-20 shrink-0">
                  <svg viewBox="0 0 36 36" className="h-20 w-20 -rotate-90">
                    <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="2.5" className="stroke-muted" />
                    <circle
                      cx="18" cy="18" r="15.9" fill="none" strokeWidth="2.5"
                      strokeDasharray="72 28"
                      className="stroke-primary"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-sm font-bold">1,440</span>
                    <span className="text-[10px] text-muted-foreground">kcal</span>
                  </div>
                </div>
                <div className="flex-1 space-y-2">
                  {[
                    { label: "Protein", value: 68, max: 120, color: "bg-blue-500" },
                    { label: "Carbs", value: 180, max: 250, color: "bg-orange-500" },
                    { label: "Fat", value: 42, max: 70, color: "bg-purple-500" },
                  ].map(({ label, value, max, color }) => (
                    <div key={label}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-muted-foreground">{label}</span>
                        <span className="font-medium">{value}g / {max}g</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted">
                        <div
                          className={`h-1.5 rounded-full ${color}`}
                          style={{ width: `${Math.round((value / max) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              {/* Meal rows */}
              <div className="border-t pt-4 space-y-2">
                {[
                  { meal: "Breakfast", items: "Oats, banana, almonds", cal: 380 },
                  { meal: "Lunch", items: "2 roti, dal, paneer bhurji", cal: 620 },
                  { meal: "Snack", items: "Chai, biscuits", cal: 140 },
                  { meal: "Dinner", items: "Not logged yet", cal: null },
                ].map(({ meal, items, cal }) => (
                  <div key={meal} className="flex items-center justify-between text-sm">
                    <div>
                      <span className="font-medium">{meal}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{items}</span>
                    </div>
                    {cal ? (
                      <span className="font-medium">{cal} kcal</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">— add meal</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section className="bg-primary py-20">
      <div className="mx-auto max-w-2xl px-4 text-center sm:px-6">
        <h2 className="mb-4 text-3xl font-bold tracking-tight text-primary-foreground sm:text-4xl">
          Start tracking today
        </h2>
        <p className="mb-8 text-primary-foreground/80">
          Free to use. No credit card required. Set up your profile in under two
          minutes.
        </p>
        <Link href="/auth/sign-up">
          <Button
            size="lg"
            className="bg-white text-primary hover:bg-white/90 px-10 font-semibold"
          >
            Create free account
          </Button>
        </Link>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-sm text-muted-foreground sm:flex-row sm:px-6">
        <span className="font-semibold text-foreground">CalorieMate</span>
        <span>Eat Smart. Track Better.</span>
        <ThemeSwitcher />
      </div>
    </footer>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function LandingPage() {
  return (
    <>
      <LandingNav />
      <main>
        <Hero />
        <Features />
        <HowItWorks />
        <Benefits />
        <CTA />
      </main>
      <Footer />
    </>
  );
}
