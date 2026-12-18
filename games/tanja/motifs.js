// Alle Positionen einschließlich der Zahlen im selben 300er Koordinatensystem.
export const motifs=[]
let parts
const palette=['#fff0d6','#f57486','#ffc654','#499e86','#603f69','#faacaa','#8ad7cb','#a68adc','#f6f7ed','#387390','#e34967','#cde58b','#ffa055','#819fee','#be598e']
function motif(name,category,difficulty,bg=0){
 parts=[]
 motifs.push({name,category,difficulty,parts})
 path(bg,22,22,'M0 0H300V300H0Z')
}
function path(c,x,y,d,transform='',size=13){
 parts.push({c,x,y,shape:`<path d="${d}" transform="${transform}"/>`,size})
}
function dot(c,x,y,r,dx=0,dy=0,size=Math.min(14,r*1.35)){
 parts.push({c,x:x+dx,y:y+dy,shape:`<circle cx="${x}" cy="${y}" r="${r}"/>`,size})
}
function ring(n,x,y,r,fn,offset=0){
 for(let i=0;i<n;i++){
   const a=offset+i*360/n,t=a*Math.PI/180
   fn(x+r*Math.sin(t),y-r*Math.cos(t),i,a)
 }
}
function petals(n,x,y,r,w,colors,offset=0){
 ring(n,x,y,r*.72,(u,v,i,a)=>path(colors[i%colors.length],u,v,
 `M0 0 Q${-w} ${-r*.65} 0 ${-r} Q${w} ${-r*.65} 0 0Z`,`translate(${x} ${y}) rotate(${a})`,Math.min(13,w*.55)),offset)
}
function flower(x,y,r,colors=[1,5],n=8){
 petals(n,x,y,r,r*4/n,colors)
 dot(2,x,y,r*.29)
}
function heart(c,x,y,s){
 path(c,x,y,'M0 45C-14 30 -61 6 -44 -23Q-25 -50 0 -21Q25 -50 44 -23C61 6 14 30 0 45Z',`translate(${x} ${y}) scale(${s})`,'12')
}
function stars(points){
 for(const [x,y] of points)path(2,x,y,'M0 -16Q2 -2 14 0Q2 2 0 16Q-2 2 -14 0Q-2 -2 0 -16Z',`translate(${x} ${y})`,8)
}
motif('Dahlie','Blumen',0,6)
petals(8,150,150,144,63,[3,0],22.5)
flower(150,150,121)
parts.at(-1).y=123;parts.at(-1).size=10
dot(0,150,150,19)
stars([[46,48],[254,48],[46,252],[254,252]])

motif('Herzpost','Herzen',0,5)
path(0,55,121,'M25 111L150 34L275 111V257H25Z')
heart(1,150,128,1.5)
path(6,54,170,'M25 111L150 198L275 111V257H25Z')
path(3,150,229,'M25 257L150 166L275 257Z')
heart(2,150,189,.47)
stars([[48,60],[252,60],[150,77]])

motif('Abendsee','Landschaften',0,7)
dot(2,198,93,59)
path(9,89,126,'M0 143L92 48L179 151L250 86L300 130V300H0Z')
path(0,92,76,'M57 84L92 48L128 91L98 80L85 94L80 78Z')
path(3,48,171,'M0 131Q145 232 300 135V300H0Z')
path(6,94,216,'M0 190H300V300H0Z')
for(let i=0;i<4;i++)path(i%2?0:2,193,201+i*20,`M${139+i*10} ${201+i*20}q54 -13 ${108-i*20} 0q-54 13 ${-108+i*20} 0Z`,'',9)
stars([[43,54],[141,35],[265,47]])

motif('Minka','Tiere',0,0)
path(12,150,102,'M42 135L32 30L113 78Q150 68 187 78L268 30L258 135C325 318 -25 318 42 135Z')
for(const x of [85,215]){
 path(5,x===85?62:238,79,x===85?'M52 56L94 84L56 110Z':'M248 56L206 84L244 110Z')
 dot(3,x,146,26,0,-20,9);dot(4,x,146,14)
 dot(5,x,194,13)
}
dot(0,150,220,38)
heart(4,150,196,.37)
stars([[30,252],[270,252]])

motif('Seidenflügel','Schmetterlinge',1,0)
for(const side of [-1,1]){
 const wing=(c,x,y,d)=>path(c,150+x*side,y,d,`translate(150 0) scale(${side} 1)`)
 wing(4,92,150,'M0 154C70 73 148 161 105 244Q52 313 0 170Z')
 wing(7,46,233,'M10 166Q120 122 90 233Q52 284 10 166Z')
 wing(9,117,65,'M0 150Q32 37 121 28Q163 142 0 165Z')
 wing(6,80,89,'M11 145Q42 63 108 49Q128 122 11 145Z')
 dot(2,150+side*64,200,21,0,-15,8);dot(1,150+side*64,200,10)
 dot(8,150+side*94,77,12);dot(3,150+side*52,115,13)
 dot(5,150+side*75,139,8)
}
path(4,150,173,'M150 90Q175 140 150 231Q125 140 150 90Z')
dot(4,150,92,15)
stars([[150,40],[43,262],[257,262]])

motif('Blütenkranz','Natur',1,8)
ring(10,150,150,104,(x,y,i)=>flower(x,y,34,i%2?[3,6]:[1,5],6))
heart(10,150,150,1.35)
parts.at(-1).x=102;parts.at(-1).y=126
heart(5,150,153,.82)
parts.at(-1).x=130;parts.at(-1).y=140
stars([[150,155],[44,44],[256,44],[44,256],[256,256]])

motif('Nachtwache','Tiere',1,9)
path(4,150,85,'M49 42L103 69Q150 50 197 69L251 42C217 144 319 266 150 272C-19 266 83 144 49 42Z')
dot(5,150,206,56,0,34)
for(const x of [95,205]){
 dot(0,x,131,50,0,40);dot(2,x,126,33,0,-27,9);dot(4,x,126,21);dot(8,x-7,118,8)
 const s=x===95?-1:1
 path(7,150+s*76,204,'M49 167Q113 181 94 242Q35 230 49 167Z',s===1?'translate(300 0) scale(-1 1)':'')
 dot(12,x+(-s*19),262,13)
}
path(12,150,161,'M129 151L150 185L171 151Z')
for(let i=0;i<3;i++)heart(1,119+i*31,211,.29)
stars([[34,106],[149,27],[266,106],[33,256],[267,256]])

motif('Heißluftballon','Dekor',1,6)
path(4,150,218,'M119 191H181V265H119Z')
path(12,150,249,'M110 231H190L181 270H119Z')
for(const [w,c] of [[147,10],[104,0],[61,7],[24,2]]){
 path(c,150+w*.61,94,`M150 22C${150-w} 22 ${150-w} 143 ${150-w*.22} 205H${150+w*.22}C${150+w} 143 ${150+w} 22 150 22Z`)
}
for(const x of [63,237]){
 path(8,x,196,'M-41 0Q-44 -17 -24 -15Q-10 -52 13 -25Q39 -28 42 0Z',`translate(${x} 205)`)
}
ring(8,150,111,75,(x,y)=>dot(5,x,y,9))
stars([[42,52],[258,52],[64,251],[236,251]])

function jewel(name,n,colors,bg){
 motif(name,'Mandalas',2,bg)
 petals(n,150,150,147,550/n,colors,180/n)
 petals(n,150,150,134,470/n,colors.slice(1))
 ring(n,150,150,112,(x,y,i)=>dot(i%2?8:2,x,y,8))
 petals(n,150,150,91,340/n,colors.slice(2),180/n)
 ring(n,150,150,77,(x,y)=>dot(0,x,y,6),180/n)
 petals(8,150,150,57,26,[10,5])
 dot(2,150,150,16)
 stars([[36,36],[264,36],[36,264],[264,264]])
}
jewel('Lotuslicht',12,[3,6,7,14,1,12],9)
jewel('Eiskristall',16,[13,9,6,8,7,3,14],4)

motif('Sternengarten','Blumen',2,4)
for(const [x,y,r,a,b] of [[66,65,56,1,5],[232,70,56,7,13],[71,233,54,12,10],[233,233,52,3,11],[150,150,71,6,9]]){
 flower(x,y,r,[a,b],10)
 parts.pop()
 petals(6,x,y,r*.5,r*.31,[0,2])
 dot(14,x,y,10)
}
stars([[150,42],[42,150],[258,150],[150,258]])

motif('Pfauenrad','Tiere',2,0)
for(let i=-5;i<=5;i++){
 const a=i*16,t=a*Math.PI/180
 const at=r=>[150+r*Math.sin(t),166-r*Math.cos(t)]
 path(i%2?3:6,...at(90),'M0 0Q-31 -124 0 -147Q31 -124 0 0Z',`translate(150 166) rotate(${a})`)
 dot(2,...at(124),15,7*Math.sin(t),-7*Math.cos(t),9)
 dot(9,...at(118),8)
}
path(9,150,206,'M135 107C165 97 158 152 183 182C254 292 46 292 117 182Q147 145 135 107Z')
dot(13,141,111,22,11,3);dot(4,136,107,8)
path(12,116,119,'M99 123L122 109L125 126Z','',9)
for(let i=-2;i<=2;i++)dot([1,5,11,14,8][i+2],150+i*15,229-i*i*5,7)
stars([[50,209],[250,209],[82,264],[218,264]])

for(const m of motifs)m.colors=[...new Set(m.parts.map(p=>p.c))].map(i=>palette[i])
export function drawing(m,filled=null,choice=-1){
 const shapes=[],numbers=[]
 m.parts.forEach(({c,x,y,shape,size},i)=>{
   const n=numberOf(m,i),color=m.colors[n],done=!filled||filled.includes(i)
   const fill=done?color:n===choice?'#ffedab':'#fffdfa'
   shapes.push(`<g data-id="${i}" fill="${fill}">${shape}</g>`)
   if(!done)numbers.push(`<text x="${x}" y="${y}" dy=".35em" font-size="${size}">${n+1}</text>`)
 })
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${m.w??300} ${m.h??300}"><g stroke="#463454" stroke-width="${m.large?2:1.25}" stroke-linejoin="round">${shapes.join('')}</g><g pointer-events="none" text-anchor="middle" fill="#38284c" font-family="sans-serif" font-weight="bold">${numbers.join('')}</g></svg>`
}
export const numberOf=(m,i)=>m.photo?m.parts[i].c:m.colors.indexOf(palette[m.parts[i].c])
