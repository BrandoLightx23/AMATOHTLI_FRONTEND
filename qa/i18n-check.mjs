// Verifica que es/en tengan las mismas claves y que cada clave usada en el código exista.
import { readFileSync, readdirSync } from "node:fs";
import { translations as base } from "../i18n/translations.js";
import app from "../i18n/translations.app.js";
import games from "../i18n/translations.games.js";
const d = { es: { ...base.es, ...app.es, ...games.es }, en: { ...base.en, ...app.en, ...games.en } };
let bad = 0;
const fail = (m) => { console.error("✗", m); bad++; };
for (const k of Object.keys(d.es)) if (!(k in d.en)) fail(`falta en EN: ${k}`);
for (const k of Object.keys(d.en)) if (!(k in d.es)) fail(`falta en ES: ${k}`);
const sourceFiles = [new URL("../src.jsx", import.meta.url), ...readdirSync(new URL("../games/", import.meta.url)).filter((name) => name.endsWith(".jsx")).map((name) => new URL(`../games/${name}`, import.meta.url))];
const src = sourceFiles.map((file) => readFileSync(file, "utf8")).join("\n");
const used = new Set([...src.matchAll(/["'`]((?:[a-z][A-Za-z0-9]*)\.[A-Za-z0-9_. ]+)["'`]/g)].map((m) => m[1]));
for (const k of used) if (/^(a11y|nav|brand|header|hero|strip|paths|col|card|toast|map|region|material|tl|about|games|game|mem|mp|mm|diff|footer|modal|inicio|hub|compass|zoom|detail|lang|info|home|image)\./.test(k) && !(k in d.es)) fail(`clave usada sin definir: ${k}`);
for (const c of ["origins","000","100","200","300","400","500","600","700","800","900","1000","1100","1200","1300","1400","1500","unknown"])
  for (const l of ["es","en"]) if (!d[l]["eraDesc."+c]) fail(`eraDesc.${c} (${l})`);
console.log(bad ? `${bad} problema(s)` : `i18n OK · ${Object.keys(d.es).length} claves ES/EN; catálogo obtenido de la API`);
process.exit(bad ? 1 : 0);
