import type { Metadata } from "next";
import "./globals.css";
import { PrepPulseProvider } from "@/components/PrepPulseProvider";
import { Navbar } from "@/components/Navbar";
import { AuthModal } from "@/components/AuthModal";

export const metadata: Metadata = {
  title: "PrepPulse — Adaptive Interview Engine",
  description:
    "Monochrome obsidian adaptive mock interview engine powered by LiveKit, Gemini, Deepgram, Cartesia, and Supabase memory.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col antialiased bg-black text-zinc-100 selection:bg-white selection:text-black">
        <PrepPulseProvider>
          <Navbar />
          <AuthModal />
          <main className="flex-1 w-full">{children}</main>
        </PrepPulseProvider>
      </body>
    </html>
  );
}
