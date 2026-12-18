import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PLAYTRACE — Your gameplay, decoded.",
  description:
    "AI-powered gaming performance intelligence. Understand your gameplay, identify mistakes, and improve with personalised coaching."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
