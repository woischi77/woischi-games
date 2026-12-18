export const W=9,H=16
const row=()=>Array(W).fill(0)
const designs=['11/11','111','10/11','111/010','010/111/010','100/111','110/011','101/111','11','100/110/011']
export const shapes=designs.map(d=>d.split('/').flatMap((r,y)=>[...r].flatMap((v,x)=>v==='1'?[[x,y]]:[])))
const random=()=>Math.floor(Math.random()*shapes.length)
export const level=s=>1+Math.floor(s.lines/8)
export const interval=s=>[Math.max(145,940*.87**(level(s)-1)),1650,0][s.mode]
export function fits(s,x,y,cells=s.cells){
 return cells.every(([u,v])=>x+u>=0&&x+u<W&&y+v>=0&&y+v<H&&!s.board[y+v][x+u])
}
function spawn(s,type){
 if(type==null){s.queue.push(random());type=s.queue.shift()}
 s.type=type;s.cells=shapes[type]
 s.x=Math.floor((W-1-Math.max(...s.cells.map(p=>p[0])))/2);s.y=0
 s.over=!fits(s,s.x,0)
}
export function fresh(mode){
 const s={mode,score:0,lines:0,combo:0,board:Array.from({length:H},row),queue:[random(),random()],held:null}
 spawn(s)
 return s
}
export function landing(s){
 let y=s.y
 while(fits(s,s.x,y+1))y++
 return y
}
export function act(s,key){
 if(s.over)return []
 if(key==='hold'&&!s.used){
   const old=s.held;s.held=s.type;s.used=true;spawn(s,old)
 }else if(key==='turn'){
   const max=Math.max(...s.cells.map(p=>p[1]))
   const cells=s.cells.map(([x,y])=>[max-y,x])
   for(const [dx,dy] of [[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,-1],[0,-2]]){
     if(fits(s,s.x+dx,s.y+dy,cells)){s.x+=dx;s.y+=dy;s.cells=cells;break}
   }
 }else if(key==='left'||key==='right'){
   const x=s.x+(key==='left'?-1:1)
   if(fits(s,x,s.y))s.x=x
 }else if(key==='down'||key==='drop'){
   if(key==='down'&&fits(s,s.x,s.y+1)){s.y++;return []}
   s.y=landing(s)
   for(const [u,v] of s.cells)s.board[s.y+v][s.x+u]=s.type+1
   const cleared=[]
   s.board=s.board.filter((r,i)=>{
     if(!r.every(Boolean))return true
     cleared.push(i);return false
   })
   while(s.board.length<H)s.board.unshift(row())
   const count=cleared.length
   s.combo=count?s.combo+1:0
   s.score+=s.cells.length*3+(count*count*85+Math.max(0,s.combo-1)*40)*level(s)
   s.lines+=count;s.used=false;spawn(s)
   return cleared
 }
 return []
}
