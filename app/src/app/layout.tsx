import type { Metadata } from "next";
import { Golos_Text, PT_Sans } from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";

const golos = Golos_Text({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-golos",
  display: "swap",
});

const ptSans = PT_Sans({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "700"],
  variable: "--font-pt-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Платформа Правительства Москвы «Город идей»",
  description:
    "Платформа Правительства Москвы «Город идей» создана в 2014 году и является многофункциональной и современной платформой по взаимодействию органов исполнительной власти и жителей, сбору предложений по ключевым для столицы вопросам и подтверждению реализованных городом идей.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className={`${golos.variable} ${ptSans.variable}`}>
      <body className="min-h-screen bg-white text-[#282828] antialiased">
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
