import { detailedMotif } from './comic.js'

// Stabile Schlüssel lassen die Indizes der bisherigen Motive unverändert.
export const collection = [
  ['falter','Saphirflügel',705,31],
  ['katze','Mondschein am Fenster',938,40],
  ['bergsee','Alpenglühen',1329,46],
  ['rosen','Das Rosenhaus',1956,52],
  ['cafe','Espresso am Meer',2115,59],
].map(([id,name,count,colors])=>({
  id,name,count,colors,src:new URL('./art/'+id+'.webp',import.meta.url).href
}))

export async function loadArt(entry) {
  const [{default:data}]=await Promise.all([
    import('./art/'+entry.id+'.js'),
    typeof Image==='undefined' ? null : preload(entry.src)
  ])
  return detailedMotif({...data,name:entry.name,src:entry.src})
}

async function preload(src) {
  const img=new Image()
  img.src=src
  await img.decode()
}

// Die Originalillustration liegt hinter den noch geschlossenen Flächen.
// Die Vektoren werden einmal angelegt und bleiben bei jedem Pinselstrich stehen.
export function layers(m, pic) {
  const groups=m.colors.map(()=>[])
  const labels=[]
  m.parts.forEach(({c,x,y,size,shape},i)=>{
    groups[c].push(`<g data-id="${i}">${shape}</g>`)
    labels.push(`<text x="${x}" y="${y}" dy=".35em" style="--number:${size}">${c+1}</text>`)
  })
  pic.innerHTML=`<svg viewBox="0 0 ${m.w} ${m.h}" class="details">
      <rect width="${m.w}" height="${m.h}" fill="#fffdf8"/>
      ${m.src?`<image href="${m.src}" width="${m.w}" height="${m.h}"/>`:''}
      <g class="lines" stroke="#51425e" stroke-linejoin="round" fill="#fffdf8">
        ${groups.map(g=>'<g>'+g.join('')+'</g>').join('')}
      </g>
      <g class="digits" pointer-events="none" text-anchor="middle" fill="#352b47" font-weight="bold">${labels.join('')}</g>
    </svg>`
  const sets=pic.querySelector('.lines').children
  const digits=pic.querySelector('.digits').children
  const shapes=[]
  for(const g of pic.querySelectorAll('[data-id]')) shapes[g.dataset.id]=g
  let selected=-1,shown=0,highlight
  return (ids,n)=>{
    highlight?.classList.remove('found')
    if(selected>=0) sets[selected].removeAttribute('fill')
    if(n>=0) sets[n].setAttribute('fill','#ffdc7f')
    selected=n
    while(shown<ids.length) {
      const i=ids[shown++]
      digits[i].style.display='none'
      if(m.src) shapes[i].style.display='none'
      else {
        shapes[i].setAttribute('fill',m.colors[m.parts[i].c])
        shapes[i].setAttribute('stroke',m.colors[m.parts[i].c])
      }
    }
    return i=>{highlight=shapes[i];highlight.classList.add('found')}
  }
}
