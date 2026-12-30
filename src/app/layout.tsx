import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { cookies } from "next/headers";
import { COOKIE_TEMA, lerTema } from "@/lib/tema";
import "./globals.css";

const figtree = Figtree({
  subsets: ["latin"],
  variable: "--font-figtree",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Gestão Agro",
  description: "Sistema de gestão para consultoria de crédito rural",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Lido no servidor para a tela não piscar branca antes de escurecer.
  const tema = lerTema((await cookies()).get(COOKIE_TEMA)?.value);

  return (
    <html lang="pt-BR" className={`${figtree.variable} h-full ${tema}`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
