// Mapa 2D ligero (Canvas, sin WebGL) para teléfonos y accesibilidad.
// Ocupa el mismo espacio que el modo 3D: mapa a pantalla completa de la
// sección con el mismo contenedor de filtros del 3D flotando a la
// izquierda (panel Explorar: búsqueda, vista general, época, zona,
// material, colección, lista de piezas y pie de cobertura). En teléfono
// (≤760px, igual que el 3D) el mapa va arriba (44% del alto) siempre
// visible y los filtros debajo en flujo normal, con scroll interno del
// panel: nada tapa el mapa. Base visual:
// el mapa del front anterior (países de América coloreados, leyenda
// flotante «Regiones» con conteos) recoloreado con la paleta actual.
// Elementos del mapa 3D: costas Natural Earth en proyección Equal Earth,
// mundo atenuado, ríos/lagos, arcos a museos y sello cartográfico. Las
// fronteras actuales son solo referencia de navegación en este modo 2D;
// el mapa 3D no las usa.
// Datos: /mapa/map-data.js (costas) y /mapa/countries-data.js (países
// Natural Earth admin-0 simplificados), compartidos como archivos
// estáticos en publicDir.
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { matchesPieceQuery } from "./catalog.js";
import { X, Info, ChevronDown, Maximize, Minimize } from "lucide-react";
import "./map2d.css";

const DEG = Math.PI / 180;
const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796;
// Equal Earth centrado en 90°O, igual que el mapa 3D; este a la derecha.
export function project(lat, lon) {
  const theta = Math.asin((Math.sqrt(3) / 2) * Math.sin(lat * DEG));
  const t2 = theta * theta, t6 = t2 * t2 * t2;
  const denom = A1 + 3 * A2 * t2 + 7 * A3 * t6 + 9 * A4 * t6 * t2;
  const x = ((2 * Math.sqrt(3)) / 3) * ((lon + 90) * DEG) * Math.cos(theta) / denom;
  const y = -(A1 * theta + A2 * theta ** 3 + A3 * theta ** 7 + A4 * theta ** 9);
  return [x, y];
}
// Inversa de project(): para saber qué país se tocó en el canvas.
export function unproject(x, y) {
  let theta = -y / A1;
  for (let i = 0; i < 6; i++) {
    const t2 = theta * theta, t6 = t2 * t2 * t2;
    const f = A1 * theta + A2 * theta ** 3 + A3 * theta ** 7 + A4 * theta ** 9 + y;
    const df = A1 + 3 * A2 * t2 + 7 * A3 * t6 + 9 * A4 * t6 * t2;
    theta -= f / df;
  }
  const t2 = theta * theta, t6 = t2 * t2 * t2;
  const denom = A1 + 3 * A2 * t2 + 7 * A3 * t6 + 9 * A4 * t6 * t2;
  const sinLat = Math.max(-1, Math.min(1, Math.sin(theta) / (Math.sqrt(3) / 2)));
  const lat = Math.asin(sinLat) / DEG;
  let lon = (x * denom / (((2 * Math.sqrt(3)) / 3) * Math.cos(theta))) / DEG - 90;
  lon = ((lon + 540) % 360) - 180;
  return [lat, lon];
}

const ZONES = ["Mesoamérica", "Caribe", "Área Intermedia", "Andes", "Amazonía"];
const ZONE_EN = { "Mesoamérica": "Mesoamerica", "Caribe": "Caribbean", "Área Intermedia": "Intermediate Area", "Andes": "Andes", "Amazonía": "Amazonia" };
const ZONE_COORDS = { "Mesoamérica": [21, -100], "Caribe": [19.5, -69], "Área Intermedia": [7, -78], "Andes": [-15, -74], "Amazonía": [-5, -56] };
// Zonas culturales editoriales aproximadas, nunca fronteras geográficas.
// Solo se usan para asignar cada pieza a una zona (filtro del panel);
// ya no se dibujan sobre la base de países.
const ZONE_POLYGONS = {
  "Mesoamérica": [[25,-108],[26,-104],[24,-99],[23,-94],[22,-90],[21,-86],[18,-86],[16,-89],[13,-88],[11,-86],[9,-84],[10,-88],[11,-92],[13,-96],[17,-103],[21,-108]],
  "Caribe": [[25,-87],[25,-83],[24,-79],[23,-75],[22,-72],[20,-67],[19,-63],[16,-60],[13,-60],[11,-64],[11,-70],[13,-76],[16,-82],[21,-86]],
  "Área Intermedia": [[14,-89],[14,-85],[12,-82],[10,-80],[8,-78],[6,-77],[4,-79],[1,-80],[-2,-81],[-4,-80],[-3,-77],[0,-74],[4,-72],[8,-71],[11,-73],[13,-78]],
  "Andes": [[9,-78],[6,-77],[3,-79],[-1,-81],[-7,-81],[-12,-79],[-18,-76],[-24,-72],[-30,-72],[-36,-73],[-43,-75],[-50,-76],[-54,-73],[-53,-68],[-46,-68],[-40,-68],[-34,-67],[-29,-64],[-24,-63],[-18,-64],[-13,-65],[-7,-68],[-2,-71],[3,-73],[7,-75]],
  "Amazonía": [[5,-79],[4,-75],[2,-72],[3,-67],[4,-61],[3,-55],[2,-49],[-2,-48],[-5,-49],[-8,-51],[-11,-54],[-14,-57],[-17,-60],[-17,-65],[-13,-69],[-9,-74],[-4,-77],[0,-79]],
};
// Paleta de países: familia terrosa del front (salvia, verde profundo,
// teal, dorado, terracota, óxido, arena, oliva), vecinos distinguibles
// sin arcoíris. Solo se colorean países con piezas en el catálogo; el
// resto queda beige atenuado como en el mapa anterior.
const COUNTRY_COLORS = {
  MEX: "#a9bd97", GTM: "#5f7d5a", BLZ: "#4f8a80", HND: "#c9a45c",
  SLV: "#ab533b", NIC: "#c07a52", CRI: "#8a9a5b", PAN: "#6d8f8a",
  COL: "#bb7f63", ECU: "#7d9b76", PER: "#bd9a55", BOL: "#cdb287",
  BRA: "#9db894", VEN: "#d3b98a", GUY: "#4f8a80", SUR: "#c07a52",
  CHL: "#c07a52", ARG: "#d8c49c", PRY: "#8a9a5b", URY: "#6d8f8a",
  CUB: "#c9a45c", DOM: "#c07a52", HTI: "#5f7d5a", JAM: "#ab533b",
  BHS: "#6d8f8a", TTO: "#c9a45c", PRI: "#8a9a5b",
};
const COUNTRY_FALLBACK = ["#a9bd97", "#c9a45c", "#7d9b76", "#c07a52", "#6d8f8a", "#cdb287"];
// Nombre de país del catálogo (campo pais, en inglés) -> ISO 3166-1 alfa-3
// de countries-data.js. Incluye variantes en español por si la API cambia.
const COUNTRY_ISO = {
  "mexico": "MEX", "guatemala": "GTM", "belize": "BLZ", "belice": "BLZ",
  "honduras": "HND", "el salvador": "SLV", "nicaragua": "NIC",
  "costa rica": "CRI", "panama": "PAN", "colombia": "COL",
  "ecuador": "ECU", "peru": "PER", "bolivia": "BOL", "brazil": "BRA",
  "brasil": "BRA", "chile": "CHL", "argentina": "ARG", "venezuela": "VEN",
  "paraguay": "PRY", "uruguay": "URY", "guyana": "GUY", "suriname": "SUR",
  "surinam": "SUR", "cuba": "CUB", "haiti": "HTI", "dominican republic": "DOM",
  "republica dominicana": "DOM", "puerto rico": "PRI", "jamaica": "JAM",
  "bahamas": "BHS", "trinidad and tobago": "TTO", "trinidad y tobago": "TTO",
  "united states": "USA", "estados unidos": "USA", "canada": "CAN",
};
const normCountry = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
export const countryIsoOf = (country) => COUNTRY_ISO[normCountry(country)] || null;
// Coordenadas de museos: consenso Wikidata/Wikipedia, verificadas 2026-12-12.
const MUSEUMS = [
  [/rietberg/i, "Museum Rietberg", "Zúrich", "Zurich", 47.35892, 8.53025],
  [/metropolitan|\bmet\b/i, "Metropolitan Museum of Art", "Nueva York", "New York", 40.77944, -73.96324],
  [/cleveland/i, "Cleveland Museum of Art", "Cleveland", "Cleveland", 41.50889, -81.61167],
  [/lacma|los angeles|los ángeles/i, "LACMA", "Los Ángeles", "Los Angeles", 34.06393, -118.35923],
  [/birmingham/i, "Birmingham Museum of Art", "Birmingham", "Birmingham", 33.52222, -86.81007],
  [/bern/i, "Bernisches Historisches Museum", "Berna", "Bern", 46.94297, 7.44930],
];
// Respaldo si la API no trae ubicacionPrecision: centroides de país
// antiguos que el backend sustituía sin coordenadas propias.
const CENTROIDS = [[-75.0152,-9.19],[-74.2973,4.5709],[-78.1834,-1.8312],[-63.5887,-16.2902],[-51.9253,-14.235],[-83.7534,9.7489],[-90.2308,15.7835],[-88.4976,17.1899],[-86.2419,15.1999],[-88.8965,13.7942],[-85.2072,12.8654],[-80.7821,8.538],[-102.5528,23.6345]];

function pointInPolygon(lat, lon, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const zoneArea = (poly) => Math.abs(poly.reduce((s, [y, x], i) => {
  const [ny, nx] = poly[(i + 1) % poly.length]; return s + x * ny - nx * y;
}, 0) / 2);
const ZONE_AREAS = Object.fromEntries(ZONES.map((z) => [z, zoneArea(ZONE_POLYGONS[z])]));
function zoneFor(lat, lon, country, culture) {
  if (lat != null && lon != null) {
    const hits = ZONES.filter((z) => pointInPolygon(lat, lon, ZONE_POLYGONS[z]));
    if (hits.length) return hits.sort((a, b) => ZONE_AREAS[a] - ZONE_AREAS[b])[0];
  }
  const c = (country || "").toLowerCase(), cu = (culture || "").toLowerCase();
  if (/puerto rico|cuba|dominicana|hait|jamaica|bahamas|trinidad|caribe/.test(c) || /ta[ií]no/.test(cu)) return "Caribe";
  if (/mexico|méxico|guatemala|belize|belice|honduras|el salvador|nicaragua/.test(c)) return "Mesoamérica";
  if (/costa rica|panama|panamá|colombia|ecuador/.test(c)) return "Área Intermedia";
  if (/peru|perú|bolivia|chile|argentina/.test(c)) return "Andes";
  if (/brazil|brasil/.test(c)) return "Amazonía";
  return null;
}
// Años firmados: negativo = a. C./BCE y 0 = rango que cruza el cambio de
// era; ambos caen en «Orígenes» (antes de 100 d. C.). Sin año, una fecha
// a. C./BCE también es orígenes, no «sin fecha».
function epochOf(p) {
  if (p.year != null) {
    if (p.year < 100) return "origins";
    if (p.year < 500) return "first";
    if (p.year < 1000) return "second";
    if (p.year < 1300) return "third";
    return "fourth";
  }
  if (/a\.\s*c\.|antes de cristo|\bbce\b|\bbc\b/i.test(p.date || "")) return "origins";
  return "undated";
}
const hashCode = (str) => { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h); };

export function derivePiece(p) {
  const coords = Array.isArray(p.coordinates) && p.coordinates.length === 2 ? p.coordinates : null;
  let lon = coords ? Number(coords[0]) : null, lat = coords ? Number(coords[1]) : null;
  if (lat != null && (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)) { lat = null; lon = null; }
  // Precisión honesta del backend: registrada = sitio nombrado;
  // region/pais = centroide aproximado (anillo hueco + dispersión).
  const precision = p.locationPrecision
    || (lat != null && CENTROIDS.some(([clon, clat]) => Math.abs(clon - lon) < 1e-4 && Math.abs(clat - lat) < 1e-4) ? "pais" : null);
  const approx = lat != null && (precision === "region" || precision === "pais");
  let displayLat = lat, displayLon = lon;
  if (approx) {
    // Dispersión determinista según precisión: región más cerrada que país,
    // para que centroides compartidos no se apilen en un solo punto.
    const h = hashCode(String(p.id)), ang = (h % 628) / 100;
    const rad = precision === "region" ? 0.16 + ((h >> 4) % 40) / 100 : 0.5 + ((h >> 4) % 85) / 100;
    displayLat = lat + Math.sin(ang) * rad * 0.7;
    displayLon = lon + Math.cos(ang) * rad;
  }
  const museumHit = MUSEUMS.find(([re]) => re.test(p.collection || ""));
  return {
    ...p, lat, lon, displayLat, displayLon, approx, precision,
    zone: zoneFor(lat, lon, p.country, p.culture),
    epoch: epochOf(p),
    countryId: countryIsoOf(p.country),
    museum: museumHit ? { name: museumHit[1], cityEs: museumHit[2], cityEn: museumHit[3], lat: museumHit[4], lon: museumHit[5] } : null,
  };
}

let geoPromise = null;
function fetchModule(url) {
  return (async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const code = await res.text();
    const blobUrl = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    try {
      return await import(/* @vite-ignore */ blobUrl);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  })();
}
function loadGeo() {
  if (!geoPromise) {
    // map-data.js y countries-data.js viven en publicDir
    // (amatohtli/public/mapa); el primero lo comparte el iframe 3D.
    // Vite prohíbe importar archivos de /public: en dev su middleware
    // intercepta la petición del módulo aunque el especificador se
    // construya en runtime con @vite-ignore. Por eso se descargan como
    // texto con fetch (GET normal, servido desde publicDir en dev y
    // build, misma base que el src del iframe 3D) y se importan desde
    // un Blob URL; ambos son datos puros, sin imports propios, así que
    // el blob no rompe rutas relativas. Sin duplicar los datos en el
    // bundle. La promesa se cachea: alternar 2D/3D no vuelve a
    // descargarlos; si falla, se limpia para reintentar.
    const base = `${import.meta.env.BASE_URL}mapa/`;
    geoPromise = Promise.all([
      fetchModule(`${base}map-data.js`),
      fetchModule(`${base}countries-data.js`),
    ]).then(([geo, countries]) => ({ ...geo, countries: countries.countries }))
      .catch((e) => { geoPromise = null; throw e; });
  }
  return geoPromise;
}
function pathOf(polygons) {
  const path = new Path2D();
  for (const poly of polygons) {
    poly.forEach(([lat, lon], i) => {
      const [x, y] = project(lat, lon);
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
    });
    path.closePath();
  }
  return path;
}

// Encuadre de la vista general, con la composición del mapa 3D: de
// México a Argentina, sin Alaska/Canadá ni la Patagonia austral, que
// en el 3D quedan atenuados/fuera de cuadro. El ajuste es por altura
// (el bbox es más alto que ancho y el área libre, panorámica), así que
// cada grado de latitud de más achica el continente y deja océano y
// mundo atenuado —África— ocupando los lados: 33°N..37°S mantiene
// Tijuana y Buenos Aires dentro con el continente lo más grande
// posible sin cortes.
const FIT_BOUNDS = { latN: 33, latS: -37, lonW: -124, lonE: -34 };
const fitBboxOf = (bounds) => {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (let i = 0; i <= 40; i++) {
    const f = i / 40;
    const lon = bounds.lonW + (bounds.lonE - bounds.lonW) * f;
    const lat = bounds.latS + (bounds.latN - bounds.latS) * f;
    for (const [la, lo] of [[bounds.latN, lon], [bounds.latS, lon], [lat, bounds.lonW], [lat, bounds.lonE]]) {
      const [x, y] = project(la, lo);
      if (x < x1) x1 = x; if (x > x2) x2 = x;
      if (y < y1) y1 = y; if (y > y2) y2 = y;
    }
  }
  return { x1, y1, x2, y2 };
};
const FIT_BBOX = fitBboxOf(FIT_BOUNDS);
// Solo escritorio: hasta 41°S para que el sur argentino no quede
// cortado en el borde inferior del lienzo (con 37°S la tierra seguía
// dibujándose fuera de cuadro y se veía truncada). El encuadre móvil
// aprobado conserva FIT_BBOX tal cual.
const FIT_BBOX_DESKTOP = fitBboxOf({ ...FIT_BOUNDS, latS: -41 });

const EPOCHS = ["all", "origins", "first", "second", "third", "fourth", "undated"];
const ALL = "all";

// Pantalla compacta: teléfono en vertical (≤760px, mismo corte que el
// 3D) o en horizontal con poco alto (el ancho supera 760px al rotar,
// así que el corte por ancho solo no basta para que se vea legible).
const COMPACT_QUERY = "(max-width: 760px), (orientation: landscape) and (max-height: 500px)";
// Claves compartidas con el mapa 3D (amatohtli/public/mapa/app.js):
// ocultar panel/sello en un modo se recuerda en el otro.
const PANEL_KEY = "amatohtli-map-panel";
const STAMP_KEY = "amatohtli-map-stamp";
function storedBool(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : v === "1";
  } catch { return fallback; }
}

export default function Map2D({ pieces, status, lang, t, onOpenPiece, onRetryCatalog, externalPieceId, onExternalConsumed }) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const [geo, setGeo] = useState(null);
  const [geoError, setGeoError] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState(null); // {k, x, y} pantalla = proyecto*k + (x,y)
  const [epoch, setEpoch] = useState(ALL);
  const [zone, setZone] = useState(ALL);
  const [material, setMaterial] = useState(ALL);
  const [collection, setCollection] = useState(ALL);
  const [country, setCountry] = useState(ALL); // ISO alfa-3 o ALL
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  // Leyenda Regiones: abierta en escritorio, colapsada en teléfono para
  // no tapar el mapa (mismo corte móvil que el panel del 3D: 760px).
  const [legendOpen, setLegendOpen] = useState(
    () => typeof window === "undefined" || window.matchMedia("(min-width: 761px)").matches);
  // Panel Explorar, como en el 3D: abierto por defecto y ocultable en
  // ambos tamaños (‹/× y píldora «Explorar» para recuperarlo). En
  // teléfono va debajo del mapa; al ocultarlo el mapa toma todo el
  // alto de la sección. La elección se recuerda y se comparte con el
  // modo 3D (misma clave en localStorage; el evento storage sincroniza
  // el iframe y esta app sin recargar).
  const [panelOpen, setPanelOpenState] = useState(() => storedBool(PANEL_KEY, true));
  const setPanelOpen = useCallback((open) => {
    setPanelOpenState(open);
    try { localStorage.setItem(PANEL_KEY, open ? "1" : "0"); } catch { /* sin storage */ }
  }, []);
  // Sello cartográfico: expandido en escritorio, colapsado a un icono
  // ⓘ en pantalla chica (en la franja móvil tapaba el diorama/mapa).
  // Elección recordada y compartida con el 3D, igual que el panel.
  const [stampOpen, setStampOpenState] = useState(() =>
    storedBool(STAMP_KEY, typeof window === "undefined" || !window.matchMedia(COMPACT_QUERY).matches));
  const setStampOpen = useCallback((open) => {
    setStampOpenState(open);
    try { localStorage.setItem(STAMP_KEY, open ? "1" : "0"); } catch { /* sin storage */ }
  }, []);
  // Pantalla completa tipo video: Fullscreen API sobre todo el
  // componente (mapa + panel ocultable dentro); si el navegador la
  // deniega, pseudo-pantalla completa con CSS fijo a la ventana.
  const rootRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const exitFullscreen = useCallback(() => {
    setPseudoFullscreen(false);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }, []);
  const toggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement || pseudoFullscreen) { exitFullscreen(); return; }
    const el = rootRef.current;
    if (el?.requestFullscreen) {
      // Con opciones primero; si el navegador las rechaza (p. ej.
      // navigationUI no soportado), reintentar la llamada simple antes
      // de caer a pseudo-pantalla completa: la API real es la que
      // garantiza cubrir también el encabezado del sitio.
      try { await el.requestFullscreen({ navigationUI: "hide" }); return; }
      catch { /* sigue al reintento simple */ }
      if (!window.matchMedia(COMPACT_QUERY).matches) {
        try { await el.requestFullscreen(); return; }
        catch { /* denegada: cae a pseudo-pantalla completa */ }
      }
    }
    setPseudoFullscreen(true);
  }, [pseudoFullscreen, exitFullscreen]);
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);
  // Pseudo-pantalla completa: clase en body para que el CSS de
  // escritorio pueda desrecortar el ancestro (main con overflow:clip
  // recortaba el elemento fijo a la caja bajo el encabezado, que
  // seguía visible) y ocultar el encabezado. En móvil la clase no
  // tiene reglas asociadas: el comportamiento aprobado no cambia.
  useEffect(() => {
    if (!window.matchMedia(COMPACT_QUERY).matches)
      document.body.classList.toggle("map2d-pseudo-fs-on", pseudoFullscreen);
    return () => document.body.classList.remove("map2d-pseudo-fs-on");
  }, [pseudoFullscreen]);
  useEffect(() => {
    if (!pseudoFullscreen) return;
    const compact = window.matchMedia(COMPACT_QUERY).matches;
    const onKey = (e) => {
      if (e.key === "Escape" || (!compact && e.key === "Esc")) {
        if (!compact) e.preventDefault();
        setPseudoFullscreen(false);
      }
    };
    // En escritorio se escucha en captura sobre document: si el foco
    // quedó en un control que detiene la propagación (select, buscador)
    // o en el canvas, Esc debe salir igual del pseudo-fullscreen. En
    // móvil se conserva el listener original en window.
    const target = compact ? window : document;
    target.addEventListener("keydown", onKey, !compact);
    return () => target.removeEventListener("keydown", onKey, !compact);
  }, [pseudoFullscreen]);
  // Sincronía con el modo 3D (iframe, mismo origen): si allá se oculta
  // el panel o el sello, aquí se refleja al alternar sin recargar.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === PANEL_KEY && e.newValue != null) setPanelOpenState(e.newValue === "1");
      if (e.key === STAMP_KEY && e.newValue != null) setStampOpenState(e.newValue === "1");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const searchRef = useRef(null);
  const pointers = useRef(new Map());
  // Hasta que el visitante mueve el mapa, la vista general se reajusta
  // en cada resize (la primera medición puede llegar con la sección aún
  // asentándose y dejar el encuadre cortado).
  const viewTouched = useRef(false);
  // Último estado de pantalla completa visto por el ResizeObserver,
  // para detectar la transición entrar/salir y reescalar en escritorio.
  const lastFs = useRef(false);
  const pinch = useRef(null);
  const dragged = useRef(false);

  const data = useMemo(() => pieces.map(derivePiece), [pieces]);
  const stats = useMemo(() => ({
    total: data.length,
    located: data.filter((d) => d.lat != null).length,
    approx: data.filter((d) => d.approx).length,
  }), [data]);
  const epochCounts = useMemo(() => {
    const c = {}; for (const d of data) c[d.epoch] = (c[d.epoch] || 0) + 1; return c;
  }, [data]);
  const zoneCounts = useMemo(() => {
    const c = {}; for (const d of data) if (d.zone) c[d.zone] = (c[d.zone] || 0) + 1; return c;
  }, [data]);
  const materials = useMemo(() => [...data.reduce((m, d) => { (d.materials || []).forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return m; }, new Map())].sort((a, b) => b[1] - a[1]).map(([v]) => [v, v]), [data]);
  const collections = useMemo(() => [...new Set(data.map((d) => d.collection).filter(Boolean))], [data]);
  // Países con piezas en el catálogo (leyenda estable) y piezas sin país
  // registrado, que no cuentan en ningún país de la leyenda.
  const catalogCountries = useMemo(() => {
    const c = {};
    for (const d of data) if (d.countryId) c[d.countryId] = (c[d.countryId] || 0) + 1;
    return c;
  }, [data]);
  const unknownCountry = useMemo(() => data.filter((d) => !d.countryId).length, [data]);
  const countryMeta = useMemo(() => {
    const meta = {};
    for (const c of geo?.countries || []) meta[c.id] = c;
    return meta;
  }, [geo]);
  const countryName = useCallback((id) => {
    const meta = countryMeta[id];
    if (!meta) return id;
    return lang === "en" ? meta.name : meta.es;
  }, [countryMeta, lang]);
  const countryColor = useCallback((id) =>
    COUNTRY_COLORS[id] || COUNTRY_FALLBACK[hashCode(id) % COUNTRY_FALLBACK.length], []);

  // Filtros sin el de país: los conteos de la leyenda respetan época,
  // zona, material, colección y búsqueda, pero no el país elegido, para
  // poder cambiar de país sin que los demás caigan a cero.
  const baseFiltered = useMemo(() => {
    return data.filter((d) =>
      (epoch === ALL || d.epoch === epoch) &&
      (zone === ALL || d.zone === zone) &&
      (material === ALL || (d.materials || []).includes(material)) &&
      (collection === ALL || d.collection === collection) &&
      matchesPieceQuery(d, search, [d.zone || "", d.museum?.name || "",
        d.countryId ? countryName(d.countryId) : ""]));
  }, [data, epoch, zone, material, collection, search, countryName]);
  const countryCounts = useMemo(() => {
    const c = {};
    for (const d of baseFiltered) if (d.countryId) c[d.countryId] = (c[d.countryId] || 0) + 1;
    return c;
  }, [baseFiltered]);
  const legendCountries = useMemo(() =>
    Object.keys(catalogCountries).sort((a, b) =>
      (catalogCountries[b] - catalogCountries[a]) || countryName(a).localeCompare(countryName(b))),
  [catalogCountries, countryName]);
  const filtered = useMemo(() =>
    country === ALL ? baseFiltered : baseFiltered.filter((d) => d.countryId === country),
  [baseFiltered, country]);
  const selected = data.find((d) => d.id === selectedId) || null;
  const zoneName = (z) => (lang === "en" ? ZONE_EN[z] : z);
  const epochLabel = (id) => ({
    all: t("map2d.allEpochs"), origins: t("map2d.epochOrigins"),
    first: `100–499 ${lang === "en" ? "CE" : "d. C."}`,
    second: `500–999 ${lang === "en" ? "CE" : "d. C."}`,
    third: `1000–1299 ${lang === "en" ? "CE" : "d. C."}`,
    fourth: lang === "en" ? "From 1300 CE" : "Desde 1300 d. C.",
    undated: t("map2d.epochUndated"),
  }[id]);

  const load = useCallback(() => {
    setGeoError(false);
    loadGeo().then(setGeo).catch(() => setGeoError(true));
  }, []);
  useEffect(load, [load]);

  const paths = useMemo(() => {
    if (!geo) return null;
    const rivers = new Path2D();
    for (const [name, coords] of geo.riverPaths) {
      if (name === "Missouri" || name === "Mississippi") continue;
      coords.forEach(([lat, lon], i) => {
        const [x, y] = project(lat, lon);
        if (i === 0) rivers.moveTo(x, y); else rivers.lineTo(x, y);
      });
    }
    const graticule = new Path2D();
    for (let lon = -240; lon <= 60; lon += 30)
      for (let lat = -84; lat <= 84; lat += 3) {
        const [x, y] = project(lat, lon);
        if (lat === -84) graticule.moveTo(x, y); else graticule.lineTo(x, y);
      }
    for (let lat = -60; lat <= 60; lat += 30)
      for (let lon = -270; lon <= 90; lon += 3) {
        const [x, y] = project(lat, lon);
        if (lon === -270) graticule.moveTo(x, y); else graticule.lineTo(x, y);
      }
    const countries = (geo.countries || []).map((c) => {
      let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
      for (const poly of c.polys) for (const [lat, lon] of poly) {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
      }
      return { ...c, path: pathOf(c.polys), bbox: [minLat, minLon, maxLat, maxLon] };
    });
    return {
      world: pathOf(geo.worldPolygons),
      america: pathOf(geo.americaPolygons),
      lakes: pathOf(geo.lakePolygons),
      caspian: pathOf(geo.worldWaterPolygons),
      rivers, graticule, countries,
    };
  }, [geo]);

  // Centro útil de la vista: en escritorio el panel Explorar flota a la
  // izquierda (408px + márgenes, igual que el 3D), así que América se
  // encuadra en el espacio libre a su derecha; en teléfono el área
  // medida es solo la franja del mapa (arriba), con los filtros debajo.
  // Área útil con márgenes: a la izquierda el panel Explorar flotante
  // (408px + márgenes, igual que el 3D); arriba/abajo respiro para el
  // sello, la leyenda y la pista. La barra de alternancia 2D/3D ya está
  // fuera de esta área (la sección es flex y el mapa ocupa el resto).
  const viewCenter = useCallback((w, h) => {
    const compact = typeof window !== "undefined" && window.matchMedia(COMPACT_QUERY).matches;
    if (!compact && panelOpen) {
      const left = 23 + Math.min(408, w - 46) + 20;
      const right = w - 24, top = 18, bottom = h - 30;
      return { cx: (left + right) / 2, cy: (top + bottom) / 2, availW: right - left, availH: bottom - top };
    }
    if (compact) {
      const top = 8, bottom = h - 8; // franja del mapa; filtros debajo o a la derecha
      return { cx: w / 2, cy: (top + bottom) / 2, availW: w - 16, availH: bottom - top };
    }
    const top = 18, bottom = h - 30;
    return { cx: w / 2, cy: (top + bottom) / 2, availW: w - 48, availH: bottom - top };
  }, [panelOpen]);

  const fitView = useCallback((w, h) => {
    const compact = typeof window !== "undefined" && window.matchMedia(COMPACT_QUERY).matches;
    const { x1, y1, x2, y2 } = compact ? FIT_BBOX : FIT_BBOX_DESKTOP;
    const { cx, cy, availW, availH } = viewCenter(w, h);
    const k = Math.min(availW / (x2 - x1), availH / (y2 - y1));
    return { k, x: cx - ((x1 + x2) / 2) * k, y: cy - ((y1 + y2) / 2) * k };
  }, [viewCenter]);

  const resetView = useCallback(() => {
    viewTouched.current = false;
    setView(fitView(size.w, size.h));
    setSelectedId(null);
  }, [fitView, size]);

  useEffect(() => {
    if (!wrapRef.current) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width < 10 || height < 10) return; // oculto al alternar a 3D
      // Transición de pantalla completa (real o pseudo) solo en
      // escritorio: el comportamiento móvil no se toca. Sin reescalar,
      // una vista ya movida a mano conservaría la escala de la sección
      // y el continente quedaría chico en la ventana completa.
      const fsNow = document.fullscreenElement === rootRef.current ||
        !!rootRef.current?.classList.contains("map2d-pseudo-fs");
      const fsTransition = fsNow !== lastFs.current &&
        !window.matchMedia(COMPACT_QUERY).matches;
      lastFs.current = fsNow;
      setSize((prev) => {
        if (prev.w && (Math.abs(prev.w - width) > 2 || Math.abs(prev.h - height) > 2)) {
          setView((v) => {
            if (!v || !viewTouched.current) return fitView(width, height);
            if (fsTransition) {
              // Escala proporcional al nuevo alto (el encuadre manda
              // por altura) conservando el punto central del área útil.
              const k = v.k * (height / prev.h);
              const oc = viewCenter(prev.w, prev.h);
              const nc = viewCenter(width, height);
              const wx = (oc.cx - v.x) / v.k, wy = (oc.cy - v.y) / v.k;
              return { k, x: nc.cx - wx * k, y: nc.cy - wy * k };
            }
            return { ...v, x: v.x + (width - prev.w) / 2, y: v.y + (height - prev.h) / 2 };
          });
        }
        return { w: width, h: height };
      });
      setView((v) => v || fitView(width, height));
    });
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [fitView, viewCenter]);

  // En escritorio, mostrar/ocultar el panel cambia el área útil
  // (ancho libre a su derecha): si la vista sigue en la general (sin
  // mover), se reencuadra recalculando escala y centro —también el
  // vertical— para el nuevo espacio, en ventana y en pantalla
  // completa. Sin esto, al volver a mostrar el panel el encuadre
  // quedaba con la escala/centro del área anterior y Argentina se
  // cortaba por abajo.
  useEffect(() => {
    if (viewTouched.current || !size.w) return;
    if (!window.matchMedia(COMPACT_QUERY).matches)
      setView(fitView(size.w, size.h));
    // Solo al alternar el panel; size/fitView se leen frescos del render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelOpen]);

  const toScreen = useCallback((lat, lon) => {
    if (!view) return null;
    const [x, y] = project(lat, lon);
    return [x * view.k + view.x, y * view.k + view.y];
  }, [view]);

  const centerOn = useCallback((lat, lon, zoomFactor = 1.55) => {
    viewTouched.current = true;
    setView((v) => {
      if (!v || !size.w) return v;
      const base = fitView(size.w, size.h).k;
      const k = Math.max(v.k, base * zoomFactor);
      const [x, y] = project(lat, lon);
      const { cx, cy } = viewCenter(size.w, size.h);
      return { k, x: cx - x * k, y: cy - y * k };
    });
  }, [size, fitView, viewCenter]);

  // Como en el 3D: elegir una pieza (lista o marcador) la selecciona
  // en el mapa —marcador, nombre y arco al museo— y abre directamente
  // su ficha (el modal de objeto del front, con la nota de ubicación
  // aproximada/sin ubicación). Sin tarjeta previa. «Ver territorio»
  // desde Colección llega solo seleccionado, sin abrir la ficha.
  const select = useCallback((d, { center = true, open = false } = {}) => {
    setSelectedId(d.id);
    if (center && d.displayLat != null) centerOn(d.displayLat, d.displayLon);
    else if (center && d.zone) centerOn(...ZONE_COORDS[d.zone], 1.25);
    if (open) {
      // La ficha es el modal del front, fuera de este componente: en
      // pantalla completa no se vería, así que se sale antes de abrirla.
      exitFullscreen();
      onOpenPiece(d.id, { approx: d.approx, precision: d.precision, noLocation: d.lat == null });
    }
  }, [centerOn, onOpenPiece, exitFullscreen]);

  // Elegir país desde la leyenda o tocándolo en el mapa: filtra la lista
  // (compone con los demás filtros) y acerca la vista a su territorio.
  const toggleCountry = useCallback((id) => {
    viewTouched.current = true;
    if (country === id) { setCountry(ALL); return; }
    setCountry(id);
    const c = paths?.countries.find((x) => x.id === id);
    if (c && size.w) {
      const [minLat, minLon, maxLat, maxLon] = c.bbox;
      const [x1, y1] = project(maxLat, minLon), [x2, y2] = project(minLat, maxLon);
      const base = fitView(size.w, size.h).k;
      const { cx, cy, availW, availH } = viewCenter(size.w, size.h);
      const fit = Math.min(availW / Math.max(x2 - x1, 0.01), availH / Math.max(y2 - y1, 0.01)) * 0.72;
      const k = Math.min(base * 4.5, Math.max(base, fit));
      setView({ k, x: cx - ((x1 + x2) / 2) * k, y: cy - ((y1 + y2) / 2) * k });
    }
  }, [country, paths, size, fitView, viewCenter]);

  // «Ver territorio» desde Colección: llega seleccionado aunque los
  // filtros activos lo escondieran.
  useEffect(() => {
    if (!externalPieceId || status !== "ready") return;
    const d = data.find((p) => String(p.id) === String(externalPieceId));
    if (!d) return;
    setEpoch(ALL); setZone(ALL); setMaterial(ALL); setCollection(ALL); setCountry(ALL); setSearch("");
    select(d);
    onExternalConsumed?.();
  }, [externalPieceId, status, data, select, onExternalConsumed]);

  // Dibujo Canvas: océano, mundo atenuado, países coloreados, ríos,
  // marcadores y arco. Sin animación continua: solo se redibuja cuando
  // cambia vista, datos, filtros o selección.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !paths || !view || !size.w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#c9ddd4"; // océano: turquesa pálido de la paleta
    ctx.fillRect(0, 0, size.w, size.h);
    ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(245,242,235,.45)";
    ctx.lineWidth = 1 / view.k;
    ctx.stroke(paths.graticule);
    ctx.fillStyle = "#b4bcae"; // mundo atenuado
    ctx.fill(paths.world);
    ctx.fillStyle = "#a9c8bd";
    ctx.fill(paths.caspian);
    ctx.fillStyle = "#e7dfca"; // América en foco: beige base
    ctx.fill(paths.america);
    // Países: color de la paleta si tienen piezas; beige si no. Con un
    // país elegido o filtros que lo dejan en cero, se atenúa.
    for (const c of paths.countries) {
      const hasPieces = (catalogCountries[c.id] || 0) > 0;
      const dimmed = hasPieces && ((country !== ALL && country !== c.id) || (countryCounts[c.id] || 0) === 0);
      ctx.globalAlpha = dimmed ? 0.35 : 1;
      ctx.fillStyle = hasPieces ? countryColor(c.id) : "#e9e1cd";
      ctx.fill(c.path);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = country === c.id ? "#ab533b" : "rgba(245,242,235,.9)";
      ctx.lineWidth = (country === c.id ? 2.2 : 1.1) / view.k;
      ctx.stroke(c.path);
    }
    ctx.fillStyle = "#a9c8bd";
    ctx.fill(paths.lakes);
    ctx.strokeStyle = "rgba(79,138,128,.65)";
    ctx.lineWidth = 1.1 / view.k;
    ctx.stroke(paths.rivers);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pt = (lat, lon) => {
      const [x, y] = project(lat, lon);
      return [x * view.k + view.x, y * view.k + view.y];
    };
    // Arco al museo de la pieza seleccionada (estático: respeta
    // prefers-reduced-motion y ahorra batería).
    if (selected?.displayLat != null && selected.museum) {
      const [x1, y1] = pt(selected.displayLat, selected.displayLon);
      const [x2, y2] = pt(selected.museum.lat, selected.museum.lon);
      const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - Math.hypot(x2 - x1, y2 - y1) * 0.22 - 24;
      ctx.strokeStyle = "#b7884d";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#8c7248";
      ctx.beginPath(); ctx.arc(x2, y2, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#f4f0e6"; ctx.lineWidth = 2; ctx.stroke();
    }
    // Marcadores en verde tinta con borde crema para leerse sobre los
    // países coloreados; aproximados por región/país como anillo hueco óxido.
    for (const d of filtered) {
      if (d.displayLat == null || d.id === selectedId) continue;
      const [x, y] = pt(d.displayLat, d.displayLon);
      if (x < -12 || y < -12 || x > size.w + 12 || y > size.h + 12) continue;
      ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      if (d.approx) {
        ctx.fillStyle = "rgba(244,240,230,.85)"; ctx.fill();
        ctx.strokeStyle = "#ab533b"; ctx.lineWidth = 2; ctx.stroke();
      } else {
        ctx.fillStyle = "#33402f"; ctx.fill();
        ctx.strokeStyle = "rgba(244,240,230,.95)"; ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
    if (selected?.displayLat != null) {
      const [x, y] = pt(selected.displayLat, selected.displayLon);
      ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,244,198,.75)"; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ab533b"; ctx.fill();
      ctx.strokeStyle = "#292d27"; ctx.lineWidth = 2; ctx.stroke();
    }
  }, [paths, view, size, filtered, selected, selectedId, country, countryCounts, catalogCountries, countryColor]);

  const zoomBy = useCallback((factor, cx, cy) => {
    viewTouched.current = true;
    if (cx == null) { const c = viewCenter(size.w, size.h); cx = c.cx; cy = c.cy; }
    setView((v) => {
      if (!v) return v;
      const base = fitView(size.w, size.h).k;
      const k = Math.min(base * 9, Math.max(base * 0.55, v.k * factor));
      const s = k / v.k;
      return { k, x: cx - (cx - v.x) * s, y: cy - (cy - v.y) * s };
    });
  }, [size, fitView, viewCenter]);

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    dragged.current = false;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), view };
    }
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    const prev = pointers.current.get(e.pointerId);
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const rect = wrapRef.current.getBoundingClientRect();
      const cx = (a[0] + b[0]) / 2 - rect.left, cy = (a[1] + b[1]) / 2 - rect.top;
      const base = fitView(size.w, size.h).k;
      const k = Math.min(base * 9, Math.max(base * 0.55, pinch.current.view.k * (d / pinch.current.d)));
      const s = k / pinch.current.view.k;
      viewTouched.current = true;
      setView({ k, x: cx - (cx - pinch.current.view.x) * s, y: cy - (cy - pinch.current.view.y) * s });
      dragged.current = true;
    } else if (pointers.current.size === 1) {
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
      if (Math.abs(dx) + Math.abs(dy) > 3) dragged.current = true;
      if (dragged.current) { viewTouched.current = true; setView((v) => v && ({ ...v, x: v.x + dx, y: v.y + dy })); }
    }
  };
  const onPointerUp = (e) => {
    const wasDrag = dragged.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (wasDrag || !view) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    // Primero la pieza más cercana; si no hay, el país tocado.
    let best = null, bestD = 18;
    for (const d of filtered) {
      if (d.displayLat == null) continue;
      const [x, y] = toScreen(d.displayLat, d.displayLon);
      const dist = Math.hypot(x - mx, y - my);
      if (dist < bestD) { bestD = dist; best = d; }
    }
    if (best) { select(best, { center: false, open: true }); return; }
    if (!paths) return;
    const [lat, lon] = unproject((mx - view.x) / view.k, (my - view.y) / view.k);
    const hit = paths.countries.find((c) =>
      (catalogCountries[c.id] || 0) > 0 &&
      lat >= c.bbox[0] && lon >= c.bbox[1] && lat <= c.bbox[2] && lon <= c.bbox[3] &&
      c.polys.some((poly) => pointInPolygon(lat, lon, poly)));
    if (hit) toggleCountry(hit.id);
  };
  const onKeyDown = (e) => {
    viewTouched.current = true;
    const step = 48;
    if (e.key === "ArrowLeft") setView((v) => v && ({ ...v, x: v.x + step }));
    else if (e.key === "ArrowRight") setView((v) => v && ({ ...v, x: v.x - step }));
    else if (e.key === "ArrowUp") setView((v) => v && ({ ...v, y: v.y + step }));
    else if (e.key === "ArrowDown") setView((v) => v && ({ ...v, y: v.y - step }));
    else if (e.key === "+" || e.key === "=") zoomBy(1.25);
    else if (e.key === "-") zoomBy(0.8);
    else if (e.key === "0") { viewTouched.current = false; setView(fitView(size.w, size.h)); }
    else return;
    e.preventDefault();
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && wrapRef.current?.offsetParent) {
        e.preventDefault();
        setPanelOpen(true);
        requestAnimationFrame(() => searchRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const clearFilters = () => { setEpoch(ALL); setZone(ALL); setMaterial(ALL); setCollection(ALL); setCountry(ALL); setSearch(""); };
  const filtering = epoch !== ALL || zone !== ALL || material !== ALL || collection !== ALL || country !== ALL || !!search;
  const selectedPos = selected?.displayLat != null ? toScreen(selected.displayLat, selected.displayLon) : null;
  const museumPos = selected?.museum ? toScreen(selected.museum.lat, selected.museum.lon) : null;

  const fullscreenOn = isFullscreen || pseudoFullscreen;
  // Etiquetas de pieza/museo dentro del lienzo, sin cortarse en bordes.
  const clampLabel = (pos) => pos && size.w
    ? [Math.min(Math.max(pos[0], 70), Math.max(70, size.w - 70)),
       Math.min(Math.max(pos[1], 34), Math.max(34, size.h - 10))]
    : pos;
  const selectedLabelPos = clampLabel(selectedPos);
  const museumLabelPos = clampLabel(museumPos);

  return (
    <div ref={rootRef}
      className={"map2d" + (panelOpen ? "" : " panel-hidden") + (stampOpen ? "" : " stamp-hidden") + (pseudoFullscreen ? " map2d-pseudo-fs" : "")}>
      <div className="map-visual map2d-visual" ref={wrapRef}>
        <canvas ref={canvasRef} className="map2d-canvas" tabIndex={0} role="application"
          aria-label={t("map2d.canvasAria")}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove}
          onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          onWheel={(e) => { const r = wrapRef.current.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? 1.15 : 0.87, e.clientX - r.left, e.clientY - r.top); }}
          onKeyDown={onKeyDown} />
        {stampOpen ? (
          <div className="map2d-stamp" title={t("map2d.stampTooltip")}>
            <div className="map2d-stamp-heading"><span className="map2d-stamp-star">✳</span><span>{t("map2d.stamp")}</span>
              <a className="map2d-stamp-link" href="https://www.naturalearthdata.com/downloads/" target="_blank" rel="noopener noreferrer" aria-label="Natural Earth">↗</a>
              <button className="map2d-stamp-hide" aria-label={t("map2d.hideStamp")} aria-expanded={true}
                onClick={() => setStampOpen(false)}>×</button></div>
            <span className="map2d-stamp-source">{t("map2d.stampScale")}</span>
            <div className="map2d-stamp-key">
              <span><i className="key focus" />{t("map2d.focusKey")}</span>
              <span><i className="key muted" />{t("map2d.mutedKey")}</span>
              <span className="map2d-north" title="Norte">↑ N</span>
            </div>
            <small className="map2d-stamp-note">{t("map2d.stampNote")}</small>
          </div>
        ) : (
          <button className="map2d-stamp-info" aria-label={t("map2d.showStamp")} aria-expanded={false}
            title={t("map2d.stamp")} onClick={() => setStampOpen(true)}>ⓘ</button>
        )}
        {selected && selectedLabelPos && (
          <span className="map2d-selected-label" style={{ left: selectedLabelPos[0], top: selectedLabelPos[1] }}>{selected.title}</span>
        )}
        {selected?.museum && museumPos && museumPos[0] > -60 && museumPos[0] < size.w + 60 && museumPos[1] > -20 && museumPos[1] < size.h + 20 && (
          <span className="map2d-museum-label" style={{ left: museumLabelPos[0], top: museumLabelPos[1] }}>
            <b>{lang === "en" ? selected.museum.cityEn : selected.museum.cityEs}</b> · {selected.museum.name}
          </span>
        )}
        <div className={"map2d-legend" + (legendOpen ? " open" : "")}>
          <button className="map2d-legend-head" aria-expanded={legendOpen}
            onClick={() => setLegendOpen((o) => !o)}>
            {t("map2d.regions")}
            {country !== ALL && <span className="map2d-legend-active">{countryName(country)}</span>}
            <ChevronDown size={15} aria-hidden="true" />
          </button>
          {legendOpen && (
            <div className="map2d-legend-body">
              <ul>
                {legendCountries.map((id) => (
                  <li key={id}>
                    <button className={country === id ? "active" : ""} aria-pressed={country === id}
                      onClick={() => toggleCountry(id)}>
                      <span className="map2d-dot" style={{ background: countryColor(id) }} aria-hidden="true" />
                      {countryName(id)}
                      <b>{(countryCounts[id] || 0).toLocaleString("en-US")}</b>
                    </button>
                  </li>
                ))}
              </ul>
              {country !== ALL && (
                <button className="map2d-legend-clear" onClick={() => setCountry(ALL)}>
                  {t("map2d.clearCountry")} <X size={12} aria-hidden="true" />
                </button>
              )}
              <p>{t("map2d.legendHint")}</p>
              {status === "ready" && unknownCountry > 0 && (
                <p>{t("map2d.countryUnknown", { n: unknownCountry.toLocaleString("en-US") })}</p>
              )}
            </div>
          )}
        </div>
        <div className="map2d-hint" aria-hidden="true">
          <span className="map2d-hint-icon">↔</span><span>{t("map2d.hintDrag")}</span>
          <span className="map2d-hint-divider" /><span>{t("map2d.hintZoom")}</span>
        </div>
        <div className="map2d-controls" role="group" aria-label={t("map.zoomGroup")}>
          <button onClick={toggleFullscreen} aria-pressed={fullscreenOn}
            title={t(fullscreenOn ? "map2d.exitFullscreen" : "map2d.fullscreen")}
            aria-label={t(fullscreenOn ? "map2d.exitFullscreen" : "map2d.fullscreen")}>
            {fullscreenOn ? <Minimize size={18} aria-hidden="true" /> : <Maximize size={18} aria-hidden="true" />}
          </button>
          <button onClick={resetView}
            title={t("map2d.reset")} aria-label={t("map2d.reset")}>⌂</button>
          <div className="map2d-zoom-control">
            <button onClick={() => zoomBy(1.3)} aria-label={t("zoom.in")}>+</button>
            <button onClick={() => zoomBy(0.77)} aria-label={t("zoom.out")}>−</button>
          </div>
        </div>
        {geoError && (
          <div className="map-error" role="alert"><Info size={16} aria-hidden="true" />
            <span>{t("map2d.geoError")} <button className="clear" onClick={load}>{t("col.retry")}</button></span>
          </div>
        )}
        {!geo && !geoError && <span className="terrain-loading" role="status">{t("map.loading")}</span>}
      </div>
      {/* Mismo contenedor de filtros del mapa 3D: flotando a la
          izquierda en escritorio; debajo del mapa en teléfono. */}
      <aside className={"map2d-panel" + (panelOpen ? " open" : " collapsed")}
          aria-label={t("map2d.explore")}>
          <div className="map2d-panel-handle" aria-hidden="true" />
          <div className="map2d-panel-head"
            onClick={() => { if (!panelOpen) setPanelOpen(true); }}>
            <div>
              <span className="map2d-eyebrow">{t("map2d.atlasEyebrow")}</span>
              <h2>{t("map2d.explore")}</h2>
            </div>
            <button className="map2d-mobile-close" aria-label={t("map2d.hidePanel")} aria-expanded={panelOpen}
              onClick={(e) => { e.stopPropagation(); setPanelOpen(false); }}>×</button>
            <button className="map2d-hide-panel" aria-label={t("map2d.hidePanel")} aria-expanded={panelOpen}
              onClick={(e) => { e.stopPropagation(); setPanelOpen(false); }}>‹</button>
          </div>
          <div className="map2d-searchbox">
            <span className="map2d-search-icon" aria-hidden="true">⌕</span>
            <input ref={searchRef} value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder={t("map2d.search")} aria-label={t("map2d.search")} />
            {search
              ? <button className="map2d-search-clear" aria-label={t("col.clearSearch")} onClick={() => setSearch("")}><X size={13} /></button>
              : <kbd>⌘ K</kbd>}
          </div>
          <button className="map2d-overview-link"
            onClick={resetView}>
            <span className="map2d-overview-icon" aria-hidden="true">✣</span>
            <span>{t("map2d.overview")}</span>
            <span className="map2d-overview-arrow" aria-hidden="true">↗</span>
          </button>
          <div className="map2d-collection-row map2d-epoch-row">
            <label><span>{t("map2d.epoch")}</span>
              <select value={epoch} onChange={(e) => setEpoch(e.target.value)} title={t("map2d.epochNote")}>
                {EPOCHS.map((id) => <option key={id} value={id}>{epochLabel(id)}{id === ALL ? "" : ` (${(epochCounts[id] || 0).toLocaleString("en-US")})`}</option>)}
              </select>
            </label>
          </div>
          <p className="map2d-epoch-note">{t("map2d.epochNote")}</p>
          <div className="map2d-filter-row">
            <label><span>{t("map2d.zone")}</span>
              <select value={zone} onChange={(e) => setZone(e.target.value)}>
                <option value={ALL}>{t("map2d.allZones")}</option>
                {ZONES.map((z) => <option key={z} value={z}>{zoneName(z)} ({zoneCounts[z] || 0})</option>)}
              </select>
            </label>
            <label><span>{t("map2d.material")}</span>
              <select value={material} onChange={(e) => setMaterial(e.target.value)}>
                <option value={ALL}>{t("map2d.allMaterials")}</option>
                {materials.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
            </label>
          </div>
          <div className="map2d-collection-row">
            <label><span>{t("map2d.collection")}</span>
              <select value={collection} onChange={(e) => setCollection(e.target.value)}>
                <option value={ALL}>{t("map2d.allCollections")}</option>
                {collections.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>
          <div className="map2d-results-line">
            <span aria-live="polite"><b>{filtered.length.toLocaleString("en-US")}</b> {t("map2d.pieces")}{country !== ALL ? ` · ${countryName(country)}` : ""}</span>
            {filtering && <button onClick={clearFilters}>{t("map2d.clear")}</button>}
          </div>
          <div className="map2d-piece-list">
            {status === "loading" && <p className="map2d-note" role="status">{t("map2d.loading")}</p>}
            {status === "error" && (
              <p className="map2d-note" role="alert">{t("map2d.loadError")}{" "}
                <button className="clear" onClick={onRetryCatalog}>{t("col.retry")}</button></p>
            )}
            <ul>
              {filtered.slice(0, 90).map((d) => (
                <li key={d.id}>
                  <button className={"map2d-piece-card" + (d.id === selectedId ? " selected" : "")}
                    onClick={() => select(d, { open: true })} aria-current={d.id === selectedId || undefined}>
                    <span className="map2d-thumb">
                      {(d.thumbnail || d.image) && <img src={d.thumbnail || d.image} alt="" loading="lazy" />}
                    </span>
                    <span className="map2d-card-copy">
                      <span className="map2d-card-title">{d.title}</span>
                      <span className="map2d-card-meta">
                        {d.culture}{d.countryId ? ` · ${countryName(d.countryId)}` : ""}{d.museum ? ` · ${d.museum.name}` : ""}
                      </span>
                      {d.approx && <span className="map2d-card-meta map2d-approx">{t(d.precision === "region" ? "map2d.approxRegionShort" : "map2d.approxShort")}</span>}
                      {d.lat == null && <span className="map2d-card-meta map2d-approx">{t("map2d.noLocationShort")}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {filtered.length > 90 && <p className="map2d-note">{t("map2d.showingCap", { shown: 90, total: filtered.length.toLocaleString("en-US") })}</p>}
            {status === "ready" && filtered.length === 0 && <p className="map2d-note">{t("map2d.noResults")}</p>}
          </div>
          <div className="map2d-panel-foot">
            <span className="map2d-foot-dot" aria-hidden="true" />
            {status === "ready"
              ? <span>{t("map2d.locatedNote", {
                  located: stats.located.toLocaleString("en-US"),
                  total: stats.total.toLocaleString("en-US"),
                  approx: stats.approx.toLocaleString("en-US"),
                })}</span>
              : status === "error"
                ? <span>{t("map2d.loadError")} <button className="clear" onClick={onRetryCatalog}>{t("col.retry")}</button></span>
                : <span>{t("map2d.loading")}</span>}
          </div>
        </aside>
      {!panelOpen && (
        <button className="map2d-panel-reveal" aria-label={t("map2d.showPanel")} aria-expanded={false}
          onClick={() => setPanelOpen(true)}>
          ☷ <span>{t("map2d.explore")}</span>
        </button>
      )}
    </div>
  );
}
