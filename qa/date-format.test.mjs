// Formato de fechas con años firmados (negativo = a. C./BCE, 0 = rango que
// cruza el cambio de era, null = sin fecha). Sin navegador ni red.
import assert from "node:assert";
import { formatYear, formatCentury, localizeDateText, normalizePiece } from "../catalog.js";

// formatYear: nunca el año crudo con signo ni un «año 0».
assert.equal(formatYear(-2150, "es"), "2150 a. C.");
assert.equal(formatYear(-2150, "en"), "2150 BCE");
assert.equal(formatYear(-400, "es"), "400 a. C.");
assert.equal(formatYear(-400, "en"), "400 BCE");
assert.equal(formatYear(-1, "es"), "1 a. C.");
assert.equal(formatYear(-1, "en"), "1 BCE");
assert.equal(formatYear(0, "es"), "alrededor del cambio de era");
assert.equal(formatYear(0, "en"), "around the turn of the era");
assert.equal(formatYear(100, "es"), "100 d. C.");
assert.equal(formatYear(100, "en"), "100 CE");
assert.equal(formatYear(1500, "es"), "1500 d. C.");
assert.equal(formatYear(1500, "en"), "1500 CE");
assert.equal(formatYear(null, "es"), null);
assert.equal(formatYear(undefined, "en"), null);
assert.equal(formatYear("", "es"), null);

// formatCentury: bloques de siglo con era, sin «siglo -2».
assert.equal(formatCentury(-2200, "es"), "Siglo XXII a. C. (2200–2101 a. C.)");
assert.equal(formatCentury(-2200, "en"), "22nd century BCE (2200–2101 BCE)");
assert.equal(formatCentury(-400, "es"), "Siglo IV a. C. (400–301 a. C.)");
assert.equal(formatCentury(-400, "en"), "4th century BCE (400–301 BCE)");
assert.equal(formatCentury(-200, "es"), "Siglo II a. C. (200–101 a. C.)");
assert.equal(formatCentury(-200, "en"), "2nd century BCE (200–101 BCE)");
assert.equal(formatCentury(-100, "es"), "Siglo I a. C. (100–1 a. C.)");
assert.equal(formatCentury(0, "es"), "Siglo I d. C. (1–99 d. C.)");
assert.equal(formatCentury(0, "en"), "1st century CE (1–99 CE)");
assert.equal(formatCentury(100, "es"), "Siglo II d. C. (100–199 d. C.)");
assert.equal(formatCentury(1500, "en"), "16th century CE (1500–1599 CE)");
// Un año suelto se normaliza a su bloque de siglo.
assert.equal(formatCentury(-2150, "en"), "22nd century BCE (2200–2101 BCE)");

// localizeDateText: la API devuelve `fecha` en español también en inglés.
assert.equal(localizeDateText("2300 a. C. – 2000 a. C.", "en"), "2300 BCE – 2000 BCE");
assert.equal(localizeDateText("2300 a. C. – 2000 a. C.", "es"), "2300 a. C. – 2000 a. C.");
assert.equal(localizeDateText("siglos 5–4 a. C. (?)", "en"), "5th–4th century BCE (?)");
assert.equal(localizeDateText("siglo 2 a. C.–siglo 2 d. C.", "en"), "2nd century BCE–2nd century CE");
assert.equal(localizeDateText("siglo XIV d. C.", "en"), "14th century CE");
assert.equal(localizeDateText("antes de siglo 16 d. C.", "en"), "before the 16th century CE");
assert.equal(localizeDateText("700 a.C. – 100 d.C.", "es"), "700 a. C. – 100 d. C.");

// normalizePiece: sin texto de fecha, el año firmado manda (incluido 0);
// sin año ni fecha, «sin fecha confirmada».
const base = { id: 1, titulo: "X" };
assert.equal(normalizePiece({ ...base, year: -2150, fecha: "" }, "es").date, "2150 a. C.");
assert.equal(normalizePiece({ ...base, year: -2150, fecha: "" }, "en").date, "2150 BCE");
assert.equal(normalizePiece({ ...base, year: 0, fecha: "" }, "es").date, "alrededor del cambio de era");
assert.equal(normalizePiece({ ...base, year: 0, fecha: "200 a. C.–200 d. C." }, "en").date, "200 BCE–200 CE");
assert.equal(normalizePiece({ ...base, year: null, fecha: "" }, "es").date, "Sin fecha confirmada");
assert.equal(normalizePiece({ ...base, year: null, fecha: "" }, "en").date, "No confirmed date");

console.log("date-format OK · años firmados, siglos a. C./BCE, año 0 y localización de fecha");
