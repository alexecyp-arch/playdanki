import {MAX_TIMERS,editTimers,readTimers,timerStats} from './day-timer.mjs';

const shortTime=ms=>{
 const s=Math.floor(ms/1000),m=Math.floor(s/60);
 return m?Math.floor(m/60)+'h '+(m%60)+'m':s+'s';
};
export function mountDayTimer(store){
 const rack=document.createElement('section');
 rack.className='day-timer-rack';
 rack.setAttribute('aria-label','Daily timers');
 rack.innerHTML='<div class="day-timer-list"></div><button type="button" class="day-timer-add" aria-label="Add timer" title="Add timer">+</button><small role="alert" hidden></small>';
 const list=rack.firstElementChild,add=rack.querySelector('button'),notice=rack.lastElementChild;
 const stats=document.createElement('aside');
 stats.className='day-timer-stats';stats.setAttribute('popover','auto');
 stats.innerHTML='<header><strong></strong><button type="button" aria-label="Close timer stats">×</button></header><dl><dt>7-day daily average</dt><dd></dd><dt>This month so far</dt><dd></dd></dl>';
 stats.querySelector('button').onclick=()=>stats.hidePopover();
 const [average,month]=stats.querySelectorAll('dd');
 const editor=document.createElement('dialog');editor.className='delete-confirm day-timer-editor';
 editor.setAttribute('aria-labelledby','day-timer-title');
 editor.innerHTML='<form><h2 id="day-timer-title"></h2><label>Timer name<input maxlength="32" required autocomplete="off"></label><p role="alert" hidden></p><div><button type="button">Cancel</button><button type="submit">Save</button></div></form>';
 const form=editor.querySelector('form'),input=form.querySelector('input'),editorError=form.querySelector('p');
 form.querySelector('[type=button]').onclick=()=>editor.close();
 document.body.append(rack,stats,editor);
 document.body.classList.add('has-note-day-timer');
 const controller=new AbortController(),options={signal:controller.signal},buttons=new Map();
 let timers=readTimers(),ready=false,busy=false,disposed=false,shown=null,editing=null,hold,heldButton,skipClick=null,pageVisible=true;
 function endHold(){clearTimeout(hold);hold=null;heldButton=null;}
 function nameTimer(timer){
  if(busy||!ready||!navigator.onLine)return;
  editing=timer?{type:'rename',id:timer.id}:{type:'add',id:crypto.randomUUID()};
  if(stats.matches(':popover-open'))stats.hidePopover();
  editor.querySelector('h2').textContent=timer?'Rename timer':'Add timer';
  input.value=timer?.name||'Timer '+(timers.length+1);editorError.hidden=true;
  editor.showModal();input.focus();input.select();
 }
 function startHold(button){
  endHold();skipClick=null;heldButton=button;
  hold=setTimeout(()=>{
   endHold();skipClick=button;
   nameTimer(timers.find(t=>t.id===button.dataset.id));
  },2000);
 }
 function positionStats(){
  const button=buttons.get(shown);
  if(!button||!stats.matches(':popover-open'))return;
  const r=button.getBoundingClientRect(),width=stats.offsetWidth,height=stats.offsetHeight;
  stats.style.left=Math.max(6,Math.min(innerWidth-width-6,r.left))+'px';
  stats.style.top=Math.max(6,r.bottom+height+12<=innerHeight?r.bottom+8:r.top-height-8)+'px';
 }
 function makeButton(id){
  const button=document.createElement('button');button.type='button';button.className='day-timer-face';button.dataset.id=id;
  if(id==='first')button.id='note-day-timer';
  button.innerHTML='<u></u><span class="timer-hours"></span><span class="timer-minutes"></span><span class="timer-seconds"></span>';
  button.onpointerdown=e=>{if(e.isPrimary&&e.button===0)startHold(button);};
  button.onpointerup=endHold;
  button.onpointerleave=button.onpointercancel=button.onblur=()=>{if(heldButton===button){skipClick=button;endHold();}};
  button.oncontextmenu=e=>e.preventDefault();
  button.onkeydown=e=>{
   if(e.key==='F2'){e.preventDefault();nameTimer(timers.find(t=>t.id===id));}
   else if(e.key===' '&&!e.repeat)startHold(button);
   else if(e.key==='Enter'){if(e.repeat)e.preventDefault();else skipClick=null;}
  };
  button.onkeyup=e=>{if(e.key===' ')endHold();};
  button.onclick=()=>{
   if(skipClick===button){skipClick=null;return;}
   if(busy||!ready||!navigator.onLine)return;
   shown=id;
   stats.showPopover();positionStats();
   const running=!timerStats(timers.find(t=>t.id===id)).running;
   void save({type:'running',id,running});
  };
  list.append(button);buttons.set(id,button);return button;
 }
 function render(){
  if(disposed)return;
  const now=Date.now(),disabled=!ready||busy||!navigator.onLine;
  for(const timer of timers){
   const b=buttons.get(timer.id)||makeButton(timer.id),[name,hours,minutes,seconds]=b.children;
   const data=timerStats(timer,now),s=Math.floor(data.today/1000),h=Math.floor(s/3600),m=Math.floor(s/60)%60;
   const set=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
   set(name,timer.name);set(hours,h+(h===1?' HOUR':' HOURS'));set(minutes,m+(m===1?' MINUTE':' MINUTES'));set(seconds,String(s%60).padStart(2,'0'));
   b.disabled=disabled;b.setAttribute('aria-pressed',String(data.running));
   b.setAttribute('aria-label',(data.running?'Pause ':'Start ')+timer.name);
   b.title=timer.name+' · Tap to start or pause and see totals. Hold 2 seconds or press F2 to rename.';
   if(shown===timer.id){set(stats.querySelector('strong'),timer.name);set(average,shortTime(data.weekAverage));set(month,shortTime(data.month));}
  }
  add.hidden=timers.length>=MAX_TIMERS;add.disabled=disabled;
 }
 async function save(action){
  if(busy||!ready||!navigator.onLine)return false;
  busy=true;notice.hidden=true;editorError.hidden=true;
  try{
   if(action.type==='running')timers=editTimers(timers,action,Date.now());
   render();await store.apply(action);return true;
  }catch(error){
   timers=confirmed;
   const alert=editor.open?editorError:notice;
   alert.textContent=error.message==='You already have five timers.'?error.message:'Could not save. Please try again.';
   alert.hidden=false;return false;
  }finally{busy=false;render();}
 }
 let confirmed=timers;
 const stop=store.subscribe(next=>{
  confirmed=timers=next.state;ready=next.ready;
  if(next.error){notice.textContent=next.error;notice.hidden=false;}
  render();
 });
 add.onclick=()=>nameTimer(null);
 form.onsubmit=async e=>{
  e.preventDefault();const name=input.value.trim();
  if(!name){input.setCustomValidity('Enter a timer name.');input.reportValidity();return;}
  const action={...editing,name};
  if(await save(action)&&!disposed){
   if(editor.open)editor.close();
   if(action.type==='add')buttons.get(action.id)?.focus();
  }
 };
 input.oninput=()=>input.setCustomValidity('');
 editor.onclose=()=>{input.setCustomValidity('');};
 function hide(){endHold();if(editor.open)editor.close();if(stats.matches(':popover-open'))stats.hidePopover();}
 stats.addEventListener('toggle',()=>{if(!stats.matches(':popover-open'))shown=null;});
 window.addEventListener('blur',endHold,options);
 window.addEventListener('resize',positionStats,options);list.addEventListener('scroll',positionStats,options);
 for(const event of ['online','offline','focus'])window.addEventListener(event,render,options);
 window.addEventListener('temponotes-visibility',e=>{pageVisible=e.detail!==false;if(pageVisible)render();else hide();},options);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();else render();},options);
 let lastDate=new Date().toDateString();
 const tick=setInterval(()=>{
  if(!pageVisible||document.hidden)return;
  const date=new Date().toDateString();
  if(date!==lastDate||timers.some(t=>t.started!==null))render();
  lastDate=date;
 },1000);
 return ()=>{disposed=true;endHold();clearInterval(tick);stop();controller.abort();editor.remove();stats.remove();rack.remove();document.body.classList.remove('has-note-day-timer');};
}
