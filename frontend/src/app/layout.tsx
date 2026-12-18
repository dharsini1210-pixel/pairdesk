import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans-main",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PairDesk — 1-on-1 Mentorship & Live Code Studio",
  description:
    "Focused 1-on-1 mentorship workspace with real-time shared code editing, live chat, and WebRTC audio/video.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body
        style={{
          fontFamily: "var(--font-sans-main), system-ui, sans-serif",
          backgroundColor: "#F9FAF8",
          color: "#111827",
        }}
        className="min-h-screen antialiased overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}