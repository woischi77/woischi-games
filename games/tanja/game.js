import { collection } from './collection.js'
import { gameStore } from '../../js/core/storage.js'
import { dialog } from './shared.js'
import { paint } from './paint.js'
import { blocks, preview } from './blocks.js'
import { beetles, bug } from './beetles.js'
import { motifs, drawing } from './motifs.js'
import { levels } from './levels.js'

const games = [
 {id:'malen',name:'Malen nach Zahlen',desc:'Entspanne dich und bring Farbe ins Bild.',run:paint,
 art:()=>drawing(motifs[0]),progress:s=>{
   const done=s.get('done',{})
   const count=[...motifs,...collection].filter(m=>done[m.name]).length
   const own=Object.keys(done).length-count
   return count+' / '+(motifs.length+collection.length)+' fertig'+(own?' · '+own+' eigene':'')
 }},
 {id:'block',name:'Blockzauber',desc:'Drehen, platzieren und Reihen auflösen.',run:blocks,
 art:preview,progress:s=>'Rekord · '+s.get('best',0)},
 {id:'kaefer',name:'Knabberkäfer',desc:'Schicke deine kleinen Käfer auf die Reise.',run:beetles,
 art:()=>bug('#fa627c',''),progress:s=>'Level '+s.get('open',1)+' / '+levels.length},
]

export function start({screen,stage,store,setSubtitle}){
 const title=screen.querySelector('.title b')
 let active
 function stop(){
   active?.destroy?.()
   active=null
   stage.replaceChildren()
 }
 function launch(g,resume=false){
   stop()
   store.set('last',g.id)
   title.textContent=g.name
   setSubtitle('')
   active=g.run({stage,store:gameStore('tanja-'+g.id),setSubtitle,resume,home})
 }
 function home(){
   stop()
   title.textContent='Hallo Tanja ❤️'
   setSubtitle(['Ganz in deinem Tempo.','Zeit für eine kleine Auszeit.','Schön, dass du da bist!'][Math.floor(Math.random()*3)])
   const last=games.find(g=>g.id===store.get('last'))
   stage.innerHTML=`<section class="tw home">
    ${last?`<button class="continue">Weiterspielen · ${last.name} ›</button>`:''}
    ${games.map((g,i)=>`<button class="tile" style="--wash:${['#ffd6df','#dfd8ff','#b3eee3'][i%3]}">
      <span class="art">${g.art()}</span><span><strong>${g.name}</strong>${g.desc}<small>${g.progress(gameStore('tanja-'+g.id))}　›</small></span></button>`).join('')}
    <div class="soon"><button aria-label="Für Tanja">❤️</button><span><b>Weitere Spiele folgen</b><br>Hier ist noch Platz für deine Lieblingsspiele.</span></div></section>`
   stage.querySelectorAll('.tile').forEach((b,i)=>b.onclick=()=>launch(games[i]))
   if(last) stage.querySelector('.continue').onclick=()=>launch(last,true)
   stage.querySelector('.soon button').onclick=()=>dialog(stage,'Für meine Tanja ❤️','Damit du dir zwischendurch immer eine kleine Auszeit gönnen kannst.<br><br>Mit Liebe für dich gemacht.<br><br>Dein Michael ❤️',{'Schließen':()=>{}},true)
 }
 function pause(){active?.pause?.()}
 function visibility(){if(document.hidden)pause()}
 document.addEventListener('visibilitychange',visibility)
 window.addEventListener('pagehide',pause)
 home()
 return {pause,back(){
   const modal=stage.querySelector('dialog[open]')
   if(modal){modal.close();return true}
   if(!active)return false
   if(!active.back?.())home()
   return true
 },destroy(){stop();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pause)}}
}
