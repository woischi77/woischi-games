// Eingabe: JSON-Array aus {name,image}. Ausgabe als ES-Modul.
import { readFileSync } from 'node:fs'
import { prepare } from '../games/tanja/prepare.js'

const data=JSON.parse(readFileSync(process.argv[2],'utf8'))
console.log('export const levels = [\n'+data.map((l,i)=>'  '+JSON.stringify(prepare(l,i))).join(',\n')+'\n]')
