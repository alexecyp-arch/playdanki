export const MONTH_DAYS=30;
const YEAR_DAYS=12*MONTH_DAYS;
const NAME_LIMIT=240;
export function formatDuration(days){
 const years=Math.floor(days/YEAR_DAYS);
 const months=Math.floor(days%YEAR_DAYS/MONTH_DAYS);
 return [[years,'YEAR'],[months,'MONTH'],[days%MONTH_DAYS,'DAY']]
  .filter(([amount])=>amount>0)
  .map(([amount,unit])=>amount+' '+unit+(amount===1?'':'S'))
  .join(' ')||'0 DAYS';
}

function decode(value){
 try {
  const rows=JSON.parse(value);
  return Array.isArray(rows)?rows.filter(row=>row&&typeof row.id==='string'&&typeof row.name==='string'&&Number.isSafeInteger(row.days)&&row.days>=0):[];
 } catch { return []; }
}

export function createGoalsStore({auth,db,sdk,uid,onChange}){
 const ref=sdk.doc(db,'users',uid,'progress','goals');
 let active=true,ready=false,revision=-1;
 const isOwner=()=>active&&auth.currentUser?.uid===uid;
 function receive(rows,synced,nextRevision){
  if(!isOwner()||nextRevision<revision)return;
  revision=nextRevision;
  ready=synced;
  onChange(rows,ready);
 }
 const stop=sdk.onSnapshot(ref,{includeMetadataChanges:true},snapshot=>{
  if(!isOwner()||snapshot.metadata?.hasPendingWrites)return;
  const data=snapshot.exists()?snapshot.data():null;
  receive(decode(data?.value),!snapshot.metadata?.fromCache,data?.revision??0);
 },()=>{if(isOwner()){ready=false;onChange(null,false);}});

 async function update(change){
  if(!isOwner()||!ready)throw Error('WAIT FOR SYNC');
  const result=await sdk.runTransaction(db,async tx=>{
   if(!isOwner())throw Error('SIGN IN');
   const snapshot=await tx.get(ref);
   if(!isOwner())throw Error('SIGN IN');
   const data=snapshot.exists()?snapshot.data():null;
   const rows=change(decode(data?.value)),rev=(data?.revision??0)+1;
   tx.set(ref,{value:JSON.stringify(rows),revision:rev,version:1,updatedAt:sdk.serverTimestamp()});
   return {rows,rev};
  });
  receive(result.rows,true,result.rev);
 }

 return {
  add(label){
   const name=label.trim(),id=crypto.randomUUID();
   if(!name||name.length>NAME_LIMIT)throw Error('ENTER A TARGET UP TO '+NAME_LIMIT+' CHARACTERS');
   return update(rows=>[...rows,{id,name,days:0}]);
  },
  adjust(id,delta){
   return update(rows=>{
    const row=rows.find(goal=>goal.id===id);
    if(!row)throw Error('TARGET NOT FOUND');
    const days=Math.max(0,row.days+delta);
    if(!Number.isSafeInteger(days))throw Error('DURATION LIMIT REACHED');
    row.days=days;
    return rows;
   });
  },
  remove(id){return update(rows=>rows.filter(row=>row.id!==id));},
  dispose(){active=false;stop();}
 };
}
