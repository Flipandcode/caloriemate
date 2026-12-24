import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";

const defaultUrl = process.env.NEXT_PUBLIC_APP_URL
  ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(defaultUrl),
  title: {
    default: "CalorieMate — Eat Smart. Track Better.",
    template: "%s | CalorieMate",
  },
  description:
    "AI-powered nutrition and calorie tracking. Identify food from photos, track macros, and reach your fitness goals with personalized insights.",
  keywords: [
    "calorie tracker",
    "nutrition app",
    "AI food recognition",
    "macro tracking",
    "fitness goals",
    "Indian food calories",
    "diet tracker",
  ],
  authors: [{ name: "CalorieMate" }],
  openGraph: {
    type: "website",
    siteName: "CalorieMate",
    title: "CalorieMate — Eat Smart. Track Better.",
    description:
      "AI-powered nutrition and calorie tracking. Identify food from photos, track macros, and reach your fitness goals.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#166534" },
    { media: "(prefers-color-scheme: dark)", color: "#16a34a" },
  ],
};

const geistSans = Geist({
  variable: "--font-geist-sans",
  display: "swap",
  subsets: ["latin"],
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} font-sans antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
