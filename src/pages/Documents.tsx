import React, { useEffect, useMemo, useState } from "react";
import {
  ScrollText,
  Map as MapIcon,
  BookOpen,
  Feather,
  Image as ImageIcon,
  FileText,
  Search,
  ExternalLink,
  Loader2,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Library,
} from "lucide-react";
import { cn } from "../lib/utils";

interface HistoricalDocument {
  id: string;
  title: string;
  description: string | null;
  creator: string | null;
  year: number | null;
  kind: "manuscrito" | "libro" | "mapa" | "grabado" | "articulo" | "audio" | "video" | "imagen";
  towns: string[];
  provider: string;
  rights: string;
  rightsUrl: string | null;
  sourceUrl: string;
  europeanaUrl: string | null;
  thumbnail: string | null;
}

const KIND_META: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  manuscrito: { label: "Manuscritos", icon: Feather, color: "bg-amber-100 text-amber-900" },
  libro: { label: "Libros e impresos", icon: BookOpen, color: "bg-stone-200 text-stone-800" },
  mapa: { label: "Mapas y planos", icon: MapIcon, color: "bg-emerald-100 text-emerald-900" },
  grabado: { label: "Grabados y estampas", icon: ImageIcon, color: "bg-purple-100 text-purple-900" },
  articulo: { label: "Artículos", icon: FileText, color: "bg-blue-100 text-blue-900" },
};

const PROVIDER_ES: Record<string, string> = {
  "Navarra Digital Library": "Biblioteca Navarra Digital (BiNaDi)",
  "National Library of Spain": "Biblioteca Nacional de España",
  "Capuchin Central Library of Spain": "Biblioteca Central de Capuchinos",
  "Sancho el Sabio Foundation": "Fundación Sancho el Sabio",
  "Digital Library Real Academia de la Historia": "Real Academia de la Historia",
  "Foundation Virtual Library Miguel de Cervantes": "Biblioteca Virtual Miguel de Cervantes",
  "Repositorio Institucional del Banco de España": "Banco de España",
  "Ignacio Larramendi Foundation": "Fundación Ignacio Larramendi",
  "Museum of Navarra": "Museo de Navarra",
  "Library of the Basque Parliament": "Biblioteca del Parlamento Vasco",
  "National Library of France": "Biblioteca Nacional de Francia",
  "Universidad Pública de Navarra": "Universidad Pública de Navarra",
  "Complutense University of Madrid": "Universidad Complutense de Madrid",
  "Bavarian State Library": "Biblioteca Estatal de Baviera",
};

const PERIODS = [
  { id: "all", label: "Todas las épocas", test: () => true },
  { id: "medieval", label: "Edad Media (–1500)", test: (y: number | null) => y !== null && y < 1500 },
  { id: "moderna", label: "Siglos XVI–XVIII", test: (y: number | null) => y !== null && y >= 1500 && y < 1800 },
  { id: "xix", label: "Siglo XIX", test: (y: number | null) => y !== null && y >= 1800 && y < 1900 },
  { id: "xx", label: "Siglo XX y después", test: (y: number | null) => y !== null && y >= 1900 },
  { id: "sinfecha", label: "Sin fecha", test: (y: number | null) => y === null },
];

const PAGE_SIZE = 24;

function centuryLabel(year: number | null) {
  if (!year) return "s. f.";
  return String(year);
}

export function Documents() {
  const [docs, setDocs] = useState<HistoricalDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("all");
  const [town, setTown] = useState("all");
  const [period, setPeriod] = useState("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetch("/data/documents.json")
      .then((r) => r.json())
      .then((d: HistoricalDocument[]) => setDocs(d))
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
  }, []);

  const townCounts = useMemo(() => {
    const m = new Map<string, number>();
    docs.forEach((d) => d.towns.forEach((t) => m.set(t, (m.get(t) || 0) + 1)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [docs]);

  const kindCounts = useMemo(() => {
    const m: Record<string, number> = {};
    docs.forEach((d) => (m[d.kind] = (m[d.kind] || 0) + 1));
    return m;
  }, [docs]);

  const filtered = useMemo(() => {
    const q = search
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
    const periodTest = PERIODS.find((p) => p.id === period)?.test ?? (() => true);
    return docs.filter((d) => {
      if (kind !== "all" && d.kind !== kind) return false;
      if (town !== "all" && !d.towns.includes(town)) return false;
      if (!periodTest(d.year)) return false;
      if (q) {
        const hay = `${d.title} ${d.description || ""} ${d.creator || ""} ${d.towns.join(" ")}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [docs, search, kind, town, period]);

  useEffect(() => setPage(1), [search, kind, town, period]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const oldest = docs.reduce<number | null>((min, d) => (d.year && (!min || d.year < min) ? d.year : min), null);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Cabecera */}
      <header className="mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold uppercase tracking-wider mb-4">
          <ScrollText className="w-3.5 h-3.5" /> Fondo documental
        </div>
        <h1 className="font-serif text-4xl md:text-5xl text-[#2d2d2a] mb-3">
          Documentos <span className="italic text-[#5A5A40]">Históricos</span>
        </h1>
        <p className="text-gray-600 max-w-3xl leading-relaxed">
          {loading ? "Cargando…" : `${docs.length.toLocaleString("es-ES")} documentos`} sobre Estella-Lizarra y Tierra Estella
          {oldest ? ` desde el año ${oldest}` : ""}: fueros y privilegios medievales, pleitos, ejecutorias, mapas,
          grabados y libros digitalizados por bibliotecas y archivos de España y Europa. Cada ficha enlaza al
          documento original en la institución que lo conserva.
        </p>
      </header>

      {/* Filtros */}
      <div className="bg-white rounded-2xl border border-[#e8e8e6] p-5 mb-6 space-y-4 shadow-sm">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título, autor, pueblo… (ej. fuero, pleito, Irache, canal)"
            className="w-full pl-11 pr-4 py-3 rounded-xl bg-[#f5f5f0] border border-transparent focus:border-[#5A5A40] focus:bg-white outline-none text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <FilterPill active={kind === "all"} onClick={() => setKind("all")}>
            Todo ({docs.length})
          </FilterPill>
          {Object.entries(KIND_META).map(([k, meta]) =>
            kindCounts[k] ? (
              <FilterPill key={k} active={kind === k} onClick={() => setKind(k)}>
                <meta.icon className="w-3.5 h-3.5" /> {meta.label} ({kindCounts[k]})
              </FilterPill>
            ) : null
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <FilterPill key={p.id} active={period === p.id} onClick={() => setPeriod(p.id)} subtle>
              {p.label}
            </FilterPill>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <MapPin className="w-4 h-4 text-gray-400" />
          <select
            value={town}
            onChange={(e) => setTown(e.target.value)}
            className="text-sm rounded-lg border border-[#e8e8e6] px-3 py-2 bg-white"
            aria-label="Filtrar por localidad"
          >
            <option value="all">Todas las localidades</option>
            {townCounts.map(([t, n]) => (
              <option key={t} value={t}>
                {t} ({n})
              </option>
            ))}
          </select>
          <span className="text-xs text-gray-500 ml-auto">
            {filtered.length.toLocaleString("es-ES")} resultados
          </span>
          {(kind !== "all" || town !== "all" || period !== "all" || search.trim() !== "") && (
            <button
              type="button"
              onClick={() => { setKind("all"); setTown("all"); setPeriod("all"); setSearch(""); }}
              className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Listado */}
      {loading ? (
        <div className="flex justify-center py-24">
          <Loader2 className="w-8 h-8 animate-spin text-[#5A5A40]" />
        </div>
      ) : pageItems.length === 0 ? (
        <p className="text-center text-gray-500 py-24">No hay documentos que coincidan con la búsqueda.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pageItems.map((d) => (
            <DocumentCard key={d.id} doc={d} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-10">
          <button
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
            className="p-2 rounded-full border border-[#e8e8e6] disabled:opacity-30 hover:bg-white"
            aria-label="Página anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm text-gray-600">
            Página {page} de {totalPages}
          </span>
          <button
            disabled={page === totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="p-2 rounded-full border border-[#e8e8e6] disabled:opacity-30 hover:bg-white"
            aria-label="Página siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <footer className="mt-14 text-xs text-gray-500 flex items-start gap-2 max-w-3xl">
        <Library className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          Metadatos obtenidos a través de <a className="underline" href="https://www.europeana.eu" target="_blank" rel="noreferrer">Europeana</a>,
          que agrega los catálogos de BiNaDi, la Biblioteca Nacional, la Real Academia de la Historia y otras
          instituciones. Los derechos de cada documento pertenecen a la institución indicada; consulta su licencia
          antes de reutilizarlo.
        </p>
      </footer>
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  children,
  subtle,
}: {
  key?: React.Key;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  subtle?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
        active
          ? "bg-[#2d2d2a] text-white border-[#2d2d2a]"
          : subtle
          ? "bg-white text-gray-600 border-[#e8e8e6] hover:border-gray-400"
          : "bg-[#f5f5f0] text-gray-700 border-transparent hover:border-gray-300"
      )}
    >
      {children}
    </button>
  );
}

function DocumentCard({ doc }: { key?: React.Key; doc: HistoricalDocument }) {
  const meta = KIND_META[doc.kind] ?? KIND_META.libro;
  const [imgOk, setImgOk] = useState(Boolean(doc.thumbnail));
  return (
    <a
      href={doc.sourceUrl}
      target="_blank"
      rel="noreferrer"
      className="group flex gap-4 bg-white rounded-2xl border border-[#e8e8e6] p-4 hover:shadow-md hover:border-[#5A5A40]/40 transition-all"
    >
      <div className="w-20 h-28 shrink-0 rounded-lg overflow-hidden bg-[#f5f5f0] flex items-center justify-center">
        {imgOk && doc.thumbnail ? (
          <img
            src={doc.thumbnail}
            alt=""
            loading="lazy"
            onError={() => setImgOk(false)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
          />
        ) : (
          <meta.icon className="w-7 h-7 text-gray-400" />
        )}
      </div>
      <div className="min-w-0 flex-1 flex flex-col">
        <div className="flex items-center gap-2 mb-1.5">
          <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold", meta.color)}>
            <meta.icon className="w-3 h-3" /> {meta.label.split(" ")[0]}
          </span>
          <span className="text-xs font-mono text-gray-500">{centuryLabel(doc.year)}</span>
        </div>
        <h3 className="font-serif text-[15px] leading-snug text-[#2d2d2a] line-clamp-3 group-hover:text-[#5A5A40]">
          {doc.title}
        </h3>
        {doc.creator && <p className="text-xs text-gray-500 mt-1 line-clamp-1">{doc.creator}</p>}
        <div className="mt-auto pt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-gray-500">
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            {doc.towns.slice(0, 2).join(", ")}
          </span>
          <span>·</span>
          <span className="line-clamp-1">{PROVIDER_ES[doc.provider] ?? doc.provider}</span>
          <ExternalLink className="w-3 h-3 ml-auto opacity-0 group-hover:opacity-100" />
        </div>
      </div>
    </a>
  );
}
