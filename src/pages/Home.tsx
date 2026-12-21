import React, { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { Photo } from "../types";
import { User } from "firebase/auth";
import {
  Search as SearchIcon,
  X,
  AlertCircle,
  Sparkles,
  Loader2,
  Heart,
  Tag,
  ChevronDown,
  ChevronUp,
  Users,
  Camera,
  MapPin,
  SlidersHorizontal,
  ScrollText,
  ArrowLeftRight,
  History,
  ArrowRight,
} from "lucide-react";
import { cn } from "../lib/utils";
import { PhotoDetailModal } from "../components/PhotoDetailModal";
import { FeaturedContent } from "../components/FeaturedContent";
import { Link } from "react-router-dom";
import { doc, getDoc, updateDoc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { getArchivePhotos, getArchivePhotoById } from "../lib/dataService";
import { ARCHIVO_IA_URL } from "../services/cronistaService";
import {
  buildSearchIndex,
  scorePhotoForQuery,
  scorePhotoForAiTerms,
} from "../lib/searchEngine";

export function formatTag(tag: string): string {
  if (!tag) return "";
  const lower = tag.toLowerCase().trim();
  if (lower.startsWith("anos_") || lower.startsWith("ano_")) {
    const num = lower.replace(/^(anos_|ano_)/, "");
    return `Años ${num}`;
  }
  if (lower === "blanco_y_negro" || lower === "byn" || lower === "b_y_n") return "Blanco y negro";
  if (lower === "color_antiguo") return "Color antiguo";
  if (lower === "estella_lizarra" || lower === "estella-lizarra") return "Estella-Lizarra";
  const clean = tag.replace(/[_-]+/g, " ");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/** Canonical key so "estella_lizarra" and "estella-lizarra" merge into one tag. */
function normalizeTagKey(tag: string): string {
  return normalizeText(tag)
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function isKnownValue(v?: string | null): v is string {
  if (!v) return false;
  const clean = v.trim().toLowerCase();
  return clean.length > 0 && !["desconocido", "desconocida", "sin autor", "anonimo", "anónimo", "unknown"].includes(clean);
}

function shortSourceLabel(photo: Photo): string {
  if (photo.archiveReference || photo.collection?.includes("Archivo General de Navarra")) {
    return "AGN";
  }
  if (photo.collection?.includes("La Pamplona desaparecida")) {
    return "Memoria Navarra";
  }
  if (photo.facebookPostUrl || photo.id.startsWith("fb_") || photo.collection?.includes("Facebook")) {
    return "Memoria vecinal";
  }
  return "";
}

type CollectionFilter = "all" | "agn" | "estella-fb" | "navarra-fb";

const TIERRA_ESTELLA_TOKENS = [
  "estella", "viana", "ayegui", "irache", "monjardin", "arellano",
  "abarzuza", "lodosa", "san adrian", "san-adrian", "los arcos", "los-arcos",
  "lerin", "mendavia", "sartaguda", "andosilla", "carcar", "sesma",
  "dicastillo", "allo", "villatuerta", "cirauqui", "zirauki", "maneru",
  "oteiza", "salinas de oro", "murieta", "ancin", "amescoa", "yerri",
  "allin", "berrueza", "lana", "urbasa",
];

function isTierraEstella(photo: Photo): boolean {
  if (photo.merindad === "Estella") return true;
  const hay = normalizeText(photo.townSlug || photo.town || "");
  return TIERRA_ESTELLA_TOKENS.some((t) => hay.includes(t));
}

function PhotoCard({
  photo,
  idx,
  isFavorite,
  onOpen,
  onToggleFavorite,
  onSelectTag,
}: {
  key?: React.Key;
  photo: Photo;
  idx: number;
  isFavorite: boolean;
  onOpen: () => void;
  onToggleFavorite: (e: React.MouseEvent, id: string) => void;
  onSelectTag: (tagKey: string) => void;
}) {
  const sourceLabel = shortSourceLabel(photo);
  const placeLabel = photo.town || (photo.location && photo.location !== "Estella-Lizarra" ? photo.location : "");
  const metaParts = [
    placeLabel,
    isKnownValue(photo.photographer) ? photo.photographer : "",
    sourceLabel,
  ].filter(Boolean);

  // Deduplicate display tags per card
  const uniqueTags = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const t of photo.tags || []) {
      const k = normalizeTagKey(t);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(t);
      }
      if (out.length >= 2) break;
    }
    return out;
  }, [photo.tags]);

  return (
    <article
      onClick={onOpen}
      className="flex flex-col group bg-white rounded-2xl border border-[#e6e4dc] overflow-hidden hover:shadow-lg hover:border-[#cfccc0] transition-all cursor-pointer"
    >
      <div className="w-full bg-[#eae8df] relative overflow-hidden aspect-[4/3]">
        <img
          src={photo.thumbnailUrl || photo.imageUrl}
          alt={photo.title || photo.description || "Fotografía histórica de Navarra"}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading={idx < 8 ? "eager" : "lazy"}
          decoding="async"
          // @ts-ignore fetchPriority is standard in modern browsers
          fetchPriority={idx < 4 ? "high" : "auto"}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

        {photo.year && (
          <span className="absolute top-2.5 right-2.5 bg-black/65 backdrop-blur-xs text-white px-2 py-0.5 rounded-md text-[11px] font-semibold tracking-wide">
            {photo.year}
          </span>
        )}

        <button
          type="button"
          onClick={(e) => onToggleFavorite(e, photo.id)}
          className={cn(
            "absolute bottom-2.5 right-2.5 p-2 rounded-full backdrop-blur-xs transition-all cursor-pointer",
            isFavorite
              ? "bg-red-500 text-white shadow-md"
              : "bg-black/35 text-white/85 opacity-0 group-hover:opacity-100 hover:bg-red-500 hover:text-white"
          )}
          aria-label={isFavorite ? "Quitar de favoritos" : "Guardar en favoritos"}
          title={isFavorite ? "Quitar de favoritos" : "Guardar en favoritos"}
        >
          <Heart className={cn("w-3.5 h-3.5", isFavorite && "fill-current")} />
        </button>
      </div>

      <div className="p-3.5 flex flex-col flex-1 justify-between gap-2">
        <div>
          <h3 className="text-[13.5px] font-medium text-[#22221a] line-clamp-2 leading-snug group-hover:text-[#3f3f2c]">
            {photo.title || photo.description || "Fotografía histórica"}
          </h3>
          {metaParts.length > 0 && (
            <p className="text-[11px] text-gray-500 truncate mt-1">
              {metaParts.join(" · ")}
            </p>
          )}
        </div>

        {uniqueTags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {uniqueTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTag(normalizeTagKey(tag));
                }}
                className="px-2 py-0.5 bg-[#f5f3ea] text-[#5A5A40] text-[10px] font-medium rounded-full border border-[#e7e4d7] hover:bg-[#eae6d5] cursor-pointer transition-colors"
              >
                {formatTag(tag)}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export function Home({ user, userRole }: { user: User | null; userRole?: string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [displayLimit, setDisplayLimit] = useState(60);
  const [error, setError] = useState<string | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTown, setSelectedTown] = useState<string>("all");
  const [decadeFilter, setDecadeFilter] = useState<string>("all");
  const [collectionFilter, setCollectionFilter] = useState<CollectionFilter>("all");
  const [activeTagKey, setActiveTagKey] = useState<string | null>(null);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [showAllTags, setShowAllTags] = useState(false);
  const [filterWithPeople, setFilterWithPeople] = useState(false);
  const [filterWithPhotographer, setFilterWithPhotographer] = useState(false);
  const [filterWithLandmark, setFilterWithLandmark] = useState(false);

  const [isAiMode, setIsAiMode] = useState(false);
  const [isAiSearching, setIsAiSearching] = useState(false);
  const [aiResultIds, setAiResultIds] = useState<string[] | null>(null);

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  // Initial load — 0 Firestore reads (static catalog JSON)
  useEffect(() => {
    async function loadPhotos() {
      try {
        setLoading(true);
        const data = await getArchivePhotos();
        setPhotos(data);
      } catch {
        setError("Error al cargar fotos del archivo");
      } finally {
        setLoading(false);
      }
    }
    loadPhotos();
  }, []);

  const loadMore = useCallback(() => {
    setDisplayLimit((prev) => prev + 60);
  }, []);

  const sentinelCallback = useCallback(
    (node: HTMLDivElement | null) => {
      if (observerRef.current) observerRef.current.disconnect();
      if (!node) return;
      observerRef.current = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting) loadMore();
        },
        { rootMargin: "600px" }
      );
      observerRef.current.observe(node);
    },
    [loadMore]
  );

  // Favorites
  useEffect(() => {
    if (!user) return;
    getDoc(doc(db, "users", user.uid))
      .then((snap) => {
        if (snap.exists()) setFavorites(new Set(snap.data().favorites || []));
      })
      .catch(() => {});
  }, [user]);

  // Deep-link on initial load (?photo=ID or #photo-ID)
  useEffect(() => {
    if (photos.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const qParam = params.get("q");
    if (qParam && !searchTerm) setSearchTerm(qParam);

    let photoId = params.get("photo");
    if (!photoId && window.location.hash.startsWith("#photo-")) {
      photoId = window.location.hash.replace("#photo-", "");
    }
    if (!photoId) return;

    const idx = photos.findIndex((p) => p.id === photoId);
    if (idx !== -1) {
      setSelectedIndex(idx);
    } else {
      getArchivePhotoById(photoId).then((p) => {
        if (p) {
          setPhotos((prev) => (prev.some((x) => x.id === photoId) ? prev : [p, ...prev]));
          setSelectedIndex(0);
        }
      });
    }
  }, [photos.length]);

  const handleOpenPhotoAt = useCallback(
    (idx: number, photoId: string) => {
      setSelectedIndex(idx);
      const url = new URL(window.location.href);
      url.searchParams.set("photo", photoId);
      window.history.replaceState({}, "", url.pathname + url.search);
    },
    []
  );

  const handleCloseModal = useCallback(() => {
    setSelectedIndex(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has("photo")) {
      url.searchParams.delete("photo");
      window.history.replaceState({}, "", url.pathname + url.search);
    }
    if (window.location.hash.startsWith("#photo-")) {
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  }, []);

  const toggleFavorite = useCallback(
    async (e: React.MouseEvent, photoId: string) => {
      e.stopPropagation();
      if (!user) {
        alert("Inicia sesión para guardar favoritos");
        return;
      }
      const newFavs = new Set(favorites);
      if (newFavs.has(photoId)) newFavs.delete(photoId);
      else newFavs.add(photoId);
      setFavorites(newFavs);
      try {
        const uRef = doc(db, "users", user.uid);
        const uSnap = await getDoc(uRef);
        if (uSnap.exists()) await updateDoc(uRef, { favorites: [...newFavs] });
        else await setDoc(uRef, { favorites: [...newFavs], email: user.email, createdAt: new Date() });
      } catch (err) {
        console.error(err);
      }
    },
    [user, favorites]
  );

  const searchIndex = useMemo(() => buildSearchIndex(photos), [photos]);

  const handleAiSearch = async () => {
    if (!searchTerm.trim()) {
      setAiResultIds(null);
      return;
    }
    setIsAiSearching(true);
    setAiResultIds(null);
    try {
      const resp = await fetch(ARCHIVO_IA_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "buscarFotos", query: searchTerm }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
      const terms = (data.terms || []) as string[];
      const scored = photos
        .map((p) => {
          const entry = searchIndex.get(p.id);
          return { id: p.id, score: entry ? scorePhotoForAiTerms(entry, terms) : 0 };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score);
      const minScore = Math.max(8, Math.ceil((scored[0]?.score ?? 0) * 0.25));
      setAiResultIds(scored.filter((x) => x.score >= minScore).map((x) => x.id));
    } catch (err) {
      console.error("AI Search Error:", err);
      alert(err instanceof Error && err.message.includes("límite") ? err.message : "Error en la búsqueda inteligente. Inténtalo de nuevo.");
    } finally {
      setIsAiSearching(false);
    }
  };

  // Dynamic town list covering ALL municipalities present in photos.json
  const townOptions = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    let teCount = 0;
    for (const p of photos) {
      if (isTierraEstella(p)) teCount++;
      const label = (p.town || "Estella-Lizarra").trim();
      if (!isKnownValue(label)) continue;
      const key = normalizeText(label);
      const prev = map.get(key);
      if (prev) prev.count++;
      else map.set(key, { label, count: 1 });
    }
    const items = [...map.entries()]
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => b.count - a.count);
    return { items, teCount, distinctCount: items.length };
  }, [photos]);

  // Deduplicated tags sorted by frequency (merges estella_lizarra & estella-lizarra)
  const tagCounts = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const p of photos) {
      const seenInPhoto = new Set<string>();
      for (const t of p.tags || []) {
        const key = normalizeTagKey(t);
        if (!key || seenInPhoto.has(key)) continue;
        seenInPhoto.add(key);
        const prev = map.get(key);
        if (prev) prev.count++;
        else map.set(key, { key, label: formatTag(t), count: 1 });
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [photos]);

  const topTags = showAllTags ? tagCounts : tagCounts.slice(0, 18);

  // Available decades
  const decades = useMemo(() => {
    const ds = new Set<number>([1900, 1910, 1920, 1930, 1940, 1950, 1960, 1970, 1980, 1990]);
    photos.forEach((p) => {
      if (p.year && p.year >= 1880 && p.year <= 1999) ds.add(Math.floor(p.year / 10) * 10);
      (p.tags || []).forEach((t) => {
        const m = t.match(/anos?_(\d{2})/);
        if (m) ds.add(1900 + parseInt(m[1], 10));
      });
    });
    return Array.from(ds).sort();
  }, [photos]);

  const countWithPeople = useMemo(() => photos.filter((p) => p.people && p.people.length > 0).length, [photos]);
  const countWithLandmark = useMemo(() => photos.filter((p) => !!p.landmarkId).length, [photos]);
  const countWithPhotographer = useMemo(() => photos.filter((p) => isKnownValue(p.photographer)).length, [photos]);

  const collectionCounts = useMemo(() => {
    let agn = 0, estellaFb = 0, navarraFb = 0;
    for (const p of photos) {
      if (p.archiveReference || p.collection?.includes("Archivo General de Navarra")) agn++;
      else if (p.collection?.includes("La Pamplona desaparecida")) navarraFb++;
      else estellaFb++;
    }
    return { agn, estellaFb, navarraFb };
  }, [photos]);

  const filteredPhotos = useMemo(() => {
    let base = photos;
    if (isAiMode && aiResultIds !== null) {
      const byId = new Map(photos.map((p) => [p.id, p]));
      base = aiResultIds.map((id) => byId.get(id)).filter((p): p is Photo => !!p);
    }

    const activeTextSearch = Boolean(searchTerm.trim() && !isAiMode);
    const scores = activeTextSearch ? new Map<string, number>() : null;

    const results = base.filter((photo) => {
      if (activeTextSearch) {
        const entry = searchIndex.get(photo.id);
        const score = entry ? scorePhotoForQuery(entry, searchTerm) : 0;
        if (score <= 0) return false;
        scores!.set(photo.id, score);
      }
      if (selectedTown !== "all") {
        if (selectedTown === "tierra-estella") {
          if (!isTierraEstella(photo)) return false;
        } else {
          const pTown = normalizeText(photo.town || "Estella-Lizarra");
          if (pTown !== selectedTown) return false;
        }
      }
      if (collectionFilter !== "all") {
        const isAgn = Boolean(photo.archiveReference || photo.collection?.includes("Archivo General de Navarra"));
        const isNavFb = Boolean(photo.collection?.includes("La Pamplona desaparecida"));
        if (collectionFilter === "agn" && !isAgn) return false;
        if (collectionFilter === "navarra-fb" && !isNavFb) return false;
        if (collectionFilter === "estella-fb" && (isAgn || isNavFb)) return false;
      }
      if (filterWithPeople && (!photo.people || photo.people.length === 0)) return false;
      if (filterWithPhotographer && !isKnownValue(photo.photographer)) return false;
      if (filterWithLandmark && !photo.landmarkId) return false;
      if (decadeFilter !== "all") {
        const dec = Number(decadeFilter);
        const decShort = String(dec).slice(2);
        const tagMatch = (photo.tags || []).some((t) => t === `anos_${decShort}` || t === `ano_${decShort}`);
        const yearMatch = photo.year && Math.floor(photo.year / 10) * 10 === dec;
        const decadeStrMatch = photo.decade === `${dec}s`;
        if (!yearMatch && !tagMatch && !decadeStrMatch) return false;
      }
      if (activeTagKey) {
        const hasTag = (photo.tags || []).some((t) => normalizeTagKey(t) === activeTagKey);
        if (!hasTag) return false;
      }
      return true;
    });

    if (scores) {
      results.sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0));
    }
    return results;
  }, [
    photos,
    searchIndex,
    searchTerm,
    selectedTown,
    collectionFilter,
    filterWithPeople,
    filterWithPhotographer,
    filterWithLandmark,
    decadeFilter,
    activeTagKey,
    isAiMode,
    aiResultIds,
  ]);

  const advancedFilterCount =
    (filterWithPeople ? 1 : 0) +
    (filterWithPhotographer ? 1 : 0) +
    (filterWithLandmark ? 1 : 0) +
    (activeTagKey ? 1 : 0);

  const hasFilters =
    Boolean(searchTerm.trim()) ||
    selectedTown !== "all" ||
    decadeFilter !== "all" ||
    collectionFilter !== "all" ||
    advancedFilterCount > 0 ||
    aiResultIds !== null;

  const clearFilters = () => {
    setSearchTerm("");
    setSelectedTown("all");
    setDecadeFilter("all");
    setCollectionFilter("all");
    setFilterWithPeople(false);
    setFilterWithPhotographer(false);
    setFilterWithLandmark(false);
    setActiveTagKey(null);
    setAiResultIds(null);
  };

  const visiblePhotos = useMemo(() => filteredPhotos.slice(0, displayLimit), [filteredPhotos, displayLimit]);
  const hasMore = displayLimit < filteredPhotos.length;
  const selectedPhoto = selectedIndex !== null ? filteredPhotos[selectedIndex] ?? null : null;

  const handleOpenPhotoObj = useCallback(
    (photo: Photo) => {
      const idx = filteredPhotos.findIndex((p) => p.id === photo.id);
      if (idx !== -1) {
        handleOpenPhotoAt(idx, photo.id);
      } else {
        clearFilters();
        const rawIdx = photos.findIndex((p) => p.id === photo.id);
        if (rawIdx !== -1) handleOpenPhotoAt(rawIdx, photo.id);
      }
    },
    [filteredPhotos, photos, handleOpenPhotoAt]
  );

  const activeTagLabel = useMemo(() => {
    if (!activeTagKey) return null;
    return tagCounts.find((t) => t.key === activeTagKey)?.label || formatTag(activeTagKey);
  }, [activeTagKey, tagCounts]);

  if (error) {
    return (
      <div className="bg-red-50 text-red-700 p-6 rounded-2xl flex items-start gap-3 mt-8 border border-red-200">
        <AlertCircle className="w-6 h-6 shrink-0" />
        <div>
          <h3 className="font-semibold text-lg">Error al cargar la galería</h3>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  // Split photos so editorial discovery cards appear naturally after the first 12 photos when browsing unfiltered
  const showEditorialBreak = !hasFilters && !loading && !isAiSearching && visiblePhotos.length > 12;
  const firstBatch = showEditorialBreak ? visiblePhotos.slice(0, 12) : visiblePhotos;
  const restBatch = showEditorialBreak ? visiblePhotos.slice(12) : [];

  return (
    <div className="space-y-5">
      {/* Compact Editorial Header + Search + Single-Row Filters (keeps photos ABOVE THE FOLD) */}
      <section className="bg-white rounded-3xl border border-[#e5e3dc] shadow-xs p-4 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#2a2a1d] tracking-tight leading-tight">
              Archivo Fotográfico de <span className="italic text-[#5A5A40]">Navarra</span>
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
              {loading
                ? "Cargando catálogo histórico..."
                : `${photos.length.toLocaleString("es-ES")} fotografías · ${townOptions.distinctCount} municipios · Estella-Lizarra y toda Navarra`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <Link
              to="/documentos"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f5f3ea] hover:bg-[#eae6d5] text-[#3f3f2c] border border-[#e5e2d5] transition-colors"
            >
              <ScrollText className="w-3.5 h-3.5 text-amber-800" aria-hidden="true" />
              <span>567 documentos</span>
            </Link>
            <Link
              to="/mapa"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f5f3ea] hover:bg-[#eae6d5] text-[#3f3f2c] border border-[#e5e2d5] transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-amber-800" aria-hidden="true" />
              <span>Mapa histórico</span>
            </Link>
          </div>
        </div>

        {/* Integrated Search Bar with inline IA toggle */}
        <div className="flex gap-2 mb-3">
          <div className="flex-1 relative flex items-center">
            <SearchIcon
              className={cn(
                "absolute left-3.5 h-4 w-4 pointer-events-none transition-colors",
                isAiMode ? "text-purple-500" : "text-gray-400"
              )}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && isAiMode) handleAiSearch();
              }}
              aria-label="Buscar fotografías"
              className={cn(
                "w-full pl-10 pr-28 py-2.5 rounded-2xl border text-sm transition-all focus:outline-none",
                isAiMode
                  ? "bg-purple-50/40 border-purple-300 focus:ring-2 focus:ring-purple-400/25 placeholder-purple-400"
                  : "bg-[#f6f5f0] border-transparent focus:bg-white focus:border-[#5A5A40] focus:ring-2 focus:ring-[#5A5A40]/15 placeholder-gray-400"
              )}
              placeholder={
                isAiMode
                  ? "Describe lo que buscas (ej: plaza llena en los años 50)..."
                  : "Buscar calle, pueblo, vecino, fotógrafo o año..."
              }
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setAiResultIds(null);
                }}
                className="absolute right-[92px] text-gray-400 hover:text-gray-700 p-1 cursor-pointer"
                aria-label="Borrar búsqueda"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setIsAiMode((v) => !v);
                setAiResultIds(null);
              }}
              className={cn(
                "absolute right-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer",
                isAiMode
                  ? "bg-purple-600 text-white shadow-xs"
                  : "bg-white text-[#5A5A40] border border-[#e5e3dc] hover:bg-[#f5f3ea]"
              )}
              title="Activar búsqueda inteligente con IA"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isAiMode ? "IA activa" : "IA"}</span>
            </button>
          </div>
          {isAiMode && (
            <button
              type="button"
              onClick={handleAiSearch}
              disabled={isAiSearching || !searchTerm.trim()}
              className="bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white px-4 py-2.5 rounded-2xl text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {isAiSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : "Buscar"}
            </button>
          )}
        </div>

        {/* Single-row Compact Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedTown}
            onChange={(e) => setSelectedTown(e.target.value)}
            aria-label="Filtrar por localidad"
            className="text-xs sm:text-sm font-medium rounded-xl border border-[#e2e0d7] bg-white px-3 py-2 text-[#2a2a1d] focus:border-[#5A5A40] max-w-[230px] cursor-pointer"
          >
            <option value="all">Toda Navarra ({photos.length})</option>
            <option value="tierra-estella">⭐ Tierra Estella ({townOptions.teCount})</option>
            {townOptions.items.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label} ({t.count})
              </option>
            ))}
          </select>

          <select
            value={decadeFilter}
            onChange={(e) => setDecadeFilter(e.target.value)}
            aria-label="Filtrar por época"
            className="text-xs sm:text-sm font-medium rounded-xl border border-[#e2e0d7] bg-white px-3 py-2 text-[#2a2a1d] focus:border-[#5A5A40] cursor-pointer"
          >
            <option value="all">Todas las épocas</option>
            {decades.map((d) => (
              <option key={d} value={String(d)}>
                Años {d}s
              </option>
            ))}
          </select>

          <select
            value={collectionFilter}
            onChange={(e) => setCollectionFilter(e.target.value as CollectionFilter)}
            aria-label="Filtrar por origen"
            className="text-xs sm:text-sm font-medium rounded-xl border border-[#e2e0d7] bg-white px-3 py-2 text-[#2a2a1d] focus:border-[#5A5A40] cursor-pointer"
          >
            <option value="all">Todos los orígenes</option>
            <option value="agn">Archivo General de Navarra ({collectionCounts.agn})</option>
            <option value="estella-fb">Estella · Memoria vecinal ({collectionCounts.estellaFb})</option>
            <option value="navarra-fb">Navarra · Memoria vecinal ({collectionCounts.navarraFb})</option>
          </select>

          <button
            type="button"
            aria-expanded={showMoreFilters}
            onClick={() => setShowMoreFilters((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium rounded-xl border px-3 py-2 transition-colors cursor-pointer",
              showMoreFilters || advancedFilterCount > 0
                ? "bg-[#3f3f2c] text-[#faf9f5] border-[#3f3f2c]"
                : "bg-white text-[#3f3f2c] border-[#e2e0d7] hover:bg-[#f5f3ea]"
            )}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Más filtros</span>
            {advancedFilterCount > 0 && (
              <span className="bg-amber-300 text-[#2a2a1d] text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                {advancedFilterCount}
              </span>
            )}
            {showMoreFilters ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <div className="ml-auto flex items-center gap-2 text-xs text-gray-500">
            <span className="font-semibold text-[#2a2a1d]">
              {filteredPhotos.length.toLocaleString("es-ES")} {filteredPhotos.length === 1 ? "foto" : "fotos"}
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-red-700 hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Limpiar
              </button>
            )}
          </div>
        </div>

        {/* Active Tag/Person Filter Pill */}
        {activeTagLabel && (
          <div className="mt-3 flex items-center gap-2 text-xs">
            <span className="text-gray-500">Etiqueta activa:</span>
            <button
              type="button"
              onClick={() => setActiveTagKey(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-semibold border border-amber-200 cursor-pointer"
            >
              <Tag className="w-3 h-3" /> {activeTagLabel} <X className="w-3 h-3 ml-0.5" />
            </button>
          </div>
        )}

        {/* Collapsible Secondary Filters (on-demand disclosure) */}
        {showMoreFilters && (
          <div className="mt-4 pt-4 border-t border-[#eceae2] space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterWithPeople((v) => !v)}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer",
                  filterWithPeople
                    ? "bg-purple-100 text-purple-900 border-purple-300"
                    : "bg-[#f8f7f3] text-gray-700 border-[#e5e3dc] hover:border-purple-300"
                )}
              >
                <Users className="w-3.5 h-3.5 text-purple-600" />
                <span>Vecinos identificados</span>
                <span className="text-[10px] opacity-75">({countWithPeople})</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterWithLandmark((v) => !v)}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer",
                  filterWithLandmark
                    ? "bg-amber-100 text-amber-900 border-amber-300"
                    : "bg-[#f8f7f3] text-gray-700 border-[#e5e3dc] hover:border-amber-300"
                )}
              >
                <MapPin className="w-3.5 h-3.5 text-amber-700" />
                <span>Ubicadas en el mapa</span>
                <span className="text-[10px] opacity-75">({countWithLandmark})</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterWithPhotographer((v) => !v)}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer",
                  filterWithPhotographer
                    ? "bg-blue-100 text-blue-900 border-blue-300"
                    : "bg-[#f8f7f3] text-gray-700 border-[#e5e3dc] hover:border-blue-300"
                )}
              >
                <Camera className="w-3.5 h-3.5 text-blue-600" />
                <span>Con fotógrafo acreditado</span>
                <span className="text-[10px] opacity-75">({countWithPhotographer})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-gray-400 mr-1">Populares:</span>
              {["Plaza de los Fueros", "Puente de la Cárcel", "San Pedro", "Gigantes", "Tren Vasco-Navarro", "Pamplona", "Viana", "El Puy"].map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => {
                    setSearchTerm(sug);
                    setIsAiMode(false);
                  }}
                  className="px-2.5 py-1 bg-[#f5f3ea] hover:bg-amber-100 text-[#474736] hover:text-amber-900 rounded-full transition-colors font-medium cursor-pointer"
                >
                  {sug}
                </button>
              ))}
            </div>

            {tagCounts.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Tag className="w-3.5 h-3.5 text-gray-400" />
                  <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                    Temáticas ({tagCounts.length})
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {topTags.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setActiveTagKey(activeTagKey === t.key ? null : t.key)}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-xs transition-colors border cursor-pointer",
                        activeTagKey === t.key
                          ? "bg-[#3f3f2c] text-white border-[#3f3f2c] font-semibold"
                          : "bg-white text-[#474736] border-[#e5e3dc] hover:bg-[#f5f3ea]"
                      )}
                    >
                      {t.label}
                      <span className={cn("ml-1 text-[10px]", activeTagKey === t.key ? "text-amber-200" : "text-gray-400")}>
                        {t.count}
                      </span>
                    </button>
                  ))}
                  {tagCounts.length > 18 && (
                    <button
                      type="button"
                      onClick={() => setShowAllTags((v) => !v)}
                      className="px-2.5 py-1 rounded-full text-xs text-gray-500 border border-dashed border-gray-300 hover:border-gray-500 cursor-pointer"
                    >
                      {showAllTags ? "Ver menos" : `+${tagCounts.length - 18} más`}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Gallery (starts immediately above the fold) */}
      {loading || isAiSearching ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 animate-pulse">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-[#e6e4dc] overflow-hidden">
              <div className="w-full aspect-[4/3] bg-[#eae8df]" />
              <div className="p-3.5 space-y-2">
                <div className="h-4 bg-[#eae8df] rounded w-3/4" />
                <div className="h-3 bg-[#f2f0e8] rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredPhotos.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border border-[#e5e3dc]">
          {isAiMode ? <Sparkles className="w-10 h-10 text-purple-300 mx-auto mb-3" /> : <SearchIcon className="w-10 h-10 text-gray-300 mx-auto mb-3" />}
          <h3 className="text-lg font-serif font-bold text-gray-900 mb-1">No se encontraron fotografías</h3>
          <p className="text-sm text-gray-500 mb-4">Prueba con otros términos o quita algún filtro.</p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-sm text-[#3f3f2c] font-semibold border border-[#d6d3c7] px-4 py-2 rounded-full hover:bg-[#f5f3ea] cursor-pointer"
            >
              Limpiar todos los filtros
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {firstBatch.map((photo, idx) => (
              <PhotoCard
                key={photo.id}
                photo={photo}
                idx={idx}
                isFavorite={favorites.has(photo.id)}
                onOpen={() => handleOpenPhotoAt(idx, photo.id)}
                onToggleFavorite={toggleFavorite}
                onSelectTag={(k) => {
                  setActiveTagKey(k);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            ))}
          </div>

          {/* Editorial discovery band inserted gracefully after the first 12 photos */}
          {showEditorialBreak && (
            <section className="py-2">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-2">
                <Link
                  to="/antes-despues"
                  className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#f0ede2] hover:bg-[#e7e3d4] border border-[#dfdbc9] transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#3f3f2c] text-amber-200 flex items-center justify-center shrink-0">
                      <ArrowLeftRight className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-serif font-bold text-[#2a2a1d]">Antes y Después</div>
                      <div className="text-xs text-[#5A5A40] truncate">Comparativas del siglo XX</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#5A5A40] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </Link>

                <Link
                  to="/efemerides"
                  className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#f0ede2] hover:bg-[#e7e3d4] border border-[#dfdbc9] transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#3f3f2c] text-amber-200 flex items-center justify-center shrink-0">
                      <History className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-serif font-bold text-[#2a2a1d]">Tal día como hoy</div>
                      <div className="text-xs text-[#5A5A40] truncate">Efemérides y crónicas locales</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#5A5A40] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </Link>

                <Link
                  to="/documentos"
                  className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#f0ede2] hover:bg-[#e7e3d4] border border-[#dfdbc9] transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#3f3f2c] text-amber-200 flex items-center justify-center shrink-0">
                      <ScrollText className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-serif font-bold text-[#2a2a1d]">Documentos históricos</div>
                      <div className="text-xs text-[#5A5A40] truncate">567 libros, manuscritos y mapas</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#5A5A40] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>

              <FeaturedContent onOpenPhoto={handleOpenPhotoObj} />
            </section>
          )}

          {restBatch.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {restBatch.map((photo, idx) => {
                const realIdx = idx + 12;
                return (
                  <PhotoCard
                    key={photo.id}
                    photo={photo}
                    idx={realIdx}
                    isFavorite={favorites.has(photo.id)}
                    onOpen={() => handleOpenPhotoAt(realIdx, photo.id)}
                    onToggleFavorite={toggleFavorite}
                    onSelectTag={(k) => {
                      setActiveTagKey(k);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Infinite Scroll Sentinel */}
      {hasMore && (
        <div ref={sentinelCallback} className="flex flex-col items-center justify-center py-10 gap-3">
          <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
            <Loader2 className="w-4 h-4 animate-spin text-[#5A5A40]" />
            <span>
              Mostrando {visiblePhotos.length.toLocaleString("es-ES")} de {filteredPhotos.length.toLocaleString("es-ES")} fotografías
            </span>
          </div>
          <button
            type="button"
            onClick={loadMore}
            className="px-5 py-2 bg-white border border-[#e2e0d7] hover:bg-[#f5f3ea] hover:border-[#5A5A40] rounded-full text-xs font-semibold text-[#3f3f2c] shadow-xs transition-colors cursor-pointer"
          >
            Cargar más ({(filteredPhotos.length - visiblePhotos.length).toLocaleString("es-ES")} restantes)
          </button>
        </div>
      )}

      {!hasMore && filteredPhotos.length > 0 && (
        <div className="text-center py-10 text-sm text-gray-400 border-t border-[#e5e3dc] mt-6">
          <p className="font-serif italic text-base text-[#5A5A40]">Has llegado al final del archivo</p>
          <p className="text-xs mt-0.5">
            {filteredPhotos.length.toLocaleString("es-ES")} fotografías mostradas.
          </p>
        </div>
      )}

      {selectedPhoto && (
        <PhotoDetailModal
          photo={selectedPhoto}
          photos={filteredPhotos}
          currentIndex={selectedIndex!}
          onNavigate={(newIndex) => {
            const p = filteredPhotos[newIndex];
            if (p) handleOpenPhotoAt(newIndex, p.id);
          }}
          user={user}
          userRole={userRole}
          onClose={handleCloseModal}
          isFavorite={favorites.has(selectedPhoto.id)}
          onToggleFavorite={(id) => toggleFavorite({ stopPropagation: () => {} } as any, id)}
          onSelectTag={(tag) => {
            setActiveTagKey(normalizeTagKey(tag));
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onSelectPerson={(person) => {
            setIsAiMode(false);
            setSearchTerm(person);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onPhotoUpdated={(updated) => {
            setPhotos((prev) =>
              updated.hidden
                ? prev.filter((p) => p.id !== updated.id)
                : prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p))
            );
          }}
        />
      )}
    </div>
  );
}
