// Eingabe ist ein bereits verkleinerter quadratischer RGBA-Ausschnitt.
// Die gespeicherte Rasterkarte enthält nur Farbindizes, keine Originaldaten.
const clamp = x => Math.max(0, Math.min(255, Math.round(x)))
const hex = rgb => '#' + rgb.map(c => clamp(c).toString(16).padStart(2, '0')).join('')
const distance = (a,b) => (a[0]-b[0])**2 + 1.4*(a[1]-b[1])**2 + (a[2]-b[2])**2

function nearest(rgb, centers) {
  let best = 0
  for (let i=1; i<centers.length; i++) {
    if (distance(rgb,centers[i]) < distance(rgb,centers[best])) best=i
  }
  return best
}

// Reproduzierbare Startfarben, danach Lloyd-Iterationen. Die Zentren
// stammen aus dem Foto, damit auch Hauttöne und Schatten erhalten bleiben.
function quantize(samples, limit) {
  const centers = [samples[0]]
  while (centers.length < limit) {
    let farthest, max = 24**2
    for (const rgb of samples) {
      const d = distance(rgb, centers[nearest(rgb,centers)])
      if (d > max) { farthest=rgb; max=d }
    }
    if (!farthest) break
    centers.push(farthest)
  }
  for (let pass=0; pass<8; pass++) {
    const sums=centers.map(()=>[0,0,0,0])
    for (const rgb of samples) {
      const s=sums[nearest(rgb,centers)]
      for(let j=0;j<3;j++) s[j]+=rgb[j]
      s[3]++
    }
    sums.forEach(([r,g,b,n],i)=>{if(n) centers[i]=[r/n,g/n,b/n]})
  }
  return centers
}

function neighbors(i,n,length) {
  const out=[]
  if(i%n) out.push(i-1)
  if(i%n<n-1) out.push(i+1)
  if(i>=n) out.push(i-n)
  if(i<length-n) out.push(i+n)
  return out
}

export function regions(grid,n) {
  const seen=new Uint8Array(grid.length), groups=[]
  for(let i=0;i<grid.length;i++) {
    if(seen[i]) continue
    const cells=[i]
    seen[i]=1
    for(const k of cells) {
      for(const j of neighbors(k,n,grid.length)) {
        if(!seen[j] && grid[j]===grid[i]) {seen[j]=1; cells.push(j)}
      }
    }
    groups.push(cells)
  }
  return groups
}

// Kleine Inseln mit einer angrenzenden, farblich passenden Fläche verbinden.
function simplify(grid,n,centers,minArea) {
  // Mehrheitsfilter gegen Bildrauschen und schmale Mischfarben an Kanten.
  for(let pass=0;pass<2;pass++) {
    const before=grid.slice()
    before.forEach((v,i)=>{
      const votes=new Uint8Array(centers.length)
      for(let y=-1;y<=1;y++) for(let x=-1;x<=1;x++){
        const j=i+y*n+x
        if(i%n+x>=0 && i%n+x<n && j>=0 && j<grid.length) votes[before[j]]++
      }
      const top=Math.max(...votes)
      if(top>votes[v] && (top>=5 || votes[v]<=3)) grid[i]=votes.indexOf(top)
    })
  }
  // Ein neuer Durchlauf erfasst auch zusammengewachsene Miniflächen.
  let changed
  do {
    changed=false
    for(const cells of regions(grid,n).sort((a,b)=>a.length-b.length)) {
      const c=grid[cells[0]]
      if(cells.length>=minArea && cells.some(i=>{
        const around=neighbors(i,n,grid.length)
        return around.length===4 && around.every(j=>grid[j]===c)
      })) continue
      const group=new Set(cells), border=new Map()
      let joined=false
      for(const i of cells) for(const j of neighbors(i,n,grid.length)) {
        const other=grid[j]
        if(other!==c) border.set(other,(border.get(other)||0)+1)
        else if(!group.has(j)) joined=true
      }
      if(joined || !border.size) continue
      const cost=k=>(1000+distance(centers[c],centers[k]))/border.get(k)
      const replacement=[...border.keys()].sort((a,b)=>cost(a)-cost(b))[0]
      for(const i of cells) grid[i]=replacement
      changed=true
    }
  } while(changed)
}

export const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
export function comic(rgba,n,difficulty,paint,options={}) {
  const large=paint && (difficulty>=3 || rgba.length!==n*n*4)
  const samples=Array.from({length:rgba.length/4},(_,i)=>{
    const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2]
    const light=.3*r+.59*g+.11*b
    if(options.original) return [r,g,b]
    return [r,g,b].map(v=>clamp(128+(light-128)*1.13+(v-light)*1.32))
  })
  // Begrenzte Stichprobe für die Palettensuche bei großen Motiven.
  const step=Math.ceil(samples.length/8192)
  const training=large?samples.filter((_,i)=>i%step===0):samples
  const centers=quantize(training,options.limit??(paint?[6,9,13,32,60]:[5,7,9])[difficulty])
  const grid=samples.map(rgb=>nearest(rgb,centers))
  if(paint) simplify(grid,n,centers,options.area??[52,28,14,26,18][difficulty])
  const used=[...new Set(grid)]
  const colors=used.map(k=>hex(centers[k]))
  if(large) return {width:n,height:grid.length/n,colors,difficulty,image:grid.map(k=>alphabet[used.indexOf(k)]).join('')}
  const image=grid.map(k=>(used.indexOf(k)+1).toString(16)).join('')
  return {colors,image,difficulty}
}

// Der innerste Rasterpunkt bleibt auch bei konkaven Flächen und Löchern
// innerhalb der Kontur. Abstände mit einer Breitensuche vom Rand berechnen.
export function label(cells,grid,n) {
  const depth=new Map(), queue=[]
  for(const i of cells) {
    const around=neighbors(i,n,grid.length)
    if(around.length<4 || around.some(j=>grid[j]!==grid[i])) {
      depth.set(i,1)
      queue.push(i)
    }
  }
  for(const i of queue) for(const j of neighbors(i,n,grid.length)) {
    if(grid[j]===grid[i] && !depth.has(j)) {
      depth.set(j,depth.get(i)+1)
      queue.push(j)
    }
  }
  const candidates=queue.filter(i=>depth.get(i)===depth.get(queue.at(-1)))
  const i=candidates[Math.floor(candidates.length/2)], unit=300/n
  return {x:(i%n+.5)*unit,y:(Math.floor(i/n)+.5)*unit,size:Math.min(14,(depth.get(i)-.35)*unit)}
}

// Freie Kanten im Uhrzeigersinn ablaufen. Eine gemeinsame Kurve an jeder
// Ecke vermeidet Lücken zwischen benachbarten Farbflächen.
function contour(cells,grid,n,large=false) {
  const edges=new Map(), stride=n+1
  function add(a,b) {
    if(!edges.has(a)) edges.set(a,[])
    edges.get(a).push(b)
  }
  for(const i of cells) {
    const x=i%n, a=i+Math.floor(i/n), c=grid[i]
    if(grid[i-n]!==c) add(a,a+1)
    if(x===n-1 || grid[i+1]!==c) add(a+1,a+1+stride)
    if(grid[i+n]!==c) add(a+1+stride,a+stride)
    if(!x || grid[i-1]!==c) add(a+stride,a)
  }
  const point=v=>[v%stride,Math.floor(v/stride)]
  const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
  let d=''
  while(edges.size) {
    const first=edges.keys().next().value, loop=[]
    let v=first
    do {
      loop.push(point(v))
      const next=edges.get(v), end=next.pop()
      if(!next.length) edges.delete(v)
      v=end
    } while(v!==first)
    // Verzweigungen bleiben exakt am Rasterpunkt. Dazwischen werden
    // beide Seiten derselben Kontur symmetrisch geglättet.
    const fixed=loop.map(([x,y])=>{
      if(!x || !y || x===n || y===grid.length/n) return true
      const k=y*n+x
      const a=grid[k-n-1], b=grid[k-n], c=grid[k], e=grid[k-1]
      return (a!==b)+(b!==c)+(c!==e)+(e!==a)>2
    })
    let line=loop
    for(let pass=0;pass<3;pass++) {
      line=line.map((p,i)=>fixed[i]?p:mid(p,mid(line.at(i-1),line[(i+1)%line.length])))
    }
    if(large){
      // Kurze Liniensegmente statt Tausender einzelner Kurven pro Fläche.
      const compact=line.map(p=>p.map(x=>Math.round(x*8)))
      const corners=compact.filter(([x,y],i)=>{
        const [a,b]=compact.at(i-1),[c,e]=compact[(i+1)%compact.length]
        return (x-a)*(e-y)!==(y-b)*(c-x)
      })
      d+='M'+corners.join(' ')+'Z'
      continue
    }
    const coords=p=>p.map(x=>Math.round(x*100)/100).join(',')
    d+='M'+coords(mid(line.at(-1),line[0]))
    line.forEach((p,i)=>{
      const next=line[(i+1)%line.length]
      const end=coords(mid(p,next))
      d+=fixed[i]?'L'+coords(p)+' '+end:'Q'+coords(p)+' '+end
    })
    d+='Z'
  }
  if(large) return `<path fill-rule="evenodd" d="${d}"/>`
  return `<path fill-rule="evenodd" transform="scale(${300/n})" stroke-width="${n/300}" d="${d}"/>`
}

export function photoMotif({image,colors,difficulty,name}) {
  const grid=[...image].map(c=>parseInt(c,16)-1), n=Math.sqrt(grid.length)
  const parts=regions(grid,n).map(cells=>({
    c:grid[cells[0]], ...label(cells,grid,n), shape:contour(cells,grid,n)
  }))
  return {name,category:'Eigenes Foto',photo:true,colors,difficulty,parts}
}

export function detailedMotif(data) {
  const {image,width,height,colors}=data
  const parts=regions(image,width).map(cells=>{
    const {x,y,size}=label(cells,image,width)
    return {c:alphabet.indexOf(image[cells[0]]),x:x*width*8/300,y:y*width*8/300,
      size:size*width*8/300,shape:contour(cells,image,width,true)}
  })
  return {...data,photo:true,large:true,parts,colors,w:width*8,h:height*8}
}
