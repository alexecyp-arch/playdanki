export const SLOTS_PER_DAY=48;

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
 for(let slot=0,index=0;slot<SLOTS_PER_DAY&&index<remaining.length;slot++){
  if(!slots[slot])slots[slot]=[{entry:remaining[index++],start:slot}];
 }
 return slots;
}
function setEntries(slots,slot,entries){
 if(entries.length)slots[slot]=entries.length===1?entries[0]:entries;
 else delete slots[slot];
}

export function createCalendarStore({auth,db,sdk,uid}){
 const ref=day=>sdk.doc(db,'users',uid,'progress','task-calendar-'+day);
 const read=snap=>snap.exists()?JSON.parse(snap.data().value):{};
 let active=true;
 function check(){if(!active||auth.currentUser?.uid!==uid)throw Error('Please sign in again.');}
 const validDay=day=>/^\d{4}-\d{2}-\d{2}$/.test(day);
 const validSlot=slot=>Number.isInteger(slot)&&slot>=0&&slot<SLOTS_PER_DAY;
 function write(tx,record){
  const value=JSON.stringify(record.slots);
  if(new TextEncoder().encode(value).length>650000)throw Error('This day has too much text to save.');
  tx.set(record.doc,{value,version:1,revision:record.revision+1,updatedAt:sdk.serverTimestamp()});
 }
 return {
  watch(day,render,fail){
   check();
   return sdk.onSnapshot(ref(day),{includeMetadataChanges:true},snap=>{
    if(!active||auth.currentUser?.uid!==uid||snap.metadata?.hasPendingWrites||snap.metadata?.fromCache)return;
    try{render(read(snap));}catch(error){fail(error);}
   },fail);
  },
  async save({entry,from=null,to=null,due={}}){
   check();
   const length=entry.length||1;
   if((!from&&!to)||[from,to].some(point=>point&&(!validDay(point.day)||!validSlot(point.slot)))||!Number.isInteger(length)||length<1||(to&&to.slot+length>SLOTS_PER_DAY))throw Error('Choose a time range within one day.');
   const origin=entry.eternal?(entry.origin||from?.day):null;
   if(entry.eternal&&!validDay(origin))throw Error('Invalid recurring task.');
   const dates=new Set([from?.day,to?.day,origin].filter(Boolean));
   return sdk.runTransaction(db,async tx=>{
    check();const records=new Map(await Promise.all([...dates].map(async day=>{
     const doc=ref(day),snap=await tx.get(doc);
     return [day,{doc,slots:read(snap),revision:snap.exists()?snap.data().revision:0}];
    })));check();
    const source=records.get(from?.day),target=records.get(to?.day),home=records.get(origin);
    const previous=from&&daySlots(source.slots,due[from.day]||[],from.day)[from.slot];
    if(from&&!previous?.some(item=>item.start===from.slot&&sameOccurrence(item.entry,entry,from.day)))throw Error('This task moved. Choose it again.');
    if(source)setEntries(source.slots,from.slot,entriesAt(source.slots,from.slot).filter(item=>!sameOccurrence(item,entry,from.day)));
    if(target)setEntries(target.slots,to.slot,[...entriesAt(target.slots,to.slot),origin?{...entry,origin}:entry]);
    if(home){
     const relocated={...home.slots.relocated};
     if(to&&to.day!==origin)relocated[entry.id]=true;
     else delete relocated[entry.id];
     if(Object.keys(relocated).length)home.slots.relocated=relocated;
     else delete home.slots.relocated;
    }
    for(const record of records.values())write(tx,record);
   });
  },
  dispose(){active=false;}
 };
}
