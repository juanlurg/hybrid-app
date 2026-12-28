import type { Metadata, Viewport } from "next";
import { Gabarito } from "next/font/google";
import "./globals.css";

import { THEME_COLOR, THEME_SCRIPT } from "@/lib/theme";

const gabarito = Gabarito({
  variable: "--font-gabarito",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bloques — entrenamiento híbrido",
  description:
    "Fuerza y carrera en el mismo plan. La app calcula el peso; tú solo levantas.",
  applicationName: "Bloques",
  appleWebApp: {
    capable: true,
    title: "Bloques",
    // iOS tints the status bar from `themeColor`, the band's own ink.
    statusBarStyle: "default",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The theme script stamps `data-theme` before hydration, which is
    // exactly the attribute mismatch React would otherwise shout about.
    <html
      lang="es"
      className={`${gabarito.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="k-paper flex min-h-full flex-col bg-field text-on antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
