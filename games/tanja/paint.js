import {photos,photoButton,photoTile,forget} from './photos.js'
import {photoMotif} from './comic.js'
import {motifs,drawing,numberOf} from './motifs.js'
import {feedback,dialog,spark} from './shared.js'

export function fill(m,ids,i,n){
 if(!m.parts[i]||ids.includes(i)||numberOf(m,i)!==n)return false
 ids.push(i)
 return true
}

export function paint({stage,store,setSubtitle,resume}){
 let inside=false,cleanup
 const done=store.get('done',{})
 const $=s=>stage.querySelector(s)
 function gallery(only=false){
   cleanup?.()
   inside=false
   setSubtitle('Dein Atelier')
   stage.innerHTML=`<section class="tw"><div class="row"><button class="${only?'':'primary'}">Alle Motive</button><button class="${only?'primary':''}">Fertige Bilder</button></div><div class="grid"></div></section>`
   $('.row').children[0].onclick=()=>gallery()
   $('.row').children[1].onclick=()=>gallery(true)
   if(!only) photoButton(stage,'malen',photo=>open(photo.id))
   const own=photos('malen').filter(p=>!only||done[p.name])
   if(own.length){
     const mine=document.createElement('div')
     mine.className='mine'
     $('.grid').before(mine)
     for(const p of own){
       const m=photoMotif(p), ids=store.get(p.name,[])
       const preview=drawing(m,only||!ids.length?null:ids).replace(/<text .*?<\/text>/g,'')
       photoTile(mine,preview+p.name+' · '+(only?'✓':Math.floor(100*ids.length/m.parts.length)+' %'),
         ()=>open(p.id,only),()=>forget(stage,'malen',p,()=>{
           delete done[p.name]
           store.set('done',done)
           store.set(p.name,null)
           if(store.get('last')===p.id) store.set('last',0)
           gallery(only)
         }))
     }
   }
   motifs.forEach((m,k)=>{
     if(only&&!done[m.name])return
     const ids=store.get(m.name,[])
     const b=document.createElement('button')
     b.innerHTML=drawing(m,only||!ids.length?null:ids).replace(/<text .*?<\/text>/g,'')+
      m.name+`<small>${m.category} · ${['Einfach','Mittel','Schwer'][m.difficulty]}</small>`+(only?'✓':Math.floor(ids.length/m.parts.length*100)+' %')
     b.onclick=()=>open(k,only)
     $('.grid').append(b)
   })
   if(!own.length&&!$('.grid').children.length) $('.grid').textContent='Hier erscheinen deine fertigen Bilder.'
 }
 function open(k,archive=false){
   const photo=typeof k==='string' && photos('malen').find(p=>p.id===k)
   const m=photo?photoMotif(photo):motifs[k]
   if(!m) return gallery()
   inside=true
   store.set('last',k)
   const ids=archive?m.parts.map((_,i)=>i):store.get(m.name,[])
   const missing=n=>m.parts.findIndex((_,i)=>numberOf(m,i)===n&&!ids.includes(i))
   let n=m.colors.findIndex((_,j)=>missing(j)>=0)
   stage.innerHTML=`<section class="tw"><progress max="${m.parts.length}"></progress><b>${m.name}</b>
    <div class="space paper"><div class="picture"></div></div>
    <div class="tips">Mit zwei Fingern zoomen oder doppelt tippen</div>
    <div class="colors"></div><div class="row tools"></div></section>`
   const paper=$('.paper'),pic=$('.picture'),colors=$('.colors'),tools=$('.tools')
   function button(label,fn){
     const b=document.createElement('button')
     b.textContent=label;b.onclick=fn;tools.append(b)
   }
   const view=gestures(paper,pic,i=>{
     if(!fill(m,ids,i,n))return
     store.set(m.name,ids)
     feedback()
     if(missing(n)<0)n=m.colors.findIndex((_,j)=>missing(j)>=0)
     render()
     pic.querySelector(`[data-id="${i}"]`).classList.add('painted')
     if(n<0){
       done[m.name]=true;store.set('done',done)
       feedback('win');spark($('.tw'),'♥')
     }
   })
   cleanup=view.disconnect
   function render(){
     const total=m.parts.length
     $('progress').value=ids.length
     setSubtitle(Math.floor(100*ids.length/total)+' % · '+(total-ids.length)+' Flächen übrig')
     pic.innerHTML=drawing(m,ids,n)
     colors.replaceChildren();tools.replaceChildren()
     if(n<0){
       view.reset()
       $('.tips').textContent='Das hast du toll gemacht, Tanja! ❤️'
       colors.hidden=true
       button('Galerie',()=>gallery(true))
       button('PNG & Teilen',()=>exportArt(stage,m))
       button('Neu malen',()=>dialog(stage,'Noch einmal?','Das Original bleibt in deiner Galerie. Ein laufender Versuch wird ersetzt.',{'Neu malen':()=>{cleanup();store.set(m.name,[]);open(k)},Abbrechen:()=>{}}))
       return
     }
     m.colors.forEach((c,j)=>{
       const b=document.createElement('button')
       b.style.background=c
       b.disabled=missing(j)<0
       b.innerHTML='<span>'+(b.disabled?'✓':j+1)+'</span>'
       b.setAttribute('aria-pressed',j===n)
       b.onclick=()=>{n=j;render()}
       colors.append(b)
     })
     const active=colors.children[n]
     if(active.offsetLeft<colors.scrollLeft||active.offsetLeft+active.offsetWidth>colors.scrollLeft+colors.clientWidth)colors.scrollLeft=active.offsetLeft-colors.clientWidth/2+24
     button('Motive',()=>gallery())
     button('Ansicht 1×',view.reset)
     button('Hilfe',()=>{
       const i=missing(n)
       view.focus(m.parts[i])
       pic.querySelector(`[data-id="${i}"]`).classList.add('found')
     })
   }
   render()
 }
 if(resume)open(store.get('last',0));else gallery()
 return {back(){if(inside){gallery();return true}},destroy(){cleanup?.()}}
}

function gestures(area,pic,tap){
 let z=1,x=0,y=0,size,base,moved,last
 const fingers=new Map()
 const clamp=(v,b)=>Math.max(-b,Math.min(v,b))
 function draw(){
   x=clamp(x,(z-1)*size/2);y=clamp(y,(z-1)*size/2)
   pic.style.setProperty("--label-size",Math.min(1,3/z))
   pic.style.transform=`translate(${x}px,${y}px) scale(${z})`
 }
 function reset(){
   z=1;x=y=0
   size=Math.min(area.clientWidth,area.clientHeight)
   pic.style.width=pic.style.height=size+'px'
   draw()
 }
 reset()
 const observer=new ResizeObserver(reset)
 observer.observe(area)
 function center(){
   const [a,b=a]=fingers.values(),r=area.getBoundingClientRect()
   return {u:(a.clientX+b.clientX-r.left-r.right)/2,v:(a.clientY+b.clientY-r.top-r.bottom)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1,x,y,z}
 }
 area.onpointerdown=e=>{
   area.setPointerCapture(e.pointerId)
   fingers.set(e.pointerId,e);base=center();moved=fingers.size>1
 }
 area.onpointermove=e=>{
   if(!fingers.has(e.pointerId))return
   fingers.set(e.pointerId,e)
   const {u,v,d}=center()
   if(!moved&&Math.hypot(u-base.u,v-base.v)<6)return
   moved=true
   z=Math.min(9,Math.max(1,base.z*d/base.d))
   x=u-(base.u-base.x)*z/base.z;y=v-(base.v-base.y)*z/base.z;draw()
 }
 area.onpointerup=area.onpointercancel=e=>{
   if(!fingers.delete(e.pointerId))return
   if(fingers.size){base=center();moved=true;return}
   if(moved||e.type==='pointercancel')return
   const {clientX:u,clientY:v,timeStamp:t}=e
   if(last&&t-last.t<300&&Math.hypot(last.u-u,last.v-v)<25){
     const ratio=Math.min(9,z*2)/z
     x=(x-base.u)*ratio;y=(y-base.v)*ratio;z*=ratio;draw();last=null
   }else{
     last={u,v,t}
     tap(Number(document.elementFromPoint(u,v)?.closest('[data-id]')?.dataset.id))
   }
 }
 return {reset,disconnect:()=>observer.disconnect(),focus(p){z=4;x=(.5-p.x/300)*size*z;y=(.5-p.y/300)*size*z;draw()}}
}

async function exportArt(stage,m){
 const paper=stage.querySelector(".paper")
 const image=new Image()
 image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(drawing(m).replace('<svg ','<svg width="1800" height="1800" '))
 await image.decode()
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=1800
 canvas.getContext('2d').drawImage(image,0,0)
 const blob=await new Promise(resolve=>canvas.toBlob(resolve))
 if(!paper.isConnected)return
 const file=new File([blob],m.name+'.png',{type:'image/png'})
 const url=URL.createObjectURL(blob)
 const d=dialog(stage,m.name,`<img style="width:100%;-webkit-touch-callout:default" src="${url}"><p>Zum Sichern in Fotos das Bild gedrückt halten oder im Teilen-Menü „Bild sichern“ wählen.</p><a download="${file.name}" href="${url}">PNG laden</a>`,{Fertig:()=>{}})
 if(navigator.canShare?.({files:[file]})){
   const share=document.createElement('button')
   share.textContent='Teilen'
   share.onclick=()=>navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')share.textContent='Bitte PNG laden'})
   d.prepend(share)
 }
 d.addEventListener('close',()=>URL.revokeObjectURL(url))
}
