import type { Metadata, Viewport } from "next";
import "./fonts.css";
import "./globals.css";
import { defaultLocale } from "../i18n-config";
import { getSiteUrl } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: {
    default: "DeepBrain Tech | AI Cognitive Training Platform",
    template: "%s | DeepBrain Tech",
  },
  description:
    "DeepBrain Tech provides AI-powered brain games and cognitive training for focus, memory, strategy, and lifelong learning.",
  applicationName: "DeepBrain Tech",
  alternates: {
    canonical: "/en",
    languages: {
      en: "/en",
      zh: "/zh",
      "x-default": "/en",
    },
  },
  openGraph: {
    type: "website",
    siteName: "DeepBrain Tech",
    title: "DeepBrain Tech | AI Cognitive Training Platform",
    description:
      "Train memory, focus, logic, and strategy with AI-powered brain games and structured cognitive practice.",
    url: "/en",
    locale: "en_US",
    alternateLocale: ["zh_CN"],
  },
  twitter: {
    card: "summary_large_image",
    title: "DeepBrain Tech | AI Cognitive Training Platform",
    description:
      "AI-powered brain training games for focus, memory, logic, and strategy.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // 根 layout：只是渲染 children，因为实际路由在 [locale] 下
  // 如果访问根路径，middleware 会重定向到 /zh 或 /en
  return (
    <html lang={defaultLocale}>
      <body
          className="antialiased"
          suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
