import type { Metadata } from "next";
import { Suspense } from "react";
import { CopilotProvider } from "@/components/CopilotProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Despacho & Rutas · PoC CopilotKit",
  description:
    "Prueba de concepto con CopilotKit: copiloto contextual sobre un tablero interactivo de pedidos y rutas.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900 font-sans">
        <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
          <CopilotProvider>{children}</CopilotProvider>
        </Suspense>
      </body>
    </html>
  );
}
