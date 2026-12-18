// Windows Chrome, ordered by usefulness for everyday browsing. Alternatives share a question.
export const cards = [
 ['Switch to the next tab','Ctrl+Tab','Ctrl+PgDn'],
 ['Switch to the previous tab','Ctrl+Shift+Tab','Ctrl+PgUp'],
 ['Jump to the fifth tab','Ctrl+5'],
 ['Bring back the last tab you closed','Ctrl+Shift+T'],
 ['Put the cursor in the address bar','Ctrl+L','Alt+D','F6'],
 ['Open a fresh tab','Ctrl+T'],
 ['Close just this tab','Ctrl+W','Ctrl+F4'],
 ['Jump to the last tab','Ctrl+9'],
 ['Search your open tabs by name','Ctrl+Shift+A'],
 ['Find text on this page','Ctrl+F','F3'],
 ['Go back one page','Alt+Left'],
 ['Go forward one page','Alt+Right'],
 ['Run your address-bar search in a new tab','Alt+Enter'],
 ['Reload this page','Ctrl+R','F5'],
 ['Reload without using cached files','Ctrl+Shift+R','Shift+F5','Ctrl+F5','Ctrl+Shift+F5'],
 ['Start a search from anywhere on the page','Ctrl+K','Ctrl+E'],
 ['Jump to the first tab','Ctrl+1'],
 ['Jump to the second tab','Ctrl+2'],
 ['Jump to the third tab','Ctrl+3'],
 ['Jump to the fourth tab','Ctrl+4'],
 ['Jump to the sixth tab','Ctrl+6'],
 ['Jump to the seventh tab','Ctrl+7'],
 ['Jump to the eighth tab','Ctrl+8'],
 ['Move this tab one place to the left','Ctrl+Shift+PgUp'],
 ['Move this tab one place to the right','Ctrl+Shift+PgDn'],
 ['Open another Chrome window','Ctrl+N'],
 ['Open an Incognito window','Ctrl+Shift+N'],
 ['Open browsing history','Ctrl+H'],
 ['Show your downloads','Ctrl+J'],
 ['Bookmark this page','Ctrl+D'],
 ['Show or hide the bookmarks bar','Ctrl+Shift+B'],
 ['Open the bookmark manager','Ctrl+Shift+O'],
 ['Bookmark all tabs in this window','Ctrl+Shift+D'],
 ['Find the next match on this page','Ctrl+G','F3','Enter'],
 ['Find the previous match on this page','Ctrl+Shift+G','Shift+F3','Shift+Enter'],
 ['Zoom in','Ctrl++','Ctrl+Shift++'],
 ['Zoom out','Ctrl+-'],
 ['Reset zoom to 100%','Ctrl+0'],
 ['Jump to the top of a page','Home','Ctrl+Home'],
 ['Jump to the bottom of a page','End','Ctrl+End'],
 ['Scroll down one screen','PgDn','Space'],
 ['Scroll up one screen','PgUp','Shift+Space'],
 ['Focus the next link or form field','Tab'],
 ['Focus the previous link or form field','Shift+Tab'],
 ['Add www. and .com to a name in the address bar','Ctrl+Enter'],
 ['Complete a .com address in a new window','Ctrl+Shift+Enter'],
 ['Focus the first item on Chrome’s toolbar','Alt+Shift+T'],
 ['Select everything in a text box','Ctrl+A'],
 ['Copy the selection','Ctrl+C','Ctrl+Insert'],
 ['Paste from the clipboard','Ctrl+V','Shift+Insert'],
 ['Paste as plain text in a rich text editor','Ctrl+Shift+V'],
 ['Cut the selection','Ctrl+X','Shift+Del'],
 ['Undo the last text edit','Ctrl+Z'],
 ['Redo an undone text edit','Ctrl+Y','Ctrl+Shift+Z'],
 ['Move back one word in a text field','Ctrl+Left'],
 ['Move ahead one word in a text field','Ctrl+Right'],
 ['Select one word to the left','Ctrl+Shift+Left'],
 ['Select one word to the right','Ctrl+Shift+Right'],
 ['Delete the word before the cursor','Ctrl+Backspace'],
 ['Delete the word after the cursor','Ctrl+Del'],
 ['Select from the cursor to the start of the line','Shift+Home'],
 ['Select from the cursor to the end of the line','Shift+End'],
 ['Select up to the start of a long text box','Ctrl+Shift+Home'],
 ['Select through the end of a long text box','Ctrl+Shift+End'],
 ['Remove a highlighted address-bar suggestion','Shift+Del'],
 ['Open print preview','Ctrl+P'],
 ['Save this page to your computer','Ctrl+S'],
 ['Open a local file in Chrome','Ctrl+O'],
 ['Go to your configured home page','Alt+Home'],
 ['Open the Chrome menu','Alt+F','Alt+E'],
 ['Open Chrome’s profile switcher','Ctrl+Shift+M'],
 ['Open the clear browsing data dialog','Ctrl+Shift+Del'],
 ['View the page source','Ctrl+U'],
 ['Open Developer Tools','Ctrl+Shift+I','F12','Ctrl+Shift+J'],
 ['Inspect an element with the picker','Ctrl+Shift+C']
];

const storageKey='chrome-shortcuts:v1';
export function newRound(day){
 return {day,points:0,index:0,correcting:false,order:cards.map((_,i)=>i)};
}
export function answer(state,combo){
 const [, ...valid]=cards[state.order[state.index]];
 const correct=valid.includes(combo);
 const delta=state.correcting?0:correct?1:-1;
 state.points+=delta;
 state.correcting=!correct;
 if(correct&&++state.index===cards.length){
  const last=state.order.at(-1);
  state.index=0;
  for(let i=cards.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [state.order[i],state.order[j]]=[state.order[j],state.order[i]];
  }
  if(state.order[0]===last)[state.order[0],state.order[1]]=[state.order[1],state.order[0]];
 }
 return {correct,delta};
}
const pad=n=>String(n).padStart(2,'0');
function dayKey(){
 const now=new Date();
 return [now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-');
}
function restore(){
 const day=dayKey();
 try{
  const s=JSON.parse(localStorage.getItem(storageKey));
  if(s&&typeof s.day==='string'&&typeof s.correcting==='boolean'&&Number.isSafeInteger(s.points)&&Number.isInteger(s.index)&&s.index>=0&&s.index<cards.length&&
    Array.isArray(s.order)&&s.order.length===cards.length&&new Set(s.order).size===cards.length&&
    s.order.every(i=>Number.isInteger(i)&&i>=0&&i<cards.length))return s.day===day?s:{...s,day,points:0};
 }catch{}
 return newRound(day);
}
const codes={
 Tab:'Tab',Enter:'Enter',NumpadEnter:'Enter',Space:'Space',Backspace:'Backspace',Delete:'Del',Insert:'Insert',
 Home:'Home',End:'End',PageDown:'PgDn',PageUp:'PgUp',ArrowLeft:'Left',ArrowRight:'Right',
 Equal:'+',NumpadAdd:'+',Minus:'-',NumpadSubtract:'-'
};
for(let i=1;i<=12;i++)codes['F'+i]='F'+i;
for(const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')codes['Key'+c]=c;
for(const c of '0123456789')codes['Digit'+c]=codes['Numpad'+c]=c;
const modifiers=['Ctrl','Alt','Shift'];
const combo=(keys,key)=>[...modifiers.filter(m=>keys.has(m)),key].join('+');
export function keyboardCombo(event,pending=[]){
 const keys=new Set(pending);
 if(event.ctrlKey)keys.add('Ctrl');
 if(event.altKey)keys.add('Alt');
 if(event.shiftKey)keys.add('Shift');
 return combo(keys,codes[event.code]||event.key);
}
const formatted=key=>key.replace(/\+\+$/,'+Plus').split('+').join(' + ');

export function mount(root){
 root.innerHTML=`
 <div class="sc-card">
  <div class="sc-meter"><span>Today <strong id="sc-points"></strong></span><span id="sc-count"></span></div>
  <div class="sc-track"><div></div></div>
  <div aria-live="polite" aria-atomic="true">
   <h2 id="sc-action"></h2>
   <div id="sc-result"></div>
  </div>
  <div id="sc-intro">
   <p>Right on the first try <b>+1</b> &nbsp;·&nbsp; Wrong <b>−1</b></p>
   <p>Missed one? Repeat the correct shortcut to continue.</p>
   <div class="sc-actions">
    <button class="again" id="sc-play">Start keyboard practice</button>
    <button id="sc-touch">Use on-screen keys</button>
   </div>
   <small>Tap and release each key separately. Holding Ctrl can switch tabs.</small>
  </div>
  <div id="sc-practice" hidden>
   <p id="sc-help"></p>
   <div id="sc-pending" aria-live="polite" hidden></div>
   <div id="sc-board" hidden></div>
   <button id="sc-stop">Exit practice</button>
  </div>
 </div>`;
 const $=id=>root.querySelector('#sc-'+id);
 let state=restore(),mode='idle',attempt=0,timer,full=false;
 const held=new Set(),board=$('board');
 const current=()=>cards[state.order[state.index]];
 function render(feedback=''){
  const playing=mode==='keys'||mode==='touch';
  root.classList.toggle('sc-playing',playing);
  $('points').textContent=String(state.points);
  $('count').textContent=playing?(state.index+1)+' / '+cards.length:cards.length+' shortcuts';
  root.querySelector('.sc-track div').style.width=(state.index/cards.length*100)+'%';
  $('intro').hidden=playing;$('practice').hidden=!playing;
  $('action').textContent=playing?current()[0]:'Chrome Shortcuts';
  $('result').textContent=playing&&state.correcting?(feedback||'Try again')+'  ·  '+formatted(current()[1]):feedback;
  $('result').classList.toggle('miss',playing&&state.correcting);
  board.hidden=mode!=='touch';
  $('pending').hidden=mode!=='keys';
 }
 const down=new Set();
 function showKeys(){
  const names=modifiers.filter(m=>held.has(m));
  $('pending').textContent=down.size?'Release '+[...down].join(' + '):names.length?names.join(' + ')+'  +  …':'';
 }
 function resetKeys(){
  held.clear();down.clear();showKeys();
  for(const key of board.querySelectorAll('[aria-pressed=true]'))key.setAttribute('aria-pressed','false');
 }
 function refresh(){
  state=restore();resetKeys();render();
  clearTimeout(timer);
  const next=new Date();next.setHours(24,0,0,50);
  timer=setTimeout(refresh,next-Date.now());
 }
 function submit(value){
  if(state.day!==dayKey())refresh();
  const {correct,delta}=answer(state,value);
  try{
   localStorage.setItem(storageKey,JSON.stringify(state));
   document.dispatchEvent(new Event('danki-progress'));
  }catch{}
  resetKeys();
  render(correct?(delta?'Correct  ·  +1':'Correct  ·  No extra point'):(delta?'−1  ·  Repeat':'Repeat'));
 }
 for(const row of ['1 2 3 4 5 6 7 8 9 0','Q W E R T Y U I O P','A S D F G H J K L','Z X C V B N M + -','Tab Enter Space Backspace Del','Home End PgUp PgDn Left Right','Ctrl Alt Shift']){
  const line=document.createElement('div');
  for(const name of row.split(' ')){
   const key=document.createElement('button');key.textContent=name;key.type='button';
   if(modifiers.includes(name))key.setAttribute('aria-pressed','false');
   key.onclick=()=>{
    if(mode!=='touch')return;
    if(!modifiers.includes(name)){submit(combo(held,name));return;}
    if(held.has(name))held.delete(name);else held.add(name);
    key.setAttribute('aria-pressed',String(held.has(name)));
   };
   line.append(key);
  }
  board.append(line);
 }
 function stop(){
  ++attempt;
  if(full)navigator.keyboard?.unlock?.();
  full=false;
  mode='idle';resetKeys();render();
  if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});
 }
 function useBoard(){
  mode='touch';
  $('help').textContent='Tap the keys below, one at a time.';
  render();
 }
 $('stop').onclick=stop;
 $('touch').onclick=()=>useBoard();
 $('play').onclick=async()=>{
  if(mode!=='idle')return;
  const id=++attempt;
  mode='starting';
  // Keep the game playable even when the browser denies full screen or keyboard lock.
  try{await root.requestFullscreen();}catch{}
  if(id!==attempt||root.hidden)return;
  full=document.fullscreenElement===root;
  mode='keys';
  $('help').textContent='Tap one key at a time. Release it before pressing the next.';
  render();root.focus({preventScroll:true});
  if(full&&navigator.keyboard?.lock){
   // Escape stays available. A successful request still cannot guarantee every shortcut.
   const mods=['ControlLeft','ControlRight','AltLeft','AltRight','ShiftLeft','ShiftRight'];
   try{await navigator.keyboard.lock([...Object.keys(codes),...mods]);}catch{}
  }
 };
 function listening(event){
  return mode==='keys'&&!root.hidden&&!document.hidden&&(!full||document.fullscreenElement===root)
   &&root.contains(event.target)&&!document.querySelector('.games-menu[open],dialog[open]')
   &&!document.body.matches('.private-route-open,.atlas-open,.timebox-open');
 }
 const modifier=key=>key==='Control'?'Ctrl':modifiers.includes(key)?key:null;
 window.addEventListener('keydown',event=>{
  if(!listening(event)||event.metaKey||event.isComposing)return;
  if(event.key==='Escape'){stop();return;}
  event.preventDefault();event.stopImmediatePropagation();
  if(event.repeat||event.key==='AltGraph'||event.key==='Meta')return;
  const name=modifier(event.key);
  if(name){
   if(down.has(name))return;
   down.add(name);
   if(held.has(name))held.delete(name);else held.add(name);
   showKeys();return;
  }
  submit(keyboardCombo(event,held));
 },true);
 window.addEventListener('keyup',event=>{
  if(!listening(event))return;
  const name=modifier(event.key);
  if(!name)return;
  event.preventDefault();
  down.delete(name);showKeys();
 },true);
 function clearPending(){
  if(mode==='keys')resetKeys();
 }
 window.addEventListener('blur',clearPending);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearPending();});
 root.addEventListener('focusout',event=>{if(!root.contains(event.relatedTarget))clearPending();});
 document.addEventListener('fullscreenchange',()=>{
  if(full&&document.fullscreenElement!==root)stop();
 });
 document.addEventListener('practice-section',event=>{if(event.detail!=='shortcuts')stop();else refresh();});
 window.addEventListener('danki-view-opening',stop);
 window.addEventListener('pagehide',stop);
 window.addEventListener('storage',event=>{if(!event.key||event.key===storageKey)refresh();});
 window.addEventListener('focus',()=>{if(state.day!==dayKey())refresh();});
 refresh();
}
