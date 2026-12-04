import {readTimer,timerElapsed} from './day-timer.mjs';
export function mountDayTimer(store){
 const button=document.createElement('button');button.id='note-day-timer';button.type='button';button.disabled=true;button.innerHTML='<span class="timer-hours">0 HOURS</span><span class="timer-minutes">0 MINUTES</span><span class="timer-seconds">00</span>';
 const hours=button.querySelector('.timer-hours'),minutes=button.querySelector('.timer-minutes'),seconds=button.querySelector('.timer-seconds');
 document.body.append(button);document.body.classList.add('has-note-day-timer');
 let state=readTimer(),ready=false,busy=false,disposed=false,error='';
 function render(){
  if(disposed)return;const current=readTimer(state),running=current.started!==null;
  const total=Math.floor(timerElapsed(current)/1000),h=Math.floor(total/3600),m=Math.floor(total/60)%60,s=total%60;
  hours.textContent=h+' '+(h===1?'HOUR':'HOURS');minutes.textContent=m+' '+(m===1?'MINUTE':'MINUTES');seconds.textContent=String(s).padStart(2,'0');button.setAttribute('aria-pressed',String(running));
  button.setAttribute('aria-label',(running?'Pause':'Start')+" today's timer, "+hours.textContent+', '+minutes.textContent+', '+s+(s===1?' second':' seconds')+'. Hold for 2 seconds to reset.');
  button.title=error||((running?'Pause':'Start')+" timer · Hold 2 seconds to reset today");button.disabled=!ready||busy||!navigator.onLine;
 }
 const stop=store.subscribe(next=>{state=next.state;ready=next.ready;error=next.error;render();});
 async function save(reset){
  if(disposed||busy||!ready||!navigator.onLine)return;const running=readTimer(state).started!==null,previous=state;
  // Show the pressed face immediately while the private cloud write completes.
  state=reset?readTimer():running?{...readTimer(state),elapsed:timerElapsed(state),started:null}:{...readTimer(state),started:Date.now()};busy=true;error='';render();
  try{if(reset)await store.resetToday();else await store.setRunning(!running);}catch{state=previous;error='COULD NOT SAVE TIMER. TRY AGAIN.';}finally{busy=false;render();}
 }
 let hold=null,skipClick=false;
 function cancelHold(){if(hold!==null){clearTimeout(hold);hold=null;skipClick=true;}}
 function startHold(){
  cancelHold();skipClick=false;
  hold=setTimeout(()=>{hold=null;skipClick=true;save(true);},2000);
 }
 function release(){if(hold!==null){clearTimeout(hold);hold=null;}}
 button.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0)startHold();});
 button.addEventListener('pointerup',e=>{if(e.isPrimary)release();});
 button.addEventListener('pointermove',e=>{
  if(hold===null||!e.isPrimary)return;
  const r=button.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)cancelHold();
 });
 for(const event of ['pointerleave','pointercancel','blur'])button.addEventListener(event,cancelHold);
 button.addEventListener('contextmenu',e=>e.preventDefault());
 button.addEventListener('keydown',e=>{
  if(e.key===' '&&!e.repeat)startHold();
  if(e.key==='Enter'){if(e.repeat)e.preventDefault();else skipClick=false;}
 });
 button.addEventListener('keyup',e=>{if(e.key===' ')release();});
 button.addEventListener('click',()=>{if(!skipClick)save(false);skipClick=false;});
 window.addEventListener('blur',cancelHold);
 const visibility=()=>{if(document.hidden)cancelHold();render();};
 const pageVisibility=e=>{if(e.detail===false)cancelHold();};
 window.addEventListener('temponotes-visibility',pageVisibility);
 const tick=setInterval(render,1000);
 for(const event of ['online','offline','focus'])window.addEventListener(event,render);
 document.addEventListener('visibilitychange',visibility);render();
 return()=>{disposed=true;cancelHold();clearInterval(tick);stop();for(const event of ['online','offline','focus'])window.removeEventListener(event,render);window.removeEventListener('blur',cancelHold);window.removeEventListener('temponotes-visibility',pageVisibility);document.removeEventListener('visibilitychange',visibility);button.remove();document.body.classList.remove('has-note-day-timer');};
}
