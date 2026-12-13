import {endOfDay,dayDeadline,nextDay,orderKey,validOrder} from './daily-notes.mjs';
import {validSchedule,localDay,occurrences,noteColors,completionHistory,completionRate} from './eternal.mjs';
import {createDayOrder,mergeNoteOrder} from './note-order.mjs';
import {SLOTS_PER_DAY} from './calendar-store.mjs';
// Private, account-scoped adapter for the original Temponote interface.
export async function createNotesStore({auth,db,sdk,uid,now=Date.now,signal,calendarOnly=false}){
  const {doc,collection,setDoc,getDoc,serverTimestamp,onSnapshot,runTransaction,deleteDoc}=sdk;
  let disposed=false,offset=0,notes=new Map(),eternal=new Map(),syncError=null,eternalError=null,adjustments={},noteOrder={ids:[],dayOrder:null},colors={};
  const check=()=>{if(disposed||auth.currentUser?.uid!==uid)throw Error('Please sign in again.');};
  const time=()=>now()+offset;
  const reference=id=>doc(db,'users',uid,'temponotes',id);
  const permanent=id=>doc(db,'users',uid,'eternalNotes',id);
  const scheduleListeners=new Set();
  const settingFor=(map,id)=>typeof map[id]==='string'?{color:map[id]}:map[id]||{};
  const schedules=()=>[...eternal.values()].map(n=>({color:'brown',...n,...settingFor(colors,n.id)}));
  let scheduleQueued=false;
  function notifySchedules(){
    if(scheduleQueued||!scheduleListeners.size)return;
    scheduleQueued=true;queueMicrotask(()=>{
      scheduleQueued=false;
      if(disposed||auth.currentUser?.uid!==uid)return;
      const current=schedules();for(const fn of scheduleListeners)fn(current);
    });
  }
  check();
  const colorRef=doc(db,'users',uid,'progress','eternal-note-colors');
  const validStartSlot=slot=>Number.isInteger(slot)&&slot>=0&&slot<SLOTS_PER_DAY;
  const validLength=slots=>Number.isInteger(slots)&&slots>=1&&slots<=SLOTS_PER_DAY;
  const validDuration=(day,slots)=>/^[0-6]$/.test(day)&&validLength(slots);
  // Keep the defaults in effect when each day closed. Per-day calendar
  // edits and deletions still take precedence. No midnight writes required.
  function pastTimings(task,old,now){
    const date=new Date(now),created=localDay(new Date(task.createdAt)),past={};
    date.setHours(12,0,0,0);
    for(let i=0;i<30;i++){
      date.setDate(date.getDate()-1);
      const key=localDay(date),day=date.getDay();
      if(key<created)break;
      const length=task.days.includes(day)?old.durations?.[day]||1:0;
      past[key]=old.past?.[key]??[length,old.startSlot??null];
    }
    return past;
  }
  const readColors=s=>{try{
   const v=JSON.parse(s.data().value);
   return Object.fromEntries(Object.entries(v).filter(([id])=>validId(id)).flatMap(([id,value])=>{
    if(typeof value==='string')return Object.hasOwn(noteColors,value)?[[id,value]]:[];
    if(!value||typeof value!=='object')return [];
    const color=Object.hasOwn(noteColors,value.color)?value.color:'brown';
    const durations=Object.fromEntries(Object.entries(value.durations||{}).filter(([day,slots])=>validDuration(day,slots)));
    const past=Object.fromEntries(Object.entries(value.past||{}).filter(([key,pair])=>
     /^\d{4}-\d{2}-\d{2}$/.test(key)&&Array.isArray(pair)&&pair.length===2&&
     (pair[0]===0||validLength(pair[0]))&&(pair[1]===null||validStartSlot(pair[1]))));
    return [[id,{color,durations,startSlot:validStartSlot(value.startSlot)?value.startSlot:null,past}]];
   }));
  }catch{return {};}};
  let colorsReady;
  const firstCalendarColors=new Promise(resolve=>{colorsReady=resolve;});
  const stopColors=onSnapshot(colorRef,{includeMetadataChanges:true},s=>{
    if(disposed||auth.currentUser?.uid!==uid||s.metadata?.hasPendingWrites)return;
    colors=readColors(s);if(!s.metadata?.fromCache)colorsReady();notifySchedules();
  },colorsReady);
  const firstColors=calendarOnly?firstCalendarColors:getDoc(colorRef).then(s=>{check();colors=readColors(s);});
  const historyRef=doc(db,'users',uid,'progress','eternal-task-completion');
  const readHistory=s=>s.exists()?JSON.parse(s.data().value):{};
  let histories={};
  const stopHistory=calendarOnly?()=>{}:onSnapshot(historyRef,{includeMetadataChanges:true},s=>{if(!disposed&&auth.currentUser?.uid===uid)histories=readHistory(s);},()=>{});
  const firstHistory=calendarOnly?null:getDoc(historyRef).then(s=>{check();histories=readHistory(s);});
  function saveHistory(tx,snapshot,id,record){
    const value=readHistory(snapshot);
    if(record)value[id]=record;else delete value[id];
    tx.set(historyRef,{value:JSON.stringify(value),version:1,revision:(snapshot.exists()?snapshot.data().revision:0)+1,updatedAt:serverTimestamp()});
  }
  const orderRef=doc(db,'users',uid,'progress','note-order');
  const readOrder=s=>{
    try{
      const {ids,dayOrder}=JSON.parse(s.data().value);
      const validDay=dayOrder&&typeof dayOrder.day==='string'&&validOrder(dayOrder.ids)&&dayOrder.expiries&&typeof dayOrder.expiries==='object';
      return {ids:validOrder(ids)?ids:[],dayOrder:validDay?dayOrder:null};
    }catch{return {ids:[],dayOrder:null};}
  };
  const stopOrder=calendarOnly?()=>{}:onSnapshot(orderRef,{includeMetadataChanges:true},s=>{if(!disposed&&auth.currentUser?.uid===uid)noteOrder=readOrder(s);},()=>{});
  const firstOrder=calendarOnly?null:getDoc(orderRef).then(s=>{check();noteOrder=readOrder(s);});
  const adjustmentsRef=doc(db,'users',uid,'progress','eternal-note-times');
  const readAdjustments=s=>{try{return s.exists()?JSON.parse(s.data().value):{};}catch{return {};}};
  const stopAdjustments=calendarOnly?()=>{}:onSnapshot(adjustmentsRef,{includeMetadataChanges:true},s=>{if(!disposed&&auth.currentUser?.uid===uid)adjustments=readAdjustments(s);},()=>{});
  const firstAdjustments=calendarOnly?null:getDoc(adjustmentsRef).then(s=>{check();adjustments=readAdjustments(s);});
  check();
  const clock=doc(db,'users',uid,'temponotesMeta','clock');
  async function syncClock(){
    await setDoc(clock,{serverNow:serverTimestamp()});
    const stamp=(await getDoc(clock)).data()?.serverNow;
    check();
    if(!stamp?.toMillis)throw Error('Could not sync the clock. Please refresh.');
    offset=Math.round(stamp.toMillis())-now();
  }
  let firstResolve,firstReject;
  const first=new Promise((resolve,reject)=>{firstResolve=resolve;firstReject=reject;});
  const stop=calendarOnly?()=>{}:onSnapshot(collection(db,'users',uid,'temponotes'),{includeMetadataChanges:true},snapshot=>{
    if(disposed||auth.currentUser?.uid!==uid)return;
    notes=new Map(snapshot.docs.map(d=>[d.id,{id:d.id,...d.data()}]));
    syncError=null;if(snapshot.metadata?.fromCache!==true)firstResolve();
  },error=>{syncError=error;firstReject(error);});
  if(calendarOnly)firstResolve();
  let eternalResolve,eternalReject;
  const firstEternal=new Promise((resolve,reject)=>{eternalResolve=resolve;eternalReject=reject;});
  const stopEternal=onSnapshot(collection(db,'users',uid,'eternalNotes'),{includeMetadataChanges:true},snapshot=>{
    if(disposed||auth.currentUser?.uid!==uid)return;eternal=new Map(snapshot.docs.map(d=>[d.id,{id:d.id,...d.data()}]));eternalError=null;if(snapshot.metadata?.fromCache!==true)eternalResolve();notifySchedules();
  },error=>{eternalError=error;eternalReject(error);});
  let abortReject;const aborted=new Promise((resolve,reject)=>{abortReject=reject;});
  const cancel=()=>{disposed=true;stop();stopEternal();stopAdjustments();stopOrder();stopColors();stopHistory();notes.clear();eternal.clear();abortReject(Error('Account changed.'));};
  signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
  try{await Promise.race([Promise.all([first,firstEternal,calendarOnly?null:syncClock(),firstAdjustments,firstOrder,firstColors,firstHistory]),aborted]);check();}catch(error){stop();stopEternal();stopAdjustments();stopOrder();stopColors();stopHistory();signal?.removeEventListener('abort',cancel);throw error;}
  const cleaning=new Set();
  async function request(url,options={}){
    try{
      check();if(syncError||eternalError)throw syncError||eternalError;
      const method=options.method||'GET',t=time();
      const route=new URL(url,'https://playdanki.com');
      if(route.pathname==='/api/note-order'){
        const {ids}=JSON.parse(options.body||'{}');if(method!=='POST'||!validOrder(ids))throw Error('Invalid task order.');
        const midnight=endOfDay(t),existingRecurring=new Set([...eternal.keys()].map(id=>'eternal:'+id));
        const recurringToday=occurrences([...eternal.values()],t,adjustments);
        const oneDayRecurring=new Set(recurringToday.filter(note=>note.expiresAt<=midnight).map(note=>orderKey(note.id)));
        const dayOrder=createDayOrder(recurringToday,ids,t);
        const saved=await runTransaction(db,async tx=>{
          check();const state=await tx.get(orderRef);check();
          const next={ids:mergeNoteOrder(readOrder(state).ids,ids,existingRecurring,oneDayRecurring),dayOrder};
          tx.set(orderRef,{value:JSON.stringify(next),version:1,revision:(state.exists()?state.data().revision:0)+1,updatedAt:serverTimestamp()});
          return next;
        });
        check();noteOrder=saved;return Response.json({ok:true,...saved});
      }
      if(route.pathname!=='/api/notes'&&route.pathname!=='/api/eternal')throw Error('Invalid request.');
      if(route.pathname==='/api/eternal'){
        if(method==='DELETE'){
          const id=route.searchParams.get('id');if(!validId(id))throw Error('Invalid task.');
          await runTransaction(db,async tx=>{
            check();const history=await tx.get(historyRef);check();
            tx.delete(permanent(id));
            if(readHistory(history)[id])saveHistory(tx,history,id,null);
          });check();eternal.delete(id);notifySchedules();return Response.json({ok:true});
        }
        const {id,body,days,dismiss,occurrenceId,completedOn,color,durations,startSlot}=JSON.parse(options.body||'{}');
        if(!validId(id))throw Error('Invalid task.');
        if(method==='PATCH'&&days===1){
          const expected='eternal:'+id+':';if(typeof occurrenceId!=='string'||!occurrenceId.startsWith(expected))throw Error('Invalid task.');
          const saved=await runTransaction(db,async tx=>{check();const schedule=await tx.get(permanent(id)),state=await tx.get(adjustmentsRef);check();if(!schedule.exists())throw Error('This task was removed.');const times=readAdjustments(state),note=occurrences([{id,...schedule.data()}],time(),times).find(n=>n.id===occurrenceId);if(!note)throw Error('This task has expired.');const expiresAt=nextDay(note.expiresAt);if(expiresAt>time()+31536000000)throw Error('Maximum duration is one year.');const value=Object.fromEntries(Object.entries(times).filter(([key,until])=>key.slice(-10)>=localDay(new Date(time()))||until>time()));value[occurrenceId]=expiresAt;tx.set(adjustmentsRef,{value:JSON.stringify(value),version:1,revision:(state.exists()?state.data().revision:0)+1,updatedAt:serverTimestamp()});return {value,expiresAt};});check();adjustments=saved.value;return Response.json({id:occurrenceId,expiresAt:saved.expiresAt,serverNow:time()});
        }
        if(method==='PATCH'&&dismiss===true){
          const dismissedOn=localDay(new Date(t));
          if(completedOn&&completedOn!==dismissedOn)throw Error('The day changed. Refresh and try again.');
          await runTransaction(db,async tx=>{
            check();const r=permanent(id),s=await tx.get(r),state=await tx.get(adjustmentsRef),history=await tx.get(historyRef);
            check();if(!s.exists())throw Error('This task was removed.');
            const task={id,...s.data()},times=readAdjustments(state);
            if(task.dismissedOn===dismissedOn)return;
            if(!occurrences([task],t,times).some(n=>!occurrenceId||n.id===occurrenceId))throw Error('This task is no longer due.');
            saveHistory(tx,history,id,completionHistory(task,readHistory(history)[id],t,true));
            for(const key of Object.keys(times))if(key.startsWith('eternal:'+id+':')&&times[key]>time())times[key]=0;tx.update(r,{dismissedOn});tx.set(adjustmentsRef,{value:JSON.stringify(times),version:1,revision:(state.exists()?state.data().revision:0)+1,updatedAt:serverTimestamp()});adjustments=times;});
          check();const old=eternal.get(id);if(old)eternal.set(id,{...old,dismissedOn});return Response.json({ok:true});
        }
        if(!['POST','PATCH'].includes(method)||!validSchedule(body,days)||(color!==undefined&&!Object.hasOwn(noteColors,color)))throw Error('Invalid task or weekdays.');
        if(durations!==undefined&&(!durations||typeof durations!=='object'||Array.isArray(durations)||Object.entries(durations).some(([day,slots])=>!validDuration(day,slots)||!days.includes(Number(day)))))throw Error('Choose a duration in 30-minute increments for a selected weekday.');
        if(startSlot!=null&&!validStartSlot(startSlot))throw Error('Choose a start time in 30-minute increments.');
        if(calendarOnly&&method==='POST')await syncClock();
        const saved=await runTransaction(db,async tx=>{
          check();const r=permanent(id),s=await tx.get(r),colorState=await tx.get(colorRef);check();
          if(method==='POST'&&s.exists())return {task:{id,...s.data()}};
          if(method==='PATCH'&&!s.exists())throw Error('This task was removed.');
          const changedDays=s.exists()&&s.data().days.join(',')!==[...days].sort().join(',');
          if(changedDays){
            const history=await tx.get(historyRef);check();
            saveHistory(tx,history,id,completionHistory(s.data(),readHistory(history)[id],t,false));
          }
          const value=s.exists()?{...s.data(),body:body.trim(),days:[...days].sort()}:{body:body.trim(),days:[...days].sort(),createdAt:time(),dismissedOn:''};
          tx.set(r,value);
          let setting;
          if(changedDays||color!==undefined||durations!==undefined||startSlot!==undefined){
            const nextColors=readColors(colorState),old=settingFor(nextColors,id);
            setting={color:color??old.color??'brown',durations:durations??old.durations??{},startSlot:startSlot===undefined?old.startSlot??null:startSlot};
            if(setting.startSlot!==null&&days.some(day=>setting.startSlot+(setting.durations[day]||1)>SLOTS_PER_DAY))throw Error('The task must end by midnight.');
            if(s.exists())setting.past=pastTimings(s.data(),old,t);
            nextColors[id]=setting;
            tx.set(colorRef,{value:JSON.stringify(nextColors),version:1,revision:(colorState.exists()?colorState.data().revision:0)+1,updatedAt:serverTimestamp()});
          }
          return {task:{id,...value},setting};
        });check();if(saved.setting)colors={...colors,[id]:saved.setting};eternal.set(id,saved.task);notifySchedules();return Response.json({ok:true});
      }
      if(method==='GET'){
        // Keep existing active notes, aligning old hour-based deadlines to midnight.
        await Promise.all([...notes.values()].filter(n=>n.expiresAt>t&&n.daily!==true).map(n=>runTransaction(db,async tx=>{check();const r=reference(n.id),s=await tx.get(r);check();if(!s.exists()||s.data().expiresAt<=time())return;const value=s.data(),expiresAt=dayDeadline(value.expiresAt);tx.update(r,{expiresAt,daily:true});}).catch(error=>{throw Error('Could not update note deadlines. Please refresh.');})));check();

        for(const n of notes.values())if(n.expiresAt<=t&&!cleaning.has(n.id)){
          // Like the original, expiry hides immediately; storage cleanup runs on sync.
          cleaning.add(n.id);
          runTransaction(db,async tx=>{check();const r=reference(n.id),s=await tx.get(r);check();if(s.exists()&&s.data().expiresAt<=time())tx.delete(r);})
            .catch(()=>{}).finally(()=>cleaning.delete(n.id));
        }
        notes=new Map([...notes].map(([id,n])=>[id,n.expiresAt>t?{...n,expiresAt:n.daily===true?n.expiresAt:dayDeadline(n.expiresAt),daily:true}:n]));
        return Response.json({noteOrder:noteOrder.ids,dayOrder:noteOrder.dayOrder,notes:[...notes.values()].filter(n=>n.expiresAt>t),eternalNotes:schedules().map(n=>({...n,rate:completionRate(n,histories[n.id],t)})),eternalAdjustments:adjustments,serverNow:t});
      }
      if(method==='DELETE'){
        const id=new URL(url,'https://playdanki.com').searchParams.get('id');
        if(!id||!validId(id))throw Error('Invalid task.');
        await deleteDoc(reference(id));check();notes.delete(id);
        return Response.json({ok:true});
      }
      const data=JSON.parse(options.body||'{}'),{id,days}=data;
      if(!validId(id))throw Error('Invalid task.');
      if(method==='POST'){
        const body=typeof data.body==='string'?data.body.trim():'';
        if(!body||body.length>10000)throw Error('Invalid task.');
        const saved=await runTransaction(db,async tx=>{
          check();const r=reference(id),s=await tx.get(r);check();
          if(s.exists())return {id,...s.data()};
          const createdAt=time(),note={body,createdAt,expiresAt:endOfDay(createdAt),daily:true};
          tx.set(r,note);return {id,...note};
        });
        check();notes.set(id,saved);return Response.json({ok:true});
      }
      if(method==='PATCH'){
        if(days!==1)throw Error('Invalid day adjustment.');
        const saved=await runTransaction(db,async tx=>{
          check();const r=reference(id),s=await tx.get(r);check();
          if(!s.exists()||s.data().expiresAt<=time())throw Error('This task has expired.');
          const note=s.data(),expiresAt=nextDay(note.expiresAt);
          if(expiresAt>time()+31536000000)throw Error('Maximum duration is one year.');
          tx.update(r,{expiresAt});return {id,...note,expiresAt};
        });
        check();notes.set(id,saved);
        return Response.json({id,expiresAt:saved.expiresAt,serverNow:time()});
      }
      throw Error('Invalid request.');
    }catch(error){return Response.json({error:error.message||'Could not sync tasks.'},{status:400});}
  }
  return {request,subscribeSchedules(fn){check();scheduleListeners.add(fn);fn(schedules());return()=>scheduleListeners.delete(fn);},
    dispose(){disposed=true;stop();stopEternal();stopAdjustments();stopOrder();stopColors();stopHistory();signal?.removeEventListener('abort',cancel);notes.clear();eternal.clear();scheduleListeners.clear();}};
}
function validId(id){return typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);}
