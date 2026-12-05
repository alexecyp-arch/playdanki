import {dayKey,recentDays} from './timebox-model.mjs';

export const MAX_TIMERS=5;
const firstTimer=()=>({id:'first',name:'Timer 1',days:{},started:null});
const validName=name=>typeof name==='string'&&name.trim().length>0&&name.length<=32;
const validAmount=n=>Number.isSafeInteger(n)&&n>=0;
const validDay=key=>/^\d{4}-\d{2}-\d{2}$/.test(key);
const validStart=value=>value===null||validAmount(value)&&Number.isFinite(new Date(value).getTime());
export function readTimers(raw){
 if(raw===undefined)return [firstTimer()];
 const data=typeof raw==='string'?JSON.parse(raw):raw;
 if(Array.isArray(data)){
  if(data.length&&data.length<=MAX_TIMERS&&new Set(data.map(t=>t?.id)).size===data.length&&data.every(t=>t&&typeof t.id==='string'&&validName(t.name)&&validStart(t.started)&&t.days&&typeof t.days==='object'&&!Array.isArray(t.days)&&Object.entries(t.days).every(([day,ms])=>validDay(day)&&validAmount(ms))))return data;
 }else if(data&&validDay(data.day)&&validAmount(data.elapsed)&&validStart(data.started)){
  // The original timer saved only one day's balance.
  return [{...firstTimer(),days:{[data.day]:data.elapsed},started:data.started}];
 }
 throw Error('Could not read timers.');
}
function session(timer,now){
 if(timer.started===null)return null;
 const start=new Date(timer.started),end=new Date(start);
 end.setHours(24,0,0,0);
 return {day:dayKey(start),ms:Math.max(0,Math.min(now,end.getTime())-timer.started),running:now<end.getTime()};
}
export function timerStats(timer,now=Date.now()){
 const days=recentDays(now,7),today=days[0],monthStart=today.slice(0,7)+'-01',live=session(timer,now);
 const active=key=>(timer.days[key]||0)+(live?.day===key?live.ms:0);
 let month=0;
 for(const [key,ms] of Object.entries(timer.days))if(key>=monthStart&&key<=today)month+=ms;
 if(live&&live.day>=monthStart&&live.day<=today)month+=live.ms;
 return {today:active(today),weekAverage:days.reduce((sum,key)=>sum+active(key),0)/7,month,running:!!live?.running};
}
export function editTimers(timers,action,now){
 if(action.type==='add'){
  if(timers.some(t=>t.id===action.id))return timers;
  if(timers.length>=MAX_TIMERS)throw Error('You already have five timers.');
  if(!validName(action.name))throw Error('Enter a timer name.');
  return [...timers,{...firstTimer(),id:action.id,name:action.name.trim()}];
 }
 const index=timers.findIndex(t=>t.id===action.id);
 if(index<0)throw Error('Timer unavailable.');
 const timer=timers[index],next={...timer};
 if(action.type==='rename'){
  if(!validName(action.name))throw Error('Enter a timer name.');
  next.name=action.name.trim();
 }else if(action.type==='running'){
  const live=session(timer,now);
  if(live?.running&&action.running)return timers;
  next.days={...timer.days};
  if(live)next.days[live.day]=(next.days[live.day]||0)+live.ms;
  next.started=action.running?now:null;
  // Only the current month and the last seven dates are displayed.
  const oldest=recentDays(now,32).at(-1);
  for(const key of Object.keys(next.days))if(key<oldest)delete next.days[key];
 }else throw Error('Unknown timer action.');
 return timers.map((item,i)=>i===index?next:item);
}
// One small document under the existing owner-only progress rules.
export function createDayTimerStore({auth,db,sdk,uid,now=Date.now}){
 const ref=sdk.doc(db,'users',uid,'progress','notes-day-timer'),listeners=new Set();
 let active=true,ready=false,state=readTimers(undefined,now()),revision=-1,error='';
 const check=()=>{if(!active||auth.currentUser?.uid!==uid)throw Error('SIGN IN');};
 const emit=()=>{if(active&&auth.currentUser?.uid===uid)for(const fn of listeners)fn({state,ready,error});};check();
 const stop=sdk.onSnapshot(ref,{includeMetadataChanges:true},snapshot=>{
  if(!active||auth.currentUser?.uid!==uid||snapshot.metadata?.hasPendingWrites)return;
  try{const next=snapshot.exists()?snapshot.data().revision:0;if(next<revision)return;
   if(snapshot.metadata?.fromCache){if(revision<0){state=readTimers(snapshot.exists()?snapshot.data().value:undefined,now());emit();}return;}
   state=readTimers(snapshot.exists()?snapshot.data().value:undefined,now());revision=next;ready=true;error='';emit();
  }catch{ready=false;error='COULD NOT READ TIMER';emit();}
 },()=>{ready=false;error='COULD NOT SYNC TIMER';emit();});
 async function save(update){
   check();if(!ready)throw Error('WAIT FOR CLOUD SYNC');let saved,next;
   await sdk.runTransaction(db,async tx=>{check();const snap=await tx.get(ref);check();saved=update(readTimers(snap.exists()?snap.data().value:undefined),now());next=(snap.exists()?snap.data().revision:0)+1;tx.set(ref,{value:JSON.stringify(saved),version:1,revision:next,updatedAt:sdk.serverTimestamp()});});
   check();if(next>=revision){state=saved;revision=next;emit();}
 }
 return {
  subscribe(fn){listeners.add(fn);fn({state,ready,error});return()=>listeners.delete(fn);},
  apply(action){return save((timers,t)=>editTimers(timers,action,t));},
  dispose(){active=ready=false;stop();listeners.clear();state=readTimers(undefined,now());}
 };
}
