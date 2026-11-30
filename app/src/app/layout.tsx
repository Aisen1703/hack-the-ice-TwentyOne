import { Manrope } from "next/font/google";
import type { Metadata } from "next";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import {AccessibilityProvider} from "@/providers/AccessibilityProvider";
import {AccessibilityPanel} from "@/components/accessibility/AccessibilityPanel";
const manrope = Manrope({ subsets: ["latin", "cyrillic", "cyrillic-ext"], variable: "--font-manrope", display: "swap", weight: "variable" });
export const metadata: Metadata = {title:"Якутск Решает",description:"Платформа городских инициатив"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="ru" className={manrope.variable}><body><TooltipProvider><AccessibilityProvider><AccessibilityPanel/>{children}</AccessibilityProvider></TooltipProvider></body></html>}
