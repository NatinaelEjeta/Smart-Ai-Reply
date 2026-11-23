import type { Metadata } from "next";
import { Geist_Mono, Noto_Sans_Ethiopic, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

// Primary typeface + Ethiopic fallback for Amharic guide text (change request).
const jakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const notoEthiopic = Noto_Sans_Ethiopic({
  variable: "--font-ethiopic",
  subsets: ["ethiopic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ReplyMate AI — One Inbox. Smarter Replies. Better Conversations.",
  description:
    "Connect eligible social accounts via official APIs, manage every message in one inbox, get AI reply suggestions — and send only after explicit human approval.",
  keywords: ["ReplyMate", "AI replies", "inbox", "customer messaging", "human approval"],
  authors: [{ name: "ReplyMate AI" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${jakartaSans.variable} ${notoEthiopic.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
