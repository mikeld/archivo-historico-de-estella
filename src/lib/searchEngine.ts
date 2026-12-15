import { Photo } from "../types";

const SPANISH_STOPWORDS = new Set([
  "de", "del", "la", "el", "los", "las", "en", "y", "e", "o", "u",
  "a", "al", "con", "por", "para", "un", "una", "unos", "unas",
  "que", "se", "su", "sus", "es", "son", "sobre",
]);

const DECADE_SHORTCUTS: Record<string, string[]> = {
  "80s": ["1980", "1981", "1982", "1983", "1984", "1985", "1986", "1987", "1988", "1989", "anos 80"],
  "90s": ["1990", "1991", "1992", "1993", "1994", "1995", "1996", "1997", "1998", "1999", "anos 90"],
  "70s": ["1970", "1971", "1972", "1973", "1974", "1975", "1976", "1977", "1978", "1979", "anos 70"],
  "60s": ["1960", "1961", "1962", "1963", "1964", "1965", "1966", "1967", "1968", "1969", "anos 60"],
  "50s": ["1950", "1951", "1952", "1953", "1954", "1955", "1956", "1957", "1958", "1959", "anos 50"],
  "40s": ["1940", "1941", "1942", "1943", "1944", "1945", "1946", "1947", "1948", "1949", "anos 40"],
  "30s": ["1930", "1931", "1932", "1933", "1934", "1935", "1936", "1937", "1938", "1939", "anos 30"],
  "20s": ["1920", "1921", "1922", "1923", "1924", "1925", "1926", "1927", "1928", "1929", "anos 20"],
  "10s": ["1910", "1911", "1912", "1913", "1914", "1915", "1916", "1917", "1918", "1919", "anos 10"],
  "00s": ["1900", "1901", "1902", "1903", "1904", "1905", "1906", "1907", "1908", "1909", "anos 00"],
};

/**
 * Local thematic synonym expansion for Estella-Lizarra and Navarra historical archive.
 * Exact user terms always outrank synonym matches, while ensuring thematic queries
 * like "navidad" or "fiestas" surface all relevant historical photos.
 */
const TOPIC_SYNONYMS: Record<string, string[]> = {
  navidad: ["naviden", "reyes", "cabalgata", "belen", "olentzero", "villancico", "nochebuena", "nochevieja"],
  navidades: ["navidad", "naviden", "reyes", "cabalgata", "belen", "olentzero", "villancico", "nochebuena", "nochevieja"],
  fiestas: ["fiesta", "san andres", "puy", "encierro", "gigantes", "cabezudos", "bajadica", "ferias", "feria", "txaranga", "charanga", "verbena", "cohete", "chupinazo"],
  tren: ["trenico", "ferrocarril", "estacion", "locomotora", "vias", "ferroviario", "vasco navarro"],
  trenico: ["tren", "ferrocarril", "estacion", "locomotora", "vasco navarro"],
  rio: ["ega", "puente", "presa", "molino", "riada", "inundacion", "lavadero"],
  nieve: ["nevada", "nevado", "invierno", "hielo"],
  iglesia: ["parroquia", "basilica", "convento", "monasterio", "ermita", "san pedro", "san miguel", "san juan", "santo sepulcro", "puy"],
  colegio: ["escuela", "escuelas", "instituto", "alumnos", "estudiantes", "clase", "maestro", "maestra", "escolapios", "santa ana"],
  escuela: ["colegio", "escuelas", "alumnos", "clase", "maestro", "maestra"],
  futbol: ["izarra", "merkatondoa", "equipo", "partido", "balon", "estadio"],
  deporte: ["futbol", "izarra", "pelota", "fronton", "ciclismo", "carrera", "atletismo", "natacion", "piscina"],
  comercio: ["tienda", "tiendas", "escaparate", "mercado", "feria", "bar", "cafeteria", "hotel", "fonda", "farmacia", "panaderia", "carniceria"],
  boda: ["novios", "casamiento", "matrimonio"],
  procesion: ["semana santa", "virgen", "puy", "romeria", "cofradia"],
  toros: ["plaza de toros", "encierro", "vaquillas", "novillada", "corrida", "torero"],
};

export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(normalized: string): string[] {
  return normalized ? normalized.split(" ") : [];
}

/**
 * Matches a single query term against a list of normalized tokens in a field.
 * Returns 2 for exact word match, 1 for word-prefix match (for terms >= 3 chars), 0 otherwise.
 */
function matchTermInTokens(term: string, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  let best = 0;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === term) return 2;
    if (term.length >= 3 && tok.startsWith(term)) {
      best = 1;
    }
  }
  return best;
}

function scoreField(
  term: string,
  tokens: string[],
  exactWeight: number,
  prefixWeight: number
): number {
  const m = matchTermInTokens(term, tokens);
  if (m === 2) return exactWeight;
  if (m === 1) return prefixWeight;
  return 0;
}

export interface IndexedPhoto {
  photo: Photo;
  titleNorm: string;
  titleTokens: string[];
  tagsTokens: string[];
  peopleTokens: string[];
  locationTokens: string[];
  metaTokens: string[];
  descTokens: string[];
  allText: string;
}

export function buildSearchIndex(photos: Photo[]): Map<string, IndexedPhoto> {
  const index = new Map<string, IndexedPhoto>();
  for (const photo of photos) {
    const titleNorm = normalizeSearchText(photo.title || "");
    const tagsNorm = normalizeSearchText((photo.tags || []).join(" "));
    const peopleNorm = normalizeSearchText(
      [...(photo.people || []), photo.photographer || "", photo.owner || ""].join(" ")
    );
    const locationNorm = normalizeSearchText(
      [photo.location || "", photo.town || "", photo.year ? String(photo.year) : ""].join(" ")
    );
    const metaNorm = normalizeSearchText(
      [photo.collection || "", photo.archiveReference || ""].join(" ")
    );
    const descNorm = normalizeSearchText(photo.description || "");

    const allText = [titleNorm, tagsNorm, peopleNorm, locationNorm, metaNorm, descNorm]
      .filter(Boolean)
      .join(" ");

    index.set(photo.id, {
      photo,
      titleNorm,
      titleTokens: tokenize(titleNorm),
      tagsTokens: tokenize(tagsNorm),
      peopleTokens: tokenize(peopleNorm),
      locationTokens: tokenize(locationNorm),
      metaTokens: tokenize(metaNorm),
      descTokens: tokenize(descNorm),
      allText,
    });
  }
  return index;
}

export function extractQueryTerms(rawQuery: string): { normalizedQuery: string; terms: string[] } {
  const normalizedQuery = normalizeSearchText(rawQuery);
  const rawTerms = tokenize(normalizedQuery);
  const meaningful = rawTerms.filter((t) => !SPANISH_STOPWORDS.has(t));
  return {
    normalizedQuery,
    terms: meaningful.length > 0 ? meaningful : rawTerms,
  };
}

function scoreSingleTerm(entry: IndexedPhoto, term: string): number {
  const parts = tokenize(term);
  if (parts.length > 1) {
    if (entry.titleNorm.includes(term)) return 35;
    if (entry.allText.includes(term)) return 15;
    return 0;
  }
  return (
    scoreField(term, entry.titleTokens, 40, 25) +
    scoreField(term, entry.tagsTokens, 30, 18) +
    scoreField(term, entry.peopleTokens, 25, 15) +
    scoreField(term, entry.locationTokens, 20, 12) +
    scoreField(term, entry.metaTokens, 12, 7) +
    scoreField(term, entry.descTokens, 10, 6)
  );
}

/**
 * Scores a photo against a user search query (AND semantics across terms,
 * with local thematic synonym expansion so e.g. "navidad" also surfaces Reyes/Belén/Cabalgata).
 * Returns 0 if the photo does not match all query terms; otherwise returns a positive relevance score.
 * Note: deliberately excludes `relatedArticles` to avoid tangential false positives.
 */
export function scorePhotoForQuery(entry: IndexedPhoto, rawQuery: string): number {
  const { normalizedQuery, terms } = extractQueryTerms(rawQuery);
  if (terms.length === 0) return 1;

  let totalScore = 0;

  for (const term of terms) {
    // Handle decade shortcuts like "50s", "60s", "1950s"
    const decadeKey = term.match(/^19(\d0)s$/) ? `${term.slice(2)}` : term;
    const decadeAliases = DECADE_SHORTCUTS[decadeKey];
    if (decadeAliases) {
      const matchedDecade = decadeAliases.some((alias) => entry.allText.includes(alias));
      if (!matchedDecade) return 0;
      totalScore += 20;
      continue;
    }

    let termScore = scoreSingleTerm(entry, term);

    // If no direct match, check local thematic synonyms (weighted at 65% so direct matches rank first)
    if (termScore === 0) {
      const synonyms = TOPIC_SYNONYMS[term];
      if (synonyms) {
        let bestSynScore = 0;
        for (const syn of synonyms) {
          const s = scoreSingleTerm(entry, syn);
          if (s > bestSynScore) bestSynScore = s;
        }
        termScore = Math.round(bestSynScore * 0.65);
      }
    }

    if (termScore === 0) return 0;
    totalScore += termScore;
  }

  // Exact phrase bonus in title
  if (terms.length > 1 && entry.titleNorm.includes(normalizedQuery)) {
    totalScore += 80;
  } else if (entry.titleNorm === normalizedQuery) {
    totalScore += 100;
  }

  return totalScore;
}

/**
 * Scores a photo against AI-expanded search terms (OR semantics with weighted relevance).
 */
export function scorePhotoForAiTerms(entry: IndexedPhoto, normalizedTerms: string[]): number {
  let score = 0;
  for (const rawTerm of normalizedTerms) {
    const term = normalizeSearchText(rawTerm);
    if (!term) continue;
    const subTerms = tokenize(term);
    if (subTerms.length === 1) {
      const t = subTerms[0];
      score +=
        scoreField(t, entry.titleTokens, 30, 18) +
        scoreField(t, entry.tagsTokens, 22, 12) +
        scoreField(t, entry.peopleTokens, 16, 10) +
        scoreField(t, entry.locationTokens, 14, 8) +
        scoreField(t, entry.descTokens, 8, 4);
    } else if (entry.allText.includes(term)) {
      score += entry.titleNorm.includes(term) ? 45 : 15;
    }
  }
  return score;
}
