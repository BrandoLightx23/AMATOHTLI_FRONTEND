// Mapa 2D ligero (Canvas, sin WebGL) para teléfonos y accesibilidad.
// Base visual: el mapa del front anterior (columna editorial, brújula,
// zoom, tarjeta de vista previa). Elementos del mapa 3D: costas Natural
// Earth en proyección Equal Earth, mundo atenuado, zonas culturales con
// conteos, ríos/lagos, arcos a museos y sello cartográfico. Sin fronteras
// políticas modernas. Los polígonos se reutilizan de /mapa/map-data.js.
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Plus, Minus, RotateCcw, Compass, Search, X, Info } from "lucide-react";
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

const ZONES = ["Mesoamérica", "Caribe", "Área Intermedia", "Andes", "Amazonía"];
const ZONE_EN = { "Mesoamérica": "Mesoamerica", "Caribe": "Caribbean", "Área Intermedia": "Intermediate Area", "Andes": "Andes", "Amazonía": "Amazonia" };
const ZONE_COORDS = { "Mesoamérica": [21, -100], "Caribe": [19.5, -69], "Área Intermedia": [7, -78], "Andes": [-15, -74], "Amazonía": [-5, -56] };
const ZONE_COLORS = { "Mesoamérica": "#ba6c4b", "Caribe": "#2f8f86", "Área Intermedia": "#3f8a68", "Andes": "#b98f3e", "Amazonía": "#6da35f" };
// Zonas culturales editoriales aproximadas, nunca fronteras geográficas.
const ZONE_POLYGONS = {
  "Mesoamérica": [[25,-108],[26,-104],[24,-99],[23,-94],[22,-90],[21,-86],[18,-86],[16,-89],[13,-88],[11,-86],[9,-84],[10,-88],[11,-92],[13,-96],[17,-103],[21,-108]],
  "Caribe": [[25,-87],[25,-83],[24,-79],[23,-75],[22,-72],[20,-67],[19,-63],[16,-60],[13,-60],[11,-64],[11,-70],[13,-76],[16,-82],[21,-86]],
  "Área Intermedia": [[14,-89],[14,-85],[12,-82],[10,-80],[8,-78],[6,-77],[4,-79],[1,-80],[-2,-81],[-4,-80],[-3,-77],[0,-74],[4,-72],[8,-71],[11,-73],[13,-78]],
  "Andes": [[9,-78],[6,-77],[3,-79],[-1,-81],[-7,-81],[-12,-79],[-18,-76],[-24,-72],[-30,-72],[-36,-73],[-43,-75],[-50,-76],[-54,-73],[-53,-68],[-46,-68],[-40,-68],[-34,-67],[-29,-64],[-24,-63],[-18,-64],[-13,-65],[-7,-68],[-2,-71],[3,-73],[7,-75]],
  "Amazonía": [[5,-79],[4,-75],[2,-72],[3,-67],[4,-61],[3,-55],[2,-49],[-2,-48],[-5,-49],[-8,-51],[-11,-54],[-14,-57],[-17,-60],[-17,-65],[-13,-69],[-9,-74],[-4,-77],[0,-79]],
};
// Coordenadas de museos: consenso Wikidata/Wikipedia, verificadas 2026-12-12.
const MUSEUMS = [
  [/rietberg/i, "Museum Rietberg", "Zúrich", "Zurich", 47.35892, 8.53025],
  [/metropolitan|\bmet\b/i, "Metropolitan Museum of Art", "Nueva York", "New York", 40.77944, -73.96324],
  [/cleveland/i, "Cleveland Museum of Art", "Cleveland", "Cleveland", 41.50889, -81.61167],
  [/lacma|los angeles|los ángeles/i, "LACMA", "Los Ángeles", "Los Angeles", 34.06393, -118.35923],
  [/birmingham/i, "Birmingham Museum of Art", "Birmingham", "Birmingham", 33.52222, -86.81007],
  [/bern/i, "Bernisches Historisches Museum", "Berna", "Bern", 46.94297, 7.44930],
];
// Centroides de país que el backend sustituye cuando la pieza no tiene
// coordenadas propias: se marcan como ubicación aproximada.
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
  const approx = lat != null && CENTROIDS.some(([clon, clat]) => Math.abs(clon - lon) < 1e-4 && Math.abs(clat - lat) < 1e-4);
  let displayLat = lat, displayLon = lon;
  if (approx) {
    const h = hashCode(String(p.id)), ang = (h % 628) / 100, rad = 0.5 + ((h >> 4) % 85) / 100;
    displayLat = lat + Math.sin(ang) * rad * 0.7;
    displayLon = lon + Math.cos(ang) * rad;
  }
  const museumHit = MUSEUMS.find(([re]) => re.test(p.collection || ""));
  return {
    ...p, lat, lon, displayLat, displayLon, approx,
    zone: zoneFor(lat, lon, p.country, p.culture),
    epoch: epochOf(p),
    museum: museumHit ? { name: museumHit[1], cityEs: museumHit[2], cityEn: museumHit[3], lat: museumHit[4], lon: museumHit[5] } : null,
  };
}

let geoPromise = null;
function loadGeo() {
  if (!geoPromise) {
    // map-data.js vive en publicDir (amatohtli/public/mapa) y lo comparte el
    // iframe 3D. Vite prohíbe importar archivos de /public: en dev su
    // middleware intercepta la petición del módulo aunque el especificador
    // se construya en runtime con @vite-ignore. Por eso se descarga como
    // texto con fetch (GET normal, servido desde publicDir en dev y build,
    // misma base que el src del iframe 3D) y se importa desde un Blob URL;
    // map-data.js es datos puros, sin imports propios, así que el blob no
    // rompe rutas relativas. Sin duplicar los 522K en el bundle. La promesa
    // se cachea: alternar 2D/3D no vuelve a descargar el archivo; si falla,
    // se limpia para reintentar.
    const geoUrl = `${import.meta.env.BASE_URL}mapa/map-data.js`;
    geoPromise = (async () => {
      const res = await fetch(geoUrl);
      if (!res.ok) throw new Error(`map-data.js: HTTP ${res.status}`);
      const code = await res.text();
      const blobUrl = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      try {
        return await import(/* @vite-ignore */ blobUrl);
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    })().catch((e) => { geoPromise = null; throw e; });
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

const EPOCHS = ["all", "origins", "first", "second", "third", "fourth", "undated"];
const ALL = "all";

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
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const pointers = useRef(new Map());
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
  const materials = useMemo(() => [...new Map(data.map((d) => [d.material, d.materialText])).entries()], [data]);
  const collections = useMemo(() => [...new Set(data.map((d) => d.collection).filter(Boolean))], [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((d) =>
      (epoch === ALL || d.epoch === epoch) &&
      (zone === ALL || d.zone === zone) &&
      (material === ALL || d.material === material) &&
      (collection === ALL || d.collection === collection) &&
      (!q || [d.title, d.culture, d.zone || "", d.museum?.name || "", d.place, d.inventory].join(" ").toLowerCase().includes(q)));
  }, [data, epoch, zone, material, collection, search]);
  const selected = data.find((d) => d.id === selectedId) || null;
  const zoneName = (z) => (lang === "en" ? ZONE_EN[z] : z);
  const epochLabel = (id) => ({
    all: t("map2d.allEpochs"), origins: t("map2d.epochOrigins"),
    first: `100–499 ${lang === "en" ? "CE" : "d.C."}`,
    second: `500–999 ${lang === "en" ? "CE" : "d.C."}`,
    third: `1000–1299 ${lang === "en" ? "CE" : "d.C."}`,
    fourth: lang === "en" ? "From 1300 CE" : "Desde 1300 d.C.",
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
    return {
      world: pathOf(geo.worldPolygons),
      america: pathOf(geo.americaPolygons),
      lakes: pathOf(geo.lakePolygons),
      caspian: pathOf(geo.worldWaterPolygons),
      rivers, graticule,
      zones: Object.fromEntries(ZONES.map((z) => [z, pathOf([ZONE_POLYGONS[z]])])),
    };
  }, [geo]);

  const fitView = useCallback((w, h) => {
    const [x1, y1] = project(72, -168), [x2, y2] = project(-56, -32);
    const k = Math.min(w / (x2 - x1), h / (y2 - y1)) * 0.98;
    return { k, x: (w - (x1 + x2) * k) / 2, y: (h - (y1 + y2) * k) / 2 };
  }, []);

  useEffect(() => {
    if (!wrapRef.current) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width < 10 || height < 10) return; // oculto al alternar a 3D
      setSize((prev) => {
        if (prev.w && (Math.abs(prev.w - width) > 2 || Math.abs(prev.h - height) > 2)) {
          setView((v) => v && ({ ...v, x: v.x + (width - prev.w) / 2, y: v.y + (height - prev.h) / 2 }));
        }
        return { w: width, h: height };
      });
      setView((v) => v || fitView(width, height));
    });
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [fitView]);

  const toScreen = useCallback((lat, lon) => {
    if (!view) return null;
    const [x, y] = project(lat, lon);
    return [x * view.k + view.x, y * view.k + view.y];
  }, [view]);

  const centerOn = useCallback((lat, lon, zoomFactor = 2.4) => {
    setView((v) => {
      if (!v || !size.w) return v;
      const base = fitView(size.w, size.h).k;
      const k = Math.max(v.k, base * zoomFactor);
      const [x, y] = project(lat, lon);
      return { k, x: size.w / 2 - x * k, y: size.h / 2 - y * k };
    });
  }, [size, fitView]);

  const select = useCallback((d, center = true) => {
    setSelectedId(d.id);
    if (center && d.displayLat != null) centerOn(d.displayLat, d.displayLon);
    else if (center && d.zone) centerOn(...ZONE_COORDS[d.zone], 1.6);
  }, [centerOn]);

  // «Ver territorio» desde Colección: llega seleccionado aunque los
  // filtros activos lo escondieran.
  useEffect(() => {
    if (!externalPieceId || status !== "ready") return;
    const d = data.find((p) => String(p.id) === String(externalPieceId));
    if (!d) return;
    setEpoch(ALL); setZone(ALL); setMaterial(ALL); setCollection(ALL); setSearch("");
    select(d);
    onExternalConsumed?.();
  }, [externalPieceId, status, data, select, onExternalConsumed]);

  // Dibujo Canvas: costas, zonas, ríos, marcadores y arco. Sin animación
  // continua: solo se redibuja cuando cambia vista, datos o selección.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !paths || !view || !size.w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#c3d2c9";
    ctx.fillRect(0, 0, size.w, size.h);
    ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(243,245,233,.5)";
    ctx.lineWidth = 1 / view.k;
    ctx.stroke(paths.graticule);
    ctx.fillStyle = "#9aa69f";
    ctx.fill(paths.world);
    ctx.fillStyle = "#b9c8c0";
    ctx.fill(paths.caspian);
    ctx.fillStyle = "#c9b992";
    ctx.fill(paths.america);
    for (const z of ZONES) {
      ctx.globalAlpha = zone === ALL || zone === z ? 0.22 : 0.07;
      ctx.fillStyle = ZONE_COLORS[z];
      ctx.fill(paths.zones[z]);
      ctx.globalAlpha = zone === z ? 0.95 : 0.55;
      ctx.strokeStyle = ZONE_COLORS[z];
      ctx.lineWidth = (zone === z ? 2 : 1.2) / view.k;
      ctx.stroke(paths.zones[z]);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#87aaa3";
    ctx.fill(paths.lakes);
    ctx.strokeStyle = "rgba(63,143,134,.75)";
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
    for (const d of filtered) {
      if (d.displayLat == null || d.id === selectedId) continue;
      const [x, y] = pt(d.displayLat, d.displayLon);
      if (x < -12 || y < -12 || x > size.w + 12 || y > size.h + 12) continue;
      ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      if (d.approx) {
        ctx.fillStyle = "rgba(244,240,230,.85)"; ctx.fill();
        ctx.strokeStyle = ZONE_COLORS[d.zone] || "#a66c4c"; ctx.lineWidth = 2; ctx.stroke();
      } else {
        ctx.fillStyle = ZONE_COLORS[d.zone] || "#a66c4c"; ctx.fill();
        ctx.strokeStyle = "rgba(244,240,230,.9)"; ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
    if (selected?.displayLat != null) {
      const [x, y] = pt(selected.displayLat, selected.displayLon);
      ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,244,198,.75)"; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = ZONE_COLORS[selected.zone] || "#a66c4c"; ctx.fill();
      ctx.strokeStyle = "#292d27"; ctx.lineWidth = 2; ctx.stroke();
    }
  }, [paths, view, size, filtered, selected, selectedId, zone]);

  const zoomBy = useCallback((factor, cx = size.w / 2, cy = size.h / 2) => {
    setView((v) => {
      if (!v) return v;
      const base = fitView(size.w, size.h).k;
      const k = Math.min(base * 14, Math.max(base * 0.55, v.k * factor));
      const s = k / v.k;
      return { k, x: cx - (cx - v.x) * s, y: cy - (cy - v.y) * s };
    });
  }, [size, fitView]);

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
      const k = Math.min(base * 14, Math.max(base * 0.55, pinch.current.view.k * (d / pinch.current.d)));
      const s = k / pinch.current.view.k;
      setView({ k, x: cx - (cx - pinch.current.view.x) * s, y: cy - (cy - pinch.current.view.y) * s });
      dragged.current = true;
    } else if (pointers.current.size === 1) {
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
      if (Math.abs(dx) + Math.abs(dy) > 3) dragged.current = true;
      if (dragged.current) setView((v) => v && ({ ...v, x: v.x + dx, y: v.y + dy }));
    }
  };
  const onPointerUp = (e) => {
    const wasDrag = dragged.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (wasDrag || !view) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    let best = null, bestD = 18;
    for (const d of filtered) {
      if (d.displayLat == null) continue;
      const [x, y] = toScreen(d.displayLat, d.displayLon);
      const dist = Math.hypot(x - mx, y - my);
      if (dist < bestD) { bestD = dist; best = d; }
    }
    if (best) select(best, false);
  };
  const onKeyDown = (e) => {
    const step = 48;
    if (e.key === "ArrowLeft") setView((v) => v && ({ ...v, x: v.x + step }));
    else if (e.key === "ArrowRight") setView((v) => v && ({ ...v, x: v.x - step }));
    else if (e.key === "ArrowUp") setView((v) => v && ({ ...v, y: v.y + step }));
    else if (e.key === "ArrowDown") setView((v) => v && ({ ...v, y: v.y - step }));
    else if (e.key === "+" || e.key === "=") zoomBy(1.25);
    else if (e.key === "-") zoomBy(0.8);
    else if (e.key === "0") setView(fitView(size.w, size.h));
    else return;
    e.preventDefault();
  };

  const clearFilters = () => { setEpoch(ALL); setZone(ALL); setMaterial(ALL); setCollection(ALL); setSearch(""); };
  const filtering = epoch !== ALL || zone !== ALL || material !== ALL || collection !== ALL || !!search;
  const selectedPos = selected?.displayLat != null ? toScreen(selected.displayLat, selected.displayLon) : null;
  const museumPos = selected?.museum ? toScreen(selected.museum.lat, selected.museum.lon) : null;

  return (
    <div className="map2d">
      <div className="map-editorial map2d-panel">
        <div className="eyebrow">{t("map.eyebrow")}</div>
        <h2>{t("map.h2a")}<br /> <em>{t("map.h2b")}</em></h2>
        <p>{t("map.lead")}</p>
        <label className="map2d-search">
          <Search size={17} aria-hidden="true" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("map2d.search")} aria-label={t("map2d.search")} />
          {search && <button aria-label={t("col.clearSearch")} onClick={() => setSearch("")}><X size={14} /></button>}
        </label>
        <div className="map2d-filters">
          <label>{t("map2d.epoch")}
            <select value={epoch} onChange={(e) => setEpoch(e.target.value)} title={t("map2d.epochNote")}>
              {EPOCHS.map((id) => <option key={id} value={id}>{epochLabel(id)}{id === ALL ? "" : ` (${(epochCounts[id] || 0).toLocaleString("en-US")})`}</option>)}
            </select>
          </label>
          <label>{t("map2d.zone")}
            <select value={zone} onChange={(e) => setZone(e.target.value)}>
              <option value={ALL}>{t("map2d.allZones")}</option>
              {ZONES.map((z) => <option key={z} value={z}>{zoneName(z)} ({zoneCounts[z] || 0})</option>)}
            </select>
          </label>
          <label>{t("map2d.material")}
            <select value={material} onChange={(e) => setMaterial(e.target.value)}>
              <option value={ALL}>{t("map2d.allMaterials")}</option>
              {materials.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          <label>{t("map2d.collection")}
            <select value={collection} onChange={(e) => setCollection(e.target.value)}>
              <option value={ALL}>{t("map2d.allCollections")}</option>
              {collections.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <p className="map2d-epoch-note">{t("map2d.epochNote")}</p>
        <div className="map-culture-list" role="group" aria-label={t("map2d.zone")}>
          {ZONES.map((z) => (
            <button key={z} className={zone === z ? "active" : ""} aria-pressed={zone === z}
              onClick={() => { setZone(zone === z ? ALL : z); if (zone !== z) centerOn(...ZONE_COORDS[z], 1.6); }}>
              <span className="map2d-dot" style={{ background: ZONE_COLORS[z] }} aria-hidden="true" />
              {zoneName(z)}<span>{zoneCounts[z] || 0}</span>
            </button>
          ))}
        </div>
        <div className="map2d-list-head">
          <span aria-live="polite">{filtered.length.toLocaleString("en-US")} {t("map2d.pieces")}</span>
          {filtering && <button className="clear" onClick={clearFilters}>{t("col.clear")} <X size={12} /></button>}
        </div>
        {status === "loading" && <p className="map2d-note" role="status">{t("map2d.loading")}</p>}
        {status === "error" && (
          <p className="map2d-note" role="alert">{t("map2d.loadError")}{" "}
            <button className="clear" onClick={onRetryCatalog}>{t("col.retry")}</button></p>
        )}
        <ul className="map2d-list">
          {filtered.slice(0, 90).map((d) => (
            <li key={d.id}>
              <button className={d.id === selectedId ? "selected" : ""} onClick={() => select(d)}
                aria-current={d.id === selectedId || undefined}>
                {(d.thumbnail || d.image) && <img src={d.thumbnail || d.image} alt="" loading="lazy" />}
                <span>
                  <strong>{d.title}</strong>
                  <small>{d.culture}{d.zone ? ` · ${zoneName(d.zone)}` : ""}{d.museum ? ` · ${d.museum.name}` : ""}</small>
                  {d.approx && <small className="map2d-approx">{t("map2d.approxShort")}</small>}
                  {d.lat == null && <small className="map2d-approx">{t("map2d.noLocationShort")}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {filtered.length > 90 && <p className="map2d-note">{t("map2d.showingCap", { shown: 90, total: filtered.length.toLocaleString("en-US") })}</p>}
        {status === "ready" && filtered.length === 0 && <p className="map2d-note">{t("map2d.noResults")}</p>}
        <p className="map-note"><Info size={14} aria-hidden="true" /> {t("map.note")}</p>
        {status === "ready" && (
          <p className="map2d-note">{t("map2d.locatedNote", {
            located: stats.located.toLocaleString("en-US"),
            total: stats.total.toLocaleString("en-US"),
            approx: stats.approx.toLocaleString("en-US"),
          })}</p>
        )}
      </div>

      <div className="map-visual map2d-visual" ref={wrapRef}>
        <canvas ref={canvasRef} className="map2d-canvas" tabIndex={0} role="application"
          aria-label={t("map2d.canvasAria")}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove}
          onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          onWheel={(e) => { const r = wrapRef.current.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? 1.15 : 0.87, e.clientX - r.left, e.clientY - r.top); }}
          onKeyDown={onKeyDown} />
        <div className="map-top">
          <span>{t("map.atlas")} · {t("map.relief2d")}</span>
        </div>
        <div className="map-compass" aria-hidden="true"><Compass size={18} /><span>↑ N</span></div>
        {view && ZONES.map((z) => {
          const [x, y] = toScreen(...ZONE_COORDS[z]);
          if (x < -40 || y < -20 || x > size.w + 40 || y > size.h + 20) return null;
          return (
            <button key={z} className={"map2d-pill" + (zone === z ? " active" : "")}
              style={{ left: x, top: y }} aria-pressed={zone === z}
              onClick={() => { setZone(zone === z ? ALL : z); if (zone !== z) centerOn(...ZONE_COORDS[z], 1.6); }}>
              <i style={{ background: ZONE_COLORS[z] }} aria-hidden="true" />
              {zoneName(z)} <b>{zoneCounts[z] || 0}</b>
              {z === "Amazonía" && status === "ready" && (zoneCounts[z] || 0) === 0 && <small>{t("map2d.emptyZone")}</small>}
            </button>
          );
        })}
        {selected && selectedPos && (
          <span className="map2d-selected-label" style={{ left: selectedPos[0], top: selectedPos[1] }}>{selected.title}</span>
        )}
        {selected?.museum && museumPos && museumPos[0] > -60 && museumPos[0] < size.w + 60 && museumPos[1] > -20 && museumPos[1] < size.h + 20 && (
          <span className="map2d-museum-label" style={{ left: museumPos[0], top: museumPos[1] }}>
            <b>{lang === "en" ? selected.museum.cityEn : selected.museum.cityEs}</b> · {selected.museum.name}
          </span>
        )}
        <div className="map-zoom" role="group" aria-label={t("map.zoomGroup")}>
          <button onClick={() => zoomBy(1.3)} aria-label={t("zoom.in")}><Plus size={17} /></button>
          <button onClick={() => zoomBy(0.77)} aria-label={t("zoom.out")}><Minus size={17} /></button>
          <button onClick={() => { setView(fitView(size.w, size.h)); setSelectedId(null); }} aria-label={t("map2d.reset")}><RotateCcw size={16} /></button>
        </div>
        <div className="map2d-stamp" title={t("map2d.stampTooltip")}>
          <strong>✳ {t("map2d.stamp")}</strong>
          <span>{t("map2d.stampScale")}</span>
          <span><i className="key focus" />{t("map2d.focusKey")} <i className="key muted" />{t("map2d.mutedKey")}</span>
          <small>{t("map2d.stampNote")}</small>
        </div>
        <p className="map-foot"><span>{t("map.tapHint")}</span><span>{t("map2d.dragHint")}</span></p>
        {geoError && (
          <div className="map-error" role="alert"><Info size={16} aria-hidden="true" />
            <span>{t("map2d.geoError")} <button className="clear" onClick={load}>{t("col.retry")}</button></span>
          </div>
        )}
        {!geo && !geoError && <span className="terrain-loading" role="status">{t("map.loading")}</span>}
        {selected && (
          <article className="map-preview">
            {(selected.thumbnail || selected.image) && <img src={selected.thumbnail || selected.image} alt="" />}
            <div className="map-preview-copy">
              <span>{selected.culture}{selected.zone ? ` · ${zoneName(selected.zone)}` : ""}</span>
              <h3>{selected.title}</h3>
              <small>{selected.museum ? `${selected.museum.name} · ${lang === "en" ? selected.museum.cityEn : selected.museum.cityEs}` : selected.collection}</small>
              {selected.approx && <small className="map2d-approx">{t("map2d.approxLocation")}</small>}
              {selected.lat == null && <small className="map2d-approx">{t("map2d.noLocation")}</small>}
              <button className="button terracotta map2d-view"
                onClick={() => onOpenPiece(selected.id, { approx: selected.approx, noLocation: selected.lat == null })}>
                {t("map.viewPiece")}
              </button>
            </div>
            <button className="close-preview" aria-label={t("map.closeCard")} onClick={() => setSelectedId(null)}><X size={18} /></button>
          </article>
        )}
      </div>
    </div>
  );
}
