import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Harshita Tiwari — AI Persona",
  description:
    "Chat with Harshita's AI Persona — powered by RAG over her resume and public GitHub projects. Ask anything about her skills, experience, or schedule a call.",
  keywords: ["Full-Stack Developer", "Harshita Tiwari", "AI Persona", "RAG", "Voice Agent"],
  authors: [{ name: "Harshita Tiwari" }],
  openGraph: {
    title: "Harshita Tiwari — AI Persona",
    description:
      "An AI persona representing Harshita Tiwari. Ask about her experience, projects, or schedule a meeting.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} antialiased`}>{children}</body>
    </html>
  );
}
