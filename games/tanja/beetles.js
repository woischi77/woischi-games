import {photos,photoButton,photoTile,photoLevel,forget,pixelPreview} from './photos.js'
import {levels} from './levels.js'
import {initial,move,count,hint} from './bites.js'
import {dialog,feedback} from './shared.js'
import {sfx} from '../../js/core/sound.js'
import {toast} from '../../js/core/ui.js'

const standardColors=['transparent','#e63453','#39984f','#ffca26','#307dce','#403456','#fff4d9','#ff8229','#8851ca','#ff92c9','#36cfaf','#985134','#83d9ff']
const lessons=[
 'Tippe auf den markierten Käfer. Er knabbert nur seine Farbe.',
 'Die Zahl zeigt den Hunger. Schicke wartende Käfer erneut los.',
 'Pro Reihe und Richtung kann ein Käfer nur ein Feld fressen.',
 'Eine fremde Farbe versperrt den Weg. Lege die Mitte frei.',
 'Fünf Plätze sind frei. Bei voller Bank muss ein neuer Käfer alles schaffen.'
]
export function bug(color,num){
 return `<svg viewBox="0 0 80 80" class="bug" style="--shell:${color}" aria-hidden="true">
 <g stroke="#382c51" stroke-width="4" stroke-linecap="round" fill="none">
 <path class="feet" d="M23 32L10 26M21 45L6 46M21 57L11 66M57 32L70 26M59 45L74 46M59 57L69 66"/>
 <g class="feel"><path d="M30 19Q28 5 17 5M50 19Q52 5 63 5"/><circle cx="17" cy="5" r="2"/><circle cx="63" cy="5" r="2"/></g></g>
 <ellipse cx="40" cy="47" rx="28" ry="30" fill="#382c51"/>
 <ellipse cx="40" cy="46" rx="26" ry="28" fill="var(--shell)"/>
 <path d="M16 53Q38 81 64 51Q60 73 40 74Q20 73 16 53" fill="#361038" opacity=".23"/>
 <path d="M20 39Q27 21 51 24" fill="none" stroke="#fff9" stroke-width="6" stroke-linecap="round"/>
 <ellipse cx="40" cy="20" rx="21" ry="14" fill="#382c51"/>
 <g class="blink">${[31,49].map(x=>`<circle cx="${x}" cy="18" r="8" fill="white"/><circle cx="${x+1}" cy="17" r="5" fill="#352644"/><circle cx="${x-1}" cy="15" r="2" fill="white"/>`).join('')}</g>
 <path class="mouth" d="M36 27Q40 32 44 27" stroke="#ffb5ce" stroke-width="2" fill="none"/>
 ${num!==''?`<text x="40" y="60" font-size="29" text-anchor="middle" stroke="white" stroke-width="4" paint-order="stroke" font-weight="900" fill="#291d43">${num}</text>`:'<g fill="#382c51"><circle cx="28" cy="45" r="5"/><circle cx="51" cy="43" r="6"/><circle cx="42" cy="62" r="5"/></g>'}</svg>`
}
export function beetles({stage,store,setSubtitle,resume}){
 let level,colors,index,state,previous,frame,running=false,fast=store.get('fast',false),inside=false
 const $=q=>stage.querySelector(q)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 function stop(){cancelAnimationFrame(frame);running=false}
 function list(){
   const insideLevel=inside
   stop();inside=false
   const open=store.get('open',1)
   setSubtitle('Wähle ein Level')
   stage.innerHTML='<section class="tw"><div class="grid album"></div></section>'
   photoButton(stage,'kaefer',p=>begin(p.id))
   const own=photos('kaefer')
   if(own.length){
     const mine=document.createElement('div')
     mine.className='mine'
     $('.grid').before(mine)
     for(const p of own){
       const preview=pixelPreview({...p,colors:['transparent',...p.colors]})
       photoTile(mine,preview+p.name+(store.get('win'+p.id)?' ✓':''),
         ()=>begin(p.id),()=>forget(stage,'kaefer',p,()=>{
           store.set('level'+p.id,null)
           store.set('win'+p.id,null)
           if(store.get('last')===p.id) store.set('last',0)
           list()
         }))
     }
   }
   levels.forEach((l,i)=>{
     const b=document.createElement('button')
     b.disabled=i>=open
     b.innerHTML=pixelPreview({...l,colors:standardColors})+(i+1)+' · '+l.name+(store.get('win'+i)?' ✓':'')
     b.onclick=()=>begin(i)
     $('.grid').append(b)
   })
   const last=store.get('last',0)
   if(insideLevel && typeof last==='number' && last>=6) $('.tw').scrollTop=$('.grid').children[last].offsetTop-60
 }
 function begin(i){
   const own=typeof i==='string' && photos('kaefer').find(p=>p.id===i)
   level=own?photoLevel(own):levels[i]
   if(!level) return list()
   colors=level.colors??standardColors
   stop();index=i;inside=true
   store.set('last',i)
   const saved=store.get('level'+i)
   state=saved?.state??initial(level);previous=saved?.previous??null
   render()
 }
 function save(){store.set('level'+index,{state,previous})}
 function reset(){previous=null;state=initial(level);save();render()}
 function undo(){
   if(running||!previous)return
   state=previous;previous=null;save();render()
 }
 function recommend(){
   const id=hint(state,level)
   if(id==null)return toast(stage,'Kein sicherer Biss – versuche Rückgängig oder Neustart.',2600)
   stage.querySelectorAll('.suggest').forEach(b=>b.classList.remove('suggest'))
   $(`[data-bug="${id}"]`).classList.add('suggest')
 }
 function render(){
   const l=level,n=Math.sqrt(l.image.length)
   setSubtitle(l.id?l.name:'Level '+(index+1)+' · '+l.name)
   const slots=bugs=>bugs.map(b=>b?`<button data-bug="${b.id}" aria-label="Käfer ${b.id+1}, noch ${b.left} Bisse">${bug(colors[b.color],b.left)}</button>`:'<span></span>').join('')
   stage.innerHTML=`<section class="tw meadow">
    <div class="row"><progress max="${count(initial(l))}" value="${count(initial(l))-count(state)}"></progress><button class="speed" style="flex:none">${fast?'2×':'1×'}</button></div>
    ${lessons[index]?`<div class="lesson">${lessons[index]}</div>`:''}
    <div class="space garden"><div class="track"><div class="trail"></div>
    <div class="pixels" style="--n:${n}">${state.pixels.map(c=>`<i ${c?'class="gem"':''} style="--gem:${colors[c]}"></i>`).join('')}</div></div></div>
    <small>Warteplätze</small><div class="slots bench">${slots(state.wait)}</div>
    <small>Neue Käfer · noch ${state.queue.length}</small><div class="slots stock">${slots(state.queue.slice(0,4))}</div>
    <div class="row"><button class="hint">Hilfe</button><button class="undo">Rückgängig</button><button class="restart">Neustart</button></div>
   </section>`
   $('.speed').onclick=()=>{fast=!fast;store.set('fast',fast);$('.speed').textContent=fast?'2×':'1×'}
   $('.undo').disabled=!previous;$('.undo').onclick=undo
   $('.hint').onclick=recommend
   $('.restart').onclick=()=>dialog(stage,'Neu starten?','Du kannst es so oft versuchen, wie du möchtest.',{Neustart:reset,Abbrechen:()=>{}})
   stage.querySelectorAll('[data-bug]').forEach(b=>b.onclick=()=>launch(b))
   if(state.lost||!count(state))result()
   else if(index<5)recommend()
 }
 function result(){
   if(state.lost){
     dialog(stage,'Das schaffst du, Tanja!','Alle Warteplätze sind belegt.',{Rückgängig:undo,Neustart:reset,Levelauswahl:list})
   }else{
     store.set('win'+index,true)
     if(!level.id) store.set('open',Math.max(store.get('open',1),Math.min(index+2,levels.length)))
     const actions=!level.id&&index+1<levels.length?{'Nächstes Level':()=>begin(index+1)}:{}
     dialog(stage,'Super gemacht, Tanja! ❤️','<div class="happy">'+bug(colors[1],'')+'</div>'+level.name+' geschafft!',{...actions,Levelauswahl:list,'Noch einmal':reset},true)
   }
 }
 function launch(button){
   if(running)return
   const plan=move(state,+button.dataset.bug)
   if(!plan)return
   running=true;feedback('pick')
   stage.querySelectorAll('button').forEach(b=>b.disabled=true)
   const {bug:b,events,left,next,slot}=plan
   next.guided=state.guided!==false&&level.solution[state.moves]===b.id
   const track=$('.track'),pixels=$('.pixels'),r=track.getBoundingClientRect(),size=r.width
   const n=Math.sqrt(state.pixels.length),side=size*.72,margin=size*.14,rad=size*.068
   const runner=document.createElement('div')
   runner.className='runner';runner.innerHTML=bug(colors[b.color],b.left);track.append(runner)
   const label=runner.querySelector('text')
   function point(el){
     const a=el.getBoundingClientRect()
     return [a.left+a.width/2-r.left,a.top+a.height/2-r.top]
   }
   const from=point(button),to=left&&slot>=0?point($('.bench').children[slot]):null
   // Warteplatz sofort freigeben, Reserve während der Fahrt gesperrt nachziehen.
   if(button.closest('.bench')){
     button.replaceWith(document.createElement('span'))
   }else{
     button.remove()
     const replacement=state.queue[4]
     if(replacement){
       const tile=document.createElement('button')
       tile.disabled=true
       tile.innerHTML=bug(colors[replacement.color],replacement.left)
       $('.stock').append(tile)
     }
     $('.stock').previousElementSibling.textContent='Neue Käfer · noch '+next.queue.length
   }
   const start=[margin,margin-rad]
   const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
   const corner=Math.PI*rad/2,segment=side+corner
   // Gerade und Viertelkreis je Seite, anschließend um die Brettmitte drehen.
   function position(dist){
     const k=Math.floor(dist/segment)%4,d=dist%segment
     const angle=Math.max(0,d-side)/rad
     let x=margin+Math.min(side,d)+rad*Math.sin(angle),y=margin-rad*Math.cos(angle)
     for(let i=0;i<k;i++) [x,y]=[size-y,x]
     return [x,y,k*90+angle*180/Math.PI]
   }
   function place([x,y,a=0],scale=1){
     runner.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%) scale(${scale})`
     runner.querySelector('svg').style.transform='rotate('+a+'deg)'
     label.style.transform='rotate('+(-a)+'deg)'
   }
   function eat(event){
     const cell=pixels.children[event.i]
     label.textContent=event.left
     $('progress').value++
     const [x,y]=point(cell),[u,v]=position(distance(event))
     if(!reduced.matches){
       cell.animate([{filter:'brightness(1.7)'},{transform:`translate(${u-x}px,${v-y}px) scale(.1)`,opacity:0}],{duration:fast?110:190,fill:'forwards'})
       runner.querySelector('.mouth').animate([
         {transform:'scale(1)'},{transform:'scale(1.6,2.4)'},{transform:'scale(1)'}
       ],150)
       for(let i=-1;i<=1;i++){
         const crumb=document.createElement('i')
         crumb.style.cssText=`position:absolute;left:${u}px;top:${v}px;width:5px;height:5px;border-radius:50%;background:${colors[b.color]}`
         track.append(crumb)
         crumb.animate([{}, {transform:`translate(${i*22}px,${i?16:27}px)`,opacity:0}],300).onfinish=()=>crumb.remove()
       }
     }else cell.style.visibility='hidden'
     sfx.tap()
   }
   const distance=e=>Math.floor(e.step/n)*segment+(e.step%n+.5)*side/n
   const end=left?4*segment:distance(events.at(-1))
   const speed=4*segment/((fast?1800:3600)+n*(fast?25:50))
   const travel=reduced.matches?1:fast?280:450
   let elapsed=0,last=null,cursor=0
   function tick(time){
     if(!running)return
     if(document.hidden||stage.parentElement.querySelector('.overlay')){last=null;frame=requestAnimationFrame(tick);return}
     if(last!==null)elapsed+=Math.min(50,time-last)
     last=time
     const dist=(elapsed-travel)*speed
     if(dist<0){
       const f=elapsed/travel
       place(f<.45?lerp(from,[margin-rad,size-margin],f/.45):lerp([margin-rad,size-margin],start,(f-.45)/.55),1+.15*Math.sin(Math.PI*f))
     }else{
       while(cursor<events.length&&distance(events[cursor])<=dist)eat(events[cursor++])
       const t=Math.min(1,Math.max(0,(dist-end)/speed/travel))
       if(t>=1){
         previous=state;state=next;running=false;save();render()
         if(!left&&count(next))sfx.complete()
         return
       }
       if(t&&to){
         const bend=[margin-rad,size-margin]
         place(t<.6?lerp(start,bend,t/.6):lerp(bend,to,(t-.6)/.4))
       }else place(position(Math.min(dist,end)),left?1:1+.3*Math.sin(t*Math.PI)-t*t)
     }
     frame=requestAnimationFrame(tick)
   }
   frame=requestAnimationFrame(tick)
 }
 if(resume)begin(store.get('last',0));else list()
 return {back(){if(inside){list();return true}},destroy:stop}
}
