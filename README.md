# AMATOHTLI frontend

React + Vite + Three.js, conectado al catálogo PostgreSQL del backend. Arranca el backend (puerto 3000 o 3001) y este frontend en paralelo.

```powershell
npm ci
npm run dev
```

Vite sirve el frontend en `http://localhost:5173` y reenvía `/api` al backend configurado en `.env.local` (puerto 3001 en esta copia; 3000 por defecto). El backend debe estar activo; también puedes ejecutar `npm run dev` desde la carpeta superior para arrancar ambos.

- `catalog.js`: carga y adapta todas las piezas de `/api/objects`. Usa URLs de imágenes reales, inventarios del catálogo e idioma de la API.
- `src.jsx`: vistas Inicio, Colección, Línea de tiempo, Mapa, Juegos y Acerca de.
- `games/`: cinco juegos adaptados del frontend aportado, con carga diferida y piezas reales del catálogo.
- `i18n/`: textos de interfaz ES/EN. Los campos del catálogo dependen de las traducciones disponibles en el backend.
- `terrain.jsx`: relieve interpretativo con carga diferida y respaldo 2D.
- `public/images/`: mapa, portada ilustrativa y fuentes del diseño. Las tarjetas y fichas utilizan las imágenes del catálogo.
- `qa/integration.cjs`: comprobación de la conexión real y los estados de error.
- `qa/games.cjs`: partidas completas en escritorio y móvil, puntuaciones, dificultades, modos, teclado, idiomas y errores de la API.

`npm run build` genera `dist`. El backend también sirve esa compilación desde su propio puerto. `npm run preview` conserva el proxy de `/api`.

El HTML autónomo del prototipo anterior no contiene la integración: usa el proyecto servido por HTTP para consultar los datos reales. Las pruebas visuales antiguas que esperan diez piezas corresponden al prototipo; `test:integration` valida el catálogo conectado actual.

## Juegos

Abre `http://localhost:5173/#juegos`.

- **Memorama:** 6, 10 o 15 parejas; temporizador, movimientos, 150 puntos por pareja, penalización de 20 por fallo y bono al completar.
- **Une la pieza:** tres rondas de 4, 6 u 8 piezas. Selección por imagen o por nombre, 100 puntos por conexión y penalización de 25 por fallo. Se evitan nombres duplicados en una ronda.
- **Museo Match:** tablero de 8 × 8 con seis imágenes; 60 segundos, 25 intercambios válidos o práctica sin límite. Se deshacen los intercambios sin combinación, se resuelven cascadas y se reorganiza un tablero sin movimientos. Cada ficha eliminada suma 20 puntos. Flechas para navegar y Enter o espacio para seleccionar.
- **Adivina la cultura** y **¿De dónde es?:** diez piezas distintas con cuatro respuestas por pregunta, corrección y resultado final. Se excluyen los metadatos desconocidos.

Todos los juegos usan las imágenes y metadatos de la API, muestran un respaldo si falla una imagen y deshabilitan el inicio cuando faltan datos. Los temporizadores y las acciones pendientes se cancelan al reiniciar o salir; cambiar de idioma inicia una partida nueva en ese idioma. Las puntuaciones corresponden a la sesión y no se envían al backend.

```powershell
npm run test:games:engine
npm run test:games
npm run test:i18n
```

El motor se verifica sin navegador; la prueba funcional requiere Chrome, Edge o Chromium de Playwright. También admite `BROWSER_PATH` y `FRONTEND_URL`.

## Cambios 2026-12-14

- **Reemplazo de producción:** `main` pasó a ser el front CoAfina (app de Steph con mapas 2D/3D); el front anterior quedó respaldado en la rama `backup/frontend-main-2026-12-14`. Catálogo al cierre del día: 1,080 piezas en 9 colecciones.
- **Mapas y precisión de ubicación:** ambos mapas leen `ubicacionPrecision` (región/país = aproximada con anillo y dispersión determinista, registrada = precisa, sin coordenadas = sin marcador) y el pie de cobertura sigue los conteos reales de la API. Layout de Android sin cambios.
- **Buscador restaurado:** indexa metadatos directamente (título, cultura canónica/original/del museo, material, inventario, colección, origen, fecha, autor, créditos, descripción sustantiva), sin acentos y con tokens AND, en Colección y en ambos mapas.
- **Wikimedia Commons:** la ficha muestra «Consultar en Wikimedia Commons» junto a «Consultar ficha en el museo» solo cuando la API trae `commonsPageUrl` real (1,046 de 1,080 piezas).
- **Compartir en lugar de guardar:** se eliminó «Guardar pieza» (botón, filtro, estado y `localStorage`) y se añadió compartir estilo Pinterest (Web Share nativo, Pinterest con imagen, X, Facebook, WhatsApp, Telegram, copiar enlace) con enlaces profundos `#coleccion?pieza=<id>` que abren la ficha de la pieza.

## Cambios 2026-12-24

- **Etiquetas a. C./BCE:** el backend ahora sirve años firmados (negativo = a. C./BCE, 0 = rango que cruza el cambio de era, `null` = sin fecha; 271 piezas a. C., 17 con año 0, 60 sin fecha). `catalog.js` centraliza `formatYear`/`formatCentury`/`localizeDateText`: «2150 a. C.» / "2150 BCE", siglos con era («Siglo II a. C.» / "2nd century BCE", nunca «siglo -2» ni el año crudo «-2150»). El año 0 no existe en el calendario histórico, así que sin texto de fecha se muestra «alrededor del cambio de era» / "around the turn of the era"; con texto del catálogo se respeta el rango («200 a. C.–200 d. C.»).
- **Línea de tiempo y mapas:** el bloque «Orígenes» se etiqueta «a. C. y antes de 100 d. C.» / "BCE and before 100 CE" en la línea de tiempo y en los selectores de época de ambos mapas (2D y 3D), con texto de contexto general (`eraDesc.origins`) en vez del siglo 0–99. La ficha localiza la fecha en inglés (la API la devuelve en español: «siglos 5–4 a. C.» → "5th–4th century BCE") y, si falta el texto, formatea el año firmado en vez de decir «sin fecha». Layout de Android sin cambios.
- **Verificación:** `npm run test:dates` (formato de años/siglos/localización) y `npm run test:i18n`.
- **Créditos como metadato:** la fila «Autor» salió de la ficha (era
  «Desconocido»/«Unknown» en las 1,079 piezas) y entró «Créditos» /
  "Credits" como metadato (presente en 358 piezas, p. ej. legado
  Rockefeller del Met; la fila se oculta sin crédito). El overlay de
  créditos sobre la imagen se eliminó por duplicar ese campo; no hay
  crédito de fotografía distinto en la API.
- **Filtro de materiales canónico:** el backend normaliza materiales a
  77 valores canónicos + 20 técnicas; Colección y mapas 2D/3D filtran por
  ese vocabulario ordenado por frecuencia (Cerámica, Piedra, Fibra
  natural…). La búsqueda sigue encontrando variantes originales.
- **Catálogo 1,079:** una pieza WLA resultó duplicado de otra y quedó
  como foto alterna; títulos-nombre de archivo en cero.
