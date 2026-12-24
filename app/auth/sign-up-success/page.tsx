import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MailCheck } from "lucide-react";

export const metadata = { title: "Check your email" };

export default function SignUpSuccessPage() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
              <MailCheck className="h-7 w-7 text-primary" />
            </div>
            <CardTitle className="text-2xl">Check your email</CardTitle>
            <CardDescription>One step left to get started</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground text-center">
              We&apos;ve sent a confirmation link to your email address. Click the
              link to verify your account and you&apos;ll be taken straight to your
              profile setup.
            </p>
            <p className="text-xs text-muted-foreground text-center">
              Didn&apos;t receive it? Check your spam folder or{" "}
              <Link
                href="/auth/sign-up"
                className="underline underline-offset-4 hover:text-foreground"
              >
                try again
              </Link>
              .
            </p>
            <Link href="/auth/login">
              <Button variant="outline" className="w-full mt-2">
                Back to sign in
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
