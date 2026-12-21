import { Photo, ArchiveArticle } from "../types";
import {
  collection,
  getDocs,
  query,
  orderBy,
  limit,
  getDoc,
  doc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "./firebase";

let cachedPhotos: Photo[] | null = null;
let fetchPromise: Promise<Photo[]> | null = null;

let cachedArticles: ArchiveArticle[] | null = null;
let articlesPromise: Promise<ArchiveArticle[]> | null = null;

const ALLOWED_OVERRIDE_FIELDS = [
  "title",
  "description",
  "year",
  "decade",
  "town",
  "townSlug",
  "merindad",
  "location",
  "landmarkId",
  "photographer",
  "owner",
  "collection",
  "tags",
  "people",
  "hidden",
] as const;

/**
 * Obtiene el catálogo completo de fotos.
 * Prioridad 1: /data/photos.json estático + overrides en tiempo real desde Firestore `photo_overrides`.
 * Prioridad 2: Fallback a Firestore `photos` si el JSON no estuviera accesible.
 */
export async function getArchivePhotos(): Promise<Photo[]> {
  if (cachedPhotos && cachedPhotos.length > 0) {
    return cachedPhotos;
  }

  if (fetchPromise) {
    return fetchPromise;
  }

  fetchPromise = (async () => {
    try {
      // Cargar catálogo estático y overrides en paralelo (1 sola consulta de overrides, muy ligera)
      const [res, overridesSnap] = await Promise.all([
        fetch(`/data/photos.json?v=${Date.now()}`, { cache: "no-cache" }),
        getDocs(collection(db, "photo_overrides")).catch((err) => {
          console.debug("No se pudieron cargar photo_overrides:", err);
          return null;
        }),
      ]);

      if (res.ok) {
        const data = (await res.json()) as Photo[];
        if (Array.isArray(data) && data.length > 0) {
          const overrides = new Map<string, Partial<Photo>>();
          if (overridesSnap) {
            overridesSnap.forEach((d) => {
              overrides.set(d.id, d.data() as Partial<Photo>);
            });
          }

          const merged = data
            .map((p) => {
              const ov = overrides.get(p.id);
              return ov ? ({ ...p, ...ov, id: p.id } as Photo) : p;
            })
            .filter((p) => p.hidden !== true);

          cachedPhotos = merged;
          return merged;
        }
      }
    } catch (e) {
      console.warn("No se pudo cargar /data/photos.json, usando fallback Firestore:", e);
    }

    // Fallback a Firestore si no existe el JSON estático
    try {
      const q = query(collection(db, "photos"), orderBy("createdAt", "desc"), limit(1500));
      const snap = await getDocs(q);
      const list: Photo[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Photo));
      cachedPhotos = list;
      return list;
    } catch (err) {
      console.error("Error al cargar fotos desde Firestore fallback:", err);
      return [];
    } finally {
      fetchPromise = null;
    }
  })();

  return fetchPromise;
}

/**
 * Guarda una corrección de ficha realizada por un editor/admin en Firestore (`photo_overrides/{photoId}`)
 * y actualiza la caché en memoria al instante.
 */
export async function savePhotoOverride(
  photoId: string,
  patch: Partial<Photo>,
  userEmail: string
): Promise<Photo | null> {
  const payload: Record<string, any> = {
    updatedAt: serverTimestamp(),
    updatedBy: userEmail || "admin",
  };

  for (const field of ALLOWED_OVERRIDE_FIELDS) {
    if (field in patch) {
      const val = (patch as any)[field];
      if (val !== undefined) {
        payload[field] = val;
      }
    }
  }

  await setDoc(doc(db, "photo_overrides", photoId), payload, { merge: true });

  let updatedPhoto: Photo | null = null;
  if (cachedPhotos) {
    const existing = cachedPhotos.find((p) => p.id === photoId);
    if (existing) {
      updatedPhoto = { ...existing, ...payload, id: photoId, updatedAt: Date.now() } as Photo;
    }
    if (payload.hidden === true) {
      cachedPhotos = cachedPhotos.filter((p) => p.id !== photoId);
    } else if (updatedPhoto) {
      cachedPhotos = cachedPhotos.map((p) => (p.id === photoId ? updatedPhoto! : p));
    }
  }

  return updatedPhoto;
}

/**
 * Obtiene una foto por su ID (para enlaces directos o compartidos por WhatsApp).
 */
export async function getArchivePhotoById(id: string): Promise<Photo | null> {
  const all = await getArchivePhotos();
  const found = all.find((p) => p.id === id);
  if (found) return found;

  // Fallback si no está en el catálogo estático
  try {
    const snap = await getDoc(doc(db, "photos", id));
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as Photo;
    }
  } catch (e) {
    console.error(`Error buscando foto ${id}:`, e);
  }
  return null;
}

/**
  * Obtiene el catálogo completo de artículos históricos de prensa (1.725 registros).
  * Prioridad 1: /data/articles.json estático (0 lecturas Firestore, instantáneo).
  */
export async function getArchiveArticles(): Promise<ArchiveArticle[]> {
  if (cachedArticles && cachedArticles.length > 0) {
    return cachedArticles;
  }

  if (articlesPromise) {
    return articlesPromise;
  }

  articlesPromise = (async () => {
    try {
      const res = await fetch("/data/articles.json", { cache: "default" });
      if (res.ok) {
        const data = (await res.json()) as ArchiveArticle[];
        if (Array.isArray(data) && data.length > 0) {
          cachedArticles = data;
          return data;
        }
      }
    } catch (e) {
      console.warn("No se pudo cargar /data/articles.json:", e);
    } finally {
      articlesPromise = null;
    }
    return [];
  })();

  return articlesPromise;
}

