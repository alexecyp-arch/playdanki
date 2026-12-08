export function createCalendarStore({auth,db,sdk,uid}){
 const ref=day=>sdk.doc(db,'users',uid,'progress','task-calendar-'+day);
 const read=snap=>snap.exists()?JSON.parse(snap.data().value):{};
 let active=true;
 function check(){if(!active||auth.currentUser?.uid!==uid)throw Error('Please sign in again.');}
 return {
  watch(day,render,fail){
   check();
   return sdk.onSnapshot(ref(day),{includeMetadataChanges:true},snap=>{
    if(!active||auth.currentUser?.uid!==uid||snap.metadata?.hasPendingWrites||snap.metadata?.fromCache)return;
    try{render(read(snap));}catch(error){fail(error);}
   },fail);
  },
  async save(day,{entry,from=null,to=null}){
   check();
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||[from,to].some(slot=>slot!==null&&(!Number.isInteger(slot)||slot<0||slot>=48))||(from===null&&to===null))throw Error('Choose a time slot.');
   return sdk.runTransaction(db,async tx=>{
    check();const doc=ref(day),snap=await tx.get(doc),slots=read(snap);check();
    if(from!==null&&slots[from]?.id!==entry.id)throw Error('This task moved. Choose it again.');
    if(to!==null&&slots[to]&&to!==from&&slots[to].id!==entry.id)throw Error('That time slot is already taken.');
    if(from===null&&Object.values(slots).some(item=>item.id===entry.id))throw Error('This task is already scheduled.');
    if(from!==null)delete slots[from];
    if(to!==null)slots[to]=entry;
    const value=JSON.stringify(slots);
    if(new TextEncoder().encode(value).length>650000)throw Error('This day has too much text to save.');
    tx.set(doc,{value,version:1,revision:(snap.exists()?snap.data().revision:0)+1,updatedAt:sdk.serverTimestamp()});
   });
  },
  dispose(){active=false;}
 };
}
