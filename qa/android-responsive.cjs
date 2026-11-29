const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const report=[];
 const dimensions=[[320,740],[360,800],[390,844],[412,915],[600,960],[768,1024],[800,1280],[900,1200],[1024,1366],[1280,800],[1440,1000],[800,360],[915,412],[960,600]];
 for(const [width,height] of dimensions){
  const context=await browser.newContext({viewport:{width,height},isMobile:width<1024,hasTouch:true,deviceScaleFactor:1});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://localhost:5173/');await page.evaluate(()=>document.fonts.ready);
  const audit=async name=>{
   const layout=await page.evaluate(()=>{
    const small=[],scrolling=[];
    for(const el of document.querySelectorAll('a,button,input,select,summary')){
     const r=el.getBoundingClientRect(),css=getComputedStyle(el);
     if(!r.width||!r.height||css.visibility==='hidden'||el.closest('[inert]')||el.classList.contains('skip'))continue;
     if(r.width<47.5||r.height<47.5)small.push({tag:el.tagName,name:(el.getAttribute('aria-label')||el.textContent||el.placeholder||'').trim().slice(0,80),width:r.width,height:r.height});
    }
    for(const el of document.querySelectorAll('main *,header,footer')){
     const css=getComputedStyle(el);
     if(['auto','scroll'].includes(css.overflowX)&&el.clientWidth>0&&el.scrollWidth>el.clientWidth+1)scrolling.push({class:el.className,width:el.clientWidth,scroll:el.scrollWidth});
    }
    return {viewport:innerWidth,page:document.documentElement.scrollWidth,small,scrolling,coarse:matchMedia('(pointer:coarse)').matches};
   });
   assert.ok(layout.page<=width+1,`${width}x${height} ${name}: page overflow ${JSON.stringify(layout)}`);
   assert.deepEqual(layout.small,[],`${width}x${height} ${name}: small touch targets`);
   if(width<1200||layout.coarse)assert.deepEqual(layout.scrolling,[],`${width}x${height} ${name}: horizontal scroll containers`);
   return layout;
  };
  await audit('initial');
  if(width<1024){
   await page.getByRole('button',{name:'Abrir menú',exact:true}).tap();await audit('menu');
   await page.locator('header nav a[href="#coleccion"]').tap();
   assert.equal(await page.locator('header nav').isVisible(),false);
   await page.getByRole('button',{name:'Filtros',exact:true}).tap();
  }
  if(width>=1024)await page.locator('header nav a[href="#coleccion"]').tap();
  await page.getByLabel('Filtrar por región').selectOption('Andes');await audit('filters');
  assert.equal(await page.locator('#coleccion .piece-card').count(),4);
  await page.getByRole('button',{name:'Limpiar filtros',exact:false}).tap();
  await page.getByRole('button',{name:'Explorar las 10 piezas',exact:true}).tap();
  assert.equal(await page.locator('#coleccion .piece-card').count(),10);await audit('all cards');
  await page.locator('#coleccion .piece-image').first().tap();await page.locator('[role=dialog]').waitFor();await page.waitForTimeout(40);await audit('modal');
  await page.getByRole('button',{name:'Siguiente',exact:true}).tap();
  await page.getByRole('button',{name:'Cerrar ficha',exact:true}).tap();
  await page.evaluate(()=>location.hash='mapa');await page.locator('#mapa').waitFor({state:'visible'});
  await page.locator('#mapa').scrollIntoViewIfNeeded();
  const pins=await page.locator('.map-pin').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {name:el.getAttribute('aria-label'),x:r.x,y:r.y,w:r.width,h:r.height}}));
  for(let i=0;i<pins.length;i++)for(let j=i+1;j<pins.length;j++){
   const a=pins[i],b=pins[j];const dx=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),dy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
   assert.ok(dx<=1||dy<=1,`${width} map target overlap: ${a.name}/${b.name} ${dx}x${dy}`);
  }
  for(const pin of pins){await page.getByRole('button',{name:pin.name,exact:true}).tap();await page.getByRole('button',{name:'Cerrar tarjeta',exact:true}).tap()}
  await page.getByRole('button',{name:'Explorar Chimú, Perú',exact:true}).tap();await audit('map card');
  await page.locator('.map-preview-copy').tap();await page.locator('[role=dialog]').waitFor();await page.getByRole('button',{name:'Cerrar ficha',exact:true}).tap();
  await page.evaluate(()=>location.hash='tiempo');await page.locator('#tiempo').waitFor({state:'visible'});
  await page.locator('#tiempo').scrollIntoViewIfNeeded();await page.getByRole('button',{name:'Sin fecha confirmada',exact:true}).tap();assert.equal(await page.locator('.time-group').count(),1);await audit('timeline');
  await page.getByRole('button',{name:'Todo el recorrido',exact:true}).tap();
  if([360,412,600,800,1440].includes(width)&&height>600){await page.goto('http://localhost:5173/');await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:`qa/android-${width}.png`,fullPage:true})}
  assert.deepEqual(errors,[]);
  report.push({width,height,result:'PASS',touchMinimum:'48 × 48 CSS px',horizontalPageOverflow:false});
  console.log(`${width}×${height} PASS`);await context.close();
 }
 // User text enlargement must reflow rather than clip fixed-height content.
 const page=await browser.newPage({viewport:{width:360,height:800}});await page.goto('http://localhost:5173/');await page.addStyleTag({content:'html{font-size:200%!important}'});await page.evaluate(()=>document.fonts.ready);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'200% text overflow');
 console.log('360px / 200% text PASS');
 fs.writeFileSync('qa/android-report.json',JSON.stringify({browser:'Chromium / Android-like touch emulation (not physical devices)',viewports:report,textEnlargement:'PASS'},null,2));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
