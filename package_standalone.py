from pathlib import Path
import re,base64,mimetypes,json,zipfile
root=Path(__file__).parent
assets={}
for p in (root/'public/images').iterdir():
 if p.is_file(): assets[p.name]='data:'+mimetypes.guess_type(p.name)[0]+';base64,'+base64.b64encode(p.read_bytes()).decode()+'#'+p.name
css=next((root/'dist/assets').glob('index-*.css')).read_text()
main=next((root/'dist/assets').glob('index-*.js')).read_text()
terrain=next((root/'dist/assets').glob('terrain-*.js')).read_text()
match=re.search(r'import\{r as (\w+),R as (\w+)\}from"\./index-[^"]+";',terrain)
assert match
terrain=terrain.replace(match[0],f'const {{r:{match[1]},R:{match[2]}}}=window.__AMATOHTLI_REACT__;')
for name,uri in assets.items():
 css=css.replace('/images/'+name,uri)
 main=main.replace('"/images/'+name+'"','"'+uri+'"')
 terrain=terrain.replace('"/images/'+name+'"','"'+uri+'"')
main=re.sub(r'"/images/"\+([\w$]+)\.image',r'window.__AMATOHTLI_ASSETS__[\1.image]',main)
exports=re.search(r'export\{(\w+) as R,(\w+) as r\};',main)
assert exports
main=main.replace(exports[0],f'window.__AMATOHTLI_REACT__={{R:{exports[1]},r:{exports[2]}}};')
terrain_uri='data:text/javascript;base64,'+base64.b64encode(terrain.encode()).decode()
main=re.sub(r'"\./terrain-[^"]+\.js"','"'+terrain_uri+'"',main)
html='<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="theme-color" content="#282f28"><title>AMATOHTLI — Museo digital</title><style>'+css+'</style></head><body><div id="root"></div><script>window.__AMATOHTLI_ASSETS__='+json.dumps(assets)+';</script><script type="module">'+main.replace('</script','<\\/script')+'</script></body></html>'
out=root.parent/'AMATOHTLI.html'
out.write_text(html)
print(f'Standalone: {out.stat().st_size/1024/1024:.1f} MB')
