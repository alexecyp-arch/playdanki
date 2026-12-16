import {bodyFatAge,heightInMeters,kilograms} from './model.mjs';
export function createWeightStore({auth,db,sdk,uid,onChange,onStatus,onTarget=()=>{}}){
 let active=true,ready=false,targetReady=false;
 const check=()=>{if(!active||auth.currentUser?.uid!==uid)throw Error('SIGN IN');};
 const ref=sdk.collection(db,'users',uid,'weights');
 // Weigh-ins have immutable server timestamps. Keep corrections keyed by the original entry ID.
 const editsRef=sdk.doc(db,'users',uid,'progress','weight-corrections');
 let readings=[],edits={},editsReady=false;
 const readEdits=snapshot=>snapshot.exists()?JSON.parse(snapshot.data().value):{};
 function publish(){
  onChange(readings.map(row=>Object.hasOwn(edits,row.id)?{...row,kg:edits[row.id]}:row));
 }
 const stopEdits=sdk.onSnapshot(editsRef,{includeMetadataChanges:true},snapshot=>{
  if(!active||auth.currentUser?.uid!==uid||snapshot.metadata?.hasPendingWrites)return;
  editsReady=!snapshot.metadata?.fromCache;
  edits=readEdits(snapshot);publish();
 },()=>{editsReady=false;if(active)onStatus('RETRY',false);});
 async function correct(id,kg){
  check();
  if(!ready||!editsReady)throw Error('OFFLINE');
  if(!readings.some(row=>row.id===id))throw Error('WEIGHT');
  const entry=sdk.doc(db,'users',uid,'weights',id);
  await sdk.runTransaction(db,async tx=>{
   check();
   const [original,snapshot]=await Promise.all([tx.get(entry),tx.get(editsRef)]);
   check();
   if(!original.exists())throw Error('WEIGHT');
   const next=readEdits(snapshot);
   if(kg===null)tx.delete(entry);
   if(kg===null||kg===original.data().kg)delete next[id];
   else next[id]=kg;
   if(!snapshot.exists()&&!Object.keys(next).length)return;
   tx.set(editsRef,{value:JSON.stringify(next),version:1,revision:(snapshot.exists()?snapshot.data().revision:0)+1,updatedAt:sdk.serverTimestamp()});
  });
  check();
 }
 const stop=sdk.onSnapshot(sdk.query(ref,sdk.orderBy('recordedAt','asc')),{includeMetadataChanges:true},snapshot=>{
  if(!active||auth.currentUser?.uid!==uid)return;
  ready=!snapshot.metadata.fromCache;
  readings=snapshot.docs.filter(d=>!d.metadata.hasPendingWrites).map(d=>{const p=d.data();return {id:d.id,kg:p.kg,time:p.recordedAt?.toMillis()};}).filter(p=>Number.isFinite(p.time));publish();
  onStatus(ready?'':'OFFLINE',ready);
 },()=>{if(active){ready=false;onStatus('RETRY',false);}});
 const targetRef=sdk.doc(db,'users',uid,'progress','weight-target');
 function readSettings(snapshot){
  const saved=snapshot.exists()?JSON.parse(snapshot.data().value):{};
  return {kg:saved.kg==null?null:kilograms(saved.kg,'KG'),heightM:heightInMeters(saved.heightM),age:bodyFatAge(saved.age)};
 }
 async function saveSettings(changes){
  check();if(!targetReady)throw Error('OFFLINE');
  await sdk.runTransaction(db,async tx=>{
   check();const snapshot=await tx.get(targetRef);check();
   const value=JSON.stringify({...readSettings(snapshot),...changes});
   tx.set(targetRef,{value,version:1,revision:(snapshot.exists()?snapshot.data().revision:0)+1,updatedAt:sdk.serverTimestamp()});
  });
  check();
 }
 const stopTarget=sdk.onSnapshot(targetRef,{includeMetadataChanges:true},snapshot=>{
  if(!active||auth.currentUser?.uid!==uid||snapshot.metadata?.hasPendingWrites)return;
  try{const {kg,heightM,age}=readSettings(snapshot);targetReady=!snapshot.metadata?.fromCache;onTarget(kg,targetReady,heightM,age);}
  catch{targetReady=false;onTarget(null,false,null);}
 },()=>{if(active){targetReady=false;onTarget(null,false,null);}});
 return {
  async add(value,unit){check();const kg=kilograms(value,unit);if(kg===null)throw Error('WEIGHT');if(!ready)throw Error('OFFLINE');
   await sdk.addDoc(ref,{kg,recordedAt:sdk.serverTimestamp()});check();
  },
  async edit(id,value,unit){
   const kg=kilograms(value,unit);
   if(kg===null)throw Error('WEIGHT');
   await correct(id,kg);
  },
  async remove(id){await correct(id,null);},
  async setTarget(value,unit){
   const empty=String(value).trim()==='',kg=empty?null:kilograms(value,unit);
   if(!empty&&kg===null)throw Error('WEIGHT');
   await saveSettings({kg});
  },
  async setHeight(value){
   const empty=String(value).trim()==='',heightM=empty?null:heightInMeters(value);
   if(!empty&&heightM===null)throw Error('HEIGHT');
   await saveSettings({heightM});
   return heightM;
  },
  async setAge(value){
   const empty=String(value).trim()==='',age=bodyFatAge(value);
   if(!empty&&age===null)throw Error('AGE');
   await saveSettings({age});
   return age;
  },
  dispose(){active=false;ready=targetReady=false;stop();stopTarget();stopEdits();}
 };
}
