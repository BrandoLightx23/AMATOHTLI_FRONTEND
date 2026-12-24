// El catálogo siempre viene de la API; una caída del servidor nunca carga datos ficticios.
const RAW_BASE = (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_BACKEND_URL || "").replace(/\/$/, "");
const API_BASE = RAW_BASE.endsWith("/api") ? RAW_BASE : RAW_BASE + "/api";
const SERVER_BASE = API_BASE.replace(/\/api$/, "");

export const apiUrl = (path) => `${API_BASE}/${path.replace(/^\//, "")}`;
// Base de la API para pasarla al mapa embebido (misma resolución que aquí).
export const apiBase = API_BASE;

export function mediaUrl(value) {
  if (!value || typeof value !== "string") return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/images/")) return `${SERVER_BASE}${value}`;
  return "";
}

// --- Fechas con años firmados -------------------------------------------------
// El backend sirve `year` firmado: negativo = a. C./BCE, positivo = d. C./CE,
// null = sin fecha confirmada. El año 0 no existe en el calendario histórico;
// en la API es el punto medio de un rango que cruza el cambio de era
// (p. ej. «200 a. C.–200 d. C.»), así que se muestra como «alrededor del
// cambio de era» / "around the turn of the era", nunca como «0 d. C.».
// Nunca se muestra el año crudo con signo («-2150»).
export function formatYear(year, lang = "es") {
  if (year == null || year === "" || !Number.isFinite(Number(year))) return null;
  const y = Math.trunc(Number(year));
  if (y < 0) return lang === "en" ? `${-y} BCE` : `${-y} a. C.`;
  if (y === 0) return lang === "en" ? "around the turn of the era" : "alrededor del cambio de era";
  return lang === "en" ? `${y} CE` : `${y} d. C.`;
}

const ROMAN = [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
export function romanNumeral(n) {
  let out = "";
  for (const [value, glyph] of ROMAN) while (n >= value) { out += glyph; n -= value; }
  return out;
}
export function englishOrdinal(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"}`;
}

// Etiqueta de siglo para un inicio de bloque (múltiplo de 100, p. ej. el
// resultado de Math.floor(year / 100) * 100). Bloques a. C.: -2200 cubre
// 2200–2101 a. C. = siglo XXII a. C.; -200 cubre 200–101 a. C. = siglo II
// a. C. Bloques d. C.: 100 cubre 100–199 d. C. = siglo II d. C.; el bloque 0
// cubre hasta 99 d. C. sin inventar un año cero (1–99 d. C.).
export function formatCentury(centuryStart, lang = "es") {
  if (centuryStart == null || centuryStart === "" || !Number.isFinite(Number(centuryStart))) return null;
  const start = Math.floor(Number(centuryStart) / 100) * 100;
  if (start < 0) {
    const n = -start / 100;
    const range = `${-start}–${-start - 99}`;
    return lang === "en"
      ? `${englishOrdinal(n)} century BCE (${range} BCE)`
      : `Siglo ${romanNumeral(n)} a. C. (${range} a. C.)`;
  }
  const n = start / 100 + 1;
  const range = start === 0 ? "1–99" : `${start}–${start + 99}`;
  return lang === "en"
    ? `${englishOrdinal(n)} century CE (${range} CE)`
    : `Siglo ${romanNumeral(n)} d. C. (${range} d. C.)`;
}

const ROMAN_VALUES = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
function parseRoman(text) {
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    const cur = ROMAN_VALUES[text[i]], next = ROMAN_VALUES[text[i + 1]] || 0;
    total += cur < next ? -cur : cur;
  }
  return total;
}

// La API devuelve `fecha` en español también con idioma=en (p. ej.
// «2300 a. C. – 2000 a. C.», «siglos 5–4 a. C.»). Para la ficha en inglés se
// localizan era, siglos y las fórmulas de datación recurrentes; el resto del
// texto del museo se respeta tal cual. En español solo se normaliza el
// espaciado de la era («a.C.» -> «a. C.»).
export function localizeDateText(text, lang = "es") {
  if (!text || typeof text !== "string") return text || "";
  if (lang !== "en") return text.replace(/\ba\.\s*C\./g, "a. C.").replace(/\bd\.\s*C\./g, "d. C.");
  let out = text;
  out = out.replace(/\bantes de siglo (\d+)/gi, (_, n) => `before the ${englishOrdinal(+n)} century`);
  out = out.replace(/\bsiglos (\d+)\s*[–-]\s*(\d+)/gi, (_, a, b) => `${englishOrdinal(+a)}–${englishOrdinal(+b)} century`);
  out = out.replace(/\bsiglo (\d+)/gi, (_, n) => `${englishOrdinal(+n)} century`);
  out = out.replace(/\bsiglo ([IVXLCDM]+)\b/g, (_, r) => `${englishOrdinal(parseRoman(r))} century`);
  out = out.replace(/\ba\.\s*C\./g, "BCE").replace(/\bd\.\s*C\./g, "CE");
  const phrases = [
    [/\bantes de\b/gi, "before"],
    [/\bdespués de\b/gi, "after"],
    [/\balrededor de\b/gi, "around"],
    [/\bhacia\b/gi, "circa"],
    [/\bDesde\b/g, "From"],
    [/Horizonte Medio/g, "Middle Horizon"],
    [/Horizonte Tardío/g, "Late Horizon"],
    [/Periodo Intermedio Temprano/g, "Early Intermediate Period"],
    [/Periodo Intermedio Tardío/g, "Late Intermediate Period"],
    [/primera mitad del primer milenio/gi, "first half of the first millennium"],
    [/\bmilenio\b/gi, "millennium"],
    [/fecha por radiocarbono, 95% probabilidad/gi, "radiocarbon date, 95% probability"],
    [/fecha por termoluminiscencia del núcleo de fundición/gi, "thermoluminescence date of the casting core"],
    [/fecha por termoluminiscencia/gi, "thermoluminescence date"],
  ];
  for (const [re, replacement] of phrases) out = out.replace(re, replacement);
  return out;
}

const regions = {
  Mexico: "mesoamerica", Guatemala: "mesoamerica", Belize: "mesoamerica",
  "Costa Rica": "centralAmerica", Honduras: "centralAmerica", Nicaragua: "centralAmerica",
  Panama: "centralAmerica", "El Salvador": "centralAmerica",
  Peru: "andes", Bolivia: "andes", Ecuador: "andes",
  Colombia: "northSouth", Brazil: "northSouth",
};

export function normalizePiece(object, lang = "es") {
  const unknown = lang === "en" ? "Not recorded" : "No registrado";
  return {
    id: String(object.id),
    title: object.titulo || unknown,
    culture: object.estilo_cultura || "Desconocida",
    cultureOriginal: object.culturaOriginal || "",
    cultureMuseum: object.culturaMuseo || "",
    otherNames: object.otras_denominaciones || "",
    type: object.tipo_objeto || "",
    country: object.pais || "Desconocido",
    region: regions[object.pais] || "unknown",
    // Materiales canónicos del backend (lib/materials.js): el filtro usa
    // esta lista; materialText es la frase de exhibición ya normalizada.
    materials: Array.isArray(object.materiales) && object.materiales.length
      ? object.materiales : [object.material_tecnica || unknown],
    techniques: Array.isArray(object.tecnicas) ? object.tecnicas : [],
    materialOriginal: object.materialOriginal || object.material_original || "",
    materialText: object.material_tecnica || unknown,
    year: object.year == null || object.year === "" || !Number.isFinite(Number(object.year)) ? null : Number(object.year),
    // Fecha de ficha: texto del catálogo localizado; si falta pero hay año
    // firmado (incluido 0), se formatea con era en vez de decir «sin fecha».
    date: localizeDateText(object.fecha || object.yearRaw || "", lang)
      || formatYear(object.year, lang)
      || (lang === "en" ? "No confirmed date" : "Sin fecha confirmada"),
    dateMuseum: object.fechaMuseo || "",
    place: object.lugar_origen || unknown,
    findSpot: object.lugarHallazgo || "",
    regionName: object.region || "",
    desc: object.descripcionCompleta || object.descripcionMuseo || object.descripcion || "",
    descMuseum: object.descripcionMuseo || "",
    size: object.dimensiones || unknown,
    inventory: object.numero_inventario || unknown,
    museumKey: object.claveMuseo || "",
    credits: object.creditos || "",
    author: object.autor || unknown,
    collection: object.coleccion_nombre || "",
    coleccionId: object.coleccion_id ?? null,
    museumUrl: object.urlMuseo || object.url_objeto || "",
    // Solo URL real de la página en Commons; nunca se fabrica desde el título.
    commonsUrl: /^https:\/\/commons\.wikimedia\.org\//.test(object.commonsPageUrl || "") ? object.commonsPageUrl : "",
    wikidataQid: object.wikidataQid || "",
    image: mediaUrl(object.localImage) || mediaUrl(object.url),
    thumbnail: mediaUrl(object.thumbnail) || mediaUrl(object.localImage) || mediaUrl(object.url),
    coordinates: object.coordinates,
    locationPrecision: object.ubicacionPrecision || null,
  };
}

export async function loadCollections(lang, signal) {
  const response = await fetch(apiUrl(`colecciones?idioma=${encodeURIComponent(lang)}`), { signal });
  if (!response.ok) throw new Error(`API HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("La API no entregó las colecciones");
  return data;
}

export async function loadCatalog(lang, signal) {
  const response = await fetch(apiUrl(`objects?idioma=${encodeURIComponent(lang)}`), { signal });
  if (!response.ok) throw new Error(`API HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data.archivos) || data.total !== data.archivos.length) {
    throw new Error("La API no entregó el catálogo completo");
  }
  return data.archivos.map((object) => normalizePiece(object, lang));
}

// Bloques de contexto de la línea de tiempo. «origins» reúne todo lo
// anterior a 100 d. C. (incluidas dataciones a. C. de varios milenios), así
// que lleva un texto general (eraDesc.origins) y no un siglo concreto.
export const blockCenturies = {
  origins: ["origins"],
  first: ["100", "200", "300", "400"],
  second: ["500", "600", "700", "800", "900"],
  third: ["1000", "1100", "1200"],
  fourth: ["1300", "1400", "1500"],
  undated: ["unknown"],
};

// Posiciones culturales aproximadas sobre la ilustración existente del continente.
const countryPins = {
  Mexico: [39, 35, 0, 0], Guatemala: [47, 39, 22, -25],
  "Costa Rica": [51, 42, -35, 25], Colombia: [61, 45, 35, -8],
  Ecuador: [54, 51, -36, 20], Peru: [57, 58, -16, 50],
  Bolivia: [66, 63, 36, 28], Brazil: [72, 53, 35, 0],
};

export function catalogPins(pieces) {
  return Object.entries(countryPins).flatMap(([country, [x, y, dx, dy]]) => {
    const matches = pieces.filter((p) => p.country === country);
    return matches.length ? [{ x, y, dx, dy, id: matches[0].id, count: matches.length }] : [];
  });
}

// Buscador por metadatos: la descripción templada ya no se sirve
// (normalización 2026-12-14), así que se indexan los campos directos.
export const normalizeSearchText = (value) =>
  String(value ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function pieceSearchText(piece, extra = []) {
  return normalizeSearchText([
    piece.title, piece.culture, piece.cultureOriginal, piece.cultureMuseum,
    piece.otherNames, piece.type, ...(piece.materials || []), ...(piece.techniques || []), piece.materialText, piece.materialOriginal,
    piece.inventory, piece.museumKey, piece.collection, piece.country,
    piece.place, piece.findSpot, piece.regionName, piece.date, piece.dateMuseum,
    piece.author, piece.credits, piece.desc, piece.descMuseum, ...extra,
  ].join(" "));
}
export function matchesPieceQuery(piece, query, extra = []) {
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const haystack = pieceSearchText(piece, extra);
  return tokens.every((token) => haystack.includes(token));
}
