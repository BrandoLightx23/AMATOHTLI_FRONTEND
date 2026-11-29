const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
 for(const mode of ['normal','module-failure','no-webgl','canvas-failure','context-loss']){
  const context=await browser.newContext({viewport:{width:1100,height:900}});
  await context.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{get:()=>2}));
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(mode==='module-failure')await page.route('**/terrain.jsx*',r=>r.abort());
  if(mode==='no-webgl')await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.startsWith('webgl')?null:original.call(this,type,...args)}});
  if(mode==='canvas-failure')await page.addInitScript(()=>{const original=CanvasRenderingContext2D.prototype.getImageData;CanvasRenderingContext2D.prototype.getImageData=function(...args){if(this.canvas.width===80)throw new Error('Simulated pixel read failure');return original.apply(this,args)}});
  await page.goto('http://localhost:5173/#mapa');
  await page.locator('#mapa').scrollIntoViewIfNeeded();
  await page.getByRole('button',{name:'3D',exact:true}).click();
  if(mode==='normal'||mode==='context-loss'){
   await page.waitForFunction(()=>document.querySelector('.terrain-canvas canvas')?.width>300);
   if(mode==='context-loss')await page.locator('.terrain-canvas canvas').evaluate(c=>c.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
   else{for(let i=0;i<4;i++){await page.getByRole('button',{name:'2D',exact:true}).click();await page.getByRole('button',{name:'3D',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.terrain-canvas canvas')?.width>300)}}
  }
  if(mode!=='normal'){
   await page.locator('.map-error').waitFor();
   assert.equal(await page.locator('.map-switch button.selected').innerText(),'2D');
   assert.equal(await page.locator('.terrain-canvas').count(),0);
  }
  assert.equal(await page.locator('h1').count(),1);
  await page.getByRole('button',{name:'Explorar Chimú, Perú',exact:true}).click();
  await page.locator('.map-preview-copy').click();await page.locator('[role=dialog]').waitFor();
  assert.equal(await page.locator('#modal-title').innerText(),'Botella de asa estribo');
  await page.keyboard.press('Escape');
  await page.locator('header a[href="#coleccion"]').first().click();
  await page.getByLabel('Buscar en la colección').fill('jade');
  assert.equal(await page.locator('#coleccion .piece-card').count(),1);
  assert.deepEqual(errors,[]);
  console.log(mode+': PASS — root, map markers, detail modal and collection survive');
  await context.close();
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
