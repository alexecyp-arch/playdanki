import {localDay} from './eternal.mjs';
import {mountEternal} from './eternal-ui.js';
import {mountLocked} from './locked-ui.js';

const shift=(day,by)=>{const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+by);return localDay(d);};
const weekOf=day=>shift(day,-(new Date(day+'T12:00:00').getDay()+6)%7);
const weekday=new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric'});
const dateLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'});
const dateOf=day=>new Date(day+'T12:00:00');
const hourLabel=slot=>{
 const hour=Math.floor(slot/2);
 return (hour%12||12)+(slot%2?':30':'')+(hour<12?' am':' pm');
};
const dateTime=(day,slot)=>dateLabel.format(dateOf(day))+' · '+hourLabel(slot);
const today=()=>localDay(new Date());
const palette={
 green:['Green','#205d3b'],amber:['Yellow','#785515'],purple:['Purple','#60438a'],
 redwood:['Red','#853e44'],blue:['Blue','#304f85'],'weathered-ash':['Grey','#4c505a']
};
const defaultColor='weathered-ash';
const calendarColor=color=>Object.hasOwn(palette,color)?color:defaultColor;
const colorOptions=Object.entries(palette).map(([id,[label]])=>`<option value="${id}">${label}</option>`).join('');

const button=(label,cls)=>Object.assign(document.createElement('button'),{type:'button',textContent:label,className:cls});
const part=(cls,tag='div')=>Object.assign(document.createElement(tag),{className:cls});

export function mount(root,request,{visible=true,locked,calendar}={}){
 root.innerHTML=`
 <div class="temponote-workspace notes-only task-calendar"><main class="app">
  <header class="header"><h1>TEMPOTASKS</h1></header>
  <div class="calendar-controls">
   <button type="button" class="calendar-prev" aria-label="Previous week">‹</button>
   <label class="sr-only" for="calendar-date">Choose calendar date</label><input id="calendar-date" type="date">
   <button type="button" class="calendar-next" aria-label="Next week">›</button>
  </div>
  <div class="calendar-dates" aria-label="Days of the week"></div>
  <div class="calendar-scroll" tabindex="0" aria-label="30-minute time slots"><div class="calendar-grid"></div></div>
  <section class="calendar-eternal" aria-labelledby="calendar-eternal-title">
   <h2 id="calendar-eternal-title">Permanent Tasks</h2>
   <p class="calendar-hint">Drag a task to a free time on its day, or select it and then select a time.</p>
   <div class="calendar-trays"></div>
  </section>
  <footer class="composer"><div class="composer-wrap"><div class="composer-top"><div class="note-tools"></div></div>
   <form class="calendar-compose"><div class="calendar-write"><label class="sr-only" for="note">Write a task</label>
    <textarea id="note" maxlength="10000" placeholder="Write a task…" rows="2"></textarea>
    <small class="calendar-destination" aria-live="polite"></small></div>
    <label class="sr-only" for="task-color">Task color</label><select id="task-color">${colorOptions}</select>
    <button class="send" type="submit" disabled aria-label="Add task to calendar">↑</button>
   </form>
   <p class="calendar-message" role="status" hidden></p>
  </div></footer>
  <dialog class="delete-confirm calendar-details" aria-labelledby="calendar-details-title">
   <h2 id="calendar-details-title"></h2><p></p>
   <label>Color <select class="calendar-entry-color">${colorOptions}</select></label><div>
   <button type="button" data-action="close">CLOSE</button>
   <button type="button" data-action="move">MOVE</button>
   <button type="button" data-action="remove">REMOVE</button>
   <button type="button" data-action="complete">COMPLETE</button>
   </div>
  </dialog>
 </main></div>`;
 const $=s=>root.querySelector(s),dateInput=$('#calendar-date'),head=$('.calendar-dates'),grid=$('.calendar-grid'),scroller=$('.calendar-scroll'),trays=$('.calendar-trays');
 const input=$('#note'),send=$('.send'),destination=$('.calendar-destination'),message=$('.calendar-message'),dialog=$('.calendar-details');
 const controller=new AbortController(),options={signal:controller.signal};
 let selectedDay=today(),week='',days=[],schedules=[],slots=new Map(),unwatch=[],target=null,pending=null,viewing=null,drag=null,touch=null,raf=0,paint=0,ignoreTouchClick=0,busy=false,disposed=false,syncing=false;
 const eternal=mountEternal(root,request,{getSchedules:()=>schedules,onChange:refresh,colors:palette,defaultColor});
 const stopLocked=locked?mountLocked(root,locked):()=>{};
 const composeColor=$('#task-color'),entryColor=$('.calendar-entry-color');composeColor.value=defaultColor;
 const hours=part('calendar-hours');
 hours.setAttribute('aria-hidden','true');
 for(let slot=0;slot<48;slot++){
  const tick=part('calendar-tick'),label=document.createElement('span');
  label.textContent=hourLabel(slot);tick.append(label);hours.append(tick);
 }
 const clock=part('calendar-gutter');clock.textContent='TIME';
 function say(text=''){message.textContent=text;message.hidden=!text;}
 function controls(){
  const allowed=target&&slots.has(target.day)&&!slots.get(target.day)[target.slot];
  send.disabled=busy||!allowed||!input.value.trim();
  destination.textContent=allowed?dateTime(target.day,target.slot):'Select a free 30-minute slot';
 }
 function recurring(day){
  return schedules.filter(t=>t.days.includes(dateOf(day).getDay())&&localDay(new Date(t.createdAt))<=day&&t.dismissedOn!==day);
 }
 function update(){
  if(disposed||drag||touch)return;
  head.replaceChildren(clock);grid.replaceChildren(hours);trays.replaceChildren(part('calendar-gutter'));
  for(const day of days){
   const active=day===selectedDay,heading=button('','calendar-day');
   for(const {type,value} of weekday.formatToParts(dateOf(day))){
    if(type==='weekday'||type==='day'){const label=part(type==='day'?'calendar-date-number':'calendar-weekday','span');label.textContent=value;heading.append(label);}
   }
   heading.setAttribute('aria-label',weekday.format(dateOf(day)));
   heading.dataset.day=day;heading.setAttribute('aria-pressed',String(active));if(day===today())heading.setAttribute('aria-current','date');head.append(heading);
   const column=part('calendar-column');column.classList.toggle('calendar-active-day',active);
   column.setAttribute('aria-label',dateLabel.format(dateOf(day)));
   const tray=part('calendar-tray');tray.classList.toggle('calendar-active-day',active);
   const entries=slots.get(day),due=recurring(day),scheduled=new Set();
   for(let slot=0;slot<48;slot++){
    const stored=entries?.[slot],task=stored?.eternal?due.find(t=>t.id===stored.id):null;
    const entry=stored;
    const cell=button('','calendar-slot');cell.dataset.day=day;cell.dataset.slot=slot;
    if(entry){cell.classList.add('calendar-filled');scheduled.add(entry.id);cell.style.setProperty('--task-fill',palette[calendarColor(entry.color||task?.color)][1]);}
    cell.classList.toggle('calendar-selected',target?.day===day&&target?.slot===slot);
    cell.disabled=!entries;
    const title=part('calendar-entry','span');title.textContent=task?.body||entry?.body||'';
    cell.setAttribute('aria-label',dateTime(day,slot)+(title.textContent?', '+title.textContent:', free'));
    cell.append(title);column.append(cell);
   }
   for(const task of due){
    if(scheduled.has(task.id))continue;
    const chip=button(task.body,'calendar-chip');chip.dataset.day=day;chip.dataset.eternal=task.id;chip.draggable=true;
    chip.style.setProperty('--task-fill',palette[calendarColor(task.color)][1]);
    chip.setAttribute('aria-pressed',String(pending?.day===day&&pending.entry.id===task.id));chip.title=task.body;tray.append(chip);
   }
   grid.append(column);trays.append(tray);
  }
  controls();
 }
 function queueUpdate(){if(!paint)paint=requestAnimationFrame(()=>{paint=0;update();});}
 function chooseDay(day){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(dateOf(day).getTime()))return;
  selectedDay=day;dateInput.value=day;
  const start=weekOf(day);
  if(start!==week){
   week=start;pending=target=null;unwatch.forEach(stop=>stop());slots=new Map();days=Array.from({length:7},(_,i)=>shift(week,i));
   unwatch=days.map(key=>calendar.watch(key,value=>{if(week!==start||disposed)return;slots.set(key,value);queueUpdate();},()=>{if(week===start&&!disposed)say('Could not load time slots.');}));
  }
  update();
 }
 async function refresh(){
  if(syncing||disposed)return;syncing=true;
  try{
   const r=await request('/api/notes'),data=await r.json();if(!r.ok)throw Error(data.error);
   if(disposed)return;schedules=data.eternalNotes||[];eternal.render();update();
  }catch(error){if(!disposed)say(error.message||'Could not load Permanent Tasks.');}
  finally{syncing=false;}
 }
 async function save(day,change){
  if(busy||disposed)return false;
  busy=true;controls();say();
  try{await calendar.save(day,change);return true;}
  catch(error){if(!disposed)say(error.message||'Could not save your task.');return false;}
  finally{busy=false;if(!disposed)controls();}
 }
 function entryFor(chip){return {day:chip.dataset.day,entry:{id:chip.dataset.eternal,eternal:true,body:chip.textContent}};}
 function cellAt(x,y){return document.elementFromPoint(x,y)?.closest('.calendar-slot');}
 function canDrop(item,cell){return cell&&!cell.disabled&&item?.day===cell.dataset.day&&!slots.get(item.day)?.[cell.dataset.slot];}
 async function place(item,cell){
  if(!canDrop(item,cell)){say('Choose a free slot on the same day.');return;}
  if(await save(item.day,{entry:item.entry,from:item.from??null,to:Number(cell.dataset.slot)})&&!disposed){pending=null;update();}
 }
 function inspect(day,slot,entry){
  viewing={day,slot,entry};
  dialog.querySelector('h2').textContent=dateTime(day,slot);
  dialog.querySelector('p').textContent=(entry.eternal&&recurring(day).find(t=>t.id===entry.id)?.body)||entry.body;
  entryColor.value=calendarColor(entry.color||schedules.find(t=>t.id===entry.id)?.color);
  dialog.querySelector('[data-action="complete"]').hidden=entry.eternal&&(day!==today()||!recurring(day).some(t=>t.id===entry.id));
  dialog.querySelector('[data-action="remove"]').textContent=entry.eternal?'UNSCHEDULE':'REMOVE';
  dialog.showModal();
 }
 dateInput.addEventListener('change',()=>chooseDay(dateInput.value));
 $('.calendar-prev').onclick=()=>chooseDay(shift(selectedDay,-7));
 $('.calendar-next').onclick=()=>chooseDay(shift(selectedDay,7));
 head.onclick=event=>{const day=event.target.closest('button')?.dataset.day;if(day)chooseDay(day);};
 grid.onclick=event=>{
  const cell=event.target.closest('.calendar-slot');if(!cell)return;
  if(pending){void place(pending,cell);return;}
  const {day,slot}=cell.dataset;const entry=slots.get(day)?.[slot];
  if(entry&&cell.classList.contains('calendar-filled'))inspect(day,Number(slot),entry);
  else{
   target={day,slot:Number(slot)};
   grid.querySelector('.calendar-selected')?.classList.remove('calendar-selected');cell.classList.add('calendar-selected');
   say();controls();input.focus({preventScroll:true});
  }
 };
 function selectChip(chip){
  const next=entryFor(chip);pending=pending?.day===next.day&&pending.entry.id===next.entry.id?null:next;
  say(pending?'Select a free slot on '+dateLabel.format(dateOf(next.day))+'.':'');
  for(const node of trays.querySelectorAll('.calendar-chip'))node.setAttribute('aria-pressed',String(!!pending&&node===chip));
 }
 trays.onclick=event=>{const chip=event.target.closest('.calendar-chip');if(chip&&!touch&&performance.now()>=ignoreTouchClick)selectChip(chip);};
 trays.ondragstart=event=>{
  const chip=event.target.closest('.calendar-chip');if(!chip||touch){event.preventDefault();return;}
  drag=entryFor(chip);event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',chip.textContent);
 };
 function highlight(cell){grid.querySelector('.calendar-drop')?.classList.remove('calendar-drop');cell?.classList.add('calendar-drop');}
 grid.ondragover=event=>{const cell=event.target.closest('.calendar-slot');if(canDrop(drag,cell)){event.preventDefault();event.dataTransfer.dropEffect='move';highlight(cell);}else highlight(null);};
 grid.ondragleave=event=>{if(!grid.contains(event.relatedTarget))highlight(null);};
 grid.ondrop=event=>{if(!drag)return;event.preventDefault();const item=drag;drag=null;highlight(null);void place(item,event.target.closest('.calendar-slot'));};
 trays.ondragend=()=>{drag=null;highlight(null);update();};
 function scrollDrag(){
  if(!touch?.ghost)return;
  const bounds=scroller.getBoundingClientRect();
  if(touch.y<bounds.top+24&&touch.y>=bounds.top-35)scroller.scrollTop-=8;
  if(touch.y>bounds.bottom-24&&touch.y<=bounds.bottom+35)scroller.scrollTop+=8;
  const cell=cellAt(touch.x,touch.y);highlight(canDrop(touch.item,cell)?cell:null);
  raf=requestAnimationFrame(scrollDrag);
 }
 trays.onpointerdown=event=>{
  const chip=event.target.closest('.calendar-chip');if(!chip||event.pointerType!=='touch'||touch)return;
  chip.setPointerCapture(event.pointerId);touch={chip,id:event.pointerId,item:entryFor(chip),x:event.clientX,y:event.clientY};
 };
 trays.onpointermove=event=>{
  if(touch?.id!==event.pointerId)return;
  if(!touch.ghost&&Math.hypot(event.clientX-touch.x,event.clientY-touch.y)<7)return;
  if(!touch.ghost){touch.ghost=part('calendar-ghost');touch.ghost.textContent=touch.chip.textContent;document.body.append(touch.ghost);raf=requestAnimationFrame(scrollDrag);}
  touch.x=event.clientX;touch.y=event.clientY;touch.ghost.style.transform='translate('+touch.x+'px,'+touch.y+'px)';
 };
 function endTouch(event){
  if(touch?.id!==event.pointerId)return;
  const dragTouch=touch;touch=null;cancelAnimationFrame(raf);highlight(null);
  if(!dragTouch.ghost)return;
  dragTouch.ghost.remove();
  // Ignore the synthetic click that follows a drag on some touch browsers.
  ignoreTouchClick=performance.now()+350;
  queueUpdate();
  if(event.type==='pointerup')void place(dragTouch.item,cellAt(event.clientX,event.clientY));
 }
 trays.onpointerup=trays.onpointercancel=endTouch;
 dialog.onclick=async event=>{
  const action=event.target.closest('[data-action]')?.dataset.action;if(!action||!viewing)return;
  const {day,slot,entry}=viewing;dialog.close();
  if(action==='close')return;
  if(action==='move'){pending={day,from:slot,entry};say('Choose a new free time on '+dateLabel.format(dateOf(day))+'.');return;}
  if(action==='complete'&&entry.eternal){
   const id=entry.id;
   const response=await request('/api/eternal',{method:'PATCH',body:JSON.stringify({id,dismiss:true,occurrenceId:'eternal:'+id+':'+day,completedOn:day})});
   if(!response.ok){say((await response.json()).error||'Could not complete the task.');return;}
   await refresh();
  }
  await save(day,{entry,from:slot});
 };
 entryColor.onchange=async()=>{
  if(!viewing)return;
  const {day,slot,entry}=viewing;
  const color=calendarColor(entryColor.value);
  if(await save(day,{entry:{...entry,color},from:slot,to:slot})&&dialog.open)dialog.close();
 };
 input.oninput=controls;
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();input.form.requestSubmit();}};
 input.form.onsubmit=async event=>{
  event.preventDefault();const body=input.value.trim();if(send.disabled||!body||!target)return;
  const success=await save(target.day,{entry:{id:crypto.randomUUID(),body,color:calendarColor(composeColor.value)},to:target.slot});
  if(success&&!disposed&&input.value.trim()===body){input.value='';target=null;update();}
 };
 const reload=()=>{if(visible&&!document.hidden)void refresh();};
 window.addEventListener('focus',reload,options);
 window.addEventListener('temponotes-visibility',e=>{visible=e.detail!==false;reload();},options);
 document.addEventListener('visibilitychange',reload,options);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pending&&!dialog.open){pending=null;say();update();}},options);
 chooseDay(selectedDay);scroller.scrollTop=(grid.querySelector('[data-slot="16"]')?.offsetTop||0)-6;
 void refresh();const sync=setInterval(()=>{if(!drag&&!touch&&!dialog.open)reload();},30000);
 return ()=>{disposed=true;clearInterval(sync);cancelAnimationFrame(raf);cancelAnimationFrame(paint);touch?.ghost?.remove();controller.abort();unwatch.forEach(stop=>stop());eternal.dispose();stopLocked();root.replaceChildren();};
}
