import { sfx, haptic } from '../../js/core/sound.js'

export function feedback(sound='tap'){sfx[sound]();haptic()}
export function dialog(root,title,body,actions,party=false){
 const d=document.createElement('dialog')
 d.className='tw message'
 d.innerHTML=`<h2>${title}</h2><div>${body}</div>`
 for(const [text,fn] of Object.entries(actions)){
   const b=document.createElement('button')
   b.textContent=text
   b.onclick=()=>{d.close();fn()}
   d.append(b)
 }
 d.onclose=()=>d.remove()
 root.append(d)
 d.showModal()
 if(party){feedback('win');spark(d,'♥')}
 return d
}
export function spark(root,char='✦'){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 for(let i=0;i<16;i++){
   const p=document.createElement('i')
   p.className='spark'
   p.textContent=i%3?char:'✦'
   p.style.cssText=`left:${Math.random()*95}%;animation-delay:${i*45}ms;color:${['#ef5286','#aa87ff','#ffbf48','#40d4bd'][i%4]}`
   p.onanimationend=()=>p.remove()
   root.append(p)
 }
}
