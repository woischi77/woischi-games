export const LIMIT=1
export const count=s=>s.pixels.filter(Boolean).length
export function initial({image,bugs}){
 return {pixels:[...image].map(c=>parseInt(c,16)),wait:Array(5).fill(null),queue:bugs.map(([color,left],id)=>({color,left,id})),moves:0}
}
// Start oben links. Ein Schritt entspricht genau einer Rasterlinie.
export function ray(n,step,d){
 const k=step%n
 switch(Math.floor(step/n)){
   case 0:return d*n+k
   case 1:return k*n+n-1-d
   case 2:return (n-1-d)*n+n-1-k
   case 3:return (n-1-k)*n+d
 }
}
export function trip(pixels,bug,limit=LIMIT){
 const n=Math.sqrt(pixels.length),after=pixels.slice(),events=[]
 let left=bug.left
 for(let step=0;step<4*n&&left;step++){
   let bites=0
   for(let d=0;d<n&&left&&bites<limit;d++){
     const i=ray(n,step,d)
     if(!after[i])continue
     if(after[i]!==bug.color)break
     after[i]=0;bites++
     events.push({step,i,left:--left})
   }
 }
 return {after,events,left}
}
export const available=s=>[...s.wait,...s.queue.slice(0,4)].filter(Boolean)
export function move(s,id){
 const bug=available(s).find(b=>b.id===id)
 if(!bug||s.lost||!count(s))return
 const {after,events,left}=trip(s.pixels,bug)
 const wait=s.wait.map(b=>b?.id===id?null:b)
 const slot=wait.indexOf(null)
 if(left&&slot>=0)wait[slot]={...bug,left}
 const next={pixels:after,wait,queue:s.queue.filter(b=>b.id!==id),lost:!!left&&slot<0,moves:s.moves+1}
 return {next,events,slot,bug,left}
}
export function hint(s,level){
 const proof=level.solution[s.moves]
 const ranked=available(s).map(b=>{
   const {next,events,left}=move(s,b.id)
   return {id:b.id,value:next.lost||!events.length?0:events.length+(!left?20:0)+(s.wait.includes(b)?10:0)+(proof===b.id&&s.guided!==false?100:0)}
 })
 return ranked.sort((a,b)=>b.value-a.value).find(b=>b.value)?.id
}
