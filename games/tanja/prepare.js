import { initial, trip, count, move } from './bites.js'

export function prepare({name,image},index){
 const level={name,image,bugs:[],solution:[]}
 let pixels=initial(level).pixels
 if(!Number.isInteger(Math.sqrt(image.length))||pixels.some(Number.isNaN))throw Error(name)
 // Zuerst eine echte Partie simulieren. Pro Farbe höchstens ein angefangener Käfer.
 const waiting=new Map()
 const supplies=new Map()
 for(const c of pixels)if(c)supplies.set(c,(supplies.get(c)||0)+1)
 const capacity=index<5?9:index<15?14:index<30?21:28
 while(pixels.some(Boolean)){
   const choices=[]
   for(const [color,total] of supplies){
     const old=waiting.get(color)
     let left=old?.left??Math.min(total,capacity)
     const {events,after}=trip(pixels,{color,left})
     if(!events.length)continue
     if(!old&&waiting.size>=4)left=events.length
     choices.push({color,old,left,after,eaten:events.length,value:events.length+(old?8:0)})
   }
   const best=choices.sort((a,b)=>b.value-a.value)[0]
   if(!best)throw Error(name)
   const {color,old,left,after,eaten}=best
   const id=old?.id??level.bugs.length
   if(!old){
     level.bugs.push([color,left])
     supplies.set(color,supplies.get(color)-left)
   }
   level.solution.push(id)
   if(eaten===left)waiting.delete(color)
   else waiting.set(color,{id,left:left-eaten})
   pixels=after
 }
 // Innerhalb jeder sichtbaren Gruppe die Auswahl mischen.
 if(index>=5){
   const order=level.bugs.map((_,i)=>i)
   for(let i=0;i<order.length;i+=4)order.splice(i,4,...order.slice(i,i+4).reverse())
   level.bugs=order.map(i=>level.bugs[i])
   level.solution=level.solution.map(i=>order.indexOf(i))
 }
 let state=initial(level)
 for(const id of level.solution)state=move(state,id).next
 if(count(state)||state.lost||state.queue.length||state.wait.some(Boolean))throw Error(name)
 return level
}
