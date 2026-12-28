// Run after npm run e2e to regenerate the README comparison.
import fs from 'node:fs'
const styles=['Native','Fluent','Minimal','Retro','Terminal','Custom']
const file=(s,path)=>fs.readFileSync('.build/'+s.toLowerCase()+'/'+path,'utf8')
fs.mkdirSync('examples',{recursive:true})
fs.writeFileSync('examples/whereismyexe.json',file('Native','.github/whereismyexe.json'))
let svg='<svg xmlns="http://www.w3.org/2000/svg" width="840" height="336" viewBox="0 0 840 336">\n<title>Six Windows button styles</title>\n<rect width="840" height="336" rx="14" fill="#f3f5fa"/>\n'
for(const [i,s] of styles.entries()){
  const x=16+(i%2)*406,y=14+Math.floor(i/2)*106
  const name='whereismyexe/windows-x64.svg'
  const img=file(s,name),w=Number(img.match(/width="(\d+)"/)[1]),h=Number(img.match(/height="(\d+)"/)[1])
  fs.writeFileSync('examples/'+s.toLowerCase()+'.svg',img)
  svg+='<rect x="'+x+'" y="'+y+'" width="396" height="96" rx="10" fill="white"/>\n'
  svg+='<text x="'+(x+17)+'" y="'+(y+52)+'" font-family="Segoe UI,Arial,sans-serif" font-size="15" font-weight="600" fill="#212633">'+s+'</text>\n'
  svg+=img.replace('<svg ','<svg x="'+(x+242-w/2)+'" y="'+(y+48-h/2)+'" ')+'\n'
}
fs.writeFileSync('examples/styles.svg',svg+'</svg>\n')
