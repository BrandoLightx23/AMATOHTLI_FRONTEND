import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { americaPolygons, worldPolygons, lakePolygons, worldWaterPolygons, riverPaths } from './map-data.js';

const zones=['Mesoamérica','Caribe','Área Intermedia','Andes','Amazonía'];
let data=[];
let counts={'Mesoamérica':0,'Caribe':0,'Área Intermedia':0,'Andes':0,'Amazonía':0};
let dataState='loading', dataStats=null, filterMaterial='all', filterCollection='all';
let collections=[];
const i18n={es:{topline:'AMÉRICA · ARTE PRECOLOMBINO',eyebrowExplore:'TU ATLAS',explore:'Explorar',overview:'Vista general',zone:'ZONA',material:'MATERIAL',collection:'COLECCIÓN',clear:'Limpiar',search:'Buscar piezas, culturas…',atlasOverview:'EL ATLAS',catalog:'Un catálogo en movimiento',dragHint:'Arrastra para explorar',zoomHint:'Desliza para acercar',allZones:'Todas las zonas',allMaterials:'Todos',allCollections:'Todas las colecciones',noResults:'No hay piezas con estos filtros.',noPieces:'Sin piezas verificadas en esta zona',origin:'ORIGEN',date:'FECHA',materialLabel:'MATERIAL',dimensions:'DIMENSIONES',notRecorded:'No consta',currentMuseum:'MUSEO ACTUAL',museumLink:'Ver en el museo',commonsLink:'Ver en Wikimedia Commons',provenance:'Procedencia por confirmar. El origen se atribuye según el registro; no documenta toda la historia de excavación o adquisición. El arco al museo es ilustrativo, no una ruta histórica verificada.',museum:'Museo',zonesPlural:'zonas culturales',searchToast:'Busca por título, cultura o museo',generalTitle:'Vista general',mapStamp:'CARTOGRAFÍA · NATURAL EARTH',stampCompact:'Zonas aprox. · límites variables',mapScale:'1:10m Américas · 1:50m mundo · Equal Earth',focusKey:'AMÉRICA EN FOCO',mutedKey:'MUNDO ATENUADO',culturalApprox:'Zonas culturales aproximadas y variables · relieve ilustrativo',mapTooltip:'Costa Natural Earth; proyección equivalente Equal Earth. Las zonas culturales y el relieve son ilustrativos.',reset:'Vista restablecida',collectionCaption:'de catálogo completo',emptyAmazon:'Sin piezas verificadas en esta zona',epoch:'ÉPOCA',allEpochs:'Todas las épocas',epochOrigins:'Orígenes · antes de 100 d.C.',epochUndated:'Sin fecha confirmada',epochNote:'Los intervalos son una guía de navegación, no periodos históricos universales.',pieces:'piezas',loadingPieces:'Cargando piezas del museo…',loadError:'No pudimos cargar las piezas del museo. Revisa tu conexión e inténtalo de nuevo.',retry:'Reintentar',locatedNote:'{located} de {total} piezas con ubicación en el mapa · {approx} aproximadas por país',approxLocation:'Ubicación aproximada: centroide del país de origen, no el sitio exacto.',noLocation:'Esta pieza no tiene ubicación registrada; se muestra solo en la lista.',inventory:'INVENTARIO',showingCap:'Mostrando {shown} de {total} · afina los filtros para ver el resto',hideStamp:'Ocultar letrero de cartografía',showStamp:'Mostrar letrero de cartografía',fullscreen:'Pantalla completa',exitFullscreen:'Salir de pantalla completa',hidePanel:'Ocultar panel',showPanel:'Mostrar filtros',clusterApprox:'incluye ubicaciones aproximadas por país',clusterZoom:'Acercar a estas piezas'},en:{topline:'THE AMERICAS · PRE-COLUMBIAN ART',eyebrowExplore:'YOUR ATLAS',explore:'Explore',overview:'Overview',zone:'REGION',material:'MATERIAL',collection:'COLLECTION',clear:'Clear',search:'Search objects, cultures…',atlasOverview:'THE ATLAS',catalog:'A catalogue in motion',dragHint:'Drag to explore',zoomHint:'Scroll to zoom',allZones:'All regions',allMaterials:'All',allCollections:'All collections',noResults:'No objects match these filters.',noPieces:'No verified objects in this region',origin:'ORIGIN',date:'DATE',materialLabel:'MATERIAL',dimensions:'DIMENSIONS',notRecorded:'Not recorded',currentMuseum:'CURRENT MUSEUM',museumLink:'View at museum',commonsLink:'View on Wikimedia Commons',provenance:'Provenance to be confirmed. The attributed origin follows the record, not a full excavation or acquisition history. The museum arc is illustrative, not a verified historical route.',museum:'Museum',zonesPlural:'cultural regions',searchToast:'Search by title, culture, or museum',generalTitle:'Overview',mapStamp:'CARTOGRAPHY · NATURAL EARTH',stampCompact:'Approx. regions · variable borders',mapScale:'1:10m Americas · 1:50m world · Equal Earth',focusKey:'AMERICAS IN FOCUS',mutedKey:'MUTED WORLD',culturalApprox:'Approximate, variable cultural regions · illustrative relief',mapTooltip:'Natural Earth coastline; Equal Earth equal-area projection. Cultural regions and terrain are illustrative.',reset:'View reset',collectionCaption:'in full catalogue',emptyAmazon:'No verified objects in this region',epoch:'EPOCH',allEpochs:'All epochs',epochOrigins:'Origins · before 100 CE',epochUndated:'No confirmed date',epochNote:'The intervals are navigation aids, not universal historical periods.',pieces:'objects',loadingPieces:'Loading museum objects…',loadError:'We could not load the museum objects. Check your connection and try again.',retry:'Retry',locatedNote:'{located} of {total} objects located on the map · {approx} approximate by country',approxLocation:'Approximate location: origin-country centroid, not the exact site.',noLocation:'This object has no recorded location; it appears in the list only.',inventory:'INVENTORY',showingCap:'Showing {shown} of {total} · refine filters to see the rest',hideStamp:'Hide cartography label',showStamp:'Show cartography label',fullscreen:'Full screen',exitFullscreen:'Exit full screen',hidePanel:'Hide panel',showPanel:'Show filters',clusterApprox:'includes approximate by-country locations',clusterZoom:'Zoom to these objects'}};
let lang=new URLSearchParams(location.search).get('lang')==='en'?'en':'es', selectedId=null, activeZone='all', activeEpoch='all', labelsOn=true, overviewMode=false, autoRotate=false, filterText='';
// Embebido en el front: la ficha la abre el contenedor de objeto de Colección
// (postMessage al padre con el id); la ficha propia queda como respaldo si el
// padre no puede abrirla (catálogo caído, id desconocido) o en modo autónomo.
const embedded=new URLSearchParams(location.search).has('embed')||window.self!==window.top;
let pendingParentOpen=null;
function openOwnDetail(d){$('#detailContent').innerHTML=detailHtml(d);$('#detailPanel').classList.add('open');}
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==window.parent)return;
  const msg=e.data;if(!msg)return;
  if(msg.type==='amatohtli:open-piece-ok'&&pendingParentOpen&&String(msg.id)===String(pendingParentOpen.id)){
    clearTimeout(pendingParentOpen.timer);pendingParentOpen=null;
  }else if(msg.type==='amatohtli:open-piece-failed'&&pendingParentOpen&&String(msg.id)===String(pendingParentOpen.id)){
    clearTimeout(pendingParentOpen.timer);const d=pendingParentOpen.piece;pendingParentOpen=null;
    if(selectedId===d.id)openOwnDetail(d);
  }else if(msg.type==='amatohtli:select-piece'&&msg.id!=null){
    // «Ver territorio» desde Colección: acuse inmediato y selección en el
    // mapa (se encola si los datos reales aún no llegan).
    window.parent.postMessage({type:'amatohtli:select-piece-ok',id:String(msg.id)},location.origin);
    selectPieceFromParent(msg.id);
  }else if(msg.type==='amatohtli:map-pseudo-fullscreen-off'){
    if(typeof setPseudoFs==='function'&&pseudoFs)setPseudoFs(false);
  }else if(msg.type==='amatohtli:piece-closed'){
    const canvas=$('#mapCanvas');if(canvas){canvas.tabIndex=-1;canvas.focus({preventScroll:true});}
  }
});
const t=k=>i18n[lang][k]||k;
const zoneName=z=>lang==='en'?({'Mesoamérica':'Mesoamerica','Caribe':'Caribbean','Área Intermedia':'Intermediate Area','Amazonía':'Amazonia'}[z]||z):z;
const $=s=>document.querySelector(s);
const sceneWrap=$('#scene-wrap');
// El lienzo manda: en teléfono el mapa ocupa la franja superior (44%
// del alto) y los filtros van debajo en flujo normal, así que
// renderer, cámara, etiquetas y raycast se miden contra #scene-wrap,
// no contra la ventana. En escritorio el wrap es pantalla completa.
const sceneSize=()=>[sceneWrap.clientWidth||innerWidth,sceneWrap.clientHeight||innerHeight];
const scene = new THREE.Scene();
scene.background = new THREE.Color('#f4f0e6');
scene.fog = new THREE.Fog('#f4f0e6', 55, 110);

const isMobile = innerWidth <= 760;
const [sceneW, sceneH] = sceneSize();
const camera = new THREE.PerspectiveCamera(isMobile ? 49 : 40, sceneW / sceneH, .1, 140);
camera.position.set(isMobile ? -.9 : 0, isMobile ? 15.5 : 16.7, isMobile ? -8.2 : -10.5);
const renderer = new THREE.WebGLRenderer({ canvas: $('#mapCanvas'), antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.4 : 1.6));
renderer.setSize(sceneW, sceneH);
renderer.shadowMap.enabled = !isMobile; // preserve a light Android GPU budget
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
scene.add(new THREE.HemisphereLight(0xfff5e5, 0x786b56, 1.55));
const sun = new THREE.DirectionalLight(0xfff2d4, 2.08);
sun.position.set(-8, 18, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -12;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x9fc6b9, .42);
fill.position.set(9, 7, -9);
scene.add(fill);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = .07;
// Left-drag rotates; right-drag or two fingers pans across the complete world.
controls.enablePan = true;
controls.screenSpacePanning = false;
controls.minDistance = 6.5; controls.maxDistance = 58;
controls.minPolarAngle = .24; controls.maxPolarAngle = 1.16;
controls.target.set(isMobile ? -.9 : 0, .1, 0);
controls.autoRotateSpeed = .32;
const mapGroup = new THREE.Group();
scene.add(mapGroup);
const labelRoot = $('#world-labels');
const mat = (color, roughness = .96) => new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });

// Equal Earth: a global equal-area projection centered at 90°W. The eastern
// cartographic seam is at 90°E; the Natural Earth geometries are split there
// before projection. All objects, rivers, labels and museum routes share this formula.
const WORLD_SCALE = 3.85, LON0 = -90, DEG = Math.PI / 180;
const A1 = 1.340264, A2 = -.081106, A3 = .000893, A4 = .003796;
function mapPoint(lat, lon) {
  const theta = Math.asin(Math.sqrt(3) / 2 * Math.sin(lat * DEG));
  const t2 = theta * theta, t6 = t2 * t2 * t2;
  const denom = A1 + 3 * A2 * t2 + 7 * A3 * t6 + 9 * A4 * t6 * t2;
  const x = (2 * Math.sqrt(3) / 3) * ((lon - LON0) * DEG) * Math.cos(theta) / denom;
  const z = A1 * theta + A2 * theta ** 3 + A3 * theta ** 7 + A4 * theta ** 9;
  // Camera looks north from the south edge of the slab: negate map X so east
  // appears on the viewer's right (without mirroring any geographic data).
  return [-x * WORLD_SCALE, z * WORLD_SCALE];
}
function geoFromMap(x, z) {
  const y = z / WORLD_SCALE;
  let theta = y / A1;
  for (let n = 0; n < 7; n++) {
    const t2 = theta * theta, t6 = t2 * t2 * t2;
    const f = A1 * theta + A2 * theta ** 3 + A3 * theta ** 7 + A4 * theta ** 9 - y;
    const df = A1 + 3 * A2 * t2 + 7 * A3 * t6 + 9 * A4 * t6 * t2;
    theta -= f / df;
  }
  const lat = Math.asin(THREE.MathUtils.clamp(2 / Math.sqrt(3) * Math.sin(theta), -1, 1)) / DEG;
  const t2 = theta * theta, t6 = t2 * t2 * t2;
  const denom = A1 + 3 * A2 * t2 + 7 * A3 * t6 + 9 * A4 * t6 * t2;
  const lon = LON0 - (x / WORLD_SCALE * 3 * denom / (2 * Math.sqrt(3) * Math.cos(theta))) / DEG;
  return [lat, lon];
}
function shapeFromGeography(coords) {
  const shape = new THREE.Shape();
  coords.forEach(([lat, lon], i) => {
    const [x, z] = mapPoint(lat, lon);
    if (!i) shape.moveTo(x, -z); else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}
function flatMapMesh(polygons, y, material) {
  const shape = new THREE.ShapeGeometry(polygons.map(shapeFromGeography));
  const mesh = new THREE.Mesh(shape, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mapGroup.add(mesh);
  return mesh;
}

// Cream museum slab, with a desaturated sea under the global coastlines.
const plate = new THREE.Mesh(new THREE.BoxGeometry(22.85, .9, 11.85), mat('#d9cfb9'));
plate.position.y = -.44; plate.castShadow = true; plate.receiveShadow = true;
mapGroup.add(plate);
const top = new THREE.Mesh(new THREE.BoxGeometry(22.67, .035, 11.67), mat('#e9e0ce'));
top.position.y = .027; top.receiveShadow = true; mapGroup.add(top);
const water = new THREE.Mesh(new THREE.PlaneGeometry(22.45, 11.43),
  new THREE.MeshBasicMaterial({ color: '#a7c2b8' }));
water.rotation.x = -Math.PI / 2; water.position.y = .064; mapGroup.add(water);

// Soft museum spotlight on the American corridor, not on the background world.
const glowCanvas = document.createElement('canvas');
glowCanvas.width = glowCanvas.height = 256;
const ctx = glowCanvas.getContext('2d');
const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 125);
grad.addColorStop(0, 'rgba(208,239,210,0.62)');
grad.addColorStop(.54, 'rgba(191,226,202,0.40)');
grad.addColorStop(1, 'rgba(182,218,194,0)');
ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 256);
const glowTexture = new THREE.CanvasTexture(glowCanvas);
glowTexture.colorSpace = THREE.SRGBColorSpace;
const [glowX, glowZ] = mapPoint(-10, -79);
const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 10.3),
  new THREE.MeshBasicMaterial({ map: glowTexture, transparent: true, depthWrite: false, opacity: .86 }));
glowPlane.rotation.x = -Math.PI / 2;
glowPlane.position.set(glowX, .078, glowZ);
mapGroup.add(glowPlane);

// Thin, geometrically projected graticule. Like coastlines, its position is data,
// not a painted texture that could warp independently of object markers.
const graticuleMat = new THREE.LineBasicMaterial({ color: '#f3f5e9', transparent: true, opacity: .32, depthWrite: false });
for (let lon = -240; lon <= 60; lon += 30) {
  const pts = [];
  for (let lat = -84; lat <= 84; lat += 3) {
    const [x, z] = mapPoint(lat, lon); pts.push(new THREE.Vector3(x, .09, z));
  }
  mapGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), graticuleMat));
}
for (let lat = -60; lat <= 60; lat += 30) {
  const pts = [];
  for (let lon = -270; lon <= 90; lon += 3) {
    const [x, z] = mapPoint(lat, lon); pts.push(new THREE.Vector3(x, .09, z));
  }
  mapGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), graticuleMat));
}

// 1:50m Natural Earth land outside America is intentionally matte and subdued.
// No lights, relief, cultural pins or fictitious objects are placed there.
// Las islas diminutas extruidas se leían como fragmentos flotantes en los
// océanos: van planas a la altura de la tierra, sin perder ninguna isla real.
const polygonAreaDeg = coords => {
  let a = 0;
  for (let i = 0, j = coords.length - 1; i < coords.length; j = i++)
    a += (coords[j][1] + coords[i][1]) * (coords[j][0] - coords[i][0]);
  return Math.abs(a / 2);
};
const worldGeometry = new THREE.ExtrudeGeometry(
  worldPolygons.filter(p => polygonAreaDeg(p) >= .05).map(shapeFromGeography),
  { depth: .095, bevelEnabled: false, steps: 1 });
const worldLand = new THREE.Mesh(worldGeometry, new THREE.MeshBasicMaterial({ color: '#9aa69f' }));
worldLand.rotation.x = -Math.PI / 2; worldLand.position.y = .095;
mapGroup.add(worldLand);
flatMapMesh(worldPolygons.filter(p => polygonAreaDeg(p) < .05), .193,
  new THREE.MeshBasicMaterial({ color: '#9aa69f', side: THREE.DoubleSide }));
// The Caspian Sea is a hole in the Eurasian mainland, not an invented lake.
flatMapMesh(worldWaterPolygons, .197, new THREE.MeshBasicMaterial({ color: '#a7c2b8' }));

// 1:10m coastlines throughout the Americas; the focus fades north of the
// southern United States without clipping or inventing a coast at that latitude.
const northColor = new THREE.Color('#9daaa0');
const focusColor = new THREE.Color('#bdac87');
const focusStartZ = mapPoint(33, -90)[1];
const focusEndZ = mapPoint(44, -90)[1];
// La colección no tiene piezas al sur de Perú/Bolivia: el cono sur se atenúa
// hacia el tono del mundo de fondo sin recortar el continente.
const southFocusZ = mapPoint(-24, -70)[1];
const southMutedZ = mapPoint(-38, -70)[1];
const americaMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
americaMat.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('void main() {',
    'varying float vMapLatitude;\nvoid main() {');
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nvMapLatitude = -position.y;');
  shader.fragmentShader = shader.fragmentShader.replace('void main() {',
    'varying float vMapLatitude;\nvoid main() {');
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>',
    `#include <color_fragment>\nfloat focus = (1.0 - smoothstep(${focusStartZ.toFixed(4)},${focusEndZ.toFixed(4)},vMapLatitude)) * smoothstep(${southMutedZ.toFixed(4)},${southFocusZ.toFixed(4)},vMapLatitude);\n` +
    `diffuseColor.rgb = mix(vec3(${northColor.r.toFixed(5)},${northColor.g.toFixed(5)},${northColor.b.toFixed(5)}),` +
    `vec3(${focusColor.r.toFixed(5)},${focusColor.g.toFixed(5)},${focusColor.b.toFixed(5)}),focus);`);
};
const americaGeometry = new THREE.ExtrudeGeometry(
  americaPolygons.filter((p, i) => i === 0 || polygonAreaDeg(p) >= .05).map(shapeFromGeography),
  { depth: .19, bevelEnabled: false, steps: 1 });
const americaLand = new THREE.Mesh(americaGeometry, americaMat);
americaLand.rotation.x = -Math.PI / 2; americaLand.position.y = .104;
americaLand.receiveShadow = true; mapGroup.add(americaLand);
flatMapMesh(americaPolygons.filter((p, i) => i > 0 && polygonAreaDeg(p) < .05), .298,
  new THREE.MeshBasicMaterial({ color: '#b3a37f', side: THREE.DoubleSide }));

// Keep the major real lakes visible instead of filling them as land.
flatMapMesh(lakePolygons, .333, new THREE.MeshBasicMaterial({ color: '#7ba79d', side: THREE.DoubleSide }));

// Triangular color facets form subtle low-poly texture INSIDE the real continent.
// Heights and palettes are artistic; the underlying coast and projection are not.
const outlineXZ = americaPolygons[0].map(([lat, lon]) => mapPoint(lat, lon));
function insideOutline(x, z) {
  let inside = false;
  for (let i = 0, j = outlineXZ.length - 1; i < outlineXZ.length; j = i++) {
    const [xi, zi] = outlineXZ[i], [xj, zj] = outlineXZ[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi) inside = !inside;
  }
  return inside;
}
function regionColor(lat, lon) {
  if (lat < -40) return '#b0af94'; // Patagonia
  if (lat < -18 && lon > -66 && lon < -48) return '#aeaa80'; // southern grassland
  if (lat > -16 && lat < 6 && lon > -78 && lon < -49) return '#699063'; // Amazonian lowlands
  if (lat > 6 && lat < 23 && lon > -96 && lon < -76) return '#79956c'; // humid Mesoamerica
  if (lat > -54 && lat < 10 && lon > -83 && lon < -65) return '#b29470'; // Andean belt
  if (lat > 22 && lat < 39 && lon > -120 && lon < -100) return '#c08f68'; // arid north
  if (lat > -36 && lon > -65 && lon < -34) return '#879e72'; // Atlantic forests
  return '#b5ad82';
}
function buildTerrainFacets() {
  const xs = outlineXZ.map(p => p[0]), zs = outlineXZ.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minZ = Math.min(...zs), maxZ = Math.max(...zs), step = .29;
  const nx = Math.ceil((maxX - minX) / step), nz = Math.ceil((maxZ - minZ) / step);
  const inside = new Uint8Array((nx + 1) * (nz + 1));
  const heights = new Float32Array(inside.length);
  const index = (i, j) => j * (nx + 1) + i;
  const rand = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = minX + i * step, z = minZ + j * step, k = index(i, j);
    inside[k] = insideOutline(x, z) ? 1 : 0;
    heights[k] = .301 + rand(i, j) * .012;
  }
  const positions = [], colors = [];
  const addTri = (pts, base, shade) => {
    const c = base.clone().multiplyScalar(shade);
    for (const [x, z, k] of pts) {
      positions.push(x, heights[k], z); colors.push(c.r, c.g, c.b);
    }
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const ia = index(i, j), ib = index(i + 1, j), ic = index(i + 1, j + 1), id = index(i, j + 1);
    if (!(inside[ia] && inside[ib] && inside[ic] && inside[id])) continue;
    const x = minX + i * step, z = minZ + j * step;
    const [lat, lon] = geoFromMap(x + step * .5, z + step * .5);
    const fade = Math.max(THREE.MathUtils.smoothstep(lat, 33, 44),
      1 - THREE.MathUtils.smoothstep(lat, -38, -24));
    const color = new THREE.Color(regionColor(lat, lon)).lerp(northColor, fade);
    addTri([[x, z, ia], [x + step, z, ib], [x + step, z + step, ic]], color, .94 + rand(i, j) * .12);
    addTri([[x, z, ia], [x + step, z + step, ic], [x, z + step, id]], color, .94 + rand(i + 7, j + 3) * .12);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  mesh.receiveShadow = true; mapGroup.add(mesh);
}
buildTerrainFacets();

// Real hydrography from Natural Earth 1:50m, simplified for a tiny scale.
// Rivers stay on the bright American part, not on the opaque backdrop.
const riverMaterial = new THREE.MeshBasicMaterial({ color: '#69ada5', transparent: true, opacity: .85 });
for (const [name, coords] of riverPaths) {
  if (name === 'Missouri' || name === 'Mississippi') continue;
  const points = coords.map(([lat, lon]) => {
    const [x, z] = mapPoint(lat, lon); return new THREE.Vector3(x, .405, z);
  });
  if (points.length < 3) continue;
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const geom = new THREE.TubeGeometry(curve, Math.max(18, points.length * 2), .011, 3, false);
  mapGroup.add(new THREE.Mesh(geom, riverMaterial));
}

// Small modeled topography, deliberately not a DEM. South America now extends
// physically from Colombia to Tierra del Fuego, including the southern Andes.
function coneAt(lat, lon, radius, height, color = '#9f8067', snow = false) {
  const [x, z] = mapPoint(lat, lon);
  const mountain = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 5), mat(color));
  mountain.position.set(x, .29 + height / 2, z);
  mountain.rotation.y = (lat * lon) % 1;
  mapGroup.add(mountain);
  if (snow) {
    const capH = Math.min(.24, height * .28);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * .57, capH, 5), mat('#eee8db'));
    cap.position.set(x, .29 + height - capH * .48, z);
    cap.rotation.y = mountain.rotation.y; mapGroup.add(cap);
  }
}
[[22,-106],[20,-103],[19,-99],[17,-97],[16,-92],[15,-90],[19,-88]]
  .forEach(([lat,lon],i) => coneAt(lat,lon,.095,.24+(i%3)*.07,i%2?'#a7896b':'#b59a75'));
[[19.02,-98.62],[19.03,-97.27],[15.04,-91.90]]
  .forEach(([lat,lon],i) => coneAt(lat,lon,.07,i===1?.5:.42,'#a77b61',i<2));
[[9,-72],[6,-74],[3,-76],[0,-78],[-3,-78],[-6,-78],[-9,-77],[-12,-75],
  [-15,-72],[-18,-69],[-21,-68],[-24,-67],[-27,-69],[-30,-70],[-33,-70],
  [-36,-71],[-39,-71],[-42,-72],[-45,-72],[-48,-73],[-51,-73],[-53,-71]]
  .forEach(([lat,lon],i) => coneAt(lat,lon,.085+(i%3)*.009,.35+(i%5)*.05,
    lat < -24 ? '#9aa69f' : (i%2?'#a18162':'#b39473'), lat >= -24 && i%3!==0));
[[22,-83],[19,-71],[18.2,-66.5],[14,-61]]
  .forEach(([lat,lon]) => coneAt(lat,lon,.055,.13,'#a48f72'));

// Architectural motifs signify a region, not a specific documented site.
function modelAt(lat, lon) {
  const g = new THREE.Group(), [x,z] = mapPoint(lat, lon);
  g.position.set(x, .335, z); g.scale.setScalar(.46); mapGroup.add(g); return g;
}
const pyramid = modelAt(18.5, -89.8);
[[.76,.2],[.61,.18],[.46,.16],[.31,.2]].forEach(([w,h],i) => {
  const tier = new THREE.Mesh(new THREE.BoxGeometry(w,h,w),mat(i===3?'#c58b60':'#a96746'));
  tier.position.y = h/2+i*.18; pyramid.add(tier);
});
for(let i=0;i<4;i++) {
  const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(.12,.065,.12),mat('#d1a176'));
  stepMesh.position.set(0,.08+i*.12,.38-i*.075); pyramid.add(stepMesh);
}
const terraces = modelAt(-13.5,-72.5);
for(let i=0;i<5;i++) {
  const band = new THREE.Mesh(new THREE.BoxGeometry(.9-i*.12,.1,.28),mat(i%2?'#a58a5d':'#c0a16b'));
  band.position.set(0,i*.12,0); terraces.add(band);
}
const bohio = modelAt(18.2,-66.5);
const walls = new THREE.Mesh(new THREE.CylinderGeometry(.27,.31,.25,7),mat('#a7895f'));
walls.position.y=.13; bohio.add(walls);
const roof = new THREE.Mesh(new THREE.ConeGeometry(.43,.38,7),mat('#c29b62'));
roof.position.y=.44;bohio.add(roof);
const doorway = new THREE.Mesh(new THREE.BoxGeometry(.09,.15,.03),mat('#594832'));
doorway.position.set(0,.09,.29);bohio.add(doorway);
bohio.scale.setScalar(.3); // a escala de la pirámide, no más grande que su isla
// Motivo del Área Intermedia: disco de oro martillado (pectoral).
const goldDisc = modelAt(7.5, -77.5);
const disc = new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.07,18),
  new THREE.MeshStandardMaterial({ color:'#c6a65d', roughness:.35, metalness:.55, flatShading:true }));
disc.position.y = .1; disc.rotation.x = .5; goldDisc.add(disc);
const discCore = new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),
  new THREE.MeshStandardMaterial({ color:'#e5cb80', roughness:.3, metalness:.5, flatShading:true }));
discCore.position.set(0,.17,.1); goldDisc.add(discCore);

// Dense but inexpensive instanced forest, restricted to the Amazon basin.
function buildAmazonForest() {
  const points = [];
  const rand = (a,b) => { const v = Math.sin(a*127.1+b*311.7)*43758.5453; return v-Math.floor(v); };
  for(let j=0;j<15;j++) for(let i=0;i<24;i++) {
    if(rand(i,j)>.55)continue;
    const lat = -15+j*1.35+(rand(i+17,j+4)-.5)*.7;
    const lon = -76+i*1.3+(rand(i+8,j+19)-.5)*.65;
    // Geographic basin envelope: avoids arbitrarily filling the Andes or coast.
    if((lat<-11&&lon<-66)||(lat>1&&lon<-67)||(lat<-10&&lon>-57))continue;
    const[x,z]=mapPoint(lat,lon);
    if(!insideOutline(x,z))continue;
    points.push({x,z,s:.38+rand(i+33,j+7)*.34,c:rand(i+9,j+38)});
  }
  if(!points.length)return;
  const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.013,.022,.12,5),mat('#735c42'),points.length);
  const cone=new THREE.InstancedMesh(new THREE.ConeGeometry(.06,.16,5),mat('#ffffff'),points.length);
  const canopy=new THREE.InstancedMesh(new THREE.SphereGeometry(.045,5,4),mat('#ffffff'),points.length);
  const dummy=new THREE.Object3D();
  for(let i=0;i<points.length;i++) {
    const p=points[i],s=p.s;
    dummy.scale.setScalar(s);
    dummy.position.set(p.x,.36+.07*s,p.z);dummy.updateMatrix();trunk.setMatrixAt(i,dummy.matrix);
    dummy.position.set(p.x,.36+.22*s,p.z);dummy.updateMatrix();cone.setMatrixAt(i,dummy.matrix);
    dummy.position.set(p.x+.042*s,.36+.29*s,p.z+.008*s);dummy.updateMatrix();canopy.setMatrixAt(i,dummy.matrix);
    cone.setColorAt(i,new THREE.Color(p.c>.5?'#548058':'#467352'));
    canopy.setColorAt(i,new THREE.Color(p.c>.5?'#86a46e':'#6c975f'));
  }
  for(const mesh of [trunk,cone,canopy]) {
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();mapGroup.add(mesh);
  }
}
buildAmazonForest();

// These five cultural areas are editorial approximations, never geographic borders.
const zoneCoords = {
  'Mesoamérica':[21,-100], 'Caribe':[19.5,-69], 'Área Intermedia':[7,-78],
  'Andes':[-15,-74], 'Amazonía':[-5,-56]
};
const zoneColors = {
  'Mesoamérica':'#ba6c4b', 'Caribe':'#51aea6', 'Área Intermedia':'#55a17f',
  'Andes':'#d0ab62', 'Amazonía':'#9cc892'
};
const zonePolygons = {
  'Mesoamérica':[[25,-108],[26,-104],[24,-99],[23,-94],[22,-90],[21,-86],[18,-86],
    [16,-89],[13,-88],[11,-86],[9,-84],[10,-88],[11,-92],[13,-96],[17,-103],[21,-108]],
  'Caribe':[[25,-87],[25,-83],[24,-79],[23,-75],[22,-72],[20,-67],[19,-63],
    [16,-60],[13,-60],[11,-64],[11,-70],[13,-76],[16,-82],[21,-86]],
  'Área Intermedia':[[14,-89],[14,-85],[12,-82],[10,-80],[8,-78],[6,-77],[4,-79],
    [1,-80],[-2,-81],[-4,-80],[-3,-77],[0,-74],[4,-72],[8,-71],[11,-73],[13,-78]],
  'Andes':[[9,-78],[6,-77],[3,-79],[-1,-81],[-7,-81],[-12,-79],[-18,-76],
    [-24,-72],[-30,-72],[-36,-73],[-43,-75],[-50,-76],[-54,-73],
    [-53,-68],[-46,-68],[-40,-68],[-34,-67],[-29,-64],[-24,-63],
    [-18,-64],[-13,-65],[-7,-68],[-2,-71],[3,-73],[7,-75]],
  'Amazonía':[[5,-79],[4,-75],[2,-72],[3,-67],[4,-61],[3,-55],[2,-49],
    [-2,-48],[-5,-49],[-8,-51],[-11,-54],[-14,-57],[-17,-60],[-17,-65],
    [-13,-69],[-9,-74],[-4,-77],[0,-79]]
};
const zoneMeshes = {};
function addCulturalZone(name) {
  const coords=zonePolygons[name];
  const raw=coords.map(([lat,lon]) => {const[x,z]=mapPoint(lat,lon);return new THREE.Vector3(x,-z,0)});
  const curve=new THREE.CatmullRomCurve3(raw,true,'centripetal');
  const smooth=curve.getPoints(coords.length*5);
  const shape=new THREE.Shape();shape.moveTo(smooth[0].x,smooth[0].y);
  for(let i=1;i<smooth.length;i++)shape.lineTo(smooth[i].x,smooth[i].y);
  shape.closePath();
  const fill=new THREE.Mesh(new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({color:zoneColors[name],transparent:true,opacity:.17,side:THREE.DoubleSide,depthWrite:false}));
  fill.rotation.x=-Math.PI/2;fill.position.y=.365;fill.userData.zone=name;mapGroup.add(fill);
  const linePoints=smooth.map(p=>new THREE.Vector3(p.x,.387,-p.y));
  const glowCurve=new THREE.CatmullRomCurve3(linePoints,true,'centripetal');
  const glow=new THREE.Mesh(new THREE.TubeGeometry(glowCurve,Math.max(40,smooth.length),.024,3,true),
    new THREE.MeshBasicMaterial({color:zoneColors[name],transparent:true,opacity:.14,depthWrite:false}));
  mapGroup.add(glow);
  const edge=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(linePoints),
    new THREE.LineBasicMaterial({color:zoneColors[name],transparent:true,opacity:.5}));
  mapGroup.add(edge);
  zoneMeshes[name]={fill,glow,edge};
}
zones.forEach(addCulturalZone);

// Cultural fills and piece markers can both be selected directly.
const zoneRay = new THREE.Raycaster(), zoneMouse = new THREE.Vector2();
let zonePointerStart = null;
renderer.domElement.addEventListener('pointerdown', e => { zonePointerStart=[e.clientX,e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if(!zonePointerStart)return;
  const moved=Math.hypot(e.clientX-zonePointerStart[0],e.clientY-zonePointerStart[1]);
  zonePointerStart=null;if(moved>7)return;
  const rect=renderer.domElement.getBoundingClientRect();
  zoneMouse.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
  zoneRay.setFromCamera(zoneMouse,camera);
  if(!overviewMode){
    const pieceHit=zoneRay.intersectObject(pickSinglesMesh,false)[0];
    if(pieceHit&&pieceHit.instanceId!=null&&pickSingles[pieceHit.instanceId]){selectPiece(pickSingles[pieceHit.instanceId].id);return;}
  }
  const clusterHit=zoneRay.intersectObject(pickClustersMesh,false)[0];
  if(clusterHit&&clusterHit.instanceId!=null&&clusters[clusterHit.instanceId]){activateCluster(clusters[clusterHit.instanceId]);return;}
  const hit=zoneRay.intersectObjects(zones.map(z=>zoneMeshes[z].fill),false)[0];
  if(hit?.object?.userData?.zone)selectZone(hit.object.userData.zone);
});

// Border dots run along the physical museum slab, not a clipped map crop.
const dots = new THREE.Group();
for(let i=0;i<76;i++) {
  const a=i/76*Math.PI*2;
  const dot=new THREE.Mesh(new THREE.SphereGeometry(.022,5,4),mat('#c5b99f'));
  dot.position.set(Math.cos(a)*11.12,.065,Math.sin(a)*5.68);
  dots.add(dot);
}
mapGroup.add(dots);

// ---- Marcadores con agrupación por zoom («montículos» de arcilla) ----
// Las piezas cercanas se agregan en domos terracota cuyo tamaño crece con
// log2(conteo) y llevan su conteo real en una píldora crema; al acercar la
// cámara los domos se dividen en grupos menores y luego en piezas sueltas
// pequeñas, de tamaño casi constante en pantalla. Todo instanciado
// (geometrías/materiales compartidos): sin asignaciones por frame y con
// conteo de instancias acotado, pensado para Android.
const markerGroup=new THREE.Group();mapGroup.add(markerGroup);
let markers={}, pieceLabels={};
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAX_SINGLES=1100, MAX_CLUSTERS=240, MAX_CLUSTER_LABELS=36;
const CLUSTER_CELLS=[.62,.42,.28,.18,.115]; // tamaño de celda por nivel de zoom
const clusterTierFor=dist=>dist>16?0:dist>12?1:dist>9?2:dist>7.2?3:4;
const unitOrbGeo=new THREE.SphereGeometry(1,10,8);
const unitStemGeo=new THREE.CylinderGeometry(.30,.48,1,6);
const unitHaloGeo=new THREE.CircleGeometry(1,20);
const unitRingGeo=new THREE.TorusGeometry(1,.075,6,28);
const unitDomeGeo=new THREE.SphereGeometry(1,14,10);
const unitPickGeo=new THREE.SphereGeometry(1,8,6);
const stemMat=mat('#a66c4c');
const haloMat=new THREE.MeshBasicMaterial({color:'#fff4c6',transparent:true,opacity:.5,depthWrite:false});
const approxRingMat=new THREE.MeshBasicMaterial({color:'#b3543e',transparent:true,opacity:.85,depthWrite:false});
const orbMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.38,metalness:.06});
const domeMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.55,metalness:.03,flatShading:true});
const pickMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
function instanced(geo,material,max,shadow=false){
  const m=new THREE.InstancedMesh(geo,material,max);
  m.count=0;m.frustumCulled=false;m.castShadow=shadow&&!isMobile;
  // instanceColor se crea con el tamaño máximo antes de bajar count.
  if(material===orbMat||material===domeMat){const white=new THREE.Color('#ffffff');for(let i=0;i<max;i++)m.setColorAt(i,white);}
  markerGroup.add(m);return m;
}
const stemMesh=instanced(unitStemGeo,stemMat,MAX_SINGLES);
const orbMesh=instanced(unitOrbGeo,orbMat,MAX_SINGLES,true);
const haloMesh=instanced(unitHaloGeo,haloMat,MAX_SINGLES);
const ringMesh=instanced(unitRingGeo,approxRingMat,MAX_SINGLES+MAX_CLUSTERS);
const domeMesh=instanced(unitDomeGeo,domeMat,MAX_CLUSTERS,true);
const pickSinglesMesh=instanced(unitPickGeo,pickMat,MAX_SINGLES);
const pickClustersMesh=instanced(unitPickGeo,pickMat,MAX_CLUSTERS);
// Pieza seleccionada: grupo propio para el pulso, fuera de las instancias.
const selectedMarker=new THREE.Group();
const selStem=new THREE.Mesh(unitStemGeo,stemMat);
const selOrb=new THREE.Mesh(unitOrbGeo,new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.3,metalness:.08,emissive:'#ffffff',emissiveIntensity:.18}));
const selHalo=new THREE.Mesh(unitHaloGeo,haloMat);selHalo.rotation.x=-Math.PI/2;
selectedMarker.add(selStem,selOrb,selHalo);selectedMarker.visible=false;markerGroup.add(selectedMarker);
// Líneas del «florecimiento» (spiderfy) de un clúster expandido.
const spiderGeo=new THREE.BufferGeometry();
spiderGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(3*2*160),3));
const spiderLines=new THREE.LineSegments(spiderGeo,new THREE.LineBasicMaterial({color:'#c39557',transparent:true,opacity:.65,depthWrite:false}));
spiderLines.frustumCulled=false;spiderLines.visible=false;markerGroup.add(spiderLines);
// Píldoras de conteo reutilizables (pool acotado, sin crear DOM por frame).
const clusterLabelPool=[];
for(let i=0;i<MAX_CLUSTER_LABELS;i++){
  const el=document.createElement('div');el.className='cluster-label';el.style.display='none';
  el.onclick=()=>{const c=clusters[+el.dataset.cluster];if(c)activateCluster(c);};
  labelRoot.appendChild(el);clusterLabelPool.push(el);
}
let singles=[], clusters=[], pickSingles=[];
let clusterTier=-1, markerDist=0, lastClusterCheck=0, lastLayoutAt=0;
let expandedClusterKey=null, expandedAtDist=0, lastFilterSig=null;
// __clusterize_start
// Agrupación por rejilla en espacio del mapa: pura y testeable. Cada grupo
// conserva sus piezas reales; el conteo mostrado es items.length, sin inventar.
function clusterize(items,cell){
  const grid=new Map();
  for(const d of items){
    const key=Math.floor(d._x/cell)+':'+Math.floor(d._z/cell);
    let g=grid.get(key);
    if(!g){g={key,items:[],x:0,z:0,approx:0,zoneCounts:{}};grid.set(key,g);}
    g.items.push(d);g.x+=d._x;g.z+=d._z;
    if(d.approx)g.approx++;
    if(d.zone)g.zoneCounts[d.zone]=(g.zoneCounts[d.zone]||0)+1;
  }
  const groups=[...grid.values()];
  for(const g of groups){
    g.count=g.items.length;g.x/=g.count;g.z/=g.count;
    g.zone=Object.entries(g.zoneCounts).sort((a,b)=>b[1]-a[1])[0]?.[0]||null;
    g.spread=0;
    for(const d of g.items)g.spread=Math.max(g.spread,Math.hypot(d._x-g.x,d._z-g.z));
  }
  return groups;
}
// __clusterize_end
function refreshClusters(){
  const sig=[activeZone,activeEpoch,filterMaterial,filterCollection,filterText].join('|');
  if(sig!==lastFilterSig){lastFilterSig=sig;expandedClusterKey=null;}
  const dist=camera.position.distanceTo(controls.target);
  clusterTier=clusterTierFor(dist);
  const cell=CLUSTER_CELLS[clusterTier];
  const located=data.filter(d=>d.lat!=null&&d.lon!=null&&passesFilters(d));
  const groups=clusterize(located,cell);
  singles=[];clusters=[];
  let expanded=null;
  for(const g of groups){
    if(g.count===1){singles.push({item:g.items[0],x:g.x,z:g.z});continue;}
    if(expandedClusterKey===g.key){expanded=g;continue;}
    clusters.push(g);
    // La pieza seleccionada se dibuja suelta y resaltada aunque su grupo
    // siga contándola en el conteo real del domo.
    const sel=g.items.find(d=>String(d.id)===String(selectedId));
    if(sel)singles.push({item:sel,x:sel._x,z:sel._z});
  }
  if(expandedClusterKey&&!expanded)expandedClusterKey=null;
  if(expanded){
    // Florecimiento en espiral dorada: separa piezas coincidentes sin
    // fingir sitios nuevos; las líneas atan cada pieza a su centro real.
    const pos=spiderGeo.attributes.position.array;let n=0;
    expanded.items.forEach((d,i)=>{
      const ang=i*2.399963, rad=.075*Math.sqrt(i+1);
      const x=expanded.x+Math.cos(ang)*rad, z=expanded.z+Math.sin(ang)*rad;
      singles.push({item:d,x,z,expanded:true});
      if(n<160){pos.set([expanded.x,.42,expanded.z,x,.42,z],n*6);n++;}
    });
    spiderGeo.setDrawRange(0,n*2);
    spiderGeo.attributes.position.needsUpdate=true;
    spiderLines.visible=true;
  }else spiderLines.visible=false;
  clusters.sort((a,b)=>b.count-a.count);
  layoutMarkers();
}
const _dummy=new THREE.Object3D(), _color=new THREE.Color(), _dim=new THREE.Color('#cfc4ae'), _clay=new THREE.Color('#7e4630');
function layoutMarkers(){
  const dist=camera.position.distanceTo(controls.target);
  markerDist=dist;lastLayoutAt=performance.now();
  const [,h]=sceneSize();
  const pxPerWorld=h/(2*dist*Math.tan(camera.fov*Math.PI/360));
  // Orbe casi constante en pantalla (~7–10px): nunca globo al acercar.
  const orbR=THREE.MathUtils.clamp(dist*.0042,.028,.075);
  const stemH=orbR*3.4, orbY=.3+stemH+orbR*.6;
  const shown=overviewMode?singles.filter(s=>String(s.item.id)===String(selectedId)):singles;
  pickSingles=shown;
  let si=0,ri=0;
  for(const s of shown){
    const d=s.item, isSel=String(d.id)===String(selectedId);
    if(!isSel&&si<MAX_SINGLES){
      _dummy.rotation.set(0,0,0);
      _dummy.position.set(s.x,.3+stemH/2,s.z);_dummy.scale.set(orbR,stemH,orbR);_dummy.updateMatrix();
      stemMesh.setMatrixAt(si,_dummy.matrix);
      _dummy.position.set(s.x,orbY,s.z);_dummy.scale.setScalar(orbR);_dummy.updateMatrix();
      orbMesh.setMatrixAt(si,_dummy.matrix);
      _color.set(d.tone||zoneColors[d.zone]||'#a66c4c');
      if(selectedId!=null)_color.lerp(_dim,.55); // vecinas se apagan
      orbMesh.setColorAt(si,_color);
      _dummy.rotation.set(-Math.PI/2,0,0);_dummy.position.set(s.x,.315,s.z);
      _dummy.scale.setScalar(orbR*2.1);_dummy.updateMatrix();
      haloMesh.setMatrixAt(si,_dummy.matrix);
      si++;
    }
    if(d.approx&&ri<MAX_SINGLES+MAX_CLUSTERS){
      // Anillo hueco óxido: ubicación aproximada por país, distinta de la exacta.
      _dummy.rotation.set(Math.PI/2,0,0);_dummy.position.set(s.x,.32,s.z);
      _dummy.scale.setScalar(orbR*1.6);_dummy.updateMatrix();
      ringMesh.setMatrixAt(ri++,_dummy.matrix);
    }
  }
  // Recogida táctil generosa aunque el orbe visible sea pequeño.
  shown.forEach((s,i)=>{
    if(i>=MAX_SINGLES)return;
    _dummy.rotation.set(0,0,0);_dummy.position.set(s.x,orbY,s.z);
    _dummy.scale.setScalar(Math.max(orbR*2.4,14/pxPerWorld));_dummy.updateMatrix();
    pickSinglesMesh.setMatrixAt(i,_dummy.matrix);
  });
  stemMesh.count=orbMesh.count=haloMesh.count=si;
  pickSinglesMesh.count=Math.min(shown.length,MAX_SINGLES);
  const cell=CLUSTER_CELLS[clusterTier<0?clusterTierFor(dist):clusterTier];
  clusters.forEach((c,i)=>{
    if(i>=MAX_CLUSTERS)return;
    const domePx=THREE.MathUtils.clamp(15+5.2*Math.log2(c.count),19,40);
    c.domeR=Math.min(domePx/2/pxPerWorld,cell*.66);
    c.domeTop=.3+c.domeR*.52;
    _dummy.rotation.set(0,0,0);_dummy.position.set(c.x,.3,c.z);
    _dummy.scale.set(c.domeR,c.domeR*.52,c.domeR);_dummy.updateMatrix();
    domeMesh.setMatrixAt(i,_dummy.matrix);
    _color.set(zoneColors[c.zone]||'#ba6c4b').lerp(_clay,Math.min(.5,.12*Math.log2(c.count)));
    if(selectedId!=null&&!c.items.some(d=>String(d.id)===String(selectedId)))_color.lerp(_dim,.5);
    domeMesh.setColorAt(i,_color);
    if(c.approx>0&&ri<MAX_SINGLES+MAX_CLUSTERS){
      _dummy.rotation.set(Math.PI/2,0,0);_dummy.position.set(c.x,.32,c.z);
      _dummy.scale.setScalar(c.domeR*1.18);_dummy.updateMatrix();
      ringMesh.setMatrixAt(ri++,_dummy.matrix);
    }
    _dummy.rotation.set(0,0,0);_dummy.position.set(c.x,c.domeTop,c.z);
    _dummy.scale.setScalar(Math.max(c.domeR,16/pxPerWorld));_dummy.updateMatrix();
    pickClustersMesh.setMatrixAt(i,_dummy.matrix);
  });
  domeMesh.count=pickClustersMesh.count=Math.min(clusters.length,MAX_CLUSTERS);
  ringMesh.count=ri;
  for(const m of [stemMesh,orbMesh,haloMesh,ringMesh,domeMesh,pickSinglesMesh,pickClustersMesh]){
    m.instanceMatrix.needsUpdate=true;
    if(m.instanceColor)m.instanceColor.needsUpdate=true;
  }
  const sel=selectedId!=null?data.find(d=>String(d.id)===String(selectedId)):null;
  if(sel&&sel.lat!=null&&passesFilters(sel)&&!overviewMode){
    const s=shown.find(x=>String(x.item.id)===String(sel.id));
    const x=s?s.x:sel._x, z=s?s.z:sel._z;
    selectedMarker.visible=true;
    selectedMarker.position.set(x,0,z);
    selStem.position.y=.3+stemH/2;selStem.scale.set(orbR*1.15,stemH,orbR*1.15);
    selOrb.position.y=orbY;selOrb.scale.setScalar(orbR*1.3);
    selOrb.material.color.set(sel.tone||'#ba6c4b');selOrb.material.emissive.set(sel.tone||'#ba6c4b');
    selHalo.position.y=.315;selHalo.scale.setScalar(orbR*2.6);
  }else selectedMarker.visible=false;
}
function activateCluster(c){
  const dist=camera.position.distanceTo(controls.target);
  // Coincidentes o ya al máximo zoom: el domo florece en espiral en vez de
  // seguir acercando; en caso contrario el clic vuela un nivel más cerca.
  if(clusterTier>=CLUSTER_CELLS.length-1||dist<=7.4||c.spread<.1){
    expandedClusterKey=c.key;expandedAtDist=dist;refreshClusters();updateLabels();return;
  }
  flyTo(c.x,c.z,THREE.MathUtils.clamp(dist*.56,6.8,20),1.15);
}
function buildMarkers(){
  markers={};
  for(const el of Object.values(pieceLabels))el.remove();
  pieceLabels={};
  for(const item of data){
    if(item.lat==null||item.lon==null)continue;
    const [x,z]=mapPoint(item.displayLat??item.lat,item.displayLon??item.lon);
    item._x=x;item._z=z;markers[item.id]=item;
  }
  refreshClusters();
}
function ensurePieceLabel(d){
  if(pieceLabels[d.id])return pieceLabels[d.id];
  const el=document.createElement('div');el.className='world-label piece-label';
  el.textContent=shortTitle(d.title);el.dataset.id=d.id;el.onclick=()=>selectPiece(d.id);
  el.style.display='none';labelRoot.appendChild(el);pieceLabels[d.id]=el;return el;
}
// fly arc from object origin toward museum city marker. Dynamic line geometry.
// Real museum locations on the same projection; the elevated arc is symbolic,
// but its two endpoints are the attributed origin and the museum's actual city.
// Coordinates: Wikidata/Wikipedia consensus, verified 2026-12-12.
const museumPlaces={
  'Cleveland Museum of Art':[41.50889,-81.61167],
  'Museum Rietberg':[47.35892,8.53025],
  'Birmingham Museum of Art':[33.52222,-86.81007],
  'LACMA':[34.06393,-118.35923],
  'Metropolitan Museum of Art':[40.77944,-73.96324],
  'Bernisches Historisches Museum':[46.94297,7.44930]
};
let arcLine=null,arcDot=null,arcEnd=null,arcCurve=null,arcItem=null;
function removeArc(){
  for(const obj of [arcLine,arcDot,arcEnd]){
    if(!obj)continue;
    mapGroup.remove(obj);obj.geometry.dispose();obj.material.dispose();
  }
  arcLine=arcDot=arcEnd=arcCurve=arcItem=null;
  $('#arc-label').classList.remove('show');
}
function showArc(item){
  removeArc();arcItem=item;
  const [originX,originZ]=mapPoint(item.displayLat??item.lat,item.displayLon??item.lon);
  const [museumLat,museumLon]=museumPlaces[item.museum]||[item.lat,item.lon];
  const [museumX,museumZ]=mapPoint(museumLat,museumLon);
  const a=new THREE.Vector3(originX,.68,originZ);
  const b=new THREE.Vector3(museumX,.5,museumZ);
  const span=a.distanceTo(b);
  const c=new THREE.Vector3((a.x+b.x)/2,Math.min(5.2,2.1+span*.46),(a.z+b.z)/2);
  arcCurve=new THREE.QuadraticBezierCurve3(a,c,b);
  const geom=new THREE.BufferGeometry().setFromPoints(arcCurve.getPoints(96));
  const material=new THREE.LineDashedMaterial({color:'#c39557',dashSize:.13,gapSize:.075,transparent:true,opacity:.9});
  arcLine=new THREE.Line(geom,material);arcLine.computeLineDistances();mapGroup.add(arcLine);
  arcDot=new THREE.Mesh(new THREE.SphereGeometry(.075,9,7),
    new THREE.MeshBasicMaterial({color:'#f3d791'}));mapGroup.add(arcDot);
  arcEnd=new THREE.Mesh(new THREE.SphereGeometry(.09,9,7),
    new THREE.MeshBasicMaterial({color:'#b7884d'}));
  arcEnd.position.copy(b);mapGroup.add(arcEnd);
  $('#arc-label').innerHTML=`<b>${item.city}</b> · ${item.museum}`;
  $('#arc-label').classList.add('show');
}
const zoneLabels={},zoneAnchors={},zoneLeaders={};
// Desplazamiento fijo de cada píldora respecto a su ancla: las separa de los
// modelos (pirámide, bohío, terrazas) y entre sí en la vista general.
const zoneLabelOffset={'Mesoamérica':[-84,-52],'Caribe':[72,-46],'Área Intermedia':[92,10],'Andes':[-84,18],'Amazonía':[26,-58]};
for(const z of zones){
  const leader=document.createElement('div');leader.className='zone-leader';labelRoot.appendChild(leader);zoneLeaders[z]=leader;
  const anchor=document.createElement('div');anchor.className='zone-anchor';anchor.style.background=zoneColors[z];labelRoot.appendChild(anchor);zoneAnchors[z]=anchor;
  const el=document.createElement('div');el.className='world-label';el.dataset.zone=z;el.onclick=()=>selectZone(z);labelRoot.appendChild(el);zoneLabels[z]=el;
}
function refreshZoneLabels(){
  counts={};for(const z of zones)counts[z]=0;
  for(const d of data)if(d.zone&&counts[d.zone]!=null)counts[d.zone]++;
  for(const z of zones){
    const empty=dataState==='ready'&&counts[z]===0;
    zoneLabels[z].innerHTML=`${zoneName(z)}<span class="zone-count">${dataState==='ready'?counts[z].toLocaleString('en-US'):(dataState==='error'?'—':'…')}</span>`+
      (empty?`<small class="zone-note">${t('emptyAmazon')}</small>`:'');
    zoneLabels[z].title=empty?t('emptyAmazon'):'';
  }
}
function shortTitle(s){return s.length>44?s.slice(0,43).trimEnd()+'…':s}
function updateLabels(){const [w,h]=sceneSize();const placed=[];
for(const z of zones){const [lat,lon]=zoneCoords[z],[x,zpos]=mapPoint(lat,lon),v=new THREE.Vector3(x,.5,zpos);v.project(camera);const el=zoneLabels[z],anchor=zoneAnchors[z],leader=zoneLeaders[z];const visible=v.z<1&&v.z>-1&&v.x>-1.2&&v.x<1.2&&v.y>-1.2&&v.y<1.2;const show=labelsOn&&(!overviewMode||activeZone==='all')&&visible;el.style.display=show?'block':'none';anchor.style.display=show?'block':'none';leader.style.display=show?'block':'none';
if(show){const ax=(v.x+1)*w/2,ay=(-v.y+1)*h/2;const [dx,dy]=zoneLabelOffset[z];const off=w<560?.55:1;let px=ax+dx*off,py=ay+dy*off;const pw=el.offsetWidth||120,ph=el.offsetHeight||30;
// Repulsión simple: ninguna píldora tapa a otra; se desplazan en vertical.
for(let pass=0;pass<3;pass++)for(const q of placed){if(Math.abs(px-q.x)<(pw+q.w)/2+6&&Math.abs(py-q.y)<(ph+q.h)/2+4){py=q.y+((py>=q.y)?1:-1)*((ph+q.h)/2+5);}}
px=Math.min(Math.max(px,pw/2+6),Math.max(pw/2+6,w-pw/2-6));py=Math.min(Math.max(py,ph/2+6),Math.max(ph/2+6,h-ph/2-6));placed.push({x:px,y:py,w:pw,h:ph});
el.style.left=px+'px';el.style.top=py+'px';anchor.style.left=ax+'px';anchor.style.top=ay+'px';
const len=Math.hypot(px-ax,py-ay),ang=Math.atan2(py-ay,px-ax);
leader.style.width=Math.max(0,len-8)+'px';leader.style.left=ax+'px';leader.style.top=ay+'px';leader.style.transform=`rotate(${ang}rad)`;}
el.classList.toggle('empty',dataState==='ready'&&counts[z]===0);el.classList.toggle('active',activeZone===z&&!overviewMode);}
// El nombre de una pieza solo se muestra cuando está seleccionada; al
// filtrar, el mapa muestra únicamente los conteos por región (píldoras de
// zona), sin saturar de nombres.
const shownLabelIds=new Set();
if(labelsOn&&!overviewMode&&selectedId!=null){
  const d=data.find(x=>x.id===selectedId);
  if(d&&d.lat!=null&&passesFilters(d)){
    const [x,zpos]=mapPoint(d.displayLat??d.lat,d.displayLon??d.lon),v=new THREE.Vector3(x,.95,zpos);v.project(camera);
    if(v.z<1&&v.z>-1&&v.x>-1&&v.x<1&&v.y>-1&&v.y<1){
      const el=ensurePieceLabel(d);
      let px=(v.x+1)*w/2,py=(-v.y+1)*h/2;
      const pw=el.offsetWidth||90,ph=el.offsetHeight||24;
      for(const q of placed){if(Math.abs(px-q.x)<(pw+q.w)/2+4&&Math.abs(py-q.y)<(ph+q.h)/2+3)py=q.y+(ph+q.h)/2+6;}
      px=Math.min(Math.max(px,pw/2+6),Math.max(pw/2+6,w-pw/2-6));py=Math.min(Math.max(py,ph/2+6),Math.max(ph/2+6,h-ph/2-6));
      el.style.display='block';el.classList.add('active');
      el.style.left=px+'px';el.style.top=py+'px';
      shownLabelIds.add(String(d.id));
    }
  }
}
// Conteos de clúster: píldoras crema sobre cada domo (las mayores primero,
// acotadas y con clamp a los bordes como las píldoras de zona).
let clusterLabelIdx=0;
if(labelsOn){
  clusters.forEach((c,i)=>{
    if(clusterLabelIdx>=MAX_CLUSTER_LABELS)return;
    const v=new THREE.Vector3(c.x,(c.domeTop||.5)+.14,c.z);v.project(camera);
    if(!(v.z<1&&v.z>-1&&v.x>-1.1&&v.x<1.1&&v.y>-1.1&&v.y<1.1))return;
    const el=clusterLabelPool[clusterLabelIdx++];
    el.dataset.cluster=i;
    el.innerHTML=c.count.toLocaleString('en-US')+(c.approx>0?'<small>≈</small>':'');
    el.title=t('clusterZoom')+(c.approx>0?' · '+t('clusterApprox'):'');
    let px=(v.x+1)*w/2,py=(-v.y+1)*h/2;
    const pw=el.offsetWidth||34,ph=el.offsetHeight||18;
    for(const q of placed){if(Math.abs(px-q.x)<(pw+q.w)/2+4&&Math.abs(py-q.y)<(ph+q.h)/2+3)py=q.y+(ph+q.h)/2+5;}
    px=Math.min(Math.max(px,pw/2+6),Math.max(pw/2+6,w-pw/2-6));py=Math.min(Math.max(py,ph/2+6),Math.max(ph/2+6,h-ph/2-6));
    placed.push({x:px,y:py,w:pw,h:ph});
    el.style.display='block';el.style.left=px+'px';el.style.top=py+'px';
  });
}
for(let i=clusterLabelIdx;i<MAX_CLUSTER_LABELS;i++)clusterLabelPool[i].style.display='none';
for(const [id,el] of Object.entries(pieceLabels))if(!shownLabelIds.has(id))el.style.display='none';
if(arcItem&&arcEnd){const v=arcEnd.position.clone().add(new THREE.Vector3(0,.5,0));v.project(camera);const el=$('#arc-label');const visible=v.z>-1&&v.z<1&&Math.abs(v.x)<.92&&Math.abs(v.y)<.92;el.style.display=visible?'block':'none';if(visible){const aw=el.offsetWidth||140;el.style.left=Math.min(Math.max((v.x+1)*w/2,6),Math.max(6,w-aw-6))+'px';el.style.top=Math.min(Math.max((-v.y+1)*h/2,18),Math.max(18,h-18))+'px';}}}

// Ilustración genérica solo como respaldo visual cuando una pieza real
// no tiene foto en el catálogo.
function artSvg(item){const c=item.tone||'#a66c4c';const obj=`<path d="M94 30 115 48l-5 18 12 22-6 25H69l-7-25 13-22-5-18Z" fill="${c}" stroke="#755b43" stroke-width="3"/><path d="M80 49q14 12 29 0M79 68h8m17 0h8m-27 19q10 7 20 0m-24 11h27" stroke="#e2c395" stroke-width="3" fill="none"/><circle cx="84" cy="69" r="2.5" fill="#34352d"/><circle cx="108" cy="69" r="2.5" fill="#34352d"/>`;
return `<svg viewBox="0 0 190 145" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="bg${item.id}" x2="0" y2="1"><stop stop-color="#eee8d9"/><stop offset="1" stop-color="#ddd2bd"/></linearGradient></defs><rect width="190" height="145" rx="12" fill="url(#bg${item.id})"/><ellipse cx="95" cy="115" rx="47" ry="8" fill="#665842" opacity=".16"/><path d="M0 120 Q48 105 95 119t95 0v25H0z" fill="#c9bfa9" opacity=".5"/>${obj}</svg>`}
function esc(s){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
// Épocas como guía de navegación (mismo criterio de bloques por siglo que la
// línea de tiempo de la app; no son periodos históricos universales).
const epochs=[
  ['all',()=>t('allEpochs')],
  ['origins',()=>t('epochOrigins')],
  ['first',()=>'100–499 '+(lang==='en'?'CE':'d.C.')],
  ['second',()=>'500–999 '+(lang==='en'?'CE':'d.C.')],
  ['third',()=>'1000–1299 '+(lang==='en'?'CE':'d.C.')],
  ['fourth',()=>(lang==='en'?'From 1300 CE':'Desde 1300 d.C.')],
  ['undated',()=>t('epochUndated')],
];
function epochOf(d){
  if(d._epoch)return d._epoch;
  const e=epochOfRaw(d);d._epoch=e;return e;
}
function epochOfRaw(d){
  if(d.year!=null){
    if(d.year<100)return 'origins';
    if(d.year<500)return 'first';
    if(d.year<1000)return 'second';
    if(d.year<1300)return 'third';
    return 'fourth';
  }
  // La API devuelve year=null para fechas puramente a.C.: son orígenes, no "sin fecha".
  if(/a\.\s*c\.|antes de cristo|\bbce\b|\bbc\b/i.test(d.date||''))return 'origins';
  return 'undated';
}
function passesFilters(d){
  if(activeZone!=='all'&&d.zone!==activeZone)return false;
  if(activeEpoch!=='all'&&epochOf(d)!==activeEpoch)return false;
  if(filterMaterial!=='all'&&d.material!==filterMaterial)return false;
  if(filterCollection!=='all'&&d.collection!==filterCollection)return false;
  if(filterText&&![d.title,d.culture,d.zone||'',d.museum,d.origin,d.inventory||''].join(' ').toLowerCase().includes(filterText.toLowerCase()))return false;
  return true;
}
function populateList(){
  const list=$('#pieceList');
  $('#resultLabel').textContent=t('pieces');
  if(!data.length&&dataState!=='ready'){
    $('#resultCount').textContent='0';
    list.innerHTML=dataState==='error'
      ?`<div class="load-state"><p>${t('loadError')}</p><button class="retry-btn" id="retryLoad" type="button">${t('retry')}</button></div>`
      :`<div class="load-state"><p>${t('loadingPieces')}</p></div>`;
    const rb=$('#retryLoad');if(rb)rb.onclick=()=>loadRealData();
    refreshClusters();
    return;
  }
  const shown=data.filter(passesFilters);
  $('#resultCount').textContent=shown.length.toLocaleString('en-US');
  const CAP=90, page=shown.slice(0,CAP);
  list.innerHTML=page.length?page.map(d=>`<article class="piece-card ${selectedId===d.id?'selected':''}" data-id="${d.id}"><div class="thumb">${d.image?`<img src="${esc(d.image)}" alt="" loading="lazy">`:artSvg(d)}</div><div class="card-copy"><div class="card-title">${esc(d.title)}</div><div class="card-meta">${esc(d.culture)}<span class="sep">·</span>${esc(d.zone?zoneName(d.zone):(d.origin||''))}</div><div class="card-meta">${esc(d.museum)} · ${esc(d.city)}</div></div></article>`).join('')
    +(shown.length>CAP?`<div class="list-cap">${t('showingCap').replace('{shown}',CAP).replace('{total}',shown.length.toLocaleString('en-US'))}</div>`:'')
    :`<div style="padding:25px 8px;color:#969287;font-size:11px">${activeZone==='Amazonía'&&dataState==='ready'&&counts['Amazonía']===0?t('emptyAmazon'):t('noResults')}</div>`;
  list.querySelectorAll('.piece-card').forEach(el=>el.onclick=()=>selectPiece(isNaN(+el.dataset.id)?el.dataset.id:+el.dataset.id));
  refreshClusters();
}

function populateSelects(){
  const zs=$('#zoneSelect');
  zs.innerHTML=`<option value="all">${t('allZones')}</option>`+zones.map(z=>`<option value="${z}">${zoneName(z)}</option>`).join('');
  const epochCounts={};for(const d of data){const e=epochOf(d);epochCounts[e]=(epochCounts[e]||0)+1;}
  $('#epochSelect').innerHTML=epochs.map(([id,label])=>`<option value="${id}">${label()}${id==='all'?'':' ('+(epochCounts[id]||0).toLocaleString('en-US')+')'}</option>`).join('');
  $('#epochSelect').title=t('epochNote');
  const matFreq={};for(const d of data)if(d.material)matFreq[d.material]=(matFreq[d.material]||0)+1;
  const mats=Object.entries(matFreq).sort((a,b)=>b[1]-a[1]).slice(0,28).map(([m])=>m);
  $('#materialSelect').innerHTML=`<option value="all">${t('allMaterials')}</option>`+mats.map(x=>`<option>${esc(x)}</option>`).join('');
  const cols=[...new Set(data.map(d=>d.collection).filter(Boolean))];
  $('#collectionSelect').innerHTML=`<option value="all">${t('allCollections')}</option>`+cols.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
}

function collectionStats(){const el=$('#collectionStats');el.innerHTML=collections.map(([name,n])=>`<div class="stat-row"><i class="stat-dot"></i><span>${name}</span><strong>${n.toLocaleString('en-US')}</strong></div>`).join('')}
function detailHtml(d){
  const q=encodeURIComponent(d.title+' '+d.culture+' '+d.museum);
  const museumHref=d.museumUrl||('https://www.google.com/search?q='+encodeURIComponent(d.museum+' '+d.title));
  const commonsHref=d.commonsUrl||('https://commons.wikimedia.org/w/index.php?search='+q+'&title=Special:MediaSearch&type=image');
  return `<div class="detail-eyebrow">${esc((d.zone?zoneName(d.zone):(d.origin||'')).toUpperCase())}</div><div class="detail-culture">${esc(d.culture)}</div><h2 class="detail-title">${esc(d.title)}</h2><div class="artifact-image${d.image?' real':''}">${d.image?`<img src="${esc(d.image)}" alt="${esc(d.title)}">`:artSvg(d)}</div><div class="detail-origin">${t('origin')}: ${esc(d.origin||t('notRecorded'))}</div>${d.approx?`<p class="detail-note">${t('approxLocation')}</p>`:''}${d.lat==null?`<p class="detail-note">${t('noLocation')}</p>`:''}<div class="detail-grid"><div class="detail-item"><span>${t('date')}</span><strong>${esc(d.date||t('notRecorded'))}</strong></div><div class="detail-item"><span>${t('materialLabel')}</span><strong>${esc(d.material||t('notRecorded'))}</strong></div><div class="detail-item"><span>${t('dimensions')}</span><strong>${esc(d.dimensions||t('notRecorded'))}</strong></div><div class="detail-item"><span>${t('collection')}</span><strong>${esc(d.collection||t('notRecorded'))}</strong></div>${d.inventory?`<div class="detail-item"><span>${t('inventory')}</span><strong>${esc(d.inventory)}</strong></div>`:''}</div>${d.desc?`<p class="detail-desc">${esc(d.desc.slice(0,420))}${d.desc.length>420?'…':''}</p>`:''}<div class="museum-box"><div class="museum-icon">⌂</div><div><span>${t('currentMuseum')}</span><strong>${esc(d.museum)}</strong><div class="museum-city">${esc(d.city)}</div></div></div><p class="detail-note">${t('provenance')}</p><div class="detail-actions"><a class="museum-link" href="${esc(museumHref)}" target="_blank" rel="noreferrer">${t('museumLink')} ↗</a><a class="commons-link" href="${esc(commonsHref)}" target="_blank" rel="noreferrer">${t('commonsLink')} ↗</a></div>`;
}

function selectPiece(id,opts={}){
  const d=data.find(x=>String(x.id)===String(id));if(!d)return;
  selectedId=d.id;
  if(d.zone){activeZone=d.zone;$('#zoneSelect').value=d.zone;}
  else{activeZone='all';$('#zoneSelect').value='all';}
  overviewMode=false;$('#overviewCard').classList.remove('open');
  if(opts.openDetail!==false&&embedded&&dataState==='ready'){
    $('#detailPanel').classList.remove('open');
    if(pendingParentOpen)clearTimeout(pendingParentOpen.timer);
    exitMapFullscreen();
    pendingParentOpen={id:d.id,piece:d,timer:setTimeout(()=>{pendingParentOpen=null;if(selectedId===d.id)openOwnDetail(d);},2500)};
    window.parent.postMessage({type:'amatohtli:open-piece',id:String(d.id),approx:!!d.approx,noLocation:d.lat==null},location.origin);
  }else if(opts.openDetail!==false)openOwnDetail(d);
  $('#explorePanel').classList.remove('mobile-open');
  populateList();
  if(d.lat!=null&&d.lon!=null){
    showArc(d);
    const [x,z]=mapPoint(d.displayLat??d.lat,d.displayLon??d.lon);flyTo(x,z,9.8,2.1);
  }else{
    removeArc();toast(t('noLocation'));
    if(d.zone){const [zx,zz]=mapPoint(...zoneCoords[d.zone]);flyTo(zx,zz,12,1.6);}
  }
  updateLabels();
}

// Selección pedida por el front («Ver territorio»): limpia los filtros que
// ocultarían la pieza y la selecciona sin reabrir la ficha del padre.
let pendingSelectId=null;
function selectPieceFromParent(id,force=false){
  const d=data.find(x=>String(x.id)===String(id));
  if(!d){
    if(!force&&dataState==='loading'){pendingSelectId=id;return;}
    pendingSelectId=null;toast(dataState==='error'?t('loadError'):t('noResults'));return;
  }
  pendingSelectId=null;
  filterText='';$('#searchInput').value='';
  activeEpoch='all';$('#epochSelect').value='all';
  filterMaterial='all';$('#materialSelect').value='all';
  filterCollection='all';$('#collectionSelect').value='all';
  activeZone='all';
  overviewMode=false;$('#overviewCard').classList.remove('open');
  selectPiece(d.id,{openDetail:false});
  const card=document.querySelector('.piece-card[data-id="'+CSS.escape(String(d.id))+'"]');
  if(card)card.scrollIntoView({block:'nearest'});
}
function closeDetail(){selectedId=null;if(pendingParentOpen){clearTimeout(pendingParentOpen.timer);pendingParentOpen=null;}$('#detailPanel').classList.remove('open');removeArc();populateList();updateLabels()}
function selectZone(z){activeZone=z;overviewMode=false;selectedId=null;closeDetail();$('#zoneSelect').value=z;populateList();const[lat,lon]=zoneCoords[z];{const [x,z]=mapPoint(lat,lon);flyTo(x,z,12,1.6)}if(z==='Amazonía'&&dataState==='ready'&&counts['Amazonía']===0)toast(t('emptyAmazon'));updateLabels()}
function setOverview(){overviewMode=true;activeZone='all';selectedId=null;$('#zoneSelect').value='all';closeDetail();$('#overviewCard').classList.add('open');populateList();flyTo(0,0,innerWidth<=760?30:28,1.5);updateLabels()}
let flight=null;function flyTo(x,z,distance,duration=1.5){const target=new THREE.Vector3(x,.25,z);const dir=((innerWidth<=760||innerHeight<=500)?new THREE.Vector3(0,1.7,-1):new THREE.Vector3(0,1.05,-1)).normalize();const destination=target.clone().addScaledVector(dir,distance);flight={fromPos:camera.position.clone(),toPos:destination,fromTarget:controls.target.clone(),toTarget:target,start:performance.now(),duration:(reducedMotion?.01:duration)*1000};}
function updateFlight(now){if(!flight)return;let t0=Math.min(1,(now-flight.start)/flight.duration);let e=t0<.5?4*t0*t0*t0:1-Math.pow(-2*t0+2,3)/2;camera.position.lerpVectors(flight.fromPos,flight.toPos,e);controls.target.lerpVectors(flight.fromTarget,flight.toTarget,e);if(t0>=1)flight=null;}
function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2200)}
function setLanguage(next){const oldZone=$('#zoneSelect').value,oldMaterial=$('#materialSelect').value,oldCollection=$('#collectionSelect').value,oldEpoch=$('#epochSelect').value;lang=next;document.documentElement.lang=lang;document.querySelectorAll('[data-i18n]').forEach(el=>{const key=el.dataset.i18n;el.textContent=t(key)});document.querySelectorAll('[data-placeholder]').forEach(el=>el.placeholder=t(el.dataset.placeholder));document.querySelectorAll('[data-i18n-aria]').forEach(el=>el.setAttribute('aria-label',t(el.dataset.i18nAria)));refreshFullscreenBtn();$('#langToggle').innerHTML=lang==='es'?'<span class="active">ES</span><span>/</span><span>EN</span>':'<span>ES</span><span>/</span><span class="active">EN</span>';populateSelects();$('#zoneSelect').value=oldZone;$('#materialSelect').value=oldMaterial;$('#collectionSelect').value=oldCollection;$('#epochSelect').value=oldEpoch;activeEpoch=oldEpoch;filterMaterial=$('#materialSelect').value;filterCollection=$('#collectionSelect').value;collectionStats();populateList();if(selectedId){const sel=data.find(d=>d.id===selectedId);if(sel)$('#detailContent').innerHTML=detailHtml(sel);}$('#mapStamp').title=t('mapTooltip');refreshZoneLabels();updatePanelFoot();updateLabels();if(dataLoadStarted)loadRealData();}
$('#langToggle').onclick=()=>setLanguage(lang==='es'?'en':'es');$('#overviewBtn').onclick=setOverview;$('#closeOverview').onclick=()=>$('#overviewCard').classList.remove('open');$('#detailClose').onclick=closeDetail;$('#zoneSelect').onchange=()=>{activeZone=$('#zoneSelect').value;selectedId=null;closeDetail();populateList();if(activeZone==='all')setOverview();else selectZone(activeZone)};$('#epochSelect').onchange=()=>{activeEpoch=$('#epochSelect').value;overviewMode=false;$('#overviewCard').classList.remove('open');populateList();updateLabels()};$('#materialSelect').onchange=e=>{filterMaterial=e.target.value;populateList();updateLabels()};$('#collectionSelect').onchange=e=>{filterCollection=e.target.value;populateList();updateLabels()};$('#searchInput').oninput=e=>{filterText=e.target.value;populateList();if(filterText)overviewMode=false;updateLabels()};$('#clearFilters').onclick=()=>{$('#searchInput').value='';filterText='';$('#zoneSelect').value='all';$('#materialSelect').value='all';$('#collectionSelect').value='all';$('#epochSelect').value='all';activeZone='all';activeEpoch='all';filterMaterial='all';filterCollection='all';populateList();updateLabels()};$('#mobileHandle').onclick=()=>$('#explorePanel').classList.toggle('mobile-open');
$('#resetView').onclick=()=>{closeDetail();activeZone='all';activeEpoch='all';$('#epochSelect').value='all';overviewMode=false;$('#overviewCard').classList.remove('open');$('#zoneSelect').value='all';flyTo(innerWidth<=760?-.9:0,0,innerWidth<=760?17:19,1.5);populateList();toast(t('reset'))};function zoomBy(factor){const offset=camera.position.clone().sub(controls.target);const next=THREE.MathUtils.clamp(offset.length()*factor,controls.minDistance,controls.maxDistance);camera.position.copy(controls.target).add(offset.setLength(next));controls.update()}$('#zoomIn').onclick=()=>zoomBy(.84);$('#zoomOut').onclick=()=>zoomBy(1.19);$('#autoRotate').onclick=()=>{autoRotate=!autoRotate;controls.autoRotate=autoRotate;$('#autoRotate').classList.toggle('on',autoRotate)};$('#labelsToggle').onclick=()=>{labelsOn=!labelsOn;$('#labelsToggle').style.opacity=labelsOn?'1':'.5';updateLabels()};$('#brandHome').onclick=e=>{e.preventDefault();$('#resetView').click()};

// ---- Controles de vista: panel y sello ocultables + pantalla completa ----
// Pantalla compacta: teléfono vertical (≤760px) u horizontal con poco
// alto (al rotar el ancho supera 760px y el corte por ancho no basta).
const COMPACT_QUERY='(max-width: 760px), (orientation: landscape) and (max-height: 500px)';
// Claves compartidas con el mapa 2D (map2d.jsx): ocultar panel/sello en
// un modo se recuerda en el otro; el evento storage sincroniza en vivo.
const PANEL_KEY='amatohtli-map-panel', STAMP_KEY='amatohtli-map-stamp';
function storedBool(key,fallback){try{const v=localStorage.getItem(key);return v==null?fallback:v==='1';}catch{return fallback;}}
function storeBool(key,open){try{localStorage.setItem(key,open?'1':'0');}catch{}}
let panelOpen=storedBool(PANEL_KEY,true);
// Sello expandido en escritorio; en pantalla chica colapsado a ⓘ (en la
// franja móvil tapaba el diorama), salvo elección guardada.
let stampOpen=storedBool(STAMP_KEY,!matchMedia(COMPACT_QUERY).matches);
function applyPanel(){
  $('#explorePanel').classList.toggle('collapsed',!panelOpen);
  $('#app').classList.toggle('panel-hidden',!panelOpen);
  const reveal=$('#revealPanel');
  reveal.style.display=panelOpen?'none':'flex';
  reveal.setAttribute('aria-expanded',String(panelOpen));
  $('#hidePanel').setAttribute('aria-expanded',String(panelOpen));
  $('#mobileClose').setAttribute('aria-expanded',String(panelOpen));
  queueResize();
}
function setPanel(open,save=true){panelOpen=open;if(save)storeBool(PANEL_KEY,open);applyPanel();}
function applyStamp(){
  $('#mapStamp').hidden=!stampOpen;
  $('#stampInfo').hidden=stampOpen;
  $('#app').classList.toggle('stamp-hidden',!stampOpen);
  $('#stampHide').setAttribute('aria-expanded',String(stampOpen));
  $('#stampInfo').setAttribute('aria-expanded',String(stampOpen));
}
function setStamp(open,save=true){stampOpen=open;if(save)storeBool(STAMP_KEY,open);applyStamp();}
$('#hidePanel').onclick=()=>setPanel(false);
$('#mobileClose').onclick=()=>setPanel(false);
$('#revealPanel').onclick=()=>setPanel(true);
$('#stampHide').onclick=()=>setStamp(false);
$('#stampInfo').onclick=()=>setStamp(true);
window.addEventListener('storage',e=>{
  if(e.key===PANEL_KEY&&e.newValue!=null){panelOpen=e.newValue==='1';applyPanel();}
  if(e.key===STAMP_KEY&&e.newValue!=null){stampOpen=e.newValue==='1';applyStamp();}
});
// Pantalla completa tipo video sobre #app (mapa + panel ocultable
// dentro). Requiere allowFullScreen en el iframe anfitrión. Si la API
// es denegada: embebido, el padre pone el iframe fijo a toda la ventana
// (pseudo-pantalla completa); autónomo, #app fijo con CSS.
let pseudoFs=false;
const FS_ICON_EXPAND='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
const FS_ICON_COMPRESS='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></svg>';
function fullscreenOn(){return !!document.fullscreenElement||pseudoFs;}
function refreshFullscreenBtn(){
  const btn=$('#fullscreenBtn');if(!btn)return;
  const on=fullscreenOn();
  btn.innerHTML=on?FS_ICON_COMPRESS:FS_ICON_EXPAND;
  btn.setAttribute('aria-pressed',String(on));
  btn.setAttribute('aria-label',t(on?'exitFullscreen':'fullscreen'));
  btn.title=t(on?'exitFullscreen':'fullscreen');
}
function setPseudoFs(on){
  pseudoFs=on;
  $('#app').classList.toggle('pseudo-fs',on&&!embedded);
  if(embedded)window.parent.postMessage({type:'amatohtli:map-pseudo-fullscreen',on},location.origin);
  refreshFullscreenBtn();queueResize();
}
function exitMapFullscreen(){
  if(pseudoFs)setPseudoFs(false);
  if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});
}
async function toggleMapFullscreen(){
  if(fullscreenOn()){exitMapFullscreen();return;}
  const el=$('#app');
  if(el.requestFullscreen){
    try{await el.requestFullscreen({navigationUI:'hide'});return;}
    catch{/* denegada: pseudo-pantalla completa */}
  }
  setPseudoFs(true);
}
$('#fullscreenBtn').onclick=toggleMapFullscreen;
document.addEventListener('fullscreenchange',()=>{refreshFullscreenBtn();queueResize();});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&pseudoFs)setPseudoFs(false);});

// ---- Datos reales del museo ----
const apiBase=(new URLSearchParams(location.search).get('api')||'').replace(/\/$/,'');
let dataLoadStarted=false, dataLoadSeq=0;
// Centroides de país que la API usa cuando la pieza no tiene lat/lon propios
// (lib/geography.js del backend): se detectan para marcar la ubicación
// como aproximada en vez de fingir precisión.
const countryCentroids=[[-75.0152,-9.19],[-74.2973,4.5709],[-78.1834,-1.8312],[-63.5887,-16.2902],[-51.9253,-14.235],[-83.7534,9.7489],[-90.2308,15.7835],[-88.4976,17.1899],[-86.2419,15.1999],[-88.8965,13.7942],[-85.2072,12.8654],[-80.7821,8.538],[-102.5528,23.6345]];
const museumByCollection=[
  [/rietberg/i,'Museum Rietberg','Zúrich'],
  [/metropolitan|\bmet\b/i,'Metropolitan Museum of Art','Nueva York'],
  [/cleveland/i,'Cleveland Museum of Art','Cleveland'],
  [/lacma|los angeles|los ángeles/i,'LACMA','Los Ángeles'],
  [/birmingham/i,'Birmingham Museum of Art','Birmingham'],
  [/bern/i,'Bernisches Historisches Museum','Berna'],
];
function pointInPolygon(lat,lon,poly){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [yi,xi]=poly[i],[yj,xj]=poly[j];
    if(((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi)+xi))inside=!inside;
  }
  return inside;
}
const zoneAreas=Object.fromEntries(zones.map(z=>[z,polygonAreaDeg(zonePolygons[z])]));
function zoneFor(lat,lon,country,culture){
  if(lat!=null&&lon!=null){
    const hits=zones.filter(z=>pointInPolygon(lat,lon,zonePolygons[z]));
    if(hits.length)return hits.sort((a,b)=>zoneAreas[a]-zoneAreas[b])[0];
  }
  const c=(country||'').toLowerCase(),cu=(culture||'').toLowerCase();
  if(/puerto rico|cuba|dominicana|hait|jamaica|bahamas|trinidad|caribe/.test(c)||/ta[ií]no/.test(cu))return 'Caribe';
  if(/mexico|méxico|guatemala|belize|belice|honduras|el salvador|nicaragua/.test(c))return 'Mesoamérica';
  if(/costa rica|panama|panamá|colombia|ecuador/.test(c))return 'Área Intermedia';
  if(/peru|perú|bolivia|chile|argentina/.test(c))return 'Andes';
  if(/brazil|brasil/.test(c))return 'Amazonía';
  return null;
}
function mediaUrl(value){
  if(!value||typeof value!=='string')return '';
  if(/^https?:\/\//i.test(value))return value;
  if(value.startsWith('/images/'))return apiBase.replace(/\/api$/,'')+value;
  return '';
}
function hashCode(str){let h=0;for(let i=0;i<str.length;i++)h=(h*31+str.charCodeAt(i))|0;return Math.abs(h);}
function mapRealPiece(o){
  const coords=Array.isArray(o.coordinates)&&o.coordinates.length===2?o.coordinates:null;
  let lon=coords?Number(coords[0]):null, lat=coords?Number(coords[1]):null;
  if(lat!=null&&(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)){lat=null;lon=null;}
  const approx=lat!=null&&countryCentroids.some(([clon,clat])=>Math.abs(clon-lon)<1e-4&&Math.abs(clat-lat)<1e-4);
  let displayLat=lat,displayLon=lon;
  if(approx){
    // Dispersión determinista alrededor del centroide: se lee como densidad
    // aproximada por país, no como sitios exactos inventados.
    const h=hashCode(String(o.id)),ang=(h%628)/100,rad=.5+((h>>4)%85)/100;
    displayLat=lat+Math.sin(ang)*rad*.7;displayLon=lon+Math.cos(ang)*rad;
  }
  const collection=o.coleccion_nombre||'';
  const museumHit=museumByCollection.find(([re])=>re.test(collection)||re.test(o.coleccion_slug||''));
  const zone=zoneFor(lat,lon,o.pais,o.estilo_cultura);
  return {
    id:o.id,title:o.titulo||(lang==='en'?'Untitled':'Sin título'),
    culture:o.estilo_cultura||(lang==='en'?'Unknown':'Desconocida'),zone,
    origin:o.lugar_origen||o.region||'',lat,lon,displayLat,displayLon,approx,
    date:o.fecha||o.yearRaw||'',year:(o.year==null||o.year==='')?null:Number(o.year),
    material:o.material_tecnica||'',dimensions:(o.dimensiones&&o.dimensiones!=='N/A')?o.dimensiones:'',
    museum:museumHit?museumHit[1]:(collection||t('museum')),city:museumHit?museumHit[2]:'',
    collection:collection||(museumHit?museumHit[1]:''),
    image:mediaUrl(o.thumbnail)||mediaUrl(o.localImage)||mediaUrl(o.url),
    museumUrl:o.urlMuseo||o.url_objeto||'',commonsUrl:o.commonsPageUrl||'',
    inventory:(o.numero_inventario&&o.numero_inventario!=='N/A')?o.numero_inventario:'',
    desc:o.descripcionCompleta||'',tone:zoneColors[zone]||'#a66c4c',
  };
}
function updatePanelFoot(){
  const el=$('#panelFootNote');if(!el)return;
  el.removeAttribute('data-i18n');
  if(dataState==='ready'&&dataStats){
    el.textContent=t('locatedNote')
      .replace('{located}',dataStats.located.toLocaleString('en-US'))
      .replace('{total}',dataStats.total.toLocaleString('en-US'))
      .replace('{approx}',dataStats.approx.toLocaleString('en-US'));
  }else if(dataState==='error'){
    el.textContent=t('loadError');
  }else{
    el.textContent=t('loadingPieces');
  }
}
// Sin piezas de respaldo: estado de error honesto con reintento. Si ya
// había datos reales (p. ej. cambio de idioma), se conservan.
function applyLoadError(){
  if(dataState!=='ready'){
    dataState='error';data=[];buildMarkers();refreshZoneLabels();
    const blurb=$('#overviewBlurb');if(blurb){blurb.removeAttribute('data-i18n');blurb.textContent=t('loadError');}
  }
  populateList();updatePanelFoot();toast(t('loadError'));updateLabels();
  if(pendingSelectId!=null)selectPieceFromParent(pendingSelectId,true);
}
async function loadRealData(){
  dataLoadStarted=true;
  if(!apiBase){applyLoadError();return;}
  const seq=++dataLoadSeq;
  if(dataState!=='ready'){
    dataState='loading';refreshZoneLabels();populateList();updatePanelFoot();
    const blurb=$('#overviewBlurb');if(blurb)blurb.textContent=t('loadingPieces');
  }
  try{
    const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),20000);
    const resp=await fetch(`${apiBase}/objects?idioma=${encodeURIComponent(lang)}`,{signal:ctrl.signal});
    clearTimeout(timer);
    if(!resp.ok)throw new Error('API HTTP '+resp.status);
    const payload=await resp.json();
    const rows=Array.isArray(payload.archivos)?payload.archivos:(Array.isArray(payload)?payload:null);
    if(!rows||!rows.length)throw new Error('API sin piezas');
    if(seq!==dataLoadSeq)return; // llegó una carga más nueva (cambio de idioma)
    const keep={zone:$('#zoneSelect').value,epoch:$('#epochSelect').value,material:$('#materialSelect').value,collection:$('#collectionSelect').value};
    data=rows.map(mapRealPiece);
    dataState='ready';
    dataStats={total:data.length,located:data.filter(d=>d.lat!=null).length,approx:data.filter(d=>d.approx).length};
    const byCollection={};for(const d of data)if(d.collection)byCollection[d.collection]=(byCollection[d.collection]||0)+1;
    collections=Object.entries(byCollection).sort((a,b)=>b[1]-a[1]);
    buildMarkers();refreshZoneLabels();populateSelects();
    $('#zoneSelect').value=keep.zone;$('#epochSelect').value=keep.epoch;
    if([...$('#materialSelect').options].some(o=>o.value===keep.material))$('#materialSelect').value=keep.material;
    if([...$('#collectionSelect').options].some(o=>o.value===keep.collection))$('#collectionSelect').value=keep.collection;
    filterMaterial=$('#materialSelect').value;filterCollection=$('#collectionSelect').value;
    collectionStats();populateList();updatePanelFoot();
    const blurb=$('#overviewBlurb');if(blurb){blurb.removeAttribute('data-i18n');blurb.textContent=`${dataStats.total.toLocaleString('en-US')} ${t('pieces')} · ${collections.length} ${lang==='en'?'participating collections':'colecciones participantes'}`;}
    const oc=$('#overviewCount');if(oc)oc.textContent=dataStats.located.toLocaleString('en-US');
    const on=$('#overviewNote');if(on){on.removeAttribute('data-i18n');on.textContent=lang==='en'?'objects located on the map':'piezas con ubicación en el mapa';}
    if(selectedId){const sel=data.find(d=>String(d.id)===String(selectedId));if(sel)$('#detailContent').innerHTML=detailHtml(sel);}
    updateLabels();
    if(pendingSelectId!=null)selectPieceFromParent(pendingSelectId);
  }catch(err){
    if(seq!==dataLoadSeq)return;
    applyLoadError();
  }
}
buildMarkers();refreshZoneLabels();
populateSelects();collectionStats();populateList();if(lang==='en')setLanguage('en');
loadRealData();
let last=performance.now(),frame=0;function animate(now){requestAnimationFrame(animate);if(document.hidden)return;const dt=Math.min(.05,(now-last)/1000);last=now;updateFlight(now);controls.autoRotate=autoRotate;controls.update();
{const dist=camera.position.distanceTo(controls.target);
 if(expandedClusterKey&&dist>expandedAtDist+2.5){expandedClusterKey=null;refreshClusters();}
 else if(clusterTierFor(dist)!==clusterTier&&now-lastClusterCheck>120){lastClusterCheck=now;refreshClusters();}
 else if(markerDist&&Math.abs(dist-markerDist)/markerDist>.03&&now-lastLayoutAt>80)layoutMarkers();
 if(selectedMarker.visible)selectedMarker.scale.setScalar(reducedMotion?1:1+Math.sin(now/220)*.07);}
for(const [z,o] of Object.entries(zoneMeshes)){const active=activeZone===z&&!overviewMode,pulse=.5+.5*Math.sin(now/520+z.length);o.fill.material.opacity=active ? .38 : .17;o.glow.material.opacity=active ? .28 : .13+pulse*.04;o.edge.material.opacity=active ? .85 : .46;}
if(arcItem&&arcDot&&arcCurve){arcDot.position.copy(arcCurve.getPoint((now%2800)/2800));if(arcLine)arcLine.material.dashOffset=-(now/850)%1}
updateLabels();renderer.render(scene,camera);}
requestAnimationFrame(animate);
if(embedded)window.parent.postMessage({type:'amatohtli:map-ready'},location.origin);
function applyResize(){const [w,h]=sceneSize();camera.aspect=w/h;camera.fov=(innerWidth<=760||innerHeight<=500)?49:40;camera.updateProjectionMatrix();renderer.setSize(w,h);renderer.setPixelRatio(Math.min(devicePixelRatio,(innerWidth<=760||innerHeight<=500)?1.4:1.6));updateLabels()}
let resizeTimer;const queueResize=()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(applyResize,80)};
window.addEventListener('resize',queueResize);
// El wrap cambia sin resize de ventana (teclado Android, rotación,
// alternancia 2D/3D): el observador mantiene renderer y cámara al día.
if('ResizeObserver' in window)new ResizeObserver(queueResize).observe(sceneWrap);
applyPanel();applyStamp();refreshFullscreenBtn();document.addEventListener('visibilitychange',()=>{if(!document.hidden)last=performance.now()});
// keyboard convenience
window.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#searchInput').focus()}if(e.key==='Escape'){closeDetail();$('#overviewCard').classList.remove('open')}});
