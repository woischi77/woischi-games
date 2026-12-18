// Optionaler Offline-Generator. Nur beim Erstellen neuer Bildpakete ist sharp nötig.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { comic, regions } from '../games/tanja/comic.js'
const sharp=createRequire(import.meta.url)('sharp')
const [source,id,limit,area]=process.argv.slice(2)
const dir=new URL('../games/tanja/art/',import.meta.url)
const original=sharp(source)
const {data,info}=await original.clone().resize(720,720,{fit:'inside'}).ensureAlpha().raw().toBuffer({resolveWithObject:true})
const map=comic(data,info.width,4,true,{limit:Number(limit),area:Number(area),original:true})
const count=regions(map.image,info.width).length
console.log(id,info.width,info.height,map.colors.length,count)
writeFileSync(new URL(id+'.js',dir),'export default '+JSON.stringify({...map,count})+'\n')
writeFileSync(new URL(id+'.webp',dir),await original.webp({quality:92}).toBuffer())
