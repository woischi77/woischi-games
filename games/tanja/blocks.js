import {W,H,shapes,act,landing,fresh,interval,level} from './gravity.js'
import {dialog,feedback,spark} from './shared.js'

const themes={
 Pastell:'ff8d97 88dbc5 ffc368 b2a0ff 75c7fc f3a1df b9df78 ffaa81 89aaff ffea88',
 Edelsteine:'db315b 009c86 ff9b17 9f52ee 278aff eb538e 7ec524 ed5928 404cea ffc21b',
 Nachtzauber:'ff417e 1adabc ffa567 ac6efa 00c2ed ff74e6 b1ed38 ff644c 6b84ff fbde54'
}
const modes=['Klassisch','Entspannt','Zen']
const color=(theme,i)=>'#'+themes[theme].split(' ')[i]
export function preview(){
 return '<svg viewBox="0 0 100 100">'+[3,3,3,0,3,1,2,2,1].map((c,i)=>`<g transform="translate(${i%3*31+4} ${Math.floor(i/3)*31+4})"><rect rx="7" width="30" height="30" fill="${color('Edelsteine',c)}"/><rect x="3" y="2" width="24" height="20" rx="6" fill="${color('Pastell',c)}"/><path stroke="white" stroke-width="3" stroke-linecap="round" d="M7 6h9"/></g>`).join('')+'</svg>'
}
function mini(type,theme){
 if(type==null)return '＋'
 return `<svg width="40" height="36" viewBox="0 0 39 39">${shapes[type].map(([x,y])=>`<rect x="${x*13}" y="${y*13}" width="12" height="12" rx="3" fill="${color(theme,type)}"/>`).join('')}</svg>`
}
export function blocks({stage,store,setSubtitle,resume}){
 let s,paused=true,timer,startPoint,theme=store.get('theme','Pastell'),buttons=store.get('buttons',true)
 const $=q=>stage.querySelector(q)
 function menu(){
   pause();s=null
   setSubtitle('Dein Rekord · '+store.get('best',0))
   stage.innerHTML=`<section class="tw"><div style="width:95px;align-self:center">${preview()}</div>
    ${modes.map((m,i)=>{
      const save=store.get(m)
      return `<button data-mode="${i}">${m}<small>${['Mit jedem Level schneller','Gleichmäßig langsam','Nur du bewegst die Steine'][i]}</small>${save&&!save.over?'Weiter · '+save.score+' Punkte':''}</button>`
    }).join('')}
    <label>Farben　<select>${Object.keys(themes).map(t=>`<option ${t===theme?'selected':''}>${t}</option>`).join('')}</select></label>
    <label><input type="checkbox" ${buttons?'checked':''}> Bildschirmtasten</label>
    Tippen dreht. Wische seitwärts zum Verschieben oder ziehe nach unten. Ein schneller Wisch nach unten legt sofort ab.</section>`
   $('select').onchange=e=>store.set('theme',theme=e.target.value)
   $('input').onchange=e=>store.set('buttons',buttons=e.target.checked)
   stage.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>begin(+b.dataset.mode))
 }
 function pause(){
   paused=true;clearTimeout(timer);startPoint=null
   if(s&&!s.over&&$('.cover'))$('.cover').hidden=false
 }
 function play(){
   paused=false;$('.cover').hidden=true;schedule()
 }
 function schedule(){
   clearTimeout(timer)
   if(interval(s)&&!paused)timer=setTimeout(()=>{move('down',true);schedule()},interval(s))
 }
 function begin(mode,restart=false){
   clearTimeout(timer)
   const saved=store.get(modes[mode])
   s=!restart&&saved&&!saved.over?saved:fresh(mode)
   stage.innerHTML=`<section class="tw">
   <div class="row"><b class="stats"></b><button style="flex:none" class="pause">Ⅱ Pause</button></div>
   <div class="space arena"><div class="board"></div><aside><button data-key="hold"></button><br>Nächste<div class="next"></div><div class="combo"></div></aside>
   <div class="cover" hidden><strong>Pause</strong><button class="primary">Weiterspielen</button><button>Neustart</button><button>Spielmodi</button></div></div>
   ${buttons?'<div class="row">'+['left','turn','right','down','drop'].map((key,i)=>`<button data-key="${key}" aria-label="${['Links','Drehen','Rechts','Abwärts','Ablegen'][i]}">${['◀','↻','▶','▼','⤓'][i]}</button>`).join('')+'</div>':''}</section>`
   $('.pause').onclick=pause
   const [,go,again,exit]=$('.cover').children
   go.onclick=play;again.onclick=()=>begin(mode,true);exit.onclick=menu
   stage.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>move(b.dataset.key))
   const field=$('.board')
   field.onpointerdown=e=>{
     if(paused||startPoint)return
     field.setPointerCapture(e.pointerId)
     startPoint={x:e.clientX,y:e.clientY,t:e.timeStamp,id:e.pointerId}
   }
   field.onpointermove=e=>{
     const p=startPoint
     if(!p||e.pointerId!==p.id)return
     const step=field.clientWidth/W
     if(!p.axis&&Math.max(Math.abs(e.clientX-p.x),Math.abs(e.clientY-p.y))>9)
       p.axis=Math.abs(e.clientX-p.x)>Math.abs(e.clientY-p.y)?'x':'y'
     if(p.axis==='x')while(Math.abs(e.clientX-p.x)>step*.65){
       const dir=Math.sign(e.clientX-p.x);move(dir>0?'right':'left');p.x+=step*dir
     }
     if(p.axis==='y'&&e.timeStamp-p.t>170)while(e.clientY-p.y>step){
       p.dragging=true;move('down');p.y+=step
       if(!startPoint)break
     }
   }
   field.onpointercancel=()=>{startPoint=null}
   field.onpointerup=e=>{
     const p=startPoint
     if(!p||e.pointerId!==p.id)return
     startPoint=null
     const dy=e.clientY-p.y
     if(!p.dragging&&dy>36&&e.timeStamp-p.t<250&&p.axis!=='x')move('drop')
     else if(!p.axis)move('turn')
     else if(p.axis==='y'&&dy>12)move('down')
   }
   store.set('mode',mode)
   render();play()
 }
 function move(key,auto=false){
   if(paused)return
   const oldScore=s.score,rows=act(s,key)
   if(s.score!==oldScore||key==='hold'){
     startPoint=null
     feedback(rows.length?'complete':'drop')
     schedule()
   }else if(!auto)feedback()
   render()
   for(const y of rows){
     const bar=document.createElement('i')
     bar.style.top=y/H*100+'%'
     $('.board').append(bar)
   }
   if(s.combo>1&&rows.length)spark($('.arena'))
   if(s.over){
     pause()
     dialog(stage,'Gut gespielt, Tanja!',s.score+' Punkte · Rekord '+store.get('best'),{Neustart:()=>begin(s.mode,true),Spielmodi:menu}).oncancel=e=>e.preventDefault()
   }
 }
 function render(){
   store.set(modes[s.mode],s)
   if(s.score>store.get('best',0))store.set('best',s.score)
   setSubtitle(modes[s.mode]+' · Rekord '+store.get('best',0))
   $('.stats').textContent=s.score+' Punkte · L'+level(s)+' · '+s.lines+' Reihen'
   const hold=$('[data-key=hold]')
   hold.disabled=!!s.used;hold.innerHTML='Parken<br>'+mini(s.held,theme)
   $('.next').innerHTML=s.queue.map(t=>mini(t,theme)).join('<br>')
   $('.combo').textContent=s.combo>1?'Serie ×'+s.combo:''
   const cells=s.board.flat(),shadow=landing(s)
   for(const [x,y] of s.cells)cells[(shadow+y)*W+x+s.x]=-s.type-1
   for(const [x,y] of s.cells)cells[(s.y+y)*W+x+s.x]=s.type+1
   $('.board').innerHTML=cells.map(v=>v?`<div class="gem" style="--gem:${color(theme,Math.abs(v)-1)};opacity:${v<0?.35:1}"></div>`:'<div></div>').join('')
 }
 if(resume)begin(store.get('mode',0));else menu()
 return {pause,destroy:pause,back(){if(s){menu();return true}}}
}
