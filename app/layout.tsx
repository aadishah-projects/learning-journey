import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import ClientLayout from "@/components/Layout";
import { AuthProvider } from "@/contexts/AuthContext";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://learning-journey-website-mu.vercel.app"),
  title: "Learning Journey",
  description: "Your personal workspace for semesters, study materials, notes and flashcards.",
  applicationName: "Learning Journey",
  appleWebApp: {
    capable: true,
    title: "Learning Journey",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/brand/icons/favicon.svg", type: "image/svg+xml" },
      { url: "/brand/icons/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/brand/icons/icon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/brand/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Learning Journey",
    description: "Your personal workspace for semesters, study materials, notes and flashcards.",
    type: "website",
    images: [{ url: "/brand/social/og-image.png", width: 1200, height: 630, alt: "Learning Journey" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Learning Journey",
    description: "Your personal workspace for semesters, study materials, notes and flashcards.",
    images: ["/brand/social/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" data-theme="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-full flex flex-col">
        <AuthProvider>
          <ClientLayout>{children}</ClientLayout>
        </AuthProvider>
        <Analytics />
      </body>
    </html>
  );
}
