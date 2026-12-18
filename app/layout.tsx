import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import ClientLayout from "@/components/Layout";
import { AuthProvider } from "@/contexts/AuthContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "Learning Journey",
  description: "Track your deep learning and academic progress",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" data-theme="dark">
      <body className="min-h-full flex flex-col">
        <AuthProvider>
          <ClientLayout>{children}</ClientLayout>
        </AuthProvider>
        <Analytics />
      </body>
    </html>
  );
}
