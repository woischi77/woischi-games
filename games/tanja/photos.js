import { comic, photoMotif } from './comic.js'
import { drawing } from './motifs.js'
import { prepare } from './prepare.js'
import { dialog } from './shared.js'
import { toast } from '../../js/core/ui.js'

const prefix='woischi-games.photo.v1.'
const key=(kind,id)=>prefix+kind+'.'+id

export function photos(kind) {
  const saved=[]
  try {
    for(const k of Object.keys(localStorage)) {
      if(!k.startsWith(key(kind,''))) continue
      const {image,colors,difficulty,number}=JSON.parse(localStorage.getItem(k))
      const id=k.slice(key(kind,'').length)
      if(!/^foto\d+$/.test(id) || !Number.isSafeInteger(number) ||
         !colors.every(c=>/^#[\da-f]{6}$/.test(c)) || !/^[1-9a-d]+$/.test(image) ||
         !Number.isInteger(Math.sqrt(image.length))) continue
      saved.push({id,image,colors,difficulty,number,name:'Foto '+number})
    }
  } catch { /* Lokaler Speicher ist eventuell gesperrt. */ }
  return saved.sort((a,b)=>b.number-a.number)
}

export function forget(root,kind,photo,removeProgress) {
  dialog(root,photo.name+' löschen?', 'Das Spielbild und sein Fortschritt werden entfernt. Dein Original bleibt in Fotos.',{
    'Löschen':()=>{
      localStorage.removeItem(key(kind,photo.id))
      removeProgress()
    },
    'Abbrechen':()=>{}
  })
}

export function photoButton(stage,kind,onCreate) {
  const input=document.createElement('input')
  input.type='file'
  input.accept='image/*'
  input.hidden=true
  const button=document.createElement('button')
  button.className='primary photo-add'
  button.textContent='＋ Eigenes Foto auswählen'
  button.onclick=()=>input.click()
  input.onchange=async()=>{
    const file=input.files?.[0]
    if(!file) return
    input.value=''
    const url=URL.createObjectURL(file)
    const source=new Image()
    button.disabled=true
    button.textContent='Foto wird geladen …'
    try {
      source.src=url
      await source.decode()
      if(button.isConnected) editor(stage,kind,source,onCreate)
    } catch {
      if(button.isConnected) toast(stage,'Foto nicht lesbar. Bitte JPEG oder PNG versuchen.',3200)
    } finally {
      URL.revokeObjectURL(url)
      button.disabled=false
      button.textContent='＋ Eigenes Foto auswählen'
    }
  }
  stage.querySelector('.tw').prepend(button,input)
}

function editor(stage,kind,source,onCreate) {
  const paint=kind==='malen'
  const d=document.createElement('dialog')
  d.className='tw message photo-editor'
  d.innerHTML=`
    <div class="row"><button class="cancel">Abbrechen</button><b>Dein Foto</b></div>
    <div class="crop"><canvas width="720" height="720"></canvas></div>
    <div class="adjust">
      <small>Verschieben und mit zwei Fingern zoomen</small>
      <div class="row"><input aria-label="Vergrößerung" type="range" min="1" max="6" step=".01" value="1"><button>Zurücksetzen</button></div>
    </div>
    <div class="result" hidden></div>
    <small class="info" role="status">Die Umwandlung erfolgt nur auf deinem Gerät.</small>
    <div class="row detail">${['Einfach','Mittel','Schwer'].map((name,i)=>`<button aria-pressed="${i===1}">${name}</button>`).join('')}</div>
    <div class="row"><button class="edit" hidden>Ändern</button><button class="primary apply">Comic-Vorschau</button></div>`
  stage.append(d)
  const $=s=>d.querySelector(s)
  const canvas=$('canvas'), slider=$('input'), ctx=canvas.getContext('2d')
  const fingers=new Map()
  const w=source.naturalWidth,h=source.naturalHeight, base=Math.min(w,h)
  let x=w/2,y=h/2,zoom=1,difficulty=1,origin,photo
  const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
  function draw(target) {
    const size=base/zoom, edge=target.canvas.width
    x=clamp(x,size/2,w-size/2)
    y=clamp(y,size/2,h-size/2)
    target.fillStyle='#fff'
    target.fillRect(0,0,edge,edge)
    target.imageSmoothingQuality='high'
    target.drawImage(source,x-size/2,y-size/2,size,size,0,0,edge,edge)
    slider.value=zoom
  }
  function position() {
    const [a,b=a]=fingers.values(), box=canvas.getBoundingClientRect()
    return {u:((a.clientX+b.clientX)/2-box.left)/box.width-.5,
      v:((a.clientY+b.clientY)/2-box.top)/box.height-.5,
      distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1,x,y,zoom}
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId,e)
    origin=position()
  }
  canvas.onpointermove=e=>{
    if(!fingers.has(e.pointerId)) return
    fingers.set(e.pointerId,e)
    const p=position()
    zoom=clamp(origin.zoom*p.distance/origin.distance,1,6)
    x=origin.x+base*(origin.u/origin.zoom-p.u/zoom)
    y=origin.y+base*(origin.v/origin.zoom-p.v/zoom)
    draw(ctx)
  }
  canvas.onpointerup=canvas.onpointercancel=e=>{
    fingers.delete(e.pointerId)
    if(fingers.size) origin=position()
  }
  slider.oninput=()=>{zoom=Number(slider.value);draw(ctx)}
  $('.adjust button').onclick=()=>{x=w/2;y=h/2;zoom=1;draw(ctx)}
  function showPreview(active) {
    $('.crop').hidden=$('.adjust').hidden=active
    $('.edit').hidden=$('.result').hidden=!active
    $('.apply').textContent=active?(paint?'Ausmalen':'Losspielen'):'Comic-Vorschau'
    $('.apply').disabled=false
    $('.info').textContent='Die Umwandlung erfolgt nur auf deinem Gerät.'
    photo=null
    if(!active) return
    const n=(paint?[72,96,120]:[15,20,25])[difficulty]
    const small=document.createElement('canvas')
    small.width=small.height=n
    const g=small.getContext('2d')
    g.imageSmoothingQuality='high'
    g.drawImage(canvas,0,0,n,n)
    const data=comic(g.getImageData(0,0,n,n).data,n,difficulty,paint)
    const number=(photos(kind)[0]?.number??0)+1
    photo={...data,id:'foto'+Date.now(),number,name:'Foto '+number}
    if(paint) {
      const m=photoMotif(photo)
      $('.result').innerHTML=drawing(m)
      $('.info').textContent=m.parts.length+' Flächen · '+m.colors.length+' Farben'
    } else {
      const level=photoLevel(photo)
      $('.result').innerHTML=pixelPreview(level)
      $('.info').textContent=n+' × '+n+' Felder · '+data.colors.length+' Farben · Lösung geprüft'
    }
    if(data.colors.length<2) {
      $('.info').textContent='Nur eine Farbe erkannt. Wähle einen anderen Ausschnitt oder mehr Details.'
      $('.apply').disabled=true
    }
  }
  d.querySelectorAll('.detail button').forEach((b,i)=>b.onclick=()=>{
    difficulty=i
    for(const sibling of b.parentNode.children) sibling.setAttribute('aria-pressed',sibling===b)
    if(!$('.result').hidden) showPreview(true)
  })
  $('.cancel').onclick=()=>d.close()
  $('.edit').onclick=()=>showPreview(false)
  $('.apply').onclick=()=>{
    if(!photo) return showPreview(true)
    try {
      localStorage.setItem(key(kind,photo.id),JSON.stringify(photo))
    } catch {
      $('.info').textContent='Speichern nicht möglich. Prüfe den freien Speicher oder lösche ein eigenes Spielbild.'
      return
    }
    d.close()
    onCreate(photo)
  }
  d.onclose=()=>{source.removeAttribute('src');canvas.width=0;d.remove()}
  d.showModal()
  draw(ctx)
}

export function photoLevel(photo) {
  return {...prepare(photo,[8,18,31][photo.difficulty]),id:photo.id,colors:['transparent',...photo.colors]}
}

export function pixelPreview({image,colors}) {
  const n=Math.sqrt(image.length)
  return `<svg viewBox="0 0 ${n} ${n}">${[...image].map((c,i)=>c==='0'?'':`<rect x="${i%n}" y="${Math.floor(i/n)}" width="1" height="1" rx=".15" fill="${colors[parseInt(c,16)]}"/>`).join('')}</svg>`
}

export function photoTile(parent,html,play,remove) {
  const tile=document.createElement('div')
  tile.innerHTML='<button>'+html+'</button><button class="forget">Löschen</button>'
  tile.firstElementChild.onclick=play
  tile.lastElementChild.onclick=remove
  parent.append(tile)
}
