import {localDay} from './eternal.mjs';
import {mountEternal} from './eternal-ui.js';
import {mountLocked} from './locked-ui.js';
import {daySlots,SLOTS_PER_DAY,slotTime as hourLabel} from './calendar-store.mjs';
import {confirmDelete} from './confirm-delete.js';

const shift=(day,by)=>{const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+by);return localDay(d);};
const weekOf=day=>shift(day,-(new Date(day+'T12:00:00').getDay()+6)%7);
const monthOf=day=>day.slice(0,7);
const weekday=new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric'});
const dateLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'});
const monthLabel=new Intl.DateTimeFormat('en-GB',{month:'long'});
const dateOf=day=>new Date(day+'T12:00:00');
const clockLabel=(hour,minute)=>minute===0?String(hour%12||12):(hour===0?'00':hour%12||12)+':'+String(minute).padStart(2,'0');
const times=Array.from({length:SLOTS_PER_DAY+1},(_,slot)=>clockLabel(Math.floor(slot/2),slot%2*30));
const tickLabel=slot=>slot%2||slot===0?'':times[slot];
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
const closeIcon='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

function mountTemporaryNote(dialog,calendar,options){
 const {signal}=options,field=dialog.querySelector('textarea'),status=dialog.querySelector('[role=status]');
 const toggle=button('','temporary-note-toggle');
 toggle.title='Temporary note';
 toggle.setAttribute('aria-label',toggle.title);
 toggle.setAttribute('aria-haspopup','dialog');
 toggle.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M5 3h14a1 1 0 0 1 1 1v11l-6 6H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 21v-6h6M8 8h8M8 12h5"/></svg>';
 document.querySelector('#notes-navigation .plan-link')?.before(toggle);
 let day=today(),dirty=false,saving=false,saveTimer,midnightTimer,expired;
 function purge(oldDay){
  if(expired===oldDay)return;
  expired=oldDay;
  calendar.saveTemporary(oldDay,'').then(()=>{if(expired===oldDay)expired=null;},()=>{
   if(!signal.aborted)status.textContent='Could not clear the old note. Will retry when online.';
  });
 }
 function checkDay(){
  const now=new Date(),date=localDay(now);
  if(day!==date){
   const old=day;day=date;dirty=false;clearTimeout(saveTimer);
   field.value='';status.textContent='';purge(old);
  }
  clearTimeout(midnightTimer);
  const midnight=new Date(now);midnight.setHours(24,0,0,0);
  midnightTimer=setTimeout(checkDay,midnight-now+10);
 }
 async function flush(){
  if(signal.aborted||saving||!dirty)return;
  checkDay();if(!dirty)return;
  const writing=day;
  saving=true;dirty=false;
  try{
   await calendar.saveTemporary(writing,field.value);
   if(writing===day&&!dirty)status.textContent='';
  }catch{
   if(writing===day){
    dirty=true;status.textContent='Not saved. Retrying…';
    clearTimeout(saveTimer);saveTimer=setTimeout(flush,5000);
    return;
   }
  }finally{saving=false;}
  if(dirty)void flush();
 }
 checkDay();
 const stop=calendar.watchTemporary(note=>{
  checkDay();
  if(note?.day<day)purge(note.day);
  if(dirty||saving)return;
  field.disabled=false;
  const text=note?.day===day?note.text:'';
  if(field.value!==text)field.value=text;
 },()=>{status.textContent='Could not load the note. Reload to try again.';});
 toggle.onclick=()=>{checkDay();dialog.showModal();field.focus();};
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclose=flush;
 field.onbeforeinput=checkDay;
 field.oninput=()=>{
  dirty=true;status.textContent='Saving…';
  clearTimeout(saveTimer);saveTimer=setTimeout(flush,250);
 };
 window.addEventListener('focus',checkDay,options);
 window.addEventListener('online',()=>{
  if(expired){const old=expired;expired=null;purge(old);}
  void flush();
 },options);
 document.addEventListener('visibilitychange',()=>{checkDay();if(document.hidden)void flush();},options);
 signal.addEventListener('abort',()=>{
  clearTimeout(saveTimer);clearTimeout(midnightTimer);stop();field.value='';toggle.remove();
 },{once:true});
}

export function mount(root,request,{visible=true,locked,calendar,watchSchedules}={}){
 root.innerHTML=`
 <div class="temponote-workspace notes-only task-calendar"><main class="app">
  <h1 class="sr-only">IMEROLOGIO</h1>
  <div class="note-tools"></div>
  <dialog class="temporary-note" aria-labelledby="temporary-note-title">
   <header><h2 id="temporary-note-title">Temporary note</h2>
    <button type="button" aria-label="Close temporary note">${closeIcon}</button></header>
   <p>Clears at midnight. <span role="status"></span></p>
   <textarea aria-labelledby="temporary-note-title" maxlength="100000" autocomplete="off" disabled></textarea>
  </dialog>
  <div class="calendar-controls">
   <button type="button" class="calendar-prev" aria-label="Previous week"></button>
   <button id="calendar-date" type="button" aria-haspopup="dialog" aria-controls="calendar-picker"></button>
   <button type="button" class="calendar-next" aria-label="Next week"></button>
  </div>
  <dialog id="calendar-picker" class="delete-confirm calendar-picker" aria-label="Choose calendar date">
   <button type="button" class="calendar-popup-close" aria-label="Close date picker">${closeIcon}</button>
   <div class="calendar-picker-controls">
    <button type="button" data-month-step="-1" aria-label="Previous month"></button>
    <select aria-label="Month"></select>
    <input type="number" aria-label="Year" min="1000" max="9999">
    <button type="button" data-month-step="1" aria-label="Next month"></button>
   </div>
   <div class="calendar-picker-grid"></div>
  </dialog>
  <div class="calendar-scroll" tabindex="0" aria-label="30-minute time slots"><div class="calendar-dates" aria-label="Days of the week"></div><div class="calendar-grid"></div></div>
  <p class="calendar-message" role="status" hidden></p>
  <dialog class="delete-confirm calendar-editor" aria-labelledby="calendar-editor-title">
   <h2 id="calendar-editor-title">Write a task</h2>
   <form class="calendar-compose"><div class="calendar-write"><label class="sr-only" for="note">Write a task</label>
    <textarea id="note" maxlength="10000" rows="2"></textarea>
    <small class="calendar-destination" aria-live="polite"></small></div>
    <label class="sr-only" for="task-color">Task color</label><select id="task-color">${colorOptions}</select>
    <div class="calendar-actions"><button type="button" class="calendar-cancel">CANCEL</button><button class="send" type="submit" disabled aria-label="Add task to calendar">ADD TASK</button></div>
    <p class="calendar-editor-error" role="alert" hidden></p>
   </form>
  </dialog>
  <dialog class="delete-confirm calendar-overlap" aria-labelledby="calendar-overlap-title">
   <button type="button" class="calendar-popup-close" aria-label="Close overlapping tasks">${closeIcon}</button>
   <h2 id="calendar-overlap-title"></h2><ul></ul>
  </dialog>
  <dialog class="delete-confirm calendar-details" aria-labelledby="calendar-details-title">
   <button type="button" class="calendar-popup-close" data-action="close" aria-label="Close task">${closeIcon}</button>
   <h2 id="calendar-details-title"></h2><label class="sr-only" for="calendar-edit-text">Task text</label>
   <textarea id="calendar-edit-text" maxlength="10000" rows="3" required></textarea><p class="calendar-duration"></p>
   <section class="calendar-times" hidden>
    <label>Start<select id="calendar-start"></select></label>
    <label>End<select id="calendar-end"></select></label>
   </section>
   <label>Color <select class="calendar-entry-color">${colorOptions}</select></label><div>
   <button type="button" data-action="delete">DELETE</button>
   </div><p class="calendar-edit-error" role="alert" hidden></p>
  </dialog>
 </main></div>`;
 const $=s=>root.querySelector(s),dateButton=$('#calendar-date'),head=$('.calendar-dates'),grid=$('.calendar-grid'),scroller=$('.calendar-scroll'),editor=$('.calendar-editor');
 const picker=$('#calendar-picker'),pickerDays=$('.calendar-picker-grid'),pickerMonth=picker.querySelector('select'),pickerYear=picker.querySelector('input');
 pickerMonth.innerHTML=Array.from({length:12},(_,i)=>`<option value="${i}">${monthLabel.format(new Date(2026,i,1))}</option>`).join('');
 const input=$('#note'),send=$('.send'),destination=$('.calendar-destination'),message=$('.calendar-message'),dialog=$('.calendar-details');
 const editText=$('#calendar-edit-text'),editError=$('.calendar-edit-error');
 const timeFields=$('.calendar-times'),startField=$('#calendar-start'),endField=$('#calendar-end');
 let editTimer,labelFrame=0;
 const overlap=$('.calendar-overlap'),overlapList=overlap.querySelector('ul');
 const controller=new AbortController(),options={signal:controller.signal};
 let selectedDay=today(),week='',days=[],schedules=[],slots=new Map(),unwatch=[],target=null,viewing=null,drag=null,touch=null,resize=null,paint=0,ignoreTouchClick=0,creating=false,disposed=false,syncing=false;
 const eternal=mountEternal(root,request,{getSchedules:()=>schedules,onChange:watchSchedules?()=>{}:refresh,colors:palette,defaultColor});
 const stopLocked=locked?mountLocked(document.getElementById('notes-navigation')||root,locked):()=>{};
 mountTemporaryNote($('.temporary-note'),calendar,options);
 const pendingLabels=new Set();
 function fitLabels(){
  if(!pendingLabels.size||labelFrame||!visible||disposed)return;
  labelFrame=requestAnimationFrame(()=>{
   labelFrame=0;
   if(!visible||disposed)return;
   const labels=[];
   for(const column of pendingLabels){
    if(column.clientWidth)labels.push(...column.querySelectorAll('.calendar-entry:not(.calendar-stack .calendar-entry),.calendar-entry-preview'));
   }
   pendingLabels.clear();
   for(const label of labels)label.style.removeProperty('font-size');
   const fitted=[];
   for(const label of labels){
    const style=getComputedStyle(label);
    const height=parseFloat(style.maxHeight);
    if(height<=0)continue;
    const lineHeight=parseFloat(style.lineHeight);
    const fit=Math.max(1,Math.floor(height/lineHeight));
    const textHeight=label.scrollHeight;
    const size=textHeight>fit*lineHeight+1?lineHeight*Math.max(.65,fit*lineHeight/textHeight):lineHeight;
    fitted.push([label,size<lineHeight?size:0,Math.floor(height/size)]);
   }
   for(const [label,size,lines] of fitted){
    if(size)label.style.fontSize=size+'px';
    label.style.setProperty('--entry-lines',lines);
   }
  });
 }
 const labelObserver=new ResizeObserver(entries=>{
  for(const entry of entries)if(entry.contentRect.width)pendingLabels.add(entry.target);
  fitLabels();
 });
 const hidePastKey='danki:calendar-hide-past';
 let hidePast=true;
 try{hidePast=localStorage.getItem(hidePastKey)!=='off';}catch{}
 const pastToggle=button('HIDE PAST','calendar-past-toggle');
 pastToggle.setAttribute('aria-pressed',String(hidePast));
 pastToggle.title='Hide earlier days in the current week';
 const dayToggle=button('DAY','calendar-day-toggle');
 const dayKey='danki:calendar-day-view',dayDuration=48*60*60*1000;
 let dayView=null,dayTimer;
 try{
  const saved=JSON.parse(sessionStorage.getItem(dayKey));
  if(saved&&/^\d{4}-\d{2}-\d{2}$/.test(saved.previous)&&Number.isFinite(saved.until))dayView=saved;
 }catch{}
 function setDayView(view){
  clearTimeout(dayTimer);
  dayView=view;
  dayToggle.setAttribute('aria-pressed',String(!!view));
  try{
   if(view)sessionStorage.setItem(dayKey,JSON.stringify(view));
   else sessionStorage.removeItem(dayKey);
  }catch{}
  if(view)dayTimer=setTimeout(()=>update(),Math.max(0,view.until-Date.now()));
 }
 function restoreDays(){
  const previous=dayView.previous;
  setDayView(null);
  chooseDay(previous);
 }
 dayToggle.onclick=()=>{
  if(dayView)return restoreDays();
  setDayView({previous:selectedDay,until:Date.now()+dayDuration});
  chooseDay(today());
 };
 $('.note-tools').append(pastToggle,dayToggle);
 controller.signal.addEventListener('abort',()=>clearTimeout(dayTimer),{once:true});
 const trash=part('calendar-trash');
 trash.setAttribute('role','img');trash.setAttribute('aria-label','Drag a task here to delete it');trash.title='Drag a task here to delete it';
 trash.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg>';
 pastToggle.before(trash);
 pastToggle.onclick=()=>{
  hidePast=!hidePast;pastToggle.setAttribute('aria-pressed',String(hidePast));
  try{localStorage.setItem(hidePastKey,hidePast?'on':'off');}catch{}
  update();
 };
 const composeColor=$('#task-color'),entryColor=$('.calendar-entry-color');composeColor.value=defaultColor;
 const hours=part('calendar-hours');
 hours.setAttribute('aria-hidden','true');
 for(let slot=0;slot<=SLOTS_PER_DAY;slot++){
  const tick=part('calendar-tick');
  if(slot<SLOTS_PER_DAY){
   const label=document.createElement('span');
   label.textContent=tickLabel(slot);tick.append(label);
  }
  hours.append(tick);
 }
 const gutter=part('calendar-gutter'),weatherButton=button('—°C','calendar-weather'),weatherLink=part('sr-only calendar-weather-credit','a');
 weatherButton.setAttribute('aria-label','Jump to the current time and show today’s temperature');
 weatherButton.title='Jump to the current time';
 weatherLink.hidden=true;weatherLink.href='https://open-meteo.com/en/license';
 weatherLink.target='_blank';weatherLink.rel='noopener noreferrer';
 weatherLink.textContent='Forecast by Open-Meteo';
 weatherLink.title='Open-Meteo forecast · median of today’s hourly temperatures, rounded';
 gutter.append(weatherButton,weatherLink);
 const oneDay=matchMedia('(max-width:700px)');
 const phone=matchMedia('(max-width:700px), (pointer:coarse) and (max-height:550px)');
 let weather,weatherIdle=false;
 async function loadWeather(prompt=false){
  if(!visible||disposed||document.hidden)return;
  try{
   weather??=import('./weather.mjs?v=PRIVATE_RELEASE').then(module=>module.attachWeather(weatherButton,weatherLink,options.signal));
   const refresh=await weather;
   if(visible&&!disposed&&!document.hidden)await refresh(prompt);
  }catch{weather=null;}
 }
 function scheduleWeather(){
  if(weatherIdle||!visible||disposed||document.hidden)return;
  weatherIdle=true;
  const idle=()=>{weatherIdle=false;void loadWeather();};
  if(window.requestIdleCallback)requestIdleCallback(idle,{timeout:1500});
  else setTimeout(idle,300);
 }
 weatherButton.onclick=()=>{
  const day=today();
  initialScroll=false;
  if(day!==selectedDay)chooseDay(day,false);
  markCurrentTime();
  const tick=hours.children[markedSlot+(new Date().getMinutes()>=30?1:0)];
  if(tick){
   const top=tick.getBoundingClientRect().top-scroller.getBoundingClientRect().top+scroller.scrollTop-head.offsetHeight-12;
   scroller.scrollTo({top,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  }
  if(weatherLink.hidden)void loadWeather(true);
 };
 let clockTimer,markedDay=selectedDay,markedSlot=-1;
 function markCurrentTime(){
  clearTimeout(clockTimer);
  if(disposed||!visible||document.hidden)return;
  const now=new Date(),date=localDay(now),slot=now.getHours()*2;
  if(markedSlot!==slot){
   if(markedSlot>=0){
    hours.children[markedSlot].classList.remove('calendar-current-tick');
    hours.children[markedSlot].firstElementChild.textContent=tickLabel(markedSlot);
   }
   hours.children[slot].classList.add('calendar-current-tick');
   markedSlot=slot;
   if(document.readyState==='complete')scheduleWeather();
  }
  hours.children[slot].firstElementChild.textContent=times[slot];
  if(markedDay!==date){
   const followToday=selectedDay===markedDay&&!editor.open&&!dialog.open&&!overlap.open&&!picker.open&&!drag&&!touch&&!resize;
   markedDay=date;
   if(dayView||followToday)chooseDay(date);
   else queueUpdate();
  }
  if(dayView&&Date.now()>=dayView.until)update();
  const elapsed=now.getSeconds()*1000+now.getMilliseconds();
  clockTimer=setTimeout(markCurrentTime,60_000-elapsed+50);
 }
 function say(text=''){
  const alert=$('.calendar-editor-error');alert.textContent=editor.open?text:'';alert.hidden=!alert.textContent;
  message.textContent=editor.open?'':text;message.hidden=!message.textContent;
 }
 function controls(){
  const allowed=loadedSchedules&&target&&displayed.has(target.day)&&!displayed.get(target.day)[target.slot];
  send.disabled=creating||!allowed||!input.value.trim();
  destination.textContent=allowed?dateTime(target.day,target.slot):'Select a free 30-minute slot';
 }
 function recurring(day){
  const weekday=dateOf(day).getDay();
  const due=[];
  for(const task of schedules){
   if(localDay(new Date(task.createdAt))>day||task.dismissedOn===day)continue;
   const [length,startSlot]=task.past?.[day]??[task.days.includes(weekday)?task.durations?.[weekday]||1:0,task.startSlot];
   if(length)due.push({task,length,startSlot});
  }
  return due.sort((a,b)=>a.task.createdAt-b.task.createdAt||a.task.id.localeCompare(b.task.id))
   .map(({task,length,startSlot})=>({id:task.id,body:task.body,eternal:true,origin:day,length,startSlot}));
 }
 const displayed=new Map(),columns=new Map(),headings=new Map(),dirty=new Set(),dueByDay=new Map();
 let initialScroll=true,prepared=visible;
 function dueOn(day){
  if(!dueByDay.has(day))dueByDay.set(day,recurring(day));
  return dueByDay.get(day);
 }
 function taskText(entry){
  return entry.customBody?entry.body:(entry.eternal&&schedules.find(task=>task.id===entry.id)?.body)||entry.body;
 }
 function scrollToTasks(){
  const entries=displayed.get(selectedDay);
  if(!entries||!loadedSchedules||!initialScroll)return;
  const saved=slots.get(selectedDay),slot=Object.keys(saved).find(key=>key!=='relocated')??16;
  const cell=grid.querySelector(`.calendar-active-day [data-slot="${slot}"]`);
  if(cell){scroller.scrollTop=Math.max(0,cell.offsetTop-6);initialScroll=false;}
 }
 let dragAcross=false,sourceColumn=null;
 function mountWeek(){
  const headers=document.createDocumentFragment(),body=document.createDocumentFragment();
  labelObserver.disconnect();pendingLabels.clear();
  columns.clear();headings.clear();dirty.clear();displayed.clear();dueByDay.clear();
  headers.append(gutter);body.append(hours);
  for(const day of days){
   const heading=button('','calendar-day');
   for(const {type,value} of weekday.formatToParts(dateOf(day))){
    if(type==='weekday'||type==='day'){const label=part(type==='day'?'calendar-date-number':'calendar-weekday','span');label.textContent=value;heading.append(label);}
   }
   heading.setAttribute('aria-label',weekday.format(dateOf(day)));
   heading.dataset.day=day;headings.set(day,heading);headers.append(heading);
   const column=part('calendar-column'),label=dateLabel.format(dateOf(day));
   column.setAttribute('aria-label',label);columns.set(day,{column,label});body.append(column);dirty.add(day);
   labelObserver.observe(column);
  }
  head.replaceChildren(headers);
  // Keep the browser's drag source and touch capture connected until release.
  if(sourceColumn){
   sourceColumn.hidden=true;
   for(const node of [...grid.children])if(node!==sourceColumn)node.remove();
   grid.append(body);
  }else grid.replaceChildren(body);
 }
 function update(prepareHidden=false){
  if(disposed||(!visible&&!prepareHidden)||((drag||touch)&&!dragAcross)||resize)return;
  if(dayView&&Date.now()>=dayView.until)return restoreDays();
  const current=today();
  const month=monthOf(selectedDay);
  const cutoff=hidePast&&week===weekOf(current)&&month===monthOf(current)?current:null;
  if(cutoff&&selectedDay<cutoff){selectedDay=cutoff;initialScroll=true;}
  const dateText=dateLabel.format(dateOf(selectedDay));
  if(dateButton.textContent!==dateText){
   dateButton.textContent=dateText;dateButton.setAttribute('aria-label','Choose calendar date, '+dateText);
  }
  let visibleDays=0;
  for(const [day,heading] of headings){
   const active=day===selectedDay;
   const hidden=dayView?day!==selectedDay:monthOf(day)!==month||(cutoff!==null&&day<cutoff);
   if(!hidden)visibleDays++;
   if(heading.hidden!==hidden)heading.hidden=hidden;
   if(heading.getAttribute('aria-pressed')!==String(active))heading.setAttribute('aria-pressed',String(active));
   if(day===current){
    if(!heading.hasAttribute('aria-current'))heading.setAttribute('aria-current','date');
   }else heading.removeAttribute('aria-current');
   const {column}=columns.get(day);
   if(column.hidden!==hidden)column.hidden=hidden;
   column.classList.toggle('calendar-active-day',active);
  }
  $('.app').style.setProperty('--calendar-days',visibleDays||7);
  for(const day of dirty){
   const {column,label}=columns.get(day);
   if(column===sourceColumn||column.hidden||(oneDay.matches&&day!==selectedDay))continue;
   const fragment=document.createDocumentFragment();
   const saved=slots.get(day),entries=saved?daySlots(saved,dueOn(day),day):null;
   if(entries)displayed.set(day,entries);
   for(let slot=0;slot<SLOTS_PER_DAY;){
    const records=entries?.[slot],stack=records?.length>1,entry=records?.[0]?.entry;
    const task=entry?.eternal?schedules.find(t=>t.id===entry.id):null;
    let rows=1;
    if(records)while(slot+rows<SLOTS_PER_DAY&&entries[slot+rows]?.length===records.length&&records.every((r,i)=>r===entries[slot+rows][i]))rows++;
    const cell=button('','calendar-slot');cell.dataset.day=day;cell.dataset.slot=slot;
    if(entry){
     cell.classList.add('calendar-filled');cell.classList.toggle('calendar-stack',stack);cell.draggable=true;
     cell.style.setProperty('--task-fill',palette[calendarColor(entry.color||task?.color)][1]);
     cell.style.setProperty('--task-length',rows);
     if(rows===1)cell.classList.add('calendar-half-hour');
     const ends={top:slot===records[0].start,bottom:slot+rows===records[0].start+(entry.length||1)};
     for(const edge of ['top','bottom'].filter(edge=>stack||ends[edge])){
      const handle=part('calendar-resize','span');handle.dataset.edge=edge;handle.setAttribute('aria-hidden','true');cell.append(handle);
     }
    }
    cell.classList.toggle('calendar-selected',target?.day===day&&target?.slot===slot);
    cell.disabled=!entries||!loadedSchedules;
    const titles=stack?records.map(({entry})=>taskText(entry)):[];
    const text=stack?titles.join(' + '):entry?taskText(entry):'';
    cell.setAttribute('aria-label',label+' · '+hourLabel(slot)+(text?', '+text:', free'));
    if(text){
     const title=part('calendar-entry','span');
     if(stack){
      title.style.setProperty('--stack-size',titles.length);
      titles.forEach((value,i)=>{
       if(i){const plus=part('calendar-entry-plus','span');plus.textContent='+';title.append(plus);}
       const preview=part('calendar-entry-preview','span');preview.textContent=value;title.append(preview);
      });
     }else title.textContent=text;
     const range=part('calendar-range','small');
     const start=stack?slot:records[0].start,end=stack?slot+rows:start+(entry.length||1);
     range.textContent=times[start]+' – '+times[end];
     cell.append(title,range);
    }
    fragment.append(cell);slot+=rows;
   }
   column.replaceChildren(fragment);
   pendingLabels.add(column);
   dirty.delete(day);
  }
  controls();
  if(visible){scrollToTasks();fitLabels();}
 }
 function queueUpdate(){
  if(disposed||paint)return;
  if(visible){
   paint=requestAnimationFrame(()=>{paint=0;update();});
   return;
  }
  // Prepare the first grid once during idle time. Later hidden changes wait for the user to return.
  if(prepared||!loadedSchedules||!slots.has(selectedDay)||!window.requestIdleCallback)return;
  prepared=true;
  window.requestIdleCallback(()=>{
   if(!disposed&&!visible&&!document.hidden)update(true);
  });
 }
 function chooseDay(day,scrollToStart=true){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(dateOf(day).getTime()))return;
  if(dayView&&day!==today())setDayView(null);
  if(selectedDay!==day)initialScroll=scrollToStart;
  selectedDay=day;
  const start=weekOf(day);
  if(start!==week){
   week=start;target=null;unwatch.forEach(stop=>stop());slots=new Map();days=Array.from({length:7},(_,i)=>shift(week,i));mountWeek();
   unwatch=days.map(key=>calendar.watch(key,value=>{if(week!==start||disposed)return;slots.set(key,value);dirty.add(key);queueUpdate();},()=>{if(week===start&&!disposed)say('Could not load time slots.');}));
  }
  update();
 }
 let loadedSchedules=false;
 function setSchedules(next){
  if(disposed||(loadedSchedules&&JSON.stringify(schedules)===JSON.stringify(next)))return;
  loadedSchedules=true;schedules=next;dueByDay.clear();days.forEach(day=>dirty.add(day));eternal.render();queueUpdate();
 }
 async function refresh(){
  if(syncing||disposed)return;syncing=true;
  try{
   const r=await request('/api/notes'),data=await r.json();if(!r.ok)throw Error(data.error);
   setSchedules(data.eternalNotes||[]);
  }catch(error){if(!disposed)say(error.message||'Could not load Permanent Tasks.');}
  finally{syncing=false;}
 }
 async function save(change){
  if(disposed)return false;
  say();
  try{
   const days=new Set((change.changes||[change]).flatMap(c=>[c.from?.day,c.to?.day]).filter(Boolean));
   const due=Object.fromEntries([...days].map(day=>[day,dueOn(day)]));
   await calendar.save({...change,due});return true;
  }
  catch(error){if(!disposed)say(error.message||'Could not save your task.');return false;}
 }
 function point(cell,y){
  if(y===undefined)return {day:cell.dataset.day,slot:Number(cell.dataset.slot)};
  const bounds=cell.parentElement.getBoundingClientRect();
  return {day:cell.dataset.day,slot:Math.max(0,Math.min(SLOTS_PER_DAY-1,Math.floor((y-bounds.top)/bounds.height*SLOTS_PER_DAY)))};
 }
 function entryFor(cell){
  const from=point(cell),records=displayed.get(from.day)?.[from.slot];
  return records?.length?{from,members:records}:null;
 }
 function cellAt(x,y){return document.elementFromPoint(x,y)?.closest('.calendar-slot');}
 function moveGroup(item,to){
  const delta=to.slot-item.from.slot;
  return item.members.map(({start,entry})=>({entry,from:{day:item.from.day,slot:start},to:{day:to.day,slot:start+delta}}));
 }
 function canDrop(item,cell,y){
  if(!item||!cell||cell.disabled)return false;
  const delta=point(cell,y).slot-item.from.slot;
  return item.members.every(({start,entry})=>start+delta>=0&&start+delta+(entry.length||1)<=SLOTS_PER_DAY);
 }
 async function place(item,cell,y){
  if(!canDrop(item,cell,y)){say('Choose a time within the same day.');return;}
  const to=point(cell,y);
  if(to.day===item.from.day&&to.slot===item.from.slot){say();return;}
  if(overlap.open)overlap.close();
  await save({changes:moveGroup(item,to)});
 }
 async function deleteDragged(item){
  const message=item.members.length===1?'Are you sure you want to delete this task?':'Are you sure you want to delete these '+item.members.length+' tasks?';
  if(!await confirmDelete(message,options.signal))return;
  if(overlap.open)overlap.close();
  return save({changes:item.members.map(({start,entry})=>({entry,from:{day:item.from.day,slot:start},skipOccurrence:!!entry.eternal}))});
 }
 function duration(entry){
  const minutes=(entry.length||1)*30,hours=Math.floor(minutes/60),rest=minutes%60;
  return [hours&&hours+' h',rest&&rest+' min'].filter(Boolean).join(' ');
 }
 function showTimes(){
  if(!viewing)return;
  const {day,slot,entry}=viewing;
  dialog.querySelector('h2').textContent=phone.matches?dateLabel.format(dateOf(day)):dateTime(day,slot);
  dialog.querySelector('.calendar-duration').textContent='Duration · '+duration(entry);
  timeFields.hidden=!phone.matches;
  if(timeFields.hidden)return;
  if(!startField.length){
   for(let i=0;i<=SLOTS_PER_DAY;i++){
    const label=i===SLOTS_PER_DAY?'Midnight':(i===1?'12:30':times[i])+(i<24?' AM':' PM');
    if(i<SLOTS_PER_DAY)startField.add(new Option(label,i));
    if(i>0)endField.add(new Option(label,i));
   }
  }
  startField.value=slot;endField.value=slot+(entry.length||1);
  for(const option of endField.options)option.disabled=Number(option.value)<=slot;
 }
 phone.addEventListener('change',showTimes,options);
 function inspect(day,slot,entry){
  viewing={day,slot,entry,body:taskText(entry)};
  showTimes();
  editText.value=viewing.body;editError.hidden=true;
  entryColor.value=calendarColor(entry.color||schedules.find(t=>t.id===entry.id)?.color);
  dialog.querySelector('[data-action="delete"]').title=entry.eternal?'Delete this occurrence':'Delete task';
  dialog.showModal();
 }
 const overlapEntries=new WeakMap();
 function showOverlap(day,slot,records){
  overlap.querySelector('h2').textContent=records.length+' tasks · '+dateTime(day,slot);
  overlapList.replaceChildren();
  for(const {entry,start} of records){
   const li=document.createElement('li');
   const row=button(taskText(entry)+' · '+duration(entry),'calendar-overlap-task');
   row.draggable=true;overlapEntries.set(row,{from:{day,slot:start},members:[{entry,start}]});
   row.onclick=()=>{if(performance.now()>=ignoreTouchClick){overlap.close();inspect(day,start,entry);}};
   li.append(row);overlapList.append(li);
  }
  overlap.show();
 }
 overlap.querySelector('.calendar-popup-close').onclick=()=>overlap.close();
 let pickerDate;
 function renderPicker(){
  const year=pickerDate.getFullYear(),month=pickerDate.getMonth(),first=(pickerDate.getDay()+6)%7;
  pickerYear.value=year;pickerMonth.value=month;
  picker.querySelector('[data-month-step="-1"]').disabled=year===1000&&month===0;
  picker.querySelector('[data-month-step="1"]').disabled=year===9999&&month===11;
  const cells=document.createDocumentFragment(),current=today();
  for(const name of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']){
   const label=part('calendar-picker-weekday','span');label.textContent=name;cells.append(label);
  }
  const count=new Date(year,month+1,0).getDate();
  for(let n=1;n<=count;n++){
   const key=localDay(new Date(year,month,n)),cell=button(String(n),'calendar-picker-day');
   cell.dataset.day=key;cell.setAttribute('aria-label',dateLabel.format(dateOf(key)));
   if(n===1)cell.style.gridColumnStart=String(first+1);
   if(key===selectedDay)cell.setAttribute('aria-pressed','true');
   if(key===current)cell.setAttribute('aria-current','date');
   cells.append(cell);
  }
  pickerDays.replaceChildren(cells);
 }
 dateButton.onclick=()=>{
  pickerDate=dateOf(monthOf(selectedDay)+'-01');renderPicker();picker.showModal();
  pickerDays.querySelector('[aria-pressed="true"]')?.focus();
 };
 pickerMonth.onchange=()=>{pickerDate.setMonth(Number(pickerMonth.value));renderPicker();};
 pickerYear.onchange=()=>{
  if(pickerYear.value&&pickerYear.validity.valid)pickerDate.setFullYear(Number(pickerYear.value));
  renderPicker();
 };
 picker.onclick=event=>{
  const control=event.target.closest('button');
  if(!control)return;
  if(control.dataset.monthStep){pickerDate.setMonth(pickerDate.getMonth()+Number(control.dataset.monthStep));renderPicker();return;}
  if(control.dataset.day)chooseDay(control.dataset.day);
  picker.close();dateButton.focus();
 };
 function changeWeek(direction,whileDragging=false){
  const monthDays=days.filter(day=>monthOf(day)===monthOf(selectedDay));
  const adjacent=shift(direction<0?monthDays[0]:monthDays.at(-1),direction);
  if(whileDragging){chooseDay(adjacent,false);return;}
  const sameWeekday=shift(selectedDay,7*direction);
  chooseDay(weekOf(adjacent)===weekOf(sameWeekday)&&monthOf(adjacent)===monthOf(sameWeekday)?sameWeekday:adjacent);
 }
 $('.calendar-prev').onclick=()=>changeWeek(-1);
 $('.calendar-next').onclick=()=>changeWeek(1);
 head.onclick=event=>{const day=event.target.closest('button')?.dataset.day;if(day)chooseDay(day);};
 grid.onclick=event=>{
  const cell=event.target.closest('.calendar-slot');if(!cell||performance.now()<ignoreTouchClick)return;
  if(overlap.open)overlap.close();
  const {day,slot}=cell.dataset,records=displayed.get(day)?.[slot];
  if(records?.length>1)showOverlap(day,Number(slot),records);
  else if(records?.length)inspect(day,records[0].start,records[0].entry);
  else{
   target={day,slot:Number(slot)};
   grid.querySelector('.calendar-selected')?.classList.remove('calendar-selected');cell.classList.add('calendar-selected');
   editor.showModal();say();controls();input.focus();
  }
 };
 document.addEventListener('dragstart',event=>{
  const cell=event.target.closest('.calendar-filled,.calendar-overlap-task');if(!cell)return;
  if(touch||resize){event.preventDefault();return;}
  drag=overlapEntries.get(cell)||entryFor(cell);
  if(!drag)return;
  drag.source=cell;
  event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',cell.textContent);
 },options);
 const dropPreview=part('calendar-drop-preview');
 dropPreview.setAttribute('aria-hidden','true');
 let previewStart=-1,previewEnd=-1;
 // On a phone, keep the half-hour under the finger attached to the same part of the task.
 function touchTarget(state,x,y){
  if(!state.anchor)return {cell:cellAt(x,y),y};
  const {offset,min,max}=state.anchor;
  const column=columns.get(selectedDay)?.column,cell=column?.firstElementChild;
  if(!cell||!column.clientHeight||y<head.getBoundingClientRect().bottom||y>scroller.getBoundingClientRect().bottom)return {cell:null,y};
  const rect=column.getBoundingClientRect(),row=rect.height/SLOTS_PER_DAY;
  const slot=Math.max(min,Math.min(max,Math.round((y-rect.top-offset)/row)));
  return {cell,y:rect.top+(slot+.5)*row};
 }
 function showTouchTime(state,start,end){
  if(!state.mobile)return;
  if(!state.badge){
   state.badge=part('calendar-touch-time');
   state.badge.setAttribute('aria-hidden','true');
   document.body.append(state.badge);
  }
  const text=times[start]+'-'+times[end];
  if(state.badge.textContent!==text)state.badge.textContent=text;
  const x=Math.max(63,Math.min(innerWidth-63,state.x));
  state.badge.style.transform='translate('+x+'px,'+(state.y>100?state.y-80:state.y+40)+'px) translateX(-50%)';
 }
 function highlight(cell,item,y){
  if(!cell||!canDrop(item,cell,y)){dropPreview.remove();return;}
  const column=cell.parentElement,changes=moveGroup(item,point(cell,y));
  const start=Math.min(...changes.map(({to})=>to.slot));
  const end=Math.max(...changes.map(({to,entry})=>to.slot+(entry.length||1)));
  if(touch)showTouchTime(touch,start,end);
  if(dropPreview.parentElement===column&&previewStart===start&&previewEnd===end)return;
  previewStart=start;previewEnd=end;
  dropPreview.style.setProperty('--drop-start',start);
  dropPreview.style.setProperty('--drop-length',end-start);
  if(dropPreview.parentElement!==column)column.append(dropPreview);
 }
 const edge=44;
 let dragPoint=null,scrollFrame=0,lastScrollFrame=0;
 let weekArrow=null,weekTimer;
 function hoverWeekArrow(arrow){
  if(arrow===weekArrow)return;
  clearTimeout(weekTimer);weekArrow=arrow;
  if(!arrow)return;
  weekTimer=setTimeout(()=>{
   const source=drag?.source||touch?.chip;
   if(!source||!dragPoint||disposed||!visible||document.hidden||!arrow.contains(document.elementFromPoint(dragPoint.x,dragPoint.y)))return;
   dragAcross=true;
   sourceColumn=source.closest('.calendar-column');
   if(overlap.open)overlap.close();
   changeWeek(arrow.matches('.calendar-next')?1:-1,true);
  },500);
 }
 function finishWeekDrag(){
  if(sourceColumn&&![...columns.values()].some(({column})=>column===sourceColumn))sourceColumn.remove();
  sourceColumn=null;dragAcross=false;
 }
 function scrollDrag(now){
  scrollFrame=0;
  const item=drag||touch?.item||resize?.item;
  if(!dragPoint||!item||!visible||document.hidden){lastScrollFrame=0;return;}
  const {x,y}=dragPoint,bounds=scroller.getBoundingClientRect(),top=head.getBoundingClientRect().bottom;
  const hit=document.elementFromPoint(x,y);
  const overTrash=!resize&&trash.contains(hit);
  trash.classList.toggle('calendar-trash-active',overTrash);
  if(!resize)hoverWeekArrow(hit?.closest('.calendar-prev,.calendar-next')||null);
  if(weekArrow){
   lastScrollFrame=0;highlight(null);
   if(touch?.badge)touch.badge.hidden=true;
   return;
  }
  const band=Math.min(edge,Math.max(0,(bounds.bottom-top)/3));
  let scrolling=false;
  if(!overTrash&&band&&x>=bounds.left-edge&&x<=bounds.right+edge){
   const distance=y<top+band?y-top-band:y>bounds.bottom-band?y-bounds.bottom+band:0;
   const frames=lastScrollFrame?Math.min((now-lastScrollFrame)/16.67,2):1;
   if(distance){
    const before=scroller.scrollTop;
    const speed=touch?.mobile||resize?.mobile?8:14;
    scroller.scrollTop+=Math.sign(distance)*Math.ceil(Math.min(1,Math.abs(distance)/band)*speed*frames);
    scrolling=scroller.scrollTop!==before;
   }
  }
  lastScrollFrame=scrolling?now:0;
  if(resize)updateResize(y);
  else if(touch){
   const target=touchTarget(touch,x,y);
   if(touch.badge)touch.badge.hidden=overTrash||!target.cell;
   highlight(overTrash?null:target.cell,item,target.y);
  }else highlight(overTrash?null:cellAt(x,y),item,y);
  if(scrolling)scrollFrame=requestAnimationFrame(scrollDrag);
 }
 function trackDrag(x,y){
  dragPoint={x,y};
  if(!scrollFrame)scrollFrame=requestAnimationFrame(scrollDrag);
 }
 function stopDragScroll(){
  hoverWeekArrow(null);
  if(!drag&&!touch)finishWeekDrag();
  cancelAnimationFrame(scrollFrame);scrollFrame=lastScrollFrame=0;dragPoint=null;highlight(null);
  trash.classList.remove('calendar-trash-active');
 }
 document.addEventListener('dragover',event=>{
  if(!drag)return;
  const {clientX:x,clientY:y}=event,cell=cellAt(x,y);
  trackDrag(x,y);
  if(trash.contains(event.target)||event.target.closest('.calendar-prev,.calendar-next')||canDrop(drag,cell,y)){event.preventDefault();event.dataTransfer.dropEffect='move';}
 },options);
 document.addEventListener('dragleave',event=>{
  if(drag&&!event.relatedTarget)stopDragScroll();
 },options);
 grid.ondrop=event=>{
  if(!drag)return;event.preventDefault();
  const item=drag;drag=null;stopDragScroll();void place(item,cellAt(event.clientX,event.clientY),event.clientY);queueUpdate();
 };
 trash.ondrop=event=>{
  if(!drag)return;event.preventDefault();
  const item=drag;drag=null;stopDragScroll();void deleteDragged(item);queueUpdate();
 };
 document.addEventListener('dragend',()=>{if(!drag)return;drag=null;stopDragScroll();queueUpdate();},options);
 document.addEventListener('contextmenu',event=>{
  if((touch?.mobile||resize?.mobile)&&event.target.closest('.calendar-filled,.calendar-overlap-task'))event.preventDefault();
 },options);
 const holdDelay=450;
 function beginHold(state){
  if(!state.mobile)return;
  state.holdTimer=setTimeout(()=>{
   state.armed=true;
   (state.cell||state.chip).classList.add('calendar-held');
  },holdDelay);
 }
 function clearHold(state){
  if(!state?.mobile)return;
  clearTimeout(state.holdTimer);
  (state.cell||state.chip).classList.remove('calendar-held');
 }
 // Keep ordinary swipes native. Only a stationary hold takes over the gesture.
 function holdMove(event){
  const state=touch||resize;
  if(state?.armed&&event.cancelable&&event.touches.length===1)event.preventDefault();
 }
 for(const surface of [grid,overlapList])surface.addEventListener('touchmove',holdMove,{...options,passive:false});
 document.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||touch||resize)return;
  const mobile=event.pointerType==='touch'&&phone.matches;
  if(mobile)ignoreTouchClick=0;
  const hit=event.pointerType==='touch'?document.elementFromPoint(event.clientX,event.clientY):event.target;
  const handle=hit?.closest('.calendar-resize');
  if(handle&&event.button===0){
   if(!mobile)event.preventDefault();
   const cell=handle.closest('.calendar-slot'),item=entryFor(cell);if(!item)return;
   (mobile?cell:handle).setPointerCapture(event.pointerId);
   const edge=handle.dataset.edge,rect=cell.parentElement.getBoundingClientRect();
   const start=Math.max(...item.members.map(m=>m.start)),end=Math.min(...item.members.map(m=>m.start+(m.entry.length||1)));
   const boundary=edge==='top'?start:end,offset=event.clientY-rect.top-boundary*(rect.height/SLOTS_PER_DAY);
   resize={id:event.pointerId,edge,cell,item,start,end,offset,boundary,mobile,x:event.clientX,y:event.clientY};
   beginHold(resize);
   return;
  }
  const chip=hit?.closest('.calendar-filled,.calendar-overlap-task');
  if(!chip||event.pointerType!=='touch')return;
  const item=overlapEntries.get(chip)||entryFor(chip);if(!item)return;
  chip.setPointerCapture(event.pointerId);touch={chip,id:event.pointerId,item,x:event.clientX,y:event.clientY,mobile};
  beginHold(touch);
  if(mobile&&oneDay.matches&&chip.classList.contains('calendar-filled')){
   const column=chip.parentElement,rect=column.getBoundingClientRect();
   const offset=event.clientY-rect.top-item.from.slot*rect.height/SLOTS_PER_DAY;
   const min=item.from.slot-Math.min(...item.members.map(m=>m.start));
   const max=item.from.slot+SLOTS_PER_DAY-Math.max(...item.members.map(m=>m.start+(m.entry.length||1)));
   touch.anchor={offset,min,max};
  }
 },options);
 function updateResize(y){
   const {cell,item,edge,start,end,offset}=resize,rect=cell.parentElement.getBoundingClientRect();
   const row=rect.height/SLOTS_PER_DAY;
   const boundary=Math.max(0,Math.min(SLOTS_PER_DAY,Math.round((y-rect.top-offset)/row)));
   const first=edge==='top'?Math.min(boundary,end-1):start;
   const last=edge==='bottom'?Math.max(boundary,start+1):end;
   showTouchTime(resize,first,last);
   if(boundary===resize.boundary)return;
   resize.boundary=boundary;
   const next={day:item.from.day,slot:first},length=last-first;
   if(length>0){
    if(!resize.preview){resize.preview=part('calendar-resize-preview');cell.parentElement.append(resize.preview);}
    resize.preview.style.top=first*row+'px';resize.preview.style.height=length*row+'px';
    resize.changes=item.members.flatMap(({entry,start:oldStart})=>{
     const oldEnd=oldStart+(entry.length||1);
     const newStart=edge==='top'?(oldStart===start?first:Math.min(oldStart,first)):oldStart;
     const newEnd=edge==='bottom'?(oldEnd===end?last:Math.max(oldEnd,last)):oldEnd;
     if(newStart===oldStart&&newEnd===oldEnd)return [];
     return [{entry:{...entry,length:newEnd-newStart},from:{day:next.day,slot:oldStart},to:{day:next.day,slot:newStart}}];
    });
   }
 }
 document.addEventListener('pointermove',event=>{
  const state=touch||resize;
  if(state?.mobile&&state.id===event.pointerId&&!state.armed){
   if(!state.swiped&&Math.hypot(event.clientX-state.x,event.clientY-state.y)>=10){
    state.swiped=true;clearHold(state);
   }
   return;
  }
  if(resize?.id===event.pointerId){
   if(resize.mobile&&!resize.moving&&Math.abs(event.clientY-resize.y)<10)return;
   resize.moving=true;resize.x=event.clientX;resize.y=event.clientY;
   trackDrag(event.clientX,event.clientY);return;
  }
  if(touch?.id!==event.pointerId)return;
  if(!touch.moving&&Math.hypot(event.clientX-touch.x,event.clientY-touch.y)<(touch.mobile?10:7))return;
  touch.moving=true;
  if(!touch.mobile&&!touch.ghost){touch.ghost=part('calendar-ghost');touch.ghost.textContent=touch.chip.textContent;document.body.append(touch.ghost);}
  touch.x=event.clientX;touch.y=event.clientY;
  if(touch.ghost)touch.ghost.style.transform='translate('+touch.x+'px,'+touch.y+'px)';
  trackDrag(touch.x,touch.y);
 },options);
 function endTouch(event){
  const state=touch||resize;
  if(state?.mobile&&state.id===event.pointerId){
   clearHold(state);
   if(state.swiped||state.armed)ignoreTouchClick=performance.now()+350;
  }
  if(resize?.id===event.pointerId){
   if(resize.moving&&event.type==='pointerup')updateResize(event.clientY);
   const change=resize;resize=null;stopDragScroll();change.preview?.remove();change.badge?.remove();
   if(!change.mobile||change.moving)ignoreTouchClick=performance.now()+350;
   if(event.type==='pointerup'&&change.changes?.length)void save({changes:change.changes});
   queueUpdate();return;
  }
  if(touch?.id!==event.pointerId)return;
  const dragTouch=touch;touch=null;stopDragScroll();
  if(!dragTouch.moving){if(dirty.size)queueUpdate();return;}
  dragTouch.ghost?.remove();dragTouch.badge?.remove();
  // Ignore the synthetic click that follows a drag on some touch browsers.
  ignoreTouchClick=performance.now()+350;
  queueUpdate();
  if(event.type==='pointerup'){
   if(trash.contains(document.elementFromPoint(event.clientX,event.clientY)))void deleteDragged(dragTouch.item);
   else{
    const target=touchTarget(dragTouch,event.clientX,event.clientY);
    if(target.cell)void place(dragTouch.item,target.cell,target.y);
   }
  }
 }
 document.addEventListener('pointerup',endTouch,options);
 document.addEventListener('pointercancel',endTouch,options);
 controller.signal.addEventListener('abort',()=>clearHold(touch||resize),{once:true});
 dialog.onclick=async event=>{
  const action=event.target.closest('[data-action]')?.dataset.action;if(!action||!viewing)return;
  if(action==='close'){closeDetails();return;}
  if(!await confirmDelete('Are you sure you want to delete this task?',options.signal)||!viewing)return;
  const {day,slot,entry}=viewing;
  clearTimeout(editTimer);viewing=null;dialog.close();
  await save({entry,from:{day,slot},skipOccurrence:!!entry.eternal});
 };
 function closeDetails(){
  void saveDetails();
  viewing=null;dialog.close();
 }
 dialog.oncancel=event=>{event.preventDefault();closeDetails();};
 async function saveDetails(timeChange=false){
  clearTimeout(editTimer);
  if(!viewing||disposed)return;
  const previous=viewing,{day,slot,entry}=previous;
  const body=editText.value.trim()||previous.body;
  const color=calendarColor(entryColor.value);
  const oldLength=entry.length||1;
  const start=timeChange?Number(startField.value):slot;
  let end=timeChange?Number(endField.value):slot+oldLength;
  if(end<=start)end=Math.min(start+oldLength,SLOTS_PER_DAY);
  if(start===slot&&end===slot+oldLength&&body===previous.body&&color===calendarColor(entry.color||schedules.find(t=>t.id===entry.id)?.color))return;
  const next={...entry,color,...(body===previous.body?{}:{body,...(entry.eternal?{customBody:true}:{})})};
  if(timeChange)next.length=end-start;
  const edited={day,slot:start,entry:next,body};viewing=edited;editError.hidden=true;
  if(timeChange)showTimes();
  if(!await save({entry:next,from:{day,slot},to:{day,slot:start}})&&viewing===edited){
   viewing=previous;showTimes();
   editError.textContent='Could not save your changes. Try again.';
   editError.hidden=false;
  }
 }
 editText.oninput=()=>{clearTimeout(editTimer);editTimer=setTimeout(saveDetails,300);};
 entryColor.onchange=()=>saveDetails();
 startField.onchange=endField.onchange=()=>saveDetails(true);
 $('.calendar-cancel').onclick=()=>editor.close();
 editor.onclose=()=>{target=null;grid.querySelector('.calendar-selected')?.classList.remove('calendar-selected');controls();};
 input.oninput=controls;
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();input.form.requestSubmit();}};
 input.form.onsubmit=async event=>{
  event.preventDefault();const body=input.value.trim();if(send.disabled||!body||!target)return;
  creating=true;controls();
  const success=await save({entry:{id:crypto.randomUUID(),body,color:calendarColor(composeColor.value)},to:target});
  creating=false;
  if(!disposed){if(success){input.value='';editor.close();}controls();}
 };
 window.addEventListener('focus',()=>{markCurrentTime();scheduleWeather();},options);
 window.addEventListener('temponotes-visibility',e=>{
  visible=e.detail!==false;markCurrentTime();
  if(visible){prepared=true;if(dirty.size||initialScroll)queueUpdate();scheduleWeather();fitLabels();}
 },options);
 oneDay.addEventListener('change',queueUpdate,options);
 if(document.readyState==='complete')scheduleWeather();
 else window.addEventListener('load',scheduleWeather,{...options,once:true});
 document.addEventListener('visibilitychange',markCurrentTime,options);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&overlap.open)overlap.close();},options);
 setDayView(dayView);
 chooseDay(selectedDay);
 markCurrentTime();
 const stopSchedules=watchSchedules?.(setSchedules);
 if(!watchSchedules)void refresh();
 return ()=>{disposed=true;stopSchedules?.();clearTimeout(clockTimer);clearTimeout(editTimer);stopDragScroll();cancelAnimationFrame(paint);cancelAnimationFrame(labelFrame);labelObserver.disconnect();touch?.ghost?.remove();touch?.badge?.remove();resize?.badge?.remove();controller.abort();unwatch.forEach(stop=>stop());eternal.dispose();stopLocked();root.replaceChildren();};
}
