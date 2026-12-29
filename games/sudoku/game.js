import { LEVELS, PEERS, newGame, editable, enter, undo } from './logic.js';
import { sfx } from '../../js/core/sound.js';

export function start({screen, stage, store, setSubtitle}) {
  let state = store.get('state', null);
  if (!state || state.values?.length !== 81 || state.notes?.length !== 81) state = newGame(0);
  let pref = {...{theme:'dark', check:true}, ...store.get('preferences', {})};
  let modal = false, opener = null, lastTick = Date.now();
  stage.innerHTML = `
    <section class="sd-shell">
      <div class="sd-play">
        <div class="sd-info"><strong data-sd="level"></strong><span class="sd-time" data-sd="time">00:00</span><button data-sd="pause" aria-label="Pause">Ⅱ</button><button class="sd-primary sd-new" data-sd="new">Neues Spiel</button></div>
        <div class="sd-boardwrap"><div class="sd-board" data-sd="board" role="group" aria-label="Sudoku Spielfeld"></div>
          <div class="sd-pause" data-sd="paused" hidden><h2>Pause</h2><button class="sd-primary" data-sd="resume">Weiterspielen</button></div></div>
        <div class="sd-progress"><div data-sd="bar"></div></div><div class="sd-progresslabel"><span>Fortschritt</span><span data-sd="progress"></span></div>
      </div>
      <aside class="sd-controls">
        <div class="sd-nums" data-sd="nums"></div>
        <div class="sd-stats"><div><small>Fehler</small><strong data-sd="errors"></strong></div><div><small>Tipps verfügbar</small><strong data-sd="hints"></strong></div></div>
        <div class="sd-tools"><button data-sd="undo"><b>↶</b>Zurück</button><button data-sd="erase"><b>⌫</b>Löschen</button><button data-sd="note"><b>✎</b>Notizen</button><button data-sd="hint"><b>♢</b>Tipp</button></div>
        <div class="sd-options"><button data-sd="options">Sudoku-Einstellungen</button><button data-sd="help">Spielregeln</button></div>
        <p data-sd="status" class="sd-status" role="status">Wähle ein freies Feld und eine Zahl.</p>
      </aside>
      <div data-sd="modal" class="sd-overlay" hidden><div class="sd-dialog" role="dialog" aria-modal="true" aria-label="Sudoku"></div></div>
    </section>`;
  const q = key => stage.querySelector('[data-sd="' + key + '"]');
  const root = stage.querySelector('.sd-shell');
  const cells = [], keys = [];
  const background = [root.querySelector('.sd-play'), root.querySelector('.sd-controls'), screen.querySelector('.game-bar')].filter(Boolean);
  const save = () => store.set('state', state);
  const say = t => {q('status').textContent = t;};
  for (let i = 0; i < 81; i++) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sd-cell';
    b.onclick = () => {if (!state.paused && !state.won) {state.selected = i; render();}};
    q('board').append(b); cells.push(b);
  }
  for (let n = 1; n <= 9; n++) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sd-num'; b.innerHTML = '<span>'+n+'</span><small></small>';
    b.onclick = () => input(n); q('nums').append(b); keys.push(b);
  }
  const clock = () => {
    const sec = Math.floor(state.elapsed / 1000);
    return String(Math.floor(sec / 60)).padStart(2, '0')+':'+String(sec % 60).padStart(2, '0');
  };
  function tick() {
    const now = Date.now();
    if (!state.paused && !state.won && !modal && !document.hidden) state.elapsed += Math.min(2000, Math.max(0, now-lastTick));
    lastTick = now;
    q('time').textContent = clock();
  }
  function applyTheme() {
    const theme = pref.theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : pref.theme;
    screen.dataset.sudokuTheme = theme;
  }
  function render() {
    const i = state.selected;
    let progress = 0;
    for (let j = 0; j < 81; j++) {
      const v = state.values[j], b = cells[j];
      if (pref.check ? v === state.solution[j] : v !== 0) progress++;
      b.className = 'sd-cell' + (state.given[j]?' given':'') + (PEERS[i]?.includes(j)?' related':'') +
        (i!==j && v && v===state.values[i]?' matching':'') + (i===j?' selected':'') +
        (pref.check && v && v!==state.solution[j]?' wrong':'');
      b.setAttribute('aria-label','Zeile '+(Math.floor(j/9)+1)+', Spalte '+(j%9+1)+', '+(v||'leer')+(state.given[j]?', vorgegeben':''));
      b.setAttribute('aria-pressed',String(i===j)); b.replaceChildren();
      if (v) b.textContent = v;
      else if (state.notes[j].length) {
        const d = document.createElement('span'); d.className = 'sd-notes';
        for (let n=1;n<=9;n++) {const e=document.createElement('span');e.textContent=state.notes[j].includes(n)?n:'';d.append(e);}
        b.append(d);
      }
    }
    for(let n=1;n<=9;n++) {
      const remaining = Math.max(0,9-state.values.filter((v,j)=>v===n && (!pref.check || state.solution[j]===n)).length);
      const b=keys[n-1]; b.querySelector('small').textContent=remaining;
      b.classList.toggle('done', remaining===0); b.disabled=state.paused||state.won;
      b.setAttribute('aria-label',n+', noch '+remaining);
    }
    q('level').textContent=LEVELS[state.level];setSubtitle(LEVELS[state.level]);
    q('errors').textContent=pref.check?state.errors:'–';q('hints').textContent=state.hints;
    q('progress').textContent=progress+' / 81';q('bar').style.width=progress/81*100+'%';
    q('note').classList.toggle('active',state.note);q('note').setAttribute('aria-pressed',String(state.note));
    q('undo').disabled=!state.history.length||state.paused||state.won;
    q('erase').disabled=!editable(state);
    q('hint').disabled=!editable(state)||!state.hints||(pref.check && state.values[i]===state.solution[i]);
    q('note').disabled=state.paused||state.won;q('pause').disabled=state.won;
    q('paused').hidden=!state.paused;q('pause').textContent=state.paused?'▶':'Ⅱ';
    q('pause').setAttribute('aria-label',state.paused?'Weiterspielen':'Pause');
    q('time').textContent=clock();save();
  }
  function show(html, trigger = q('new')) {
    if (!modal) opener = trigger;
    tick();modal=true;q('modal').querySelector('.sd-dialog').innerHTML=html;q('modal').hidden=false;
    for (const section of background) section.inert = true;
    const closeButton=q('modal').querySelector('[data-close]');
    if(closeButton) {
      closeButton.onclick=close;
      closeButton.focus({preventScroll:true});
    }
  }
  function close(){
    modal=false;q('modal').hidden=true;lastTick=Date.now();
    for (const section of background) section.inert = false;
    opener?.focus({preventScroll:true});opener=null;
  }
  function choose(){
    show('<h2>Neues Sudoku</h2><p>Erst mit „Spiel starten“ wird dein aktuelles Rätsel ersetzt.</p>'+
      '<form><fieldset class="sd-difficulties"><legend>Schwierigkeit</legend>'+
      LEVELS.map((l,i)=>'<label class="sd-choice"><input type="radio" name="level" value="'+i+'" required> '+l+'</label>').join('')+
      '</fieldset><button type="submit" class="sd-primary" disabled>Spiel starten</button>'+
      '<button type="button" class="sd-link" data-close>Abbrechen</button></form>');
    const form=q('modal').querySelector('form');
    form.onchange=()=>{form.querySelector('[type=submit]').disabled=false;};
    form.onsubmit=e=>{
      e.preventDefault();
      const choice=form.querySelector('input:checked');
      if(!choice)return;
      state=newGame(Number(choice.value));close();stage.scrollTop=0;
      say('Wähle ein freies Feld und eine Zahl.');render();
    };
  }
  function input(n, tip=false){
    tick();
    const result=enter(state,n,{check:pref.check,tip});
    if(!result){if(tip&&editable(state))say('Dieses Feld braucht keinen Tipp.');return;}
    sfx.tap();
    say({filled:'Lösche zuerst die Zahl, um eine Notiz zu setzen.',note:'Notiz aktualisiert.',erase:'Feld gelöscht.',wrong:'Diese Zahl ist nicht richtig.',set:'Zahl gesetzt.',tip:'Ein Feld wurde gelöst.',won:'Sudoku gelöst!'}[result]);
    render();
    if(result==='won'){
      show('<h2>Geschafft! 🎉</h2><p>Du hast das Sudoku gelöst.</p><p>Deine Zeit: <strong>'+clock()+'</strong></p><button class="sd-primary" data-again>Neues Spiel</button><button class="sd-link" data-close>Spielfeld ansehen</button>');
      q('modal').querySelector('[data-again]').onclick=choose;
    }
  }
  function pause(){tick();if(!state.won){state.paused=true;render();}}
  function togglePause(){tick();if(!state.won){state.paused=!state.paused;lastTick=Date.now();render();}}
  q('pause').onclick=togglePause;q('resume').onclick=togglePause;
  q('undo').onclick=()=>{if(undo(state)){say('Letzter Zug rückgängig.');render();}};
  q('erase').onclick=()=>input(0);q('hint').onclick=()=>{if(editable(state))input(state.solution[state.selected],true);};
  q('note').onclick=()=>{state.note=!state.note;say(state.note?'Notizmodus aktiv.':'Zahlenmodus aktiv.');render();};
  q('new').onclick=choose;
  q('help').onclick=()=>show('<h2>So spielst du Sudoku</h2><p>Fülle alle freien Felder mit den Zahlen 1 bis 9. Jede Zahl darf in jeder Zeile, Spalte und jedem 3×3-Block genau einmal vorkommen.</p><p>Tippe auf ein Feld und wähle eine Zahl. Mit Notizen kannst du mehrere mögliche Zahlen klein eintragen.</p><button class="sd-primary" data-close>Verstanden</button>',q('help'));
  q('options').onclick=()=>{
    show('<h2>Sudoku-Einstellungen</h2><label class="sd-setting">Design<select data-theme><option value="dark">Dunkel</option><option value="light">Hell</option><option value="system">System</option></select></label><label class="sd-setting"><input type="checkbox" data-check> Falsche Zahlen sofort markieren</label><button class="sd-primary" data-close>Fertig</button>',q('options'));
    const sel=q('modal').querySelector('[data-theme]'), check=q('modal').querySelector('[data-check]');
    sel.value=pref.theme;check.checked=pref.check;
    sel.onchange=()=>{pref.theme=sel.value;applyTheme();store.set('preferences',pref);};
    check.onchange=()=>{pref.check=check.checked;store.set('preferences',pref);render();};
  };
  function key(e){
    if(modal){if(e.key==='Escape')close();return;}
    if(screen.querySelector('.overlay')||state.paused||state.won)return;
    if(/^[1-9]$/.test(e.key)){input(Number(e.key));e.preventDefault();}
    else if(['Backspace','Delete','0'].includes(e.key)){input(0);e.preventDefault();}
    else if(e.key.startsWith('Arrow')){
      let r=Math.floor(state.selected/9),c=state.selected%9;
      if(e.key==='ArrowLeft')c=(c+8)%9;if(e.key==='ArrowRight')c=(c+1)%9;
      if(e.key==='ArrowUp')r=(r+8)%9;if(e.key==='ArrowDown')r=(r+1)%9;
      state.selected=r*9+c;render();e.preventDefault();
    }
  }
  const visibility=()=>{if(document.hidden)pause();};
  const media=matchMedia('(prefers-color-scheme: dark)');
  document.addEventListener('keydown',key);document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',pause);media.addEventListener?.('change',applyTheme);
  const interval=setInterval(()=>{tick();save();},1000);
  applyTheme();render();if(state.won)say('Sudoku gelöst!');
  return {pause,back(){if(modal){close();return true;}return false;},destroy(){
    tick();save();clearInterval(interval);document.removeEventListener('keydown',key);
    document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pause);
    media.removeEventListener?.('change',applyTheme);root.remove();
  }};
}
