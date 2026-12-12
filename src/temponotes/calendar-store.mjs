export const SLOTS_PER_DAY=48;
export const slotTime=slot=>slot===1?'00:30':Math.floor(slot/2)+(slot%2?':30':'');

function sameOccurrence(a,b,day){
 return a?.id===b.id&&!!a.eternal===!!b.eternal&&(!b.eternal||(a.origin||day)===(b.origin||day));
}
const entriesAt=(stored,slot)=>Array.isArray(stored[slot])?stored[slot]:stored[slot]?[stored[slot]]:[];

export function daySlots(stored,due,day){
 const slots={};
 for(let start=0;start<SLOTS_PER_DAY;start++){
  for(const entry of entriesAt(stored,start)){
   const record={entry,start};
   for(let offset=0;offset<(entry.length||1)&&start+offset<SLOTS_PER_DAY;offset++)(slots[start+offset]??=[]).push(record);
  }
 }
 const scheduled=Object.values(slots).flat();
 const remaining=due.filter(task=>!Object.hasOwn(stored.relocated||{},task.id)&&!scheduled.some(({entry})=>sameOccurrence(entry,task,day)));
 const automatic=[];
 for(const entry of remaining){
  const start=entry.startSlot,length=entry.length||1;
  if(!Number.isInteger(start)||start<0||start+length>SLOTS_PER_DAY){automatic.push(entry);continue;}
  const record={entry,start};
  for(let slot=start;slot<start+length;slot++)(slots[slot]??=[]).push(record);
 }
 for(let i=automatic.length-1;i>=0;i--){
  const entry=automatic[i],length=entry.length||1;
  for(let start=SLOTS_PER_DAY-length;start>=0;start--){
   const range=Array.from({length},(_,index)=>start+index);
   if(range.some(slot=>slots[slot]))continue;
   const record={entry,start};
   for(const slot of range)slots[slot]=[record];
   break;
  }
 }
 return slots;
}

// The dates are newest first. Count only elapsed calendar minutes, once per
// permanent task per slot, even when two occurrences of that task overlap.
export function permanentAverages(schedules,dates,history,recurring,minutesToday){
 const totals=new Map(schedules.map(task=>[task.id,{body:task.body,minutes:0,averages:[]}]));
 for(const [index,day] of dates.entries()){
  const slots=daySlots(history.get(day),recurring(day),day);
  for(const [slot,records] of Object.entries(slots)){
   const minutes=index===0?Math.min(30,minutesToday-Number(slot)*30):30;
   if(minutes<=0)continue;
   const counted=new Set();
   for(const {entry} of records){
    if(!entry.eternal||counted.has(entry.id)||!totals.has(entry.id))continue;
    counted.add(entry.id);
    totals.get(entry.id).minutes+=minutes;
   }
  }
  const days=index+1;
  if(days===3||days===7||days===30){
   for(const row of totals.values())row.averages.push(Math.round(row.minutes/days));
  }
 }
 return [...totals.values()];
}

function setEntries(slots,slot,entries){
 if(entries.length)slots[slot]=entries.length===1?entries[0]:entries;
 else delete slots[slot];
}

function applyChange(records,{entry,from,to,origin,skipOccurrence},remove){
 const source=records.get(from?.day),target=records.get(to?.day),home=records.get(origin);
 if(remove){
  if(source)setEntries(source,from.slot,entriesAt(source,from.slot).filter(item=>!sameOccurrence(item,entry,from.day)));
  return;
 }
 if(target)setEntries(target,to.slot,[...entriesAt(target,to.slot),origin?{...entry,origin}:entry]);
 if(home){
  const relocated={...home.relocated};
  if(skipOccurrence)relocated[entry.id]='deleted';
  else if(to&&to.day!==origin)relocated[entry.id]=true;
  else delete relocated[entry.id];
  if(Object.keys(relocated).length)home.relocated=relocated;
  else delete home.relocated;
 }
 return records;
}

export function createCalendarStore({auth,db,sdk,uid}){
 const ref=day=>sdk.doc(db,'users',uid,'progress','task-calendar-'+day);
 const read=snap=>snap.exists()?{slots:JSON.parse(snap.data().value),revision:snap.data().revision}:{slots:{},revision:0};
 const confirmed=new Map(),buffered=new Map(),display=new Map(),listeners=new Map(),queue=[];
 const history=new Map();
 let active=true,saving=false;
 function check(){if(!active||auth.currentUser?.uid!==uid)throw Error('Please sign in again.');}
 const validDay=day=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day);
 const validSlot=slot=>Number.isInteger(slot)&&slot>=0&&slot<SLOTS_PER_DAY;
 function accept(map,day,record){
  if(record.revision<=(map.get(day)?.revision??-2))return false;
  map.set(day,record);return true;
 }
 function changed(records){
  for(const [day,slots] of records){
   history.delete(day);
   const value=JSON.stringify(slots);
   if(value===display.get(day)?.value)continue;
   display.set(day,{value,slots});listeners.get(day)?.(slots);
  }
 }
 function project(operation,lookup){
  const records=new Map(operation.days.map(day=>[day,{...lookup(day)}])),sourceDays=new Map();
  for(const {from,entry} of operation.changes){
   if(!from)continue;
   if(!sourceDays.has(from.day))sourceDays.set(from.day,daySlots(records.get(from.day),operation.due[from.day]||[],from.day));
   const previous=sourceDays.get(from.day)[from.slot];
   if(!previous?.some(item=>item.start===from.slot&&sameOccurrence(item.entry,entry,from.day)))throw Error('A task moved. Choose it again.');
  }
  for(const change of operation.changes)applyChange(records,change,true);
  for(const change of operation.changes)applyChange(records,change,false);
  return records;
 }
 function rebase(days){
  const next=new Map([...days].filter(day=>confirmed.has(day)).map(day=>[day,confirmed.get(day).slots]));
  for(let i=0;i<queue.length;){
   const operation=queue[i];
   try{
    for(const [day,slots] of project(operation,day=>next.get(day)??confirmed.get(day)?.slots))next.set(day,slots);
    i++;
   }catch(error){queue.splice(i,1);operation.reject(error);}
  }
  changed(next);
 }
 async function push(){
  if(saving||!active||!queue.length)return;
  saving=true;const operation=queue[0],{days}=operation;
  let error;
  try{
   const committed=await sdk.runTransaction(db,async tx=>{
    check();const rows=new Map(await Promise.all(days.map(async day=>[day,read(await tx.get(ref(day)))])));check();
    const next=project(operation,day=>rows.get(day).slots),saved=new Map();
    for(const [day,slots] of next){
     const value=JSON.stringify(slots),revision=rows.get(day).revision+1;
     if(new TextEncoder().encode(value).length>650000)throw Error('This day has too much text to save.');
     tx.set(ref(day),{value,version:1,revision,updatedAt:sdk.serverTimestamp()});
     saved.set(day,{slots,revision});
    }
    return saved;
   });
   check();for(const [day,record] of committed)accept(confirmed,day,record);
  }catch(reason){error=reason;}
  if(!active)return;
  queue.shift();saving=false;
  const touched=new Set([...days,...buffered.keys()]);
  for(const [day,record] of buffered)accept(confirmed,day,record);
  buffered.clear();rebase(touched);
  if(error)operation.reject(error);else operation.resolve();
  void push();
 }
 return {
  async recentDays(dates){
   check();
   const live=day=>listeners.has(day)||queue.some(op=>op.days.includes(day));
   const now=Date.now();
   for(const [day,row] of history)if(row.expires<=now)history.delete(day);
   const missing=dates.filter(day=>!(live(day)&&display.has(day))&&!history.has(day));
   if(missing.length){
    // One bounded request on opening the popup, no additional live listeners.
    const records=await sdk.getDocsFromServer(sdk.query(sdk.collection(db,'users',uid,'progress'),
     sdk.where(sdk.documentId(),'in',missing.map(day=>'task-calendar-'+day))));
    check();
    const rows=new Map(records.docs.map(doc=>[doc.id,read(doc).slots]));
    for(const day of missing)history.set(day,{slots:rows.get('task-calendar-'+day)||{},expires:Date.now()+60000});
   }
   return new Map(dates.map(day=>[day,(live(day)&&display.has(day))?display.get(day).slots:history.get(day)?.slots??display.get(day)?.slots??{}]));
  },
  watch(day,render,fail){
   check();listeners.set(day,render);
   if(display.has(day))render(display.get(day).slots);
   const stop=sdk.onSnapshot(ref(day),{includeMetadataChanges:true},snap=>{
    if(!active||auth.currentUser?.uid!==uid||snap.metadata?.hasPendingWrites)return;
    try{
     if(snap.metadata?.fromCache&&(!snap.exists()||confirmed.has(day)))return;
     const record=read(snap);
     if(snap.metadata?.fromCache)record.revision=-1;
     if(queue.some(operation=>operation.days.includes(day)))accept(buffered,day,record);
     else if(accept(confirmed,day,record))changed([[day,record.slots]]);
    }catch(error){fail(error);}
   },fail);
   return()=>{listeners.delete(day);stop();};
  },
  async save(change){
   check();
   const changes=(change.changes||[change]).map(({entry,from=null,to=null,skipOccurrence=false})=>{
    const length=entry.length||1;
    if((!from&&!to)||[from,to].some(point=>point&&(!validDay(point.day)||!validSlot(point.slot)))||!Number.isInteger(length)||length<1||(to&&to.slot+length>SLOTS_PER_DAY))throw Error('Choose a time range within one day.');
    const origin=entry.eternal?(entry.origin||from?.day):null;
    if(entry.eternal&&!validDay(origin))throw Error('Invalid recurring task.');
    return {entry,from,to,origin,skipOccurrence:!!(origin&&!to&&skipOccurrence)};
   });
   const operation={changes,due:change.due||{},days:[...new Set(changes.flatMap(c=>[c.from?.day,c.to?.day,c.origin]).filter(Boolean))]};
   const next=project(operation,day=>display.get(day)?.slots);
   return new Promise((resolve,reject)=>{
    queue.push({...operation,resolve,reject});changed(next);void push();
   });
  },
  dispose(){
   active=false;listeners.clear();confirmed.clear();buffered.clear();display.clear();history.clear();
   for(const operation of queue.splice(0))operation.reject(Error('Account changed.'));
  }
 };
}
