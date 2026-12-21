import React, { useEffect, useState } from "react";
import { ArchiveArticle, Photo } from "../types";
import { Sparkles, Newspaper, ArrowRight, Quote, Calendar } from "lucide-react";
import { Link } from "react-router-dom";
import { getArchivePhotos, getArchiveArticles } from "../lib/dataService";

const SOURCE_LABELS: Record<string, string> = {
  callemayor: "Calle Mayor",
  noticias: "Diario de Noticias",
  "Radio Estella COPE": "Radio Estella COPE",
  documentos: "Documentos históricos",
  notebooklm: "Archivo",
};

export function FeaturedContent({ onOpenPhoto }: { onOpenPhoto?: (photo: Photo) => void }) {
  const [featuredPhoto, setFeaturedPhoto] = useState<Photo | null>(null);
  const [featuredArticle, setFeaturedArticle] = useState<ArchiveArticle | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function fetchFeatured() {
      try {
        const [photos, articles] = await Promise.all([
          getArchivePhotos(),
          getArchiveArticles(),
        ]);
        if (!active) return;

        const photoCandidates = photos.filter(
          (p) =>
            p.description &&
            p.description.length > 80 &&
            p.description.length < 600 &&
            (p.title || "").length > 6
        );
        if (photoCandidates.length > 0) {
          // Pick a deterministic daily featured photo so layout doesn't jump between re-renders
          const daySeed = Math.floor(Date.now() / 86400000);
          setFeaturedPhoto(photoCandidates[daySeed % photoCandidates.length]);
        }

        const articleCandidates = articles.filter(
          (a) =>
            a.titulo &&
            a.titulo.length > 15 &&
            a.resumen &&
            a.resumen.length > 60 &&
            a.photoThumbnail &&
            a.photoThumbnail.startsWith("https://")
        );
        if (articleCandidates.length > 0) {
          const daySeed = Math.floor(Date.now() / 86400000);
          setFeaturedArticle(articleCandidates[daySeed % articleCandidates.length]);
        }
      } catch (err) {
        console.debug("Featured content load skipped:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchFeatured();
    return () => {
      active = false;
    };
  }, []);

  if (loading || (!featuredPhoto && !featuredArticle)) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 my-8">
      {/* Left: Featured Photo Story */}
      {featuredPhoto && (
        <div className="bg-white rounded-3xl overflow-hidden border border-[#e5e3dc] shadow-xs flex flex-col sm:flex-row min-h-[210px] hover:shadow-md transition-shadow">
          <button
            type="button"
            onClick={() => onOpenPhoto?.(featuredPhoto)}
            className="w-full sm:w-2/5 shrink-0 bg-[#eae8df] relative group overflow-hidden cursor-pointer text-left"
          >
            <img
              src={featuredPhoto.thumbnailUrl || featuredPhoto.imageUrl}
              alt={featuredPhoto.title || "Fotografía destacada"}
              loading="lazy"
              className="w-full h-48 sm:h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          </button>
          <div className="p-6 flex flex-col justify-center relative flex-1 min-w-0">
            <Quote size={48} className="absolute top-4 right-5 text-[#5A5A40]/5" fill="currentColor" aria-hidden="true" />
            <div className="flex items-center gap-1.5 text-[#5A5A40] mb-2">
              <Sparkles size={14} className="text-amber-700" aria-hidden="true" />
              <span className="text-[10px] font-bold uppercase tracking-[0.18em]">Historia destacada del día</span>
            </div>
            <h3 className="font-serif font-bold text-xl text-[#2a2a1d] leading-snug mb-2 line-clamp-2">
              {featuredPhoto.title}
            </h3>
            <p className="text-gray-600 text-xs sm:text-sm leading-relaxed line-clamp-3 mb-4">
              {featuredPhoto.description}
            </p>
            <div className="mt-auto flex flex-wrap items-center gap-4 text-xs font-semibold">
              {onOpenPhoto && (
                <button
                  type="button"
                  onClick={() => onOpenPhoto(featuredPhoto)}
                  className="text-[#3f3f2c] hover:text-amber-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  Ver ficha completa <ArrowRight size={13} aria-hidden="true" />
                </button>
              )}
              <Link
                to="/curiosities"
                className="text-gray-500 hover:text-[#3f3f2c] inline-flex items-center gap-1"
              >
                Más curiosidades
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Right: Featured Press Article (live from static articles.json) */}
      {featuredArticle && (
        <div className="bg-white rounded-3xl overflow-hidden border border-[#e5e3dc] shadow-xs flex flex-col sm:flex-row min-h-[210px] hover:shadow-md transition-shadow">
          {featuredArticle.photoThumbnail && (
            <div className="w-full sm:w-2/5 shrink-0 bg-[#eae8df] relative overflow-hidden">
              <img
                src={featuredArticle.photoThumbnail}
                alt={featuredArticle.titulo}
                loading="lazy"
                className="w-full h-48 sm:h-full object-cover"
              />
            </div>
          )}
          <div className="p-6 flex flex-col justify-center relative flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-amber-800">
                <Newspaper size={14} aria-hidden="true" />
                <span className="text-[10px] font-bold uppercase tracking-[0.18em]">
                  {SOURCE_LABELS[featuredArticle.fuente] || featuredArticle.fuente}
                </span>
              </div>
              {featuredArticle.fecha && (
                <span className="text-[11px] text-gray-500 inline-flex items-center gap-1 shrink-0">
                  <Calendar size={11} aria-hidden="true" />
                  {featuredArticle.fecha.slice(0, 10)}
                </span>
              )}
            </div>
            <h3 className="text-xl font-serif font-bold text-[#2a2a1d] mb-2 leading-snug line-clamp-2">
              {featuredArticle.titulo}
            </h3>
            <p className="text-gray-600 text-xs sm:text-sm line-clamp-3 mb-4 leading-relaxed">
              {featuredArticle.resumen}
            </p>
            <div className="mt-auto flex items-center gap-4 text-xs font-semibold">
              <Link
                to="/news"
                className="text-[#3f3f2c] hover:text-amber-800 inline-flex items-center gap-1"
              >
                Explorar hemeroteca <ArrowRight size={13} aria-hidden="true" />
              </Link>
              <Link
                to="/documentos"
                className="text-gray-500 hover:text-[#3f3f2c]"
              >
                567 documentos
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
