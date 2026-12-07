import { Suspense } from "react";
import { LogisticsBoard } from "@/components/LogisticsBoard";

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Cargando tablero de pedidos y rutas...
        </div>
      }
    >
      <LogisticsBoard />
    </Suspense>
  );
}
