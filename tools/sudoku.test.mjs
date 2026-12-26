import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, PEERS, countSolutions, generate, newGame, enter, undo } from '../games/sudoku/logic.js';

test('40 gültige, eindeutige Rätsel in vier Stufen', () => {
  let seed=1234567;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for (let l=0;l<LEVELS.length;l++) for(let k=0;k<10;k++){
    const {given,solution}=generate(l,random);
    assert.equal(countSolutions(given),1);
    assert.equal(countSolutions(solution),1);
    assert.ok(given.every((n,i)=>n===0||n===solution[i]));
    assert.ok(given.filter(n=>!n).length>=30);
  }
  assert.equal(countSolutions(Array(81).fill(1)),0);
});

test('Vorgaben geschützt, Notizen umschalten, Fehler, Rückgängig und Tipp',()=>{
  const s=newGame(0);
  const i=s.selected; const fixed=s.given.findIndex(Boolean);
  s.selected=fixed;assert.equal(enter(s,1),null);
  s.selected=i;s.note=true;
  assert.equal(enter(s,3),'note');assert.deepEqual(s.notes[i],[3]);
  enter(s,3);assert.deepEqual(s.notes[i],[]);
  assert.equal(undo(s),true);assert.deepEqual(s.notes[i],[3]);
  s.note=false;
  const wrong=s.solution[i]%9+1;
  assert.equal(enter(s,wrong),'wrong');assert.equal(s.errors,1);
  assert.equal(undo(s),true);assert.equal(s.values[i],0);assert.equal(s.errors,1);
  assert.equal(enter(s,s.solution[i],{tip:true}),'tip');
  assert.equal(s.hints,2);assert.equal(s.values[i],s.solution[i]);
  assert.equal(undo(s),true);assert.equal(s.hints,2);
  assert.equal(enter(s,wrong,{check:false}),'set');assert.equal(s.errors,1);
});

test('Richtige Eingabe entfernt passende Notizen, Pause schützt Spielfeld und Sieg wird erkannt',()=>{
  const s=newGame(0);const i=s.selected;
  const j=PEERS[i].find(j=>!s.given[j]);
  if(j!==undefined)s.notes[j]=[s.solution[i]];
  enter(s,s.solution[i]);
  if(j!==undefined)assert.deepEqual(s.notes[j],[]);
  s.paused=true;assert.equal(enter(s,0),null);assert.equal(undo(s),false);
  s.paused=false;
  for(let j=0;j<81;j++)if(!s.given[j]){s.selected=j;enter(s,s.solution[j]);}
  assert.equal(s.won,true);assert.equal(enter(s,0),null);
  assert.equal(JSON.parse(JSON.stringify(s)).won,true);
});
