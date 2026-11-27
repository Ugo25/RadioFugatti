import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { EyeOff } from "lucide-react";
import { quienEntra } from "@/lib/gestor-auth";
import { Bitacora } from "@/components/gestor/Bitacora";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Bitácora · Panel de la radio",
  robots: { index: false, follow: false },
};

export default async function PaginaBitacora() {
  const galletas = await cookies();
  const token = galletas.get("fugatti-gestor")?.value ?? "";
  const req = new Request("http://local/gestor/bitacora", {
    headers: token ? { cookie: `fugatti-gestor=${token}` } : {},
  });
  const quien = quienEntra(req);

  if (!quien) redirect("/acceso");

  if (quien.rol !== "dueno") {
    return (
      <main className="panel">
        <div className="panel-pagina-sola">
          <header className="panel-pagina-cabecera">
            <div>
              <h1 className="panel-cabecera-titulo">Bitácora del panel</h1>
              <p className="panel-cabecera-descripcion">
                El registro completo de cambios, solo para el dueño.
              </p>
            </div>
          </header>
          <section className="panel-tarjeta" aria-label="Sin acceso">
            <h2 className="panel-tarjeta-titulo">
              <EyeOff aria-hidden="true" />
              Esta sección es del dueño
            </h2>
            <p className="panel-config-nota">
              Tu cuenta ({quien.nombre}) no puede ver la bitácora. El registro
              de cambios solo lo consulta el dueño de la radio.
            </p>
            <div className="panel-config-pin-acciones">
              <Link className="panel-boton" href="/gestor">
                Volver al panel
              </Link>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="panel">
      <div className="panel-pagina-sola">
        <Bitacora />
      </div>
    </main>
  );
}
