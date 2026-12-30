/**
 * CalorieMate nutrition accuracy benchmark — integration runner.
 *
 * This script runs the FULL benchmark including:
 *   - Unit layer (calculator, matcher, portion bounds, prep parser)
 *   - Integration layer (live AI recognition via Gemini/Groq, live USDA lookup)
 *
 * Usage:
 *   npx ts-node --project tsconfig.json eval/run-benchmark.ts
 *   # or with tsx:
 *   npx tsx eval/run-benchmark.ts
 *
 * Required environment variables for integration cases:
 *   AI_PROVIDER=production  (or gemini / groq)
 *   GEMINI_API_KEY=...
 *   GROQ_API_KEY=...
 *   USDA_API_KEY=...
 *
 * Output:
 *   eval/results/benchmark-<timestamp>.json  — full machine-readable report
 *   stdout                                   — human-readable summary
 *
 * SAFETY:
 *   This script is READ-ONLY with respect to production data. It calls the
 *   same AI providers used in production but does NOT call /api/meals — no
 *   meal records are created. It calls /api/food/analyze in a detached context
 *   and reads results only. Set BENCHMARK_BASE_URL to point at a staging
 *   environment to avoid production API quota.
 *
 * IMPORTANT: Never treat AI-generated nutrition values as ground truth.
 *   This script compares AI output against the reference dataset only.
 *   Cases with reference_quality='estimated' or 'unavailable' are reported
 *   but excluded from MAE calculations.
 */

import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { runUnitBenchmark } from "./unit-evaluator";
import type { BenchmarkDataset, BenchmarkReport, CaseResult } from "./benchmark.types";

// ─── Load dataset ─────────────────────────────────────────────────────────────

const dataset = JSON.parse(
  readFileSync(join(__dirname, "benchmark-cases.json"), "utf-8"),
) as BenchmarkDataset;

// ─── Integration case evaluation (live AI + USDA) ────────────────────────────

/**
 * Call the /api/food/analyze endpoint and return the analysis response.
 * Uses BENCHMARK_BASE_URL (default: http://localhost:3000) so the script
 * can be pointed at a staging environment.
 *
 * SAFE: does not call /api/meals — no database writes occur.
 */
async function callAnalyzeApi(
  input: { type: string; description?: string; image_path?: string; meal_type?: string; user_notes?: string },
  authToken: string,
): Promise<{ items: Array<{ food_name: string; estimated_weight_grams: number; confidence: number; preparation_method: string | null; ingredients_note: string | null }> } | null> {
  const baseUrl = process.env.BENCHMARK_BASE_URL ?? "http://localhost:3000";
  const url     = `${baseUrl}/api/food/analyze`;

  const body = input.type === "text"
    ? { type: "text", description: input.description }
    : {
        type:        "image",
        imageBase64: "PLACEHOLDER_BASE64", // replace with real image loading
        mimeType:    "image/jpeg",
        mealType:    input.meal_type,
        userNotes:   input.user_notes,
      };

  try {
    const res = await fetch(url, {
      method:  "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${authToken}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      console.warn(`[benchmark] API returned ${res.status} for case input`);
      return null;
    }

    const json = await res.json() as { data?: { analysis?: { items: unknown[] } } };
    return json.data?.analysis as ReturnType<typeof callAnalyzeApi> extends Promise<infer T> ? T : never ?? null;
  } catch (err) {
    console.warn(`[benchmark] API call failed: ${err}`);
    return null;
  }
}

function evaluateRecognitionAssertions(
  analysis: NonNullable<Awaited<ReturnType<typeof callAnalyzeApi>>>,
  assertions: NonNullable<import("./benchmark.types").BenchmarkCase["recognition_assertions"]>,
): { passed: boolean; failures: string[] } {
  const failures: string[] = [];

  for (const assertion of assertions) {
    if (assertion.field === "items.length" && assertion.must_be_at_least !== undefined) {
      if (analysis.items.length < assertion.must_be_at_least) {
        failures.push(`${assertion.description}: got ${analysis.items.length}, need ≥${assertion.must_be_at_least}`);
      }
    } else if (assertion.field.startsWith("items[0].") && assertion.must_contain !== undefined) {
      const subField = assertion.field.replace("items[0].", "") as "food_name" | "confidence";
      const item = analysis.items[0];
      if (item && subField === "food_name") {
        const name = String(item[subField as keyof typeof item] ?? "").toLowerCase();
        if (!name.includes(assertion.must_contain.toLowerCase())) {
          failures.push(`${assertion.description}: "${name}" does not contain "${assertion.must_contain}"`);
        }
      }
    } else if (assertion.field.startsWith("items[0].") && assertion.must_be_above !== undefined) {
      const subField = assertion.field.replace("items[0].", "") as "confidence";
      const item = analysis.items[0];
      if (item) {
        const val = Number(item[subField as keyof typeof item] ?? 0);
        if (val <= assertion.must_be_above) {
          failures.push(`${assertion.description}: ${val} is not > ${assertion.must_be_above}`);
        }
      }
    }
  }

  return { passed: failures.length === 0, failures };
}

// ─── Main runner ──────────────────────────────────────────────────────────────

async function main() {
  console.log("=== CalorieMate Nutrition Accuracy Benchmark ===");
  console.log(`Dataset: ${dataset._meta.version} (${dataset.cases.length} cases)`);
  console.log(`Run at: ${new Date().toISOString()}\n`);

  // ── Run unit layer ────────────────────────────────────────────────────────
  console.log("Running unit layer (no AI, no network)...");
  const unitReport = runUnitBenchmark(dataset as unknown as Parameters<typeof runUnitBenchmark>[0]);

  console.log(`  Evaluated: ${unitReport.evaluated}  Skipped: ${unitReport.skipped}  Errors: ${unitReport.errors}`);
  if (unitReport.errors > 0) {
    console.error("  ERROR cases:", unitReport.case_results
      .filter((r) => r.status === "error")
      .map((r) => `${r.case_id}: ${r.failure_reason}`)
      .join(", "));
  }

  // ── Integration layer ────────────────────────────────────────────────────
  const integrationResults: CaseResult[] = [];
  const authToken = process.env.BENCHMARK_AUTH_TOKEN ?? "";
  const runIntegration = !!authToken && process.env.RUN_INTEGRATION === "true";

  if (!runIntegration) {
    console.log("\nSkipping integration layer (set RUN_INTEGRATION=true and BENCHMARK_AUTH_TOKEN to run).");
    console.log("Integration cases evaluate: live AI food recognition and USDA lookup.");
    for (const c of dataset.cases.filter((c) => c.pipeline_tier === "integration")) {
      integrationResults.push({
        case_id:       c.id,
        status:        "skipped",
        pipeline_tier: "integration",
        reference:     c.reference,
        notes:         ["RUN_INTEGRATION not set — integration layer disabled"],
      });
    }
  } else {
    console.log("\nRunning integration layer (live AI + USDA)...");
    for (const c of dataset.cases.filter((c) => c.pipeline_tier === "integration")) {
      console.log(`  ${c.id}: ${c.description}`);

      if (c.input.type === "image" && !c.input.image_path) {
        integrationResults.push({
          case_id:       c.id,
          status:        "skipped",
          pipeline_tier: "integration",
          reference:     c.reference,
          notes:         ["No test image available — add image to eval/images/ to run this case"],
        });
        continue;
      }

      const analysis = await callAnalyzeApi(c.input, authToken);
      if (!analysis) {
        integrationResults.push({
          case_id:       c.id,
          status:        "error",
          pipeline_tier: "integration",
          reference:     c.reference,
          failure_stage:  "ai_recognition",
          failure_reason: "API call failed or returned null",
          notes:         [],
        });
        continue;
      }

      const assertions = c.recognition_assertions ?? [];
      const { passed, failures } = evaluateRecognitionAssertions(analysis, assertions);

      integrationResults.push({
        case_id:       c.id,
        status:        passed ? "pass" : "fail",
        pipeline_tier: "integration",
        reference:     c.reference,
        failure_stage: passed ? undefined : "ai_recognition",
        failure_reason: passed ? undefined : failures.join("; "),
        notes:         passed ? ["Recognition assertions passed"] : failures,
      });
    }
  }

  // ── Merge and write report ────────────────────────────────────────────────
  const allResults = [
    ...unitReport.case_results,
    ...integrationResults,
  ];

  const finalReport: BenchmarkReport = {
    ...unitReport,
    total_cases: dataset.cases.length,
    evaluated:   allResults.filter((r) => r.status === "pass" || r.status === "fail").length,
    skipped:     allResults.filter((r) => r.status === "skipped").length,
    errors:      allResults.filter((r) => r.status === "error").length,
    case_results: allResults,
    limitations: [
      ...unitReport.limitations,
      runIntegration
        ? "Integration layer ran — results depend on live model outputs and are non-deterministic."
        : "Integration layer skipped — set RUN_INTEGRATION=true with valid BENCHMARK_AUTH_TOKEN.",
    ],
  };

  // Write to eval/results/
  const ts        = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const outPath   = join(__dirname, "results", `benchmark-${ts}.json`);
  mkdirSync(join(__dirname, "results"), { recursive: true });
  writeFileSync(outPath, JSON.stringify(finalReport, null, 2));
  console.log(`\nFull report written to: ${outPath}`);

  // Print summary
  console.log("\n=== Results Summary ===");
  console.log(`Total: ${finalReport.total_cases} | Evaluated: ${finalReport.evaluated} | Skipped: ${finalReport.skipped} | Errors: ${finalReport.errors}`);
  console.log(`\nUnit layer accuracy (n=${unitReport.evaluated}):`);
  console.log(`  Calorie MAE:    ${unitReport.overall.calorie_mae?.toFixed(1) ?? "n/a"} kcal`);
  console.log(`  Calorie %MAE:   ${unitReport.overall.calorie_pct_mae?.toFixed(2) ?? "n/a"}%`);
  console.log(`  Protein MAE:    ${unitReport.overall.protein_mae?.toFixed(1) ?? "n/a"} g`);
  console.log(`  Carbs MAE:      ${unitReport.overall.carbs_mae?.toFixed(1) ?? "n/a"} g`);
  console.log(`  Fat MAE:        ${unitReport.overall.fat_mae?.toFixed(1) ?? "n/a"} g`);
  console.log("\nBy category:");
  for (const cat of finalReport.by_category) {
    if (cat.evaluated_count > 0) {
      process.stdout.write(`  ${cat.category.padEnd(22)} n=${cat.evaluated_count}`);
      process.stdout.write(` | cal_mae=${cat.calorie_mae?.toFixed(1) ?? "n/a"} kcal`);
      process.stdout.write(` | cal_%mae=${cat.calorie_pct_mae?.toFixed(1) ?? "n/a"}%\n`);
    }
  }

  const failedCases = allResults.filter((r) => r.status === "fail");
  if (failedCases.length > 0) {
    console.log(`\nFailed cases (${failedCases.length}):`);
    for (const f of failedCases) {
      console.log(`  ${f.case_id}: ${f.notes.join(" | ")}`);
    }
  }
}

main().catch((err) => {
  console.error("Benchmark runner error:", err);
  process.exit(1);
});
