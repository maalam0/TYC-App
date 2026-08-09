import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TYC App — Calendarização e Gestão de Projetos",
  description: "Calendarização automática e ficha de projeto para correção de cor.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
