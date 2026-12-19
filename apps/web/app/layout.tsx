import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CrackLyra — Your Career. Your Next Opportunity.",
  description:
    "Build a stronger resume, practice interviews with AI, and connect with real interviewers to accelerate your career.",
  openGraph: {
    title: "CrackLyra — Your Career. Your Next Opportunity.",
    description:
      "AI-powered resume intelligence, honest ATS checks, structured interview practice, and live human mock interviews.",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-canvas text-ink selection:bg-accent-soft selection:text-accent">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
