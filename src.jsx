import React, { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense, memo } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight, ArrowRight, ArrowDown, Search, X, Menu, SlidersHorizontal, ChevronLeft,
  ChevronRight, Plus, Minus, MapPin, Box, Layers, Move, Check, Info, RotateCcw, Share2, Link2, ZoomIn, ZoomOut,
  Gamepad2, Compass, Clock3, LibraryBig,
} from "lucide-react";
import "./src-fonts.css";
import "./style.css";
import "./responsive.css";
import "./polish.css";
import { I18nProvider, useI18n, LANGS } from "./i18n/index.jsx";
import { loadCatalog, loadCollections, blockCenturies, catalogPins, apiBase, matchesPieceQuery, formatCentury } from "./catalog.js";

const views = [
  ["inicio", "nav.home"],
  ["coleccion", "nav.collection"],
  ["tiempo", "nav.timeline"],
  ["mapa", "nav.map"],
  ["juegos", "nav.games"],
  ["acerca", "nav.about"],
];
// Hash routing con enlace profundo a pieza: #coleccion?pieza=<id>.
// Las vistas conocidas (#mapa, #coleccion…) siguen igual; el parámetro
// pieza abre la ficha al cargar y al navegar con atrás/adelante.
const parseHash = () => {
  const raw = window.location.hash.slice(1);
  const [view, qs] = raw.split("?");
  return {
    view: views.some(([id]) => id === view) ? view : "inicio",
    pieceId: new URLSearchParams(qs || "").get("pieza"),
  };
};
const currentView = () => parseHash().view;
const pieceShareUrl = (id) =>
  `${window.location.origin}${window.location.pathname}#coleccion?pieza=${encodeURIComponent(id)}`;
const createRelief = () => lazy(() => import("./terrain.jsx"));
const Map2D = lazy(() => import("./map2d.jsx"));
// Modo inicial del mapa: elección guardada; si no hay, 2D ligero en
// pantallas pequeñas, táctiles, con ahorro de datos o movimiento reducido.
const initialMapMode = () => {
  try {
    const saved = localStorage.getItem("amatohtli-map-mode");
    if (saved === "2d" || saved === "3d") return saved;
  } catch {}
  const light =
    matchMedia("(max-width:1023px)").matches ||
    matchMedia("(pointer:coarse)").matches ||
    matchMedia("(prefers-reduced-motion:reduce)").matches ||
    navigator.connection?.saveData ||
    (navigator.deviceMemory && navigator.deviceMemory <= 4);
  return light ? "2d" : "3d";
};
const GameHub = lazy(() => import("./games/GameHub.jsx"));
const imgSrc = (p) => p.image;
const label = (t, prefix, value) => {
  const key = prefix + "." + value;
  const translated = t(key);
  return translated === key ? value : translated;
};
const ALL = "all";

class MapReliefBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}
function MapLoading({ onFail }) {
  const { t } = useI18n();
  useEffect(() => {
    const timer = setTimeout(onFail, 12000);
    return () => clearTimeout(timer);
  }, [onFail]);
  return <span className="terrain-loading" role="status">{t("map.loading")}</span>;
}
function Mark({ small = false }) {
  return (
    <svg className={small ? "brand-mark small" : "brand-mark"} viewBox="0 0 42 42" fill="none" aria-hidden="true">
      <path d="M6 35V7h10v18h10V7h10v28H6Z" stroke="currentColor" strokeWidth="3" />
      <path d="M16 7V3h10v14H16M2 25h14m10 0h14M16 35v5m10-5v5" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}
// Imagen con respaldo: si el archivo falla, se muestra un aviso en lugar de un icono roto.
function SafeImg({ src, alt, ...rest }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed || !src)
    return (
      <span className="img-fallback" role="img" aria-label={alt}>
        {t("image.unavailable")}
      </span>
    );
  return <img src={src} alt={alt} onError={() => setFailed(true)} {...rest} />;
}
// Fuera de App: antes se redefinía en cada render y los botones perdían el foco al guardar.
// Nombre corto de colección para el selector y las tarjetas.
const SHORT_COLLECTIONS = [
  ["rietberg", "Rietberg"],
  ["birmingham", "Birmingham"],
  ["mayan art in the cleveland", "Cleveland · Maya"],
  ["arte maya en el museo de arte de cleveland", "Cleveland · Maya"],
  ["metalwork in the cleveland", "Cleveland · Metalurgia"],
  ["metalurgia precolombina", "Cleveland · Metalurgia"],
  ["los angeles", "LACMA"],
  ["los ángeles", "LACMA"],
  ["metropolitan", "Metropolitan"],
  ["historisches museum bern", "Bern"],
  ["historisches bern", "Bern"],
];
const shortCollectionName = (name) => {
  if (!name) return "";
  const n = String(name).toLowerCase();
  const hit = SHORT_COLLECTIONS.find(([k]) => n.includes(k));
  return hit ? hit[1] : name;
};


// Compartir pieza: Web Share nativo si existe + redes + copiar enlace.
// Iconos SVG en línea, sin CDN; menú con foco y cierre con Escape/fuera.
const SHARE_NETWORKS = [
  ["pinterest", "Pinterest", "M12 2a10 10 0 0 0-3.6 19.3c-.1-.8-.2-2 .1-2.9l1.2-5s-.3-.6-.3-1.5c0-1.4.8-2.4 1.8-2.4.9 0 1.3.6 1.3 1.4 0 .9-.6 2.2-.9 3.4-.2 1 .5 1.9 1.6 1.9 1.9 0 3.3-2 3.3-4.8 0-2.5-1.8-4.3-4.4-4.3a4.6 4.6 0 0 0-4.7 4.6c0 .9.4 1.9.8 2.4.1.1.1.2.1.3l-.3 1.2c0 .2-.2.2-.4.1-1.2-.6-2-2.3-2-3.8 0-3.1 2.2-5.9 6.5-5.9 3.4 0 6 2.4 6 5.7 0 3.4-2.1 6.1-5.1 6.1-1 0-1.9-.5-2.3-1.1l-.6 2.4c-.2.9-.8 2-1.2 2.6A10 10 0 1 0 12 2Z"],
  ["x", "X", "M17.9 3H21l-6.8 7.8L22.2 21h-6.3l-4.9-6.4L5.4 21H2.2l7.3-8.3L2 3h6.4l4.4 5.9L17.9 3Zm-1.1 16.1h1.7L7.6 4.8H5.8l11 14.3Z"],
  ["facebook", "Facebook", "M13.5 21v-7h2.4l.4-3h-2.8V9.1c0-.9.3-1.5 1.6-1.5h1.3V4.9c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5V11H8.5v3H11v7h2.5Z"],
  ["whatsapp", "WhatsApp", "M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.5 2.6 1.6.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.2Z"],
  ["telegram", "Telegram", "M21.9 4.4 19 19.1c-.2 1-.8 1.2-1.6.8l-4.5-3.3-2.2 2.1c-.2.2-.4.4-.9.4l.3-4.6L18.5 7c.4-.3-.1-.5-.6-.2L7.6 13.3 3.2 11.9c-1-.3-1-1 .2-1.4l17.3-6.7c.8-.3 1.5.2 1.2.6Z"],
];
function ShareMenu({ piece, t, variant = "card", onToast }) {
  const [openMenu, setOpenMenu] = useState(false);
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const url = pieceShareUrl(piece.id);
  const text = t("share.text", { title: piece.title, culture: piece.culture, date: piece.date });
  const links = {
    pinterest: `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(url)}&media=${encodeURIComponent(piece.image || "")}&description=${encodeURIComponent(text)}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(text + " " + url)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
  };
  useEffect(() => {
    if (!openMenu) return;
    wrapRef.current?.querySelector(".share-menu a, .share-menu button")?.focus();
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpenMenu(false); };
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); setOpenMenu(false); btnRef.current?.focus(); }
      if (e.key === "Tab" && wrapRef.current) {
        const els = [...wrapRef.current.querySelectorAll(".share-menu a, .share-menu button")];
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [openMenu]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); }
    catch {
      const ta = document.createElement("textarea");
      ta.value = url; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
    }
    setOpenMenu(false); onToast?.(t("share.copied")); btnRef.current?.focus();
  };
  const nativeShare = async () => {
    setOpenMenu(false);
    try { await navigator.share({ title: piece.title, text, url }); } catch {}
  };
  return (
    <span className={"share-wrap share-" + variant} ref={wrapRef}>
      <button ref={btnRef} type="button"
        className={variant === "modal" ? "button terracotta" : "share-btn"}
        aria-haspopup="menu" aria-expanded={openMenu}
        aria-label={t("share.label") + ": " + piece.title}
        onClick={() => setOpenMenu(!openMenu)}>
        <Share2 size={16} />{variant === "modal" && t("share.title")}
      </button>
      {openMenu && (
        <span className="share-menu" role="menu" aria-label={t("share.title")}>
          {typeof navigator !== "undefined" && navigator.share && (
            <button type="button" role="menuitem" onClick={nativeShare}>
              <Share2 size={15} /> {t("share.native")}
            </button>
          )}
          {SHARE_NETWORKS.map(([id, name, path]) => (
            <a key={id} role="menuitem" href={links[id]} target="_blank" rel="noreferrer"
              aria-label={name} onClick={() => setOpenMenu(false)}>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d={path} /></svg>
              {name}
            </a>
          ))}
          <button type="button" role="menuitem" onClick={copy}>
            <Link2 size={15} /> {t("share.copy")}
          </button>
        </span>
      )}
    </span>
  );
}

const PieceCard = memo(function PieceCard({ p, compact, onOpen, onToast, t }) {
  return (
    <article className={"piece-card " + (compact ? "compact" : "")} data-piece-id={p.id}>
      <button className="piece-image" onClick={() => onOpen(p.id)} tabIndex={-1} aria-hidden="true">
        <SafeImg src={p.thumbnail || imgSrc(p)} alt="" loading="lazy" />
        <span className="image-label">{p.culture}</span>
        {p.collection && <span className="collection-chip">{shortCollectionName(p.collection)}</span>}
        <span className="view-piece"><Plus size={20} /></span>
      </button>
      {!compact && <ShareMenu piece={p} t={t} onToast={onToast} />}
      <button className="piece-copy" onClick={() => onOpen(p.id)} aria-label={t("card.view", { title: p.title })}>
        <span className="piece-meta">{label(t, "country", p.country)} <i /> {p.date}</span>
        <h3>{p.title}</h3>
        <span className="piece-material">{p.materialText} <ArrowUpRight size={15} /></span>
      </button>
    </article>
  );
});

// Visor de examen de imagen a pantalla completa (zoom + arrastre).
function ZoomViewer({ src, alt, onClose, t }) {
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef(null);
  const zoomIn = () => setZoom((z) => Math.min(z + 0.5, 5));
  const zoomOut = () => setZoom((z) => {
    const n = Math.max(z - 0.5, 1);
    if (n === 1) setPos({ x: 0, y: 0 });
    return n;
  });
  const reset = () => { setZoom(1); setPos({ x: 0, y: 0 }); };
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const onWheel = (e) => {
    e.preventDefault();
    setZoom((z) => Math.min(5, Math.max(1, z + (e.deltaY < 0 ? 0.25 : -0.25))));
  };
  const onPointerDown = (e) => {
    drag.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!drag.current || zoom === 1) return;
    setPos({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
  };
  const onPointerUp = () => { drag.current = null; };
  return (
    <div className="zoom-overlay" role="dialog" aria-modal="true" aria-label={alt} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="zoom-stage" onWheel={onWheel} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <img
          src={src}
          alt={alt}
          draggable={false}
          style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${zoom})`, cursor: zoom > 1 ? "grab" : "zoom-in" }}
          onClick={() => zoom === 1 && zoomIn()}
        />
      </div>
      <div className="zoom-controls">
        <button onClick={zoomOut} aria-label={t("zoom.out")} disabled={zoom <= 1}><ZoomOut size={18} /></button>
        <span>{Math.round(zoom * 100)}%</span>
        <button onClick={zoomIn} aria-label={t("zoom.in")} disabled={zoom >= 5}><ZoomIn size={18} /></button>
        <button onClick={reset} aria-label={t("zoom.reset")}><RotateCcw size={18} /></button>
        <button onClick={onClose} aria-label={t("zoom.close")}><X size={18} /></button>
      </div>
      <p className="zoom-hint">{t("zoom.hint")}</p>
    </div>
  );
}

function App() {
  const { t, lang, setLang } = useI18n();
  const [L, setCatalog] = useState([]);
  const [collections, setCollections] = useState([]);
  const [collectionId, setCollectionId] = useState(null);
  const [catalogStatus, setCatalogStatus] = useState("loading");
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [menu, setMenu] = useState(false),
    [active, setActive] = useState(currentView),
    [query, setQuery] = useState(""),
    [culture, setCulture] = useState(ALL),
    [material, setMaterial] = useState(ALL),
    [region, setRegion] = useState(ALL),
    [selectedId, setSelectedId] = useState(null),
    [filters, setFilters] = useState(false),
    [langOpen, setLangOpen] = useState(false),
    [zoom, setZoom] = useState(1),
    [period, setPeriod] = useState("all"),
    [mapMode, setMapMode] = useState(initialMapMode),
    [mapVisited, setMapVisited] = useState(() => new Set()),
    [mapReady, setMapReady] = useState(false),
    [mapPieceId, setMapPieceId] = useState(null),
    [mapZoom, setMapZoom] = useState(1),
    [mapError, setMapError] = useState(false),
    [mapAttempt, setMapAttempt] = useState(0),
    [toast, setToast] = useState(""),
    [zoomOpen, setZoomOpen] = useState(false);
  // Ficha abierta desde el mapa: nota de ubicación (aproximada / sin ubicación).
  const [mapNote, setMapNote] = useState(null);
  const [mapFrameReady, setMapFrameReady] = useState(false);
  // Pseudo-pantalla completa del mapa 3D: respaldo si el navegador
  // deniega la Fullscreen API dentro del iframe (el mapa lo pide por
  // postMessage y aquí el iframe pasa a fijo a toda la ventana).
  const [mapPseudoFs, setMapPseudoFs] = useState(false);
  const mapFrameRef = useRef(null);
  const pendingMapPiece = useRef(null);
  const Relief = useMemo(createRelief, [mapAttempt]);
  const failMap = useCallback(() => { setMapError(true); setMapMode("2d"); }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    let current = true;
    setCatalogStatus("loading");
    setCatalog([]);
    loadCatalog(lang, controller.signal)
      .then((pieces) => {
        if (!current) return;
        setCatalog(pieces);
        setCatalogStatus("ready");
      })
      .catch(() => { if (current) setCatalogStatus("error"); })
      .finally(() => clearTimeout(timeout));
    return () => { current = false; clearTimeout(timeout); controller.abort(); };
  }, [lang, catalogAttempt]);

  useEffect(() => {
    const controller = new AbortController();
    loadCollections(lang, controller.signal)
      .then((cols) => { if (Array.isArray(cols)) setCollections(cols); })
      .catch(() => {});
    return () => controller.abort();
  }, [lang]);

  const mapRef = useRef(), timeRef = useRef(), modalRef = useRef(), lastFocus = useRef(), langRef = useRef(), toastTimer = useRef();
  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  }, []);
  const byId = useMemo(() => Object.fromEntries(L.map((p) => [p.id, p])), [L]);
  const selected = selectedId ? byId[selectedId] : null;
  useEffect(() => {
    if (catalogStatus !== "ready" || selectedId) return;
    const { pieceId } = parseHash();
    if (pieceId && byId[pieceId]) { setActive("coleccion"); setSelectedId(pieceId); }
  }, [catalogStatus, byId]);
  const mapPiece = mapPieceId ? byId[mapPieceId] : null;
  const collectionOptions = useMemo(() => {
    if (collections.length) return collections;
    const map = new Map();
    for (const p of L) {
      if (p.coleccionId == null) continue;
      const cur = map.get(p.coleccionId) || { id: p.coleccionId, nombre: p.collection, total: 0 };
      cur.total += 1;
      map.set(p.coleccionId, cur);
    }
    return [...map.values()];
  }, [collections, L]);
  const N = L.length;
  const countryCount = new Set(L.filter((p) => p.country !== "Desconocido").map((p) => p.country)).size;
  const cultureCount = new Set(L.filter((p) => p.culture !== "Desconocida").map((p) => p.culture)).size;


  useEffect(() => {
    const desktop = matchMedia("(min-width:1024px)");
    const closeDesktop = () => desktop.matches && setMenu(false);
    const onKey = (e) => { if (e.key === "Escape") { setMenu(false); setLangOpen(false); } };
    const onDown = (e) => { if (langRef.current && !langRef.current.contains(e.target)) setLangOpen(false); };
    desktop.addEventListener("change", closeDesktop);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      desktop.removeEventListener("change", closeDesktop);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);
  useEffect(() => {
    const onNavigate = () => {
      const { view, pieceId } = parseHash();
      setActive(view); setMenu(false); setLangOpen(false);
      setSelectedId(pieceId || null);
    };
    window.addEventListener("hashchange", onNavigate);
    return () => window.removeEventListener("hashchange", onNavigate);
  }, []);
  useEffect(() => {
    const key = views.find(([id]) => id === active)?.[1] || "nav.home";
    document.title = `AMATOHTLI — ${t(key)}`;
  }, [active, t]);
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    document.getElementById(active)?.focus({ preventScroll: true });
  }, [active]);
  // Mapa (2D y 3D) llena exactamente la pantalla bajo el encabezado:
  // sin scroll de página ni pie visible mientras está activo.
  useEffect(() => {
    document.body.classList.toggle("mapa-activo", active === "mapa");
    return () => document.body.classList.remove("mapa-activo");
  }, [active]);
  useEffect(() => {
    try { localStorage.setItem("amatohtli-map-mode", mapMode); } catch {}
    if (active === "mapa") setMapVisited((v) => (v.has(mapMode) ? v : new Set(v).add(mapMode)));
  }, [mapMode, active]);
  useEffect(() => {
    if (!selected) return;
    lastFocus.current = document.activeElement;
    document.querySelectorAll("header,main,footer").forEach((e) => (e.inert = true));
    document.body.style.overflow = "hidden";
    modalRef.current?.focus();
    const handler = (e) => {
      if (e.key === "Escape") closePiece();
      if (e.key === "Tab" && modalRef.current) {
        const els = modalRef.current.querySelectorAll('button,a,[tabindex="0"]');
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.body.style.overflow = "";
      document.querySelectorAll("header,main,footer").forEach((e) => (e.inert = false));
      document.removeEventListener("keydown", handler);
      mapFrameRef.current?.contentWindow?.postMessage({ type: "amatohtli:piece-closed" }, window.location.origin);
      lastFocus.current?.focus?.();
    };
  }, [!!selected]);

  const filtered = L.filter(
    (p) =>
      (collectionId === null || p.coleccionId === collectionId) &&
      (culture === ALL || p.culture === culture) &&
      (material === ALL || (p.materials || []).includes(material)) &&
      (region === ALL || p.region === region) &&
      matchesPieceQuery(p, query, [label(t, "country", p.country), t("region." + p.region), shortCollectionName(p.collection)]),
  );
  const filtering = !!query || collectionId !== null || culture !== ALL || material !== ALL || region !== ALL;
  const open = useCallback((id) => { setZoomOpen(false); setSelectedId(id); }, []);
  const closePiece = useCallback(() => {
    setSelectedId(null);
    // Quita ?pieza= conservando la vista actual en el hash.
    if (parseHash().pieceId) {
      history.replaceState(null, "", `#${parseHash().view}`);
    }
  }, []);
  // El mapa embebido pide abrir la ficha del front (el contenedor de objeto
  // de Colección) por id; si el catálogo aún carga, la petición se encola.
  // Abrir la ficha del front desde cualquier modo del mapa (2D o 3D),
  // conservando la nota de ubicación aproximada / sin ubicación.
  const openPieceFromMap = useCallback((id, { approx = false, precision = null, noLocation = false } = {}) => {
    setMapNote({ id: String(id), approx: !!approx, precision, noLocation: !!noLocation });
    setZoomOpen(false);
    setSelectedId(String(id));
  }, []);
  useEffect(() => {
    const reply = (type, id) =>
      mapFrameRef.current?.contentWindow?.postMessage({ type, id }, window.location.origin);
    const openFromMap = ({ id, approx, precision, noLocation }) => {
      openPieceFromMap(id, { approx, precision, noLocation });
      reply("amatohtli:open-piece-ok", id);
    };
    if (pendingMapPiece.current) {
      const pending = pendingMapPiece.current;
      if (byId[pending.id]) { pendingMapPiece.current = null; openFromMap(pending); }
      else if (catalogStatus !== "loading") { pendingMapPiece.current = null; reply("amatohtli:open-piece-failed", pending.id); }
    }
    const onMessage = (e) => {
      if (e.origin !== window.location.origin) return;
      if (!mapFrameRef.current || e.source !== mapFrameRef.current.contentWindow) return;
      const data = e.data;
      if (!data) return;
      if (data.type === "amatohtli:map-ready") { setMapFrameReady(true); return; }
      if (data.type === "amatohtli:map-pseudo-fullscreen") { setMapPseudoFs(!!data.on); return; }
      if (data.type === "amatohtli:select-piece-ok") {
        setMapPieceId((cur) => (String(cur) === String(data.id) ? null : cur));
        return;
      }
      if (data.type !== "amatohtli:open-piece" || data.id == null) return;
      const request = { id: String(data.id), approx: data.approx, precision: data.precision, noLocation: data.noLocation };
      if (byId[request.id]) openFromMap(request);
      else if (catalogStatus === "loading") pendingMapPiece.current = request;
      else reply("amatohtli:open-piece-failed", request.id);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [byId, catalogStatus]);
  useEffect(() => {
    if (!mapPseudoFs) return;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setMapPseudoFs(false);
      mapFrameRef.current?.contentWindow?.postMessage(
        { type: "amatohtli:map-pseudo-fullscreen-off" }, window.location.origin);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mapPseudoFs]);
  useEffect(() => { setMapFrameReady(false); }, [lang]);
  useEffect(() => { if (active !== "mapa") setMapFrameReady(false); }, [active]);
  useEffect(() => { if (active !== "mapa" || mapMode !== "3d") setMapPseudoFs(false); }, [active, mapMode]);
  useEffect(() => {
    if (active === "mapa" && mapMode === "3d" && mapPieceId && mapFrameReady) {
      mapFrameRef.current?.contentWindow?.postMessage(
        { type: "amatohtli:select-piece", id: String(mapPieceId) },
        window.location.origin,
      );
    }
  }, [active, mapMode, mapPieceId, mapFrameReady, lang]);
  const reset = () => { setQuery(""); setCollectionId(null); setCulture(ALL); setMaterial(ALL); setRegion(ALL); };
  const countLabel = (n) => t(n === 1 ? "home.countOne" : "home.countMany", { n });

  const groups = [
    // Años firmados: negativo = a. C./BCE, 0 = rango que cruza el cambio de
    // era, null = sin fecha. «Orígenes» incluye todo lo anterior a 100 d. C.
    { id: "origins", title: t("tl.origins"), range: t("tl.originsRange"), test: (p) => p.year != null && p.year < 100 },
    { id: "first", title: "100–500", range: t("tl.ce"), test: (p) => p.year != null && p.year >= 100 && p.year < 500 },
    { id: "second", title: "500–1000", range: t("tl.ce"), test: (p) => p.year != null && p.year >= 500 && p.year < 1000 },
    { id: "third", title: "1000–1300", range: t("tl.ce"), test: (p) => p.year != null && p.year >= 1000 && p.year < 1300 },
    { id: "fourth", title: "1300+", range: t("tl.ce"), test: (p) => p.year != null && p.year >= 1300 },
    { id: "undated", title: t("tl.noDateTitle"), range: t("tl.noDateRange"), test: (p) => p.year == null },
  ].map((g) => ({ ...g, items: L.filter(g.test) }));
  const maxCount = Math.max(1, ...groups.map((g) => g.items.length));
  const shown = filtered;
  // «origins»/«unknown» no son un siglo concreto: solo llevan texto de contexto.
  const centuryLabel = (c) => (c === "unknown" || c === "origins" ? null : formatCentury(Number(c), lang));

  const mapRegions = [...new Set(L.map((p) => p.region))].map((region) => ({
    key: "region." + region, piece: L.find((p) => p.region === region),
  }));
  const pins = useMemo(() => catalogPins(L), [L]);
  const idx = selected ? L.findIndex((p) => p.id === selected.id) : 0;
  const pad = (n) => String(n).padStart(2, "0");
  const cards = [
    { href: "#coleccion", icon: LibraryBig, title: "inicio.card.catalog.title", desc: "paths.catalog.desc" },
    { href: "#tiempo", icon: Clock3, title: "inicio.card.timeline.title", desc: "inicio.card.timeline.desc" },
    { href: "#mapa", icon: Compass, title: "inicio.card.map.title", desc: "inicio.card.map.desc" },
    { href: "#juegos", icon: Gamepad2, title: "inicio.card.games.title", desc: "paths.games.desc" },
  ];

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById(active)?.focus(); }}>
        {t("a11y.skip")}
      </a>
      <header>
        <a className="brand" href="#inicio" aria-label={t("brand.home")}>
          <Mark />
          <span>AMATOHTLI<small>{t("brand.tag")}</small></span>
        </a>
        <nav id="primary-navigation" className={menu ? "open" : ""} aria-label={t("a11y.mainNav")}>
          {views.map(([id, key]) => (
            <a key={id} href={"#" + id} className={active === id ? "active" : ""} aria-current={active === id ? "page" : undefined} onClick={() => setMenu(false)}>
              {t(key)}
            </a>
          ))}
        </nav>
        <div className="header-right">
          <div className="language" ref={langRef}>
            <button onClick={() => setLangOpen(!langOpen)} aria-expanded={langOpen} aria-haspopup="true" aria-label={`${t("lang.label")}: ${lang.toUpperCase()}`}>
              {lang.toUpperCase()} <span aria-hidden="true">⌄</span>
            </button>
            {langOpen && (
              <div className="language-pop" role="group" aria-label={t("lang.menu")}>
                {LANGS.map((l) => (
                  <button key={l} lang={l} className={l === lang ? "current" : ""} aria-pressed={l === lang} onClick={() => { setLang(l); setLangOpen(false); }}>
                    {l === "es" ? "Español" : "English"} {l === lang && <Check size={14} />}
                  </button>
                ))}
                <span className="lang-soon" lang="de" aria-disabled="true">Deutsch <small>{t("lang.soon")}</small></span>
              </div>
            )}
          </div>
          <a className="header-explore" href="#coleccion">{t("header.explore")} <ArrowUpRight size={16} /></a>
          <button className="menu-toggle" aria-controls="primary-navigation" aria-label={menu ? t("a11y.closeMenu") : t("a11y.openMenu")} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main id="main">
        {catalogStatus !== "ready" && active !== "mapa" && (
          <div className="catalog-status" role={catalogStatus === "error" ? "alert" : "status"}>
            <p>{t(catalogStatus === "loading" ? "col.loading" : "col.loadError")}</p>
            {catalogStatus === "error" && <button className="button outline" onClick={() => setCatalogAttempt((n) => n + 1)}>{t("col.retry")}</button>}
          </div>
        )}
        <section className="hero" id="inicio" hidden={active !== "inicio"} tabIndex={-1}>
          <div className="hero-shade" />
          <div className="hero-content">
            <div className="eyebrow light"><span className="line" /> {t("hero.eyebrow")}</div>
            <h1 aria-label={t("hero.aria")}>
              {t("hero.titleA")}<br />{t("hero.titleB")} <em>{t("hero.titleEm")}</em>
            </h1>
            <p>{t("hero.text")}</p>
            <div className="hero-actions">
              <a href="#coleccion" className="button terracotta">{t("hero.cta")} <ArrowUpRight size={19} /></a>
              <a href="#mapa" className="text-link">{t("inicio.exploreMap")} <ArrowRight size={18} /></a>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true"><div className="hero-photo" /></div>
          <div className="hero-stats">
            <div><strong>{catalogStatus === "ready" ? N : "—"}</strong><span>{t("hero.stat.pieces")}</span></div>
            <div><strong>{countryCount}</strong><span>{t("hero.stat.countries")}</span></div>
            <div><strong>{cultureCount}</strong><span>{t("hero.stat.cultures")}</span></div>
          </div>
          <div className="hero-caption">
            <span className="caption-line" />
            <div>{t("hero.caption")}<small>{t("hero.captionSub")}</small></div>
            <span className="caption-number">01 / {pad(N)}</span>
          </div>
          <a href="#tiempo" className="hero-bottom">{t("hero.bottom")} <ArrowDown size={15} /></a>
          <span className="hero-side">{t("hero.side")}</span>
        </section>
        <div className="intro-strip" hidden={active !== "inicio"}>
          <span><span className="small-star">✳</span> {t("strip.left")}</span>
          <p>{t("strip.mid")}</p>
          <span className="prototype-tag">{t("strip.tag")}</span>
        </div>
        <section className="paths" aria-labelledby="paths-title" hidden={active !== "inicio"}>
          <h2 id="paths-title">{t("paths.title")}</h2>
          <div className="paths-grid">
            {cards.map(({ href, icon: Icon, title, desc }, i) => (
              <a key={href} href={href} className="path-card">
                <span className="path-num">{pad(i + 1)}</span>
                <Icon size={26} strokeWidth={1.3} aria-hidden="true" />
                <h3>{t(title)}</h3>
                <p>{t(desc)}</p>
                <span className="path-open">{t("paths.open")} <ArrowUpRight size={15} /></span>
              </a>
            ))}
          </div>
        </section>

        <section className="collection section-pad" id="coleccion" hidden={active !== "coleccion"} tabIndex={-1}>
          <div className="section-heading">
            <div>
              <div className="eyebrow">{t("col.eyebrow")}</div>
              <h2>{t("col.h2a")} <em>{t("col.h2b")}</em></h2>
            </div>
            <p>{t("col.lead1")}{" "}<br />{t("col.lead2")}</p>
          </div>
          {collectionOptions.length > 0 && (
            <div className="collection-selector" role="group" aria-label={t("col.selectCollection")}>
              <span className="collection-selector-label">{t("col.selectCollection")}</span>
              <div className="collection-pills">
                <button
                  className={"collection-pill " + (collectionId === null ? "selected" : "")}
                  aria-pressed={collectionId === null}
                  onClick={() => setCollectionId(null)}
                >{t("col.allCollections", { n: N })}</button>
                {collectionOptions.map((c) => (
                  <button
                    key={c.id}
                    className={"collection-pill " + (collectionId === c.id ? "selected" : "")}
                    aria-pressed={collectionId === c.id}
                    title={c.nombre}
                    onClick={() => setCollectionId(c.id)}
                  >{shortCollectionName(c.nombre)} ({c.total})</button>
                ))}
              </div>
            </div>
          )}
          <div className="collection-toolbar">
            <label className="search">
              <Search size={19} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search.placeholder")} aria-label={t("col.searchAria")} />
              {query && <button aria-label={t("col.clearSearch")} onClick={() => setQuery("")}><X size={15} /></button>}
            </label>
            <button className="filter-toggle" onClick={() => setFilters(!filters)} aria-expanded={filters}>
              <SlidersHorizontal size={17} /> {t("col.filters")}
            </button>
            <div className={"filter-selects " + (filters ? "show" : "")}>
              <select aria-label={t("col.filterCulture")} value={culture} onChange={(e) => setCulture(e.target.value)}>
                <option value={ALL}>{t("col.allCulturesLong")}</option>
                {[...new Set(L.map((p) => p.culture))].sort((a, b) => a.localeCompare(b, lang)).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select aria-label={t("col.filterMaterial")} value={material} onChange={(e) => setMaterial(e.target.value)}>
                <option value={ALL}>{t("col.allMaterialsLong")}</option>
                {[...L.reduce((m, p) => { (p.materials || []).forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return m; }, new Map())].sort((a, b) => b[1] - a[1]).map(([c]) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select aria-label={t("col.filterRegion")} value={region} onChange={(e) => setRegion(e.target.value)}>
                <option value={ALL}>{t("col.allRegions")}</option>
                {[...new Set(L.map((p) => p.region))].map((c) => <option key={c} value={c}>{t("region." + c)}</option>)}
              </select>
            </div>
          </div>
          <div className="collection-info">
            <span aria-live="polite">
              {filtered.length === 1 ? t("col.foundOne") : t("col.found", { n: filtered.length })}{" "}
              <span className="muted">/ {t("col.sample", { n: N })}</span>
            </span>
            <div>
              {filtering && <button className="clear" onClick={reset}>{t("col.clear")} <X size={12} /></button>}
            </div>
          </div>
          <div className="piece-grid">
            {shown.map((p) => (
              <PieceCard key={p.id} p={p} onOpen={open} onToast={showToast} t={t} />
            ))}
          </div>
          {catalogStatus === "ready" && filtered.length === 0 && (
            <div className="empty">
              <Search size={30} />
              <h3>{t("col.emptyTitle")}</h3>
              <p>{t("col.emptyHint")}</p>
              <button onClick={reset} className="button outline">{t("col.reset")}</button>
            </div>
          )}
          <div className="collection-bottom">
            <p><Info size={14} /> {t("col.disclaimer")}</p>
          </div>
        </section>

        <section className="map-section" id="mapa" hidden={active !== "mapa"} tabIndex={-1} ref={mapRef}
          style={{ padding: 0, display: "flex", flexDirection: "column", height: "calc(100dvh - var(--header-height) - env(safe-area-inset-top))" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "8px var(--gutter, 20px)", background: "var(--paper, #f5f2eb)", borderBottom: "1px solid var(--line, #dbd7ce)", flexShrink: 0 }}>
            <span style={{ fontSize: 10, letterSpacing: 2, fontWeight: 600, color: "#525e49" }}>{t("map.atlas")}</span>
            <div className="map-switch" role="group" aria-label={t("map.mode")}
              style={{ borderColor: "#b9bbae", background: "#fffdf7" }}>
              <button className={mapMode === "2d" ? "selected" : ""} aria-pressed={mapMode === "2d"}
                style={{ color: mapMode === "2d" ? undefined : "#525e49", fontSize: 12, padding: "7px 12px", minHeight: 36 }}
                onClick={() => setMapMode("2d")}>{t("map2d.mode2d")}</button>
              <button className={mapMode === "3d" ? "selected" : ""} aria-pressed={mapMode === "3d"}
                style={{ color: mapMode === "3d" ? undefined : "#525e49", fontSize: 12, padding: "7px 12px", minHeight: 36 }}
                onClick={() => setMapMode("3d")}>{t("map2d.mode3d")}</button>
            </div>
          </div>
          <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
            {((active === "mapa" && mapMode === "2d") || mapVisited.has("2d")) && (
              <div hidden={mapMode !== "2d"} style={{ height: "100%" }}>
                <Suspense fallback={<p role="status" style={{ padding: 24 }}>{t("map.loading")}</p>}>
                  <Map2D pieces={L} status={catalogStatus} lang={lang} t={t}
                    onOpenPiece={openPieceFromMap}
                    onRetryCatalog={() => setCatalogAttempt((n) => n + 1)}
                    externalPieceId={mapMode === "2d" ? mapPieceId : null}
                    onExternalConsumed={() => setMapPieceId(null)} />
                </Suspense>
              </div>
            )}
            {((active === "mapa" && mapMode === "3d") || mapVisited.has("3d")) && (
              <iframe
                ref={mapFrameRef}
                key={lang}
                title={t("nav.map")}
                hidden={mapMode !== "3d"}
                allowFullScreen
                allow="fullscreen"
                src={`/mapa/index.html?lang=${lang}&embed=1&api=${encodeURIComponent(apiBase)}`}
                loading="lazy"
                style={mapPseudoFs && mapMode === "3d"
                  ? { display: "block", position: "fixed", inset: 0, width: "100dvw", height: "100dvh", border: 0, zIndex: 90, background: "#f4f0e6" }
                  : { display: mapMode === "3d" ? "block" : "none", width: "100%", height: "100%", border: 0 }}
              />
            )}
          </div>
        </section>

        <section className="timeline-section section-pad" id="tiempo" hidden={active !== "tiempo"} tabIndex={-1}>
          <div className="section-heading">
            <div>
              <div className="eyebrow">{t("tl.eyebrow")}</div>
              <h2>{t("tl.h2a")}<br className="mobile-br" /> <em>{t("tl.h2b")}</em></h2>
            </div>
            <p>{t("tl.lead")}</p>
          </div>
          <div className="timeline-controls">
            <div className="period-tabs" role="group">
              {[["all", "tl.all"], ["origins", "tl.origins"], ["dated", "tl.dated"], ["undated", "tl.undated"]].map(([id, key]) => (
                <button key={id} className={period === id ? "active" : ""} aria-pressed={period === id} onClick={() => setPeriod(id)}>{t(key)}</button>
              ))}
            </div>
            <div className="timeline-zoom">
              <button aria-label={t("tl.zoomOut")} disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom - 0.25))}><Minus size={15} /></button>
              <span aria-live="polite">{Math.round(zoom * 100)}%</span>
              <button aria-label={t("tl.zoomIn")} disabled={zoom >= 2} onClick={() => setZoom(Math.min(2, zoom + 0.25))}><Plus size={15} /></button>
            </div>
          </div>
          <div className="histogram" role="group" aria-label={t("tl.histAria", { n: N })}>
            {groups.map((g) => (
              <button
                key={g.id}
                onClick={() => {
                  setPeriod(g.id === "origins" || g.id === "undated" ? g.id : "dated");
                  setTimeout(() => document.getElementById("period-" + g.id)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" }), 50);
                }}
              >
                <div className="histogram-bars">
                  {[...Array(12)].map((_, i) => <i key={i} style={{ height: (g.items.length / maxCount) * 100 + "%" }} />)}
                </div>
                <span>{g.id === "origins" ? t("tl.originsLabel") : g.id === "undated" ? t("tl.noDateTitle") : g.title + " " + t("tl.ce")}</span>
                <small>{g.items.length} {g.items.length === 1 ? t("tl.pieceOne") : t("tl.pieceMany")}</small>
              </button>
            ))}
          </div>
          <div className="timeline-scroll" ref={timeRef} tabIndex={0} role="region" aria-label={t("nav.timeline")}>
            <div className="timeline-track" style={{ "--zoom": zoom }}>
              {groups
                .filter((g) => period === "all" || period === g.id || (period === "dated" && !["origins", "undated"].includes(g.id)))
                .map((g) => (
                  <div className={"time-group " + g.id} id={"period-" + g.id} key={g.id}>
                    <div className="time-group-heading">
                      <span className="time-dot" />
                      <h3>{g.title} <small>{g.range}</small></h3>
                      <span aria-label={countLabel(g.items.length)}>{pad(g.items.length)}</span>
                    </div>
                    <details className="time-context">
                      <summary>{t("tl.context")}</summary>
                      {blockCenturies[g.id].map((c) => (
                        <p key={c}>
                          {centuryLabel(c) && <b>{centuryLabel(c)}</b>}
                          {t("eraDesc." + c)}
                        </p>
                      ))}
                      {g.id !== "undated" && <small>{t("tl.contextNote")}</small>}
                    </details>
                    <div className="time-cards">
                      {g.items.map((p) => <PieceCard key={p.id} p={p} compact onOpen={open} onToast={showToast} t={t} />)}
                    </div>
                  </div>
                ))}
            </div>
          </div>
          <div className="timeline-bottom">
            <p>
              <Move size={15} />
              <span className="desktop-text">{t("tl.hintDesktop")}</span>
              <span className="mobile-text">{t("tl.hintMobile")}</span>
            </p>
            <div>
              <button aria-label={t("tl.prev")} onClick={() => timeRef.current.scrollBy({ left: -380, behavior: "smooth" })}><ChevronLeft size={20} /></button>
              <button aria-label={t("tl.next")} onClick={() => timeRef.current.scrollBy({ left: 380, behavior: "smooth" })}><ChevronRight size={20} /></button>
            </div>
          </div>
          <p className="timeline-disclaimer">{t("tl.disclaimer")}</p>
        </section>

        <section className="about-section section-pad" id="acerca" hidden={active !== "acerca"} tabIndex={-1}>
          <div className="about-symbol">
            <Mark />
            <span>{t("about.symbol1")}<br />{t("about.symbol2")}</span>
          </div>
          <div className="about-copy">
            <div className="eyebrow">{t("about.eyebrow")}</div>
            <h2>{t("about.h2a")}<br /><em>{t("about.h2b")}</em></h2>
            <p>{t("about.p1")}</p>
            <p>{t("about.p2")}</p>
            <details className="provenance" open>
              <summary><Info size={17} /> {t("about.provTitle")} <Plus size={16} /></summary>
              <p>{t("about.provText")}</p>
            </details>
            <div className="credits">
              <div>
                <span>{t("about.refCollection")}</span>
                <a href="https://rietberg.ch/" target="_blank" rel="noreferrer">{t("about.refMuseum")} <ArrowUpRight size={14} /></a>
              </div>
              <div>
                <span>{t("about.refResources")}</span>
                <a href="https://commons.wikimedia.org/" target="_blank" rel="noreferrer">Wikimedia Commons <ArrowUpRight size={14} /></a>
              </div>
            </div>
            <p className="demo-note">{t("about.demo", { n: N, c: countryCount, k: cultureCount })}</p>
          </div>
        </section>

        <section className="games-section section-pad" id="juegos" hidden={active !== "juegos"} tabIndex={-1} aria-labelledby="games-title">
          {active === "juegos" && <Suspense fallback={<p role="status">{t("games.loading")}</p>}>
            <GameHub pieces={L} status={catalogStatus} />
          </Suspense>}
        </section>
      </main>
      <footer hidden={active === "mapa"}>
        <a className="brand" href="#inicio">
          <Mark small />
          <span>AMATOHTLI<small>{t("brand.footerTag")}</small></span>
        </a>
        <span>{t("footer.tagline")}</span>
        <a href="#inicio">{t("footer.back")} <ArrowUpRight size={16} /></a>
        <div className="footer-bottom">
          <span>{t("footer.copy")}</span>
          <span>{t("footer.made")}</span>
        </div>
      </footer>
      {zoomOpen && selected && (
        <ZoomViewer src={imgSrc(selected)} alt={t("modal.imgAlt", { title: selected.title })} onClose={() => setZoomOpen(false)} t={t} />
      )}
      <div className={"toast " + (toast ? "show" : "")} role="status" aria-live="polite">{toast}</div>
      {selected && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && closePiece()}>
          <div className="piece-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabIndex={-1} ref={modalRef}>
            <button className="modal-close" aria-label={t("detail.close")} onClick={closePiece}><X size={23} /></button>
            <div className="modal-image">
              <button className="modal-image-button" onClick={() => setZoomOpen(true)} aria-label={t("zoom.open", { title: selected.title })}>
                <SafeImg key={selected.id} src={imgSrc(selected)} alt={t("modal.imgAlt", { title: selected.title })} />
                <span className="zoom-open-hint"><ZoomIn size={14} /> {t("zoom.openHint")}</span>
              </button>
            </div>
            <div className="modal-content">
              <div className="eyebrow">{selected.culture} · {label(t, "country", selected.country)}</div>
              <h2 id="modal-title">{selected.title}</h2>
              <p className="modal-date">{selected.date}</p>
              {selected.desc && <p>{selected.desc}</p>}
              <dl>
                {[
                  ["modal.culture", selected.culture],
                  ["modal.date", selected.date],
                  ["modal.material", selected.materialText],
                  ["modal.size", selected.size],
                  ["modal.inv", selected.inventory],
                  ["modal.place", selected.place],
                  ...(selected.credits ? [["modal.credits", selected.credits]] : []),
                  ["modal.collection", selected.collection],
                ].map(([k, v]) => (
                  <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>
                ))}
              </dl>
              <div className="modal-links">
                {selected.museumUrl && <a href={selected.museumUrl} target="_blank" rel="noreferrer">{t("modal.source")} <ArrowUpRight size={14} /></a>}
                {selected.commonsUrl && <a href={selected.commonsUrl} target="_blank" rel="noreferrer">{t("modal.commons")} <ArrowUpRight size={14} /></a>}
              </div>
              <div className="provenance-alert"><Info size={17} /><p>{t("modal.alert")}</p></div>
              {mapNote && selected.id === mapNote.id && (mapNote.approx || mapNote.noLocation) && (
                <div className="provenance-alert"><Info size={17} /><p>{t(mapNote.approx ? (mapNote.precision === "region" ? "modal.mapApproxRegion" : "modal.mapApprox") : "modal.mapNoLocation")}</p></div>
              )}
              <div className="modal-actions">
                <ShareMenu piece={selected} t={t} variant="modal" onToast={showToast} />
                <button className="button outline" onClick={() => { setMapPieceId(selected.id); setSelectedId(null); location.hash = "mapa"; }}>
                  {t("modal.territory")} <MapPin size={15} />
                </button>
              </div>
              <div className="modal-pagination">
                <button onClick={() => setSelectedId(L[(idx - 1 + N) % N].id)}><ChevronLeft size={16} /> {t("modal.prev")}</button>
                <span>{pad(idx + 1)} / {pad(N)}</span>
                <button onClick={() => setSelectedId(L[(idx + 1) % N].id)}>{t("modal.next")} <ChevronRight size={16} /></button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <I18nProvider>
    <App />
  </I18nProvider>,
);
