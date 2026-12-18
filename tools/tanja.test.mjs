import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { GAMES } from '../js/games.js'
import { motifs, drawing, numberOf } from '../games/tanja/motifs.js'
import { fill } from '../games/tanja/paint.js'
import { W,H,shapes,act,fits,landing,interval,fresh } from '../games/tanja/gravity.js'
import { levels } from '../games/tanja/levels.js'
import { available,count,initial,move,ray,trip,hint } from '../games/tanja/bites.js'

const restore=s=>JSON.parse(JSON.stringify(s))

test('Alle Motive haben gültige Farben und lassen sich vollständig ausmalen',()=>{
 assert.ok(motifs.length>=12)
 assert.equal(new Set(motifs.map(m=>m.name)).size,motifs.length)
 for(const m of motifs){
   let ids=[]
   for(const [i,p] of m.parts.entries()){
     assert.ok(p.x>0&&p.x<300&&p.y>0&&p.y<300)
     const n=numberOf(m,i)
     assert.match(m.colors[n],/^#[0-9a-f]{6}$/)
     assert.equal(fill(m,ids,i,n+1),false)
     assert.ok(fill(m,ids,i,n))
     ids=restore(ids)
     assert.equal(fill(m,ids,i,n),false)
   }
   assert.equal(drawing(m,ids),drawing(m))
   assert.doesNotMatch(drawing(m),/<text/)
 }
})

test('Alle Formen drehen an beiden Wänden und landen auf dem Boden',()=>{
 for(const cells of shapes){
   for(const x of [0,W-1-Math.max(...cells.map(p=>p[0]))]){
     const s={...fresh(0),x,cells}
     act(s,x?'right':'left')
     assert.equal(s.x,x)
     for(let i=0;i<4;i++){
       act(s,'turn')
       assert.ok(fits(s,s.x,s.y))
       assert.equal(landing(s)+Math.max(...s.cells.map(p=>p[1])),H-1)
     }
     assert.deepEqual(s.cells,cells)
   }
 }
})
test('Doppelreihe, Nachrutschen, Serie, Punkte und Spielende',()=>{
 const s={...fresh(0),type:0,cells:shapes[0],x:0}
 for(const row of s.board.slice(-2))row.fill(1,2)
 s.board[H-3][5]=2
 assert.deepEqual(act(s,'drop'),[H-2,H-1])
 assert.equal(s.board[H-1][5],2)
 assert.equal(s.score,352)
 Object.assign(s,{type:1,cells:shapes[1],x:0})
 s.board[H-1].fill(1,3)
 act(s,'drop')
 assert.equal(s.score,486)
 assert.equal(s.combo,2)
 assert.equal(s.lines,3)
 s.board[0][4]=1
 s.queue[0]=0
 act(s,'hold')
 if(!s.over)act(s,'drop')
 assert.ok(s.over)
 const end=restore(s)
 act(s,'drop')
 assert.deepEqual(s,end)
})
test('Geschwindigkeiten, Parken und Fortsetzung',()=>{
 for(let mode=0;mode<3;mode++){
   const s=fresh(mode),before=interval(s)
   s.lines=32
   if(mode===0)assert.ok(interval(s)<before)
   else assert.equal(interval(s),mode===1?1650:0)
   const type=s.type
   act(s,'hold')
   assert.equal(s.held,type)
   const copy=restore(s)
   act(s,'hold')
   assert.deepEqual(copy,s)
   act(copy,'down');act(s,'down')
   assert.deepEqual(copy,s)
 }
})

test('Uhrzeigersinn, Lücken, Fremdfarben und Bisslimit',()=>{
 assert.deepEqual([0,3,6,9].map(k=>[0,1,2].map(d=>ray(3,k,d))),[[0,3,6],[2,1,0],[8,5,2],[6,7,8]])
 const bug={left:25,color:1}
 assert.equal(trip([0,2,0,2,1,2,0,2,0],bug).events.length,0)
 assert.deepEqual(trip([0,0,0,2,1,2,0,2,0],bug).events,[{step:1,i:4,left:24}])
 const pixels=Array(25).fill(1)
 assert.equal(trip(pixels,bug).events.length,16)
 assert.equal(trip(pixels,bug,2).events.length,24)
})
test('Wartebank, Verlust, Null bei voller Bank, Nachrücken und Rückgängig',()=>{
 const s=initial({image:'1111',bugs:Array.from({length:7},()=>[2,1])})
 s.queue[5].color=1
 assert.equal(move(s,4),undefined)
 let t=s
 for(let i=0;i<5;i++){
   const prev=restore(t)
   const {next}=move(t,i)
   assert.deepEqual(t,prev)
   assert.equal(next.queue[0].id,i+1)
   t=next
 }
 assert.equal(move(t,6).next.lost,true)
 assert.equal(move(t,5).next.lost,false)
 assert.equal(move(t,0).next.lost,false)
 assert.equal(move(t,0).next.wait[0].left,1)
 assert.equal(available(t).length,7)
})
test('Alle Level haben ausgeglichene Farben und einen gültigen Lösungsnachweis',()=>{
 assert.ok(levels.length>=50)
 assert.equal(new Set(levels.map(l=>l.image)).size,levels.length)
 for(const l of levels){
   let s=initial(l)
   const supplies=l.bugs.flatMap(([c,n])=>Array(n).fill(c))
   assert.deepEqual(supplies.sort(),s.pixels.filter(Boolean).sort(),l.name)
   for(const id of l.solution){
     assert.equal(hint(s,l),id,l.name)
     const {next,events,bug,left}=move(s,id)
     assert.ok(!next.lost&&events.length>0)
     assert.equal(count(s)-count(next),events.length)
     assert.equal(new Set(events.map(e=>e.step)).size,events.length)
     events.forEach((e,i)=>{
       assert.equal(s.pixels[e.i],bug.color)
       assert.equal(e.left,bug.left-i-1)
     })
     assert.equal(left,bug.left-events.length)
     s=restore(next)
   }
   assert.equal(count(s),0,l.name)
   assert.equal(available(s).length,0)
 }
})
test('Bestehende Spiele, Speicher und Offline-Dateien bleiben verfügbar',async()=>{
 for(const id of ['paket-sort','parkplatz','busbahnhof','tanja']){
   assert.equal(typeof (await GAMES.find(g=>g.id===id).load()).start,'function')
   if(id!=='tanja'){
     const logic=await import('../games/'+id+'/logic.js')
     assert.ok(logic.generateLevel(1))
   }
 }
 const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8')
 for(const [,file] of sw.split('const FILES = [')[1].split('];')[0].matchAll(/'([^']+)'/g)){
   assert.ok(existsSync(new URL('../'+file,import.meta.url)),file)
 }
 const key='woischi-games.v1'
 const original={games:{parkplatz:{level:17}},settings:{sound:false}}
 globalThis.localStorage={getItem:()=>JSON.stringify(original),setItem(k,v){
   assert.equal(k,key)
   const data=JSON.parse(v)
   assert.equal(data.games.parkplatz.level,17)
   assert.equal(data.settings.sound,false)
 }}
 const {gameStore}=await import('../js/core/storage.js?test')
 gameStore('tanja-block').set('best',500)
 assert.equal(gameStore('tanja-block').get('best'),500)
})

import { comic, photoMotif } from '../games/tanja/comic.js'
import { photoLevel } from '../games/tanja/photos.js'

function photoSample(n) {
  const rgba = new Uint8ClampedArray(n*n*4)
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const radius = Math.hypot(x-n/2,y-n/2)
    const rgb = radius<n*.16 ? [255,227,75] : radius<n*.31 ? [238,60,90] : [44,138,197]
    rgba.set([...rgb,255],4*(y*n+x))
  }
  rgba.set([0,255,0,255],0)
  return rgba
}

test('Fotomotive behalten Löcher, korrekte Nummern und stabile Flächen beim Laden',()=>{
  for(const [difficulty,n] of [72,96,120].entries()){
    const data=comic(photoSample(n),n,difficulty,true)
    assert.equal(data.colors.length,3)
    const m=photoMotif(data)
    assert.equal(m.parts.length,3)
    assert.deepEqual(photoMotif(restore(data)),m)
    assert.ok(m.parts[0].shape.includes('ZM'))
    const filled=[]
    m.parts.forEach(({x,y,c,size},i)=>{
      const pos=Math.floor(y*n/300)*n+Math.floor(x*n/300)
      assert.equal(parseInt(data.image[pos],16),c+1)
      assert.ok(size>0)
      assert.equal(fill(m,filled,i,(c+1)%3),false)
      assert.equal(fill(m,filled,i,c),true)
    })
    assert.equal(drawing(m,filled),drawing(m))
    assert.ok(m.colors.every(color=>drawing(m).includes(color)))
  }
})

test('Eigene Käferbilder sind mit den Fotofarben in allen drei Größen lösbar',()=>{
  for(const [difficulty,n] of [15,20,25].entries()){
    const data=comic(photoSample(n),n,difficulty,false)
    const level=photoLevel({...data,name:'Foto 1',id:'foto1'})
    assert.deepEqual(level.colors.slice(1),data.colors)
    assert.equal(level.image.length,n*n)
    let s=initial(level)
    for(const id of level.solution) {
      assert.equal(hint(s,level),id)
      s=move(s,id).next
      assert.equal(s.lost,false)
    }
    assert.equal(count(s),0)
    assert.equal(available(s).length,0)
  }
})

test('Einfarbige Fotos werden erkannt und verrauschte Bilder reproduzierbar reduziert',()=>{
  const n=96
  const pixels=new Uint8ClampedArray(n*n*4).fill(220)
  assert.equal(comic(pixels,n,1,true).colors.length,1)
  let seed=123
  for(let i=0;i<pixels.length;i++) {
    seed=(seed*16807)%2147483647
    pixels[i]=seed%256
  }
  const data=comic(pixels,n,1,true)
  assert.deepEqual(data,comic(pixels,n,1,true))
  const m=photoMotif(data)
  assert.ok(m.parts.length<=n*n/28)
  assert.ok(m.parts.every(p=>p.size>=5 && !p.shape.includes('NaN')))
})

import { collection, loadArt } from '../games/tanja/collection.js'
import { alphabet, detailedMotif } from '../games/tanja/comic.js'

test('Große Illustrationen stimmen mit der Galerie überein und sind komplett spielbar',async()=>{
  const keys=[...motifs,...collection].map(m=>m.name)
  assert.equal(new Set(keys).size,keys.length)
  for(const entry of collection){
    const m=await loadArt(entry)
    assert.ok(existsSync(new URL(m.src)))
    assert.equal(m.image.length,m.width*m.height)
    assert.equal(m.parts.length,entry.count)
    assert.equal(m.colors.length,entry.colors)
    const painted=[]
    for(const [i,p] of m.parts.entries()){
      const x=Math.floor(p.x/8),y=Math.floor(p.y/8)
      assert.equal(m.image[x+y*m.width],alphabet[p.c])
      assert.ok(p.size>0 && !p.shape.includes('NaN'))
      assert.equal(fill(m,painted,i,(p.c+1)%m.colors.length),false)
      assert.equal(fill(m,painted,i,p.c),true)
    }
    assert.equal(painted.length,m.parts.length)
    assert.equal(new Set(m.parts.map(p=>p.c)).size,m.colors.length)
  }
})

test('Neue Fotostufen unterstützen Querformat, Hochformat und Quadrat',()=>{
  for(const [w,h,d] of [[144,96,3],[96,144,4],[120,120,4]]){
    const data=comic(photoSample(Math.max(w,h)).slice(0,w*h*4),w,d,true)
    const m=detailedMotif(restore(data))
    assert.equal(m.w/m.h,w/h)
    assert.ok(m.colors.length<=60 && m.colors.length>=2)
    assert.ok(m.parts.every(p=>p.x>0&&p.x<m.w&&p.y>0&&p.y<m.h))
    assert.doesNotMatch(drawing(m),/NaN|undefined/)
  }
})
