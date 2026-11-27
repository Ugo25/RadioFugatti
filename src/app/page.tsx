"use client";

import dynamic from "next/dynamic";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Encabezado } from "@/components/fugatti/Encabezado";
import { ReproductorRadio } from "@/components/fugatti/ReproductorRadio";
import {
  FestivalProvider,
  logoDeRadio,
  useFestival,
} from "@/components/fugatti/FestivalProvider";
import { useLetra, useOyentes, useRadio } from "@/lib/radio";
import type { Red } from "@/lib/redes-compartir";

const HojaLetra = dynamic(() =>
  import("@/components/fugatti/HojaLetra").then((m) => m.HojaLetra),
);
const HojaTarjeta = dynamic(() =>
  import("@/components/fugatti/HojaTarjeta").then((m) => m.HojaTarjeta),
);
const HojaCartel = dynamic(() =>
  import("@/components/fugatti/HojaCartel").then((m) => m.HojaCartel),
);
const HojaSobre = dynamic(() =>
  import("@/components/fugatti/HojaSobre").then((m) => m.HojaSobre),
);
const HojaBoletos = dynamic(() =>
  import("@/components/fugatti/HojaBoletos").then((m) => m.HojaBoletos),
);
const HojaCompartir = dynamic(() =>
  import("@/components/fugatti/HojaCompartir").then((m) => m.HojaCompartir),
);
const HojaHistoria = dynamic(() =>
  import("@/components/fugatti/HojaHistoria").then((m) => m.HojaHistoria),
);

type HojaAbierta =
  | "letra"
  | "tarjeta"
  | "cartel"
  | "sobre"
  | "boletos"
  | "compartir"
  | "historia"
  | null;

function FondoDinamico({ portada }: { portada?: string }) {
  const { festival } = useFestival();
  const logoRadio = logoDeRadio(festival);
  const [capas, setCapas] = useState<string[]>([logoRadio]);

  useEffect(() => {
    const nueva = portada ?? logoRadio;
    let cancelado = false;
    const img = new Image();
    img.onload = () => {
      if (cancelado) return;
      setCapas((c) =>
        c[c.length - 1] === nueva ? c : [...c, nueva].slice(-3),
      );
    };
    img.onerror = () => {};
    img.src = nueva;
    return () => {
      cancelado = true;
    };
  }, [portada, logoRadio]);

  const ultima = capas.length - 1;
  return (
    <div className="fugatti-fondo" aria-hidden="true">
      {capas.map((url, i) => (
        <div
          key={`${url}-${i}`}
          className={`fugatti-fondo-capa${i === ultima && i > 0 ? " fugatti-fondo-entra" : ""}`}
          style={{ backgroundImage: `url(${url})` }}
          onAnimationEnd={() => {
            if (i === ultima) setCapas((c) => c.slice(-1));
          }}
        />
      ))}
    </div>
  );
}

function Radio() {
  const [hoja, setHoja] = useState<HojaAbierta>(null);
  const [redes, setRedes] = useState<Red[]>([]);
  const { festival } = useFestival();

  const preview = useSearchParams().get("preview") === "1";

  useEffect(() => {
    let vivo = true;
    const leer = () => {
      fetch("/api/radio/redes", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { redes?: Red[] } | null) => {
          if (vivo && Array.isArray(d?.redes)) setRedes(d.redes);
        })
        .catch(() => undefined);
    };
    leer();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") leer();
    }, 60_000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, []);

  const {
    cancion,
    sonando,
    transcurridoSeg,
    aviso,
    silencio,
    alternar,
    listo,
    iniciando,
  } = useRadio(preview);
  const espectadores = useOyentes(preview);
  const { lineas, cargando, instrumental } = useLetra(cancion);

  const cerrar = (hojaActual: HojaAbierta) => () =>
    setHoja((h) => (h === hojaActual ? null : h));

  return (
    <main
      className="fugatti"
      style={
        {
          ...(festival.colorAcento ? { "--crema": festival.colorAcento } : {}),
        } as React.CSSProperties
      }
    >
      <FondoDinamico portada={cancion?.portada} />

      <Encabezado alCompartir={() => setHoja("compartir")} redes={redes} />

      <ReproductorRadio
        cancion={cancion}
        sonando={sonando}
        transcurridoSeg={transcurridoSeg}
        espectadores={espectadores}
        aviso={aviso}
        silencio={silencio}
        listo={listo}
        iniciando={iniciando}
        preview={preview}
        alAlternar={alternar}
        alLetra={() => setHoja("letra")}
        alCartel={() => setHoja("cartel")}
        alSobre={() => setHoja("sobre")}
      />

      <footer className="fugatti-pie">
        {festival.nombre}
        <span className="diamante" aria-hidden="true">
          ✦
        </span>
        {festival.subtitulo}
        <span className="diamante" aria-hidden="true">
          ✦
        </span>
        {festival.fechas} · {festival.lugar}, {festival.ciudad}
      </footer>

      <HojaLetra
        abierto={hoja === "letra"}
        alCerrar={cerrar("letra")}
        cancion={cancion}
        lineas={lineas}
        cargando={cargando}
        instrumental={instrumental}
        alTarjeta={() => setHoja("tarjeta")}
      />
      {lineas && lineas.some((l) => l.trim()) ? (
        <HojaTarjeta
          abierto={hoja === "tarjeta"}
          alCerrar={cerrar("tarjeta")}
          cancion={cancion}
          lineas={lineas}
        />
      ) : null}
      <HojaCartel
        abierto={hoja === "cartel"}
        alCerrar={cerrar("cartel")}
        redes={redes}
      />
      <HojaSobre
        abierto={hoja === "sobre"}
        alCerrar={cerrar("sobre")}
        alBoletos={() => setHoja("boletos")}
        redes={redes}
      />
      <HojaBoletos
        abierto={hoja === "boletos"}
        alCerrar={cerrar("boletos")}
        redes={redes}
      />
      <HojaCompartir
        abierto={hoja === "compartir"}
        alCerrar={cerrar("compartir")}
        alHistoria={() => setHoja("historia")}
        cancion={cancion}
      />
      <HojaHistoria
        abierto={hoja === "historia"}
        alCerrar={cerrar("historia")}
        cancion={cancion}
      />
    </main>
  );
}

export default function Page() {
  return (
    <FestivalProvider>
      <Suspense fallback={null}>
        <Radio />
      </Suspense>
    </FestivalProvider>
  );
}
