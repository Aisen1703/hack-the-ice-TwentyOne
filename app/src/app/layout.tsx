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

export const metadata: Metadata = {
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
