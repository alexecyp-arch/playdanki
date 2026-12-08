import {confirmDelete} from './confirm-delete.js';
import {weekdays,validSchedule,noteColors} from './eternal.mjs';
import {SLOTS_PER_DAY} from './calendar-store.mjs';
const dayOrder=[1,2,3,4,5,6,0];
const timeLabel=slot=>String(Math.floor(slot/2)).padStart(2,'0')+(slot%2?':30':':00');
const lengthText=slots=>[Math.floor(slots/2)?Math.floor(slots/2)+' h':'',slots%2?'30 min':''].filter(Boolean).join(' ');
export function mountEternal(root,request,{getSchedules,onChange,colors=Object.fromEntries(Object.entries(noteColors).map(([id,value])=>[id,[id.replaceAll('-',' '),value]])),defaultColor='brown'}){
 const confirmController=new AbortController();
 const wrapper=document.createElement('aside');wrapper.className='eternal-area';
 wrapper.innerHTML=`<button id="eternal-toggle" type="button" aria-expanded="false" aria-controls="eternal-panel">PERMANENT TASKS</button><section id="eternal-panel" aria-label="Permanent tasks" hidden><header><strong>PERMANENT TASKS</strong><button class="eternal-close" type="button" aria-label="Close permanent tasks">×</button></header><div class="eternal-list"></div><form><label class="sr-only" for="eternal-body">Recurring task</label><textarea id="eternal-body" rows="2" maxlength="10000" placeholder="Write a recurring task…"></textarea><div class="eternal-days" role="group" aria-label="Days to appear"></div><div class="eternal-colors" role="group" aria-label="Task bar colour"></div><div class="eternal-actions"><button type="button" class="eternal-cancel" hidden>Cancel</button><button class="eternal-save" type="submit">Save</button></div></form><p class="error" role="alert" hidden></p></section>`;(root.querySelector('.note-tools')||root.querySelector('.composer-top')||root).append(wrapper);
 const $=selector=>wrapper.querySelector(selector),toggle=$('#eternal-toggle'),panel=$('#eternal-panel'),input=$('textarea'),days=$('.eternal-days'),list=$('.eternal-list'),error=$('.error');
 const viewport=window.visualViewport,fitViewport=()=>{if(!viewport)return;panel.style.setProperty('--eternal-vheight',viewport.height+'px');panel.style.setProperty('--eternal-vtop',viewport.offsetTop+'px');};
 viewport?.addEventListener('resize',fitViewport);viewport?.addEventListener('scroll',fitViewport);
 let selected=new Set(),duration=1,startSlot=null,color=defaultColor,editing=null,draft=null,busy=false,disposed=false;
 const timing=document.createElement('div');timing.className='eternal-timing';
 const durationField=document.createElement('label'),startField=document.createElement('label');
 const durationSelect=document.createElement('select'),startSelect=document.createElement('select');
 durationSelect.setAttribute('aria-label','Duration');
 startSelect.setAttribute('aria-label','Start time');
 durationSelect.innerHTML=Array.from({length:SLOTS_PER_DAY},(_,i)=>`<option value="${i+1}">${lengthText(i+1)}</option>`).join('');
 startSelect.innerHTML='<option value="">From the bottom</option>'+Array.from({length:SLOTS_PER_DAY},(_,i)=>`<option value="${i}">${timeLabel(i)}</option>`).join('');
 durationSelect.onchange=()=>{duration=Number(durationSelect.value);draft=null;renderTiming();};
 startSelect.onchange=()=>{startSlot=startSelect.value===''?null:Number(startSelect.value);draft=null;renderTiming();};
 durationField.append('Duration',durationSelect);startField.append('Start time',startSelect);
 timing.append(durationField,startField);days.after(timing);
 function renderTiming(){
  for(const choice of durationSelect.options)choice.disabled=(startSlot??0)+Number(choice.value)>SLOTS_PER_DAY;
  for(const choice of startSelect.options)choice.disabled=Number(choice.value)+duration>SLOTS_PER_DAY;
  durationSelect.value=String(duration);startSelect.value=startSlot??'';
 }
 const daily=document.createElement('button');daily.type='button';daily.className='eternal-daily';daily.textContent='Daily';days.append(daily);
 for(const day of dayOrder){const button=document.createElement('button');button.type='button';button.textContent=weekdays[day];button.dataset.day=day;days.append(button);}
 for(const [name,[text,value]]of Object.entries(colors)){const label=text.toUpperCase();const b=document.createElement('button');b.type='button';b.dataset.color=name;b.title=label;b.setAttribute('aria-label',label);b.style.setProperty('--note-choice',value);$('.eternal-colors').append(b);}
 $('.eternal-colors').addEventListener('click',event=>{const b=event.target.closest('[data-color]');if(!b||busy)return;color=b.dataset.color;draft=null;controls();});
 const controls=()=>{for(const b of panel.querySelectorAll('button'))if(!b.classList.contains('eternal-close'))b.disabled=busy;for(const b of $('.eternal-colors').children)b.setAttribute('aria-pressed',String(b.dataset.color===color));input.disabled=busy;durationSelect.disabled=startSelect.disabled=busy;$('.eternal-save').disabled=busy||!validSchedule(input.value,[...selected]);for(const b of days.children)b.setAttribute('aria-pressed',String(b===daily?selected.size===dayOrder.length:selected.has(Number(b.dataset.day))));};
 function reset(){input.value='';color=defaultColor;selected.clear();duration=1;startSlot=null;editing=draft=null;$('.eternal-cancel').hidden=true;$('.eternal-save').textContent='Save';renderTiming();controls();}
 function showError(message=''){if(disposed)return;error.textContent=message;error.hidden=!message;}
 function close(){panel.hidden=true;toggle.setAttribute('aria-expanded','false');}
 function render(){
  if(disposed||panel.hidden)return;list.replaceChildren();
  for(const note of getSchedules().slice().sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id))){
   const row=document.createElement('article');row.className='eternal-row';row.style.borderLeft='4px solid '+(colors[note.color]||colors[defaultColor])[1];row.dataset.id=note.id;
   const body=document.createElement('p'),dayText=document.createElement('small'),actions=document.createElement('div');body.textContent=note.body;const activeDays=dayOrder.filter(day=>note.days.includes(day)),lengths=new Set(activeDays.map(day=>note.durations?.[day]||1));
   dayText.textContent=lengths.size===1
    ? activeDays.map(day=>weekdays[day]).join(' · ')+' · '+lengthText([...lengths][0])
    : activeDays.map(day=>weekdays[day]+' '+lengthText(note.durations?.[day]||1)).join(' · ');
   if(note.startSlot!=null)dayText.textContent+=' · '+timeLabel(note.startSlot);
   const edit=document.createElement('button'),remove=document.createElement('button');edit.type=remove.type='button';edit.textContent='Edit';edit.dataset.action='edit';remove.textContent='×';remove.dataset.action='delete';remove.setAttribute('aria-label','Delete recurring task: '+note.body);actions.append(edit,remove);row.append(body,dayText,actions);list.append(row);
  }controls();
 }
 toggle.addEventListener('click',()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden){fitViewport();render();if(!window.matchMedia('(max-width:760px)').matches)input.focus();}});
 $('.eternal-close').addEventListener('click',()=>{close();toggle.focus();});$('.eternal-cancel').addEventListener('click',()=>{reset();showError();});
 input.addEventListener('input',()=>{draft=null;controls();});
 days.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||busy)return;
  if(button===daily)selected=new Set(dayOrder);
  else{
   const day=Number(button.dataset.day);
   if(selected.has(day))selected.delete(day);
   else selected.add(day);
  }
  draft=null;controls();
 });
 $('form').addEventListener('submit',async event=>{event.preventDefault();if(busy||!validSchedule(input.value,[...selected]))return;busy=true;controls();showError();try{draft??=crypto.randomUUID();const r=await request('/api/eternal',{method:editing?'PATCH':'POST',body:JSON.stringify({id:editing||draft,body:input.value,days:[...selected],color,startSlot,durations:Object.fromEntries([...selected].map(day=>[day,duration]))})}),data=await r.json();if(!r.ok)throw Error(data.error||'Could not save. Try again.');if(disposed)return;reset();await onChange();}catch(e){showError(e.message);}finally{busy=false;if(!disposed)controls();}});
 list.addEventListener('click',async event=>{const b=event.target.closest('[data-action]'),row=b?.closest('[data-id]');if(!row||busy)return;const note=getSchedules().find(n=>n.id===row.dataset.id);if(!note)return;if(b.dataset.action==='edit'){editing=note.id;draft=null;input.value=note.body;color=Object.hasOwn(colors,note.color)?note.color:defaultColor;selected=new Set(note.days);duration=note.durations?.[dayOrder.find(day=>note.days.includes(day))]||1;startSlot=note.startSlot??null;renderTiming();$('.eternal-cancel').hidden=false;$('.eternal-save').textContent='Save changes';showError();controls();input.focus();return;}
  if(!await confirmDelete('PERMANENTLY DELETE THIS RECURRING TASK?',confirmController.signal)||disposed)return;
  busy=true;controls();showError();try{const r=await request('/api/eternal?id='+encodeURIComponent(note.id),{method:'DELETE'}),data=await r.json();if(!r.ok)throw Error(data.error||'Could not delete. Try again.');if(editing===note.id)reset();await onChange();}catch(e){showError(e.message);}finally{busy=false;if(!disposed)controls();}
 });
 const outside=event=>{if(!wrapper.contains(event.target))close();},escape=event=>{if(event.key==='Escape'&&!panel.hidden){event.preventDefault();close();toggle.focus();}};
 document.addEventListener('click',outside);document.addEventListener('keydown',escape);renderTiming();controls();
 return {render,dispose(){disposed=true;confirmController.abort();viewport?.removeEventListener('resize',fitViewport);viewport?.removeEventListener('scroll',fitViewport);document.removeEventListener('click',outside);document.removeEventListener('keydown',escape);wrapper.remove();}};
}
