import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "lucide-react";

async function ErrorContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const message = params?.error
    ? decodeURIComponent(params.error)
    : "An unspecified error occurred.";

  return <p className="text-sm text-muted-foreground">{message}</p>;
}

export const metadata = { title: "Authentication error" };

export default function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
              <AlertCircle className="h-7 w-7 text-destructive" />
            </div>
            <CardTitle className="text-2xl">Something went wrong</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
              <ErrorContent searchParams={searchParams} />
            </Suspense>
            <div className="flex flex-col gap-2">
              <Link href="/auth/login">
                <Button className="w-full">Back to sign in</Button>
              </Link>
              <Link href="/">
                <Button variant="outline" className="w-full">Go to homepage</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
