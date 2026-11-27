import { cookies } from "next/headers";
import { PaginaGestor } from "@/components/gestor/PaginaGestor";

export const dynamic = "force-dynamic";

export default async function Pagina() {
  let pantallaPinInicial = false;
  try {
    const llave = (await cookies()).get("fugatti-gestor")?.value;
    if (llave) {
      const { quienEntra } = await import("@/lib/gestor-auth");
      const { pinInicialSinCambiar } = await import("@/lib/llave-servidor");
      const quien = quienEntra(
        new Request("http://localhost/gestor", {
          headers: { cookie: `fugatti-gestor=${llave}` },
        }),
      );
      pantallaPinInicial = quien?.tipo === "pin" && pinInicialSinCambiar();
    }
  } catch {}
  const { leerFestival, logoActual } = await import("@/lib/festival-datos");
  const logo = logoActual(leerFestival());
  return (
    <PaginaGestor pantallaPinInicial={pantallaPinInicial} logoPanel={logo} />
  );
}
