const {chromium,expect}=require('@playwright/test');
const {existsSync}=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
 const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
 const data=await(await fetch('http://localhost:5173/api/objects?idioma=es')).json();
 const inventory=data.archivos.find(p=>p.numero_inventario&&p.numero_inventario!=='N/A').numero_inventario;
 const browser=await chromium.launch({executablePath,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 for(const width of [360,412,600,800,1024,1280,1440]){
  const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<1024});
  let errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://localhost:5173/');
  const assertView=async id=>{
   await page.locator(`main>section#${id}`).waitFor({state:'visible'});
   assert.equal(await page.locator('main>section:visible').count(),1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.equal(await page.locator('header nav a[aria-current=page]').getAttribute('href'),'#'+id);
  };
  await assertView('inicio');
  for(const id of ['coleccion','tiempo','mapa','juegos','acerca','inicio']){
   if(width<1024)await page.getByRole('button',{name:'Abrir menú',exact:true}).click();
   await page.locator(`header nav a[href="#${id}"]`).click();
   await assertView(id);
   if(width<1024)assert.equal(await page.locator('header nav').isVisible(),false);
   if(id==='juegos'){
    await expect(page.locator('[data-game]')).toHaveCount(5);
    await expect(page.locator('[data-game]:enabled')).toHaveCount(5);
   }
   if(id==='coleccion'){
    await page.getByLabel('Buscar en la colección').fill(inventory);
    await expect(page.locator('#coleccion .piece-card')).toHaveCount(1);
   }
  }
  await page.goBack();await assertView('acerca');
  await page.goBack();await assertView('juegos');
  await page.goForward();await assertView('acerca');
  await page.goto('http://localhost:5173/#coleccion');await assertView('coleccion');
  await page.locator('#coleccion .piece-image').first().click();await page.locator('[role=dialog]').waitFor();
  await page.getByRole('button',{name:'Ver territorio',exact:true}).click();await assertView('mapa');
  assert.equal(await page.locator('[role=dialog]').count(),0);
  assert.equal(await page.locator('.map-preview').count(),1);
  await page.goto('http://localhost:5173/#juegos');await assertView('juegos');await page.reload();await assertView('juegos');
  assert.deepEqual(errors,[]);
  console.log(`${width}px: independent views, header, five games, history, deep links and modal route PASS`);
  await page.close();
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
