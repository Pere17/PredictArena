import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Sora } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const sora = Sora({ variable: "--font-sora", subsets: ["latin"], weight: ["600", "700", "800"], display: "swap" });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], weight: ["500", "600", "700"], display: "swap" });

export const metadata: Metadata = {
  title: "PredictArena · Where Sports Meet Intelligence",
  description: "Data-driven predictions and analytics for football, basketball, tennis and golf. Probabilities, confidence levels and clear reasoning for top leagues and tours.",
  keywords: ["sports predictions", "football predictions", "NBA predictions", "tennis predictions", "golf predictions", "sports analytics"],
  openGraph: {
    title: "PredictArena · Where Sports Meet Intelligence",
    description: "Multi-sport predictions with probabilities, confidence and reasoning.",
    type: "website",
    siteName: "PredictArena",
  },
  twitter: { card: "summary_large_image", title: "PredictArena", description: "Where Sports Meet Intelligence." },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#0a0f1c" }, { media: "(prefers-color-scheme: light)", color: "#f4f6fb" }],
};

// Applies the saved theme before paint to avoid a flash.
const themeScript = `try{var t=localStorage.getItem('pa-theme');if(t==='light')document.documentElement.dataset.theme='light'}catch(e){}`;

const orgLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "PredictArena",
  slogan: "Where Sports Meet Intelligence",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${inter.variable} ${sora.variable} ${mono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd) }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
