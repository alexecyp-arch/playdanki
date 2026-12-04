import {orderKey,finishOrder,remainingDaysRoman} from './daily-notes.mjs';
import {calendarLabel} from './calendar.mjs';
import {confirmDelete} from './confirm-delete.js';
import {localDay,noteColors,occurrences} from './eternal.mjs';
import {mountEternal} from './eternal-ui.js';
import {createDayOrder,orderNotes} from './note-order.mjs';
import {mountLocked} from './locked-ui.js';

function noteWoodTexture(id){
 let seed=2166136261;
 for(const letter of id)seed=Math.imul(seed^letter.charCodeAt(0),16777619);
 function pick(min,max){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return min+Math.floor(seed/4294967296*(max-min+1));
 }
 const width=420,height=36,knotX=pick(112,308),knotY=pick(12,24),knotWidth=pick(18,27),noiseSeed=pick(1,999);
 const dark=[],light=[];
 for(let y=-3;y<=height+3;y+=pick(2,4)){
  const distance=y-knotY,bend=y+(distance<0?-1:1)*Math.max(0,8-Math.abs(distance)*.48);
  const grain=`M0 ${y}C${pick(45,95)} ${y} ${knotX-48} ${bend} ${knotX} ${bend}S${width-42} ${y} ${width} ${y}`;
  (pick(0,3)===0?light:dark).push(grain);
 }
 const rings=[1,.72,.43].map(scale=>{
  const x=knotWidth*scale,y=5*scale;
  return `M${knotX-x} ${knotY}q${x} ${-2*y} ${2*x} 0q${-x} ${2*y} ${-2*x} 0z`;
 }).join('');
 const wear=Array.from({length:12},()=>{
  const x=pick(10,width-64),y=pick(4,height-5),length=pick(8,54);
  return `M${x} ${y}q${Math.round(length*.55)} ${pick(-2,2)} ${length} ${pick(-1,1)}`;
 }).join('');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
 <defs><linearGradient id="patina"><stop stop-color="#888"/><stop offset=".26" stop-color="#626262"/><stop offset=".58" stop-color="#a3a3a3"/><stop offset=".82" stop-color="#777"/><stop offset="1" stop-color="#888"/></linearGradient>
 <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".014 .36" numOctaves="2" seed="${noiseSeed}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter></defs>
 <rect width="${width}" height="${height}" fill="url(#patina)"/><rect width="${width}" height="${height}" filter="url(#grain)" opacity=".40"/>
 <path d="${dark.join('')}" fill="none" stroke="#171717" stroke-opacity=".54" stroke-width=".95"/>
 <path d="${light.join('')}" fill="none" stroke="#dedede" stroke-opacity=".46" stroke-width=".65"/>
 <path d="${rings}" fill="none" stroke="#282828" stroke-opacity=".70" stroke-width="1.1"/>
 <path d="${wear}" fill="none" stroke="#eee" stroke-opacity=".33" stroke-width=".6" stroke-linecap="round"/></svg>`;
 return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}
// The original Temponote layout, rendered with browser APIs instead of React.
export function mount(root,request,{visible=true,locked}={}){
 const confirmController=new AbortController();
 root.innerHTML=`<div class="temponote-workspace notes-only"><main class="app"><header class="header"><div class="brand"><div class="brand-title"><span class="brand-icon" aria-hidden="true">◷</span><h1>TEMPOTASKS</h1></div><time class="current-date"></time><div class="brand-meta"><time class="current-time" aria-label="Current time"></time><span class="current-calendar" aria-label="Weekday, month and season"></span></div></div></header><section class="notes-area" id="note-list" aria-label="Your tasks"><div class="notes-wrap"><ol></ol></div></section><footer class="composer"><div class="composer-wrap"><div class="composer-top"></div><form><label class="sr-only" for="note">Write a task</label><textarea id="note" maxlength="10000" placeholder="Write a task…" rows="2"></textarea><button class="send" type="submit" disabled aria-label="Send task"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m5 12 7-7 7 7M12 5v15"/></svg></button></form><p class="order-status" role="status" aria-live="polite" hidden></p><p class="error" role="alert" hidden></p></div></footer></main></div>`;
 const $=s=>root.querySelector(s),input=$('textarea'),list=$('ol'),error=$('.error'),sendButton=$('.send'),sendIcon=sendButton.innerHTML,nodes=new Map(),extending=new Set(),deleting=new Set(),deleteAnimations=new Set();
 let notes=[],schedules=[],adjustments={},order=[],orderUntil=0,chosen=[],orderBase=[],orderTimer,savingOrder=false,busy=false,draft=null,offset=0,disposed=false,lastSync=0,loaded=false;
 let dayOrder=null,orderDraft=null;
 const tools=document.createElement('div');tools.className='note-tools';$('.composer-top').append(tools);
 const eternal=mountEternal(root,request,{getSchedules:()=>schedules,onChange:load});
 const orderButton=document.createElement('button');orderButton.type='button';orderButton.className='order-notes';orderButton.textContent='ORDER';tools.append(orderButton);orderButton.addEventListener('click',beginOrder);
 const stopLocked=locked?mountLocked(root,locked):()=>{};
 const duration=m=>[Math.floor(m/60)?Math.floor(m/60)+'H':'',m%60?m%60+'M':''].filter(Boolean).join(' ');
 const format=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',hour12:true});
 const clockLabel=$('.current-time'),dateLabel=$('.current-date'),calendar=$('.current-calendar'),orderStatus=$('.order-status'),cardStates=new WeakMap();
 let renderedMinute=null,renderedDay='',nextExpiry=Infinity;
 let sendWasBusy=false;
 function tick(){
  if(disposed||!visible||document.hidden)return;
  const now=Date.now()+offset;
  if(orderUntil||now>=nextExpiry||Math.floor(now/60000)!==renderedMinute)render();
 }
 function showError(message=''){if(disposed)return;error.textContent=message;error.hidden=!message;}
 function controls(){
  input.disabled=busy;sendButton.disabled=busy||!input.value.trim();
  if(sendWasBusy!==busy){sendWasBusy=busy;sendButton.innerHTML=busy?'…':sendIcon;}
 }
 function visibleNotes(t){return [...notes.filter(n=>n.expiresAt>t),...occurrences(schedules,t,adjustments)];}
 function activeNotes(t){return orderNotes(visibleNotes(t),order,t,orderUntil?orderDraft:dayOrder);}
 function render(prepare=false){
  if(disposed||(!visible&&!prepare))return;
  const t=Date.now()+offset,minute=Math.floor(t/60000),date=new Date(t),day=date.toDateString();
  if(renderedMinute!==minute){renderedMinute=minute;clockLabel.textContent=format.format(t);clockLabel.dateTime=new Date(t).toISOString();}
  if(renderedDay!==day){
   renderedDay=day;
   dateLabel.textContent=String(date.getDate());
   dateLabel.dateTime=localDay(date);
   dateLabel.title=date.toLocaleDateString('en-GB',{dateStyle:'long'});
   calendar.textContent=calendarLabel(date);
  }
  orderButton.disabled=!!orderUntil||savingOrder;
  orderStatus.hidden=!orderUntil&&!savingOrder;orderStatus.textContent=orderUntil?'ORDER · '+Math.max(1,Math.ceil((orderUntil-Date.now())/1000))+'S · CLICK TASKS IN ORDER':savingOrder?'SAVING ORDER…':'';
  if(deleteAnimations.size)return;
  const active=activeNotes(t),ids=new Set(active.map(n=>n.id));
  nextExpiry=active.reduce((soonest,n)=>Math.min(soonest,n.expiresAt),Infinity);
  for(const [id,li]of nodes)if(!ids.has(id)&&!deleting.has(id)){li.remove();nodes.delete(id);}
  active.forEach((n,i)=>{
   let li=nodes.get(n.id);if(!li){li=document.createElement('li');li.dataset.id=n.id;li.innerHTML=`<article class="note"><div class="note-heading"><div class="note-body"><p></p></div></div><div class="note-footer"><span class="expiry"></span><div class="note-time-buttons" role="group"><button data-day="1">+DAY</button></div><button class="delete" title="${n.eternalId?'Completed':'Delete task'}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg></button></div></article>`;li.style.setProperty('--note-wood',noteWoodTexture(n.eternalId||n.id));nodes.set(n.id,li);}
   const ordering=!!orderUntil,selected=ordering&&chosen.includes(orderKey(n.id)),disabled=extending.has(n.id)||ordering||savingOrder;
   const woodColor=n.color||'brown',prior=cardStates.get(li);
   if(list.children[i]!==li)list.insertBefore(li,list.children[i]||null);
   if(prior?.day===day&&prior.expiresAt===n.expiresAt&&prior.index===i&&prior.text===n.body&&
       prior.ordering===ordering&&prior.selected===selected&&prior.disabled===disabled&&prior.woodColor===woodColor)return;
   const roman=prior?.day===day&&prior.expiresAt===n.expiresAt?prior.roman:remainingDaysRoman(n.expiresAt,t);
   if(!prior||prior.text!==n.body||prior.ordering!==ordering||prior.selected!==selected){
    const body=li.querySelector('.note-body');
    li.firstElementChild.classList.toggle('eternal',!!n.eternalId);
    li.firstElementChild.classList.toggle('selected',selected);
    body.tabIndex=ordering?0:-1;
    if(ordering){body.setAttribute('role','button');body.setAttribute('aria-pressed',String(selected));}
    else{body.removeAttribute('role');body.removeAttribute('aria-pressed');}
    body.setAttribute('aria-label',(ordering?'Choose order for task: ':'Task: ')+n.body);
    if(prior?.text!==n.body)body.firstElementChild.textContent=n.body;
   }
   if(prior?.woodColor!==woodColor){
    const footer=li.querySelector('.note-footer'),barColor=noteColors[woodColor]||noteColors.brown;
    footer.dataset.woodColor=woodColor;footer.style.backgroundColor=footer.style.borderTopColor=barColor;
   }
   if(prior?.roman!==roman||prior?.expiresAt!==n.expiresAt){
    const expiry=li.querySelector('.expiry');expiry.textContent=roman;expiry.classList.toggle('expires-today',roman==='I');
    expiry.title='Expires '+new Date(n.expiresAt).toLocaleString();
   }
   if(prior?.index!==i){
    li.querySelector('[role=group]').setAttribute('aria-label','Task actions '+(i+1));
    li.querySelector('.delete').setAttribute('aria-label',(n.eternalId?'Completed':'Delete task')+' '+(i+1));
   }
   if(prior?.disabled!==disabled)for(const button of li.querySelectorAll('button'))button.disabled=disabled;
   cardStates.set(li,{day,text:n.body,ordering,selected,disabled,woodColor,roman,expiresAt:n.expiresAt,index:i});
  });
 }
 function selectNote(event){if(!orderUntil||Date.now()>=orderUntil||event.target.closest('button'))return;const li=event.target.closest('li');if(!li)return;if(event.type==='keydown'){if(event.key!=='Enter'&&event.key!==' ')return;event.preventDefault();if(event.repeat)return;}else if(window.getSelection()?.toString())return;const id=orderKey(li.dataset.id);if(!chosen.includes(id)){chosen.push(id);render();}}
 function beginOrder(){
  if(orderUntil||savingOrder)return;
  const t=Date.now()+offset,active=activeNotes(t);
  orderBase=active.map(n=>orderKey(n.id));
  orderDraft=createDayOrder(active,orderBase,t);
  chosen=[];orderUntil=Date.now()+10000;orderTimer=setTimeout(saveOrder,10000);showError();render();
 }
 async function saveOrder(){
  if(disposed)return;
  const next=chosen.length?finishOrder(chosen,orderBase):[];
  orderUntil=0;chosen=[];orderDraft=null;
  if(!next.length)return render();
  const previous=dayOrder,t=Date.now()+offset;
  dayOrder=createDayOrder(visibleNotes(t),next,t);
  savingOrder=true;render();$('#note-list').scrollTo({top:0,behavior:'instant'});
  try{
   const r=await request('/api/note-order',{method:'POST',body:JSON.stringify({ids:next})});
   if(!r.ok)throw Error('Could not save task order. Press ORDER to retry.');
   const saved=await r.json();
   order=saved.ids;dayOrder=saved.dayOrder;
  }catch(e){dayOrder=previous;showError(e.message);}
  finally{savingOrder=false;render();}
 }
 async function load(){const start=Date.now();try{const r=await request('/api/notes',{cache:'no-store'});if(!r.ok)throw Error('Could not sync tasks. Please refresh or sign in again.');const data=await r.json();if(disposed||start<lastSync)return;lastSync=start;offset=data.serverNow-Date.now();notes=data.notes;schedules=data.eternalNotes||[];adjustments=data.eternalAdjustments||{};if(!orderUntil&&!savingOrder){order=data.noteOrder||[];dayOrder=data.dayOrder??null;}const firstLoad=!loaded;loaded=true;eternal.render();render(firstLoad);showError();}catch(e){showError(e.message);}}
 async function send(){if(busy||!input.value.trim())return;busy=true;showError();controls();try{draft??=crypto.randomUUID();const r=await request('/api/notes',{method:'POST',body:JSON.stringify({body:input.value,id:draft})});if(!r.ok)throw Error('Could not save. Your task is still here. Try again.');if(disposed)return;input.value='';draft=null;lastSync=Date.now();await load();$('#note-list').scrollTo({top:0,behavior:'smooth'});input.disabled=false;input.focus();}catch(e){showError(e.message);}finally{busy=false;if(!disposed){controls();render();}}}
 async function foldDeletedNote(li){
  if(!li.animate)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,height=li.getBoundingClientRect().height;
  li.style.overflow='hidden';li.style.transformOrigin='top center';
  const frames=reduced?[{opacity:1},{opacity:0}]:[
   {height:height+'px',opacity:1,transform:'perspective(700px) rotateX(0deg)'},
   {height:height*.86+'px',opacity:.9,transform:'perspective(700px) rotateX(-25deg)',offset:.35},
   {height:height*.35+'px',opacity:.55,transform:'perspective(700px) rotateX(-65deg)',offset:.75},
   {height:'0px',opacity:0,transform:'perspective(700px) rotateX(-90deg)'}
  ];
  const animation=li.animate(frames,{duration:reduced?90:matchMedia('(min-width:761px)').matches?325:210,easing:'cubic-bezier(.4,0,.65,1)',fill:'forwards'});
  deleteAnimations.add(animation);try{await animation.finished;}catch{}finally{deleteAnimations.delete(animation);}
 }

 async function act(event){const button=event.target.closest('button'),li=button?.closest('li');if(!li)return;if(button.classList.contains('order-notes'))return beginOrder();const id=li.dataset.id;if(extending.has(id)||orderUntil||savingOrder)return;const extra=button.dataset.day==='1',scheduled=occurrences(schedules,Date.now()+offset,adjustments).find(n=>n.id===id);if(!button.classList.contains('delete')&&!extra)return;if(!extra&&!await confirmDelete(scheduled?'MARK THIS TASK AS COMPLETED?':'DELETE THIS TASK?',confirmController.signal,scheduled?'Complete':'Delete'))return;if(disposed)return;if(!extra)deleting.add(id);extending.add(id);render();try{const r=await request(scheduled?'/api/eternal':extra?'/api/notes':'/api/notes?id='+encodeURIComponent(id),scheduled?{method:'PATCH',body:JSON.stringify(extra?{id:scheduled.eternalId,occurrenceId:id,days:1}:{id:scheduled.eternalId,dismiss:true,occurrenceId:id,completedOn:localDay(new Date(Date.now()+offset))})}:extra?{method:'PATCH',body:JSON.stringify({id,days:1})}:{method:'DELETE'});const result=await r.json();if(!r.ok)throw Error(result.error||'Could not save. Try again.');if(disposed)return;if(!extra)await foldDeletedNote(li);if(disposed)return;lastSync=Date.now();if(scheduled)await load();else if(extra){offset=result.serverNow-Date.now();notes=notes.map(n=>n.id===id?{...n,expiresAt:result.expiresAt}:n);}else notes=notes.filter(n=>n.id!==id);showError();}catch(e){showError(e.message);}finally{deleting.delete(id);extending.delete(id);if(!disposed)render();}}
 input.addEventListener('input',()=>{draft=null;controls();});input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send();}});$('.composer-wrap>form').addEventListener('submit',e=>{e.preventDefault();send();});list.addEventListener('click',act);
 list.addEventListener('click',selectNote);list.addEventListener('keydown',selectNote);
 let refreshPending=false;const refresh=()=>{if(visible&&!document.hidden&&!refreshPending){refreshPending=true;load().finally(()=>{refreshPending=false;});}},visibility=event=>{visible=event.detail;if(visible){render();refresh();}};document.addEventListener('visibilitychange',refresh);window.addEventListener('focus',refresh);window.addEventListener('temponotes-visibility',visibility);const sync=setInterval(refresh,10000),clock=setInterval(tick,1000);render();load();
 return ()=>{disposed=true;for(const animation of deleteAnimations)animation.cancel();deleteAnimations.clear();deleting.clear();confirmController.abort();clearTimeout(orderTimer);eternal.dispose();stopLocked();clearInterval(sync);clearInterval(clock);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh);window.removeEventListener('temponotes-visibility',visibility);root.replaceChildren();nodes.clear();notes=[];schedules=[];};
}
