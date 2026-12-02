import { Manrope } from "next/font/google";
import type { Metadata } from "next";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppProvider } from "@/providers/AppProvider";
import { AccessibilityProvider } from "@/providers/AccessibilityProvider";
import { AccessibilityPanel } from "@/components/accessibility/AccessibilityPanel";

const manrope = Manrope({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  variable: "--font-manrope",
  display: "swap",
  weight: "variable",
});

function resolveMetadataBase(): URL {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:3000").trim();
  try {
    return new URL(raw);
  } catch {
    return new URL("http://127.0.0.1:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: "Якутск Решает — Голос горожанина",
  description: "Официальная платформа городских инициатив и голосований для 15 округов Якутска",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={manrope.variable}>
      <body>
        <TooltipProvider>
          <AppProvider>
            <AccessibilityProvider>
              <AccessibilityPanel />
              {children}
            </AccessibilityProvider>
          </AppProvider>
        </TooltipProvider>
      </body>
    </html>
  );
}
