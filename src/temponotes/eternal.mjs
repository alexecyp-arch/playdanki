export const noteColors=Object.freeze({
 brown:'#634125',green:'#091a13',blue:'#102240',purple:'#2a1c3b',burgundy:'#381823',amber:'#382b12',
 'black-charcoal':'#191a1d','golden-oak':'#8b622f',redwood:'#77382b','weathered-ash':'#59605f',
 'olive-wood':'#8b8e57'
});
export const weekdays=['SUN','MON','TUE','WED','THU','FRI','SAT'];
// Earlier versions kept only the last dismissal. Unknown past days are not misses.
const trackingStart='2026-12-04';
function localDateOffset(now,offset){
 const date=new Date(now);
 return new Date(date.getFullYear(),date.getMonth(),date.getDate()+offset);
}
function dayMark(task,history,date){
 const key=localDay(date);
 if(key<trackingStart||key<localDay(new Date(task.createdAt)))return '-';
 if(task.dismissedOn===key)return '1';
 if(history){
  const daysBack=(Date.parse(history.end)-Date.parse(key))/86400000;
  const index=history.marks.length-1-daysBack;
  if(index>=0&&index<history.marks.length)return history.marks[index];
 }
 return task.days.includes(date.getDay())?'0':'-';
}
export function completionHistory(task,history,now,completed){
 // Freeze past dates under the schedule that actually applied to them.
 // Today stays editable until completed.
 const last=completed||dayMark(task,history,new Date(now))==='1'?0:-1;
 let marks='';
 for(let offset=last-29;offset<=last;offset++){
  marks+=offset===0?'1':dayMark(task,history,localDateOffset(now,offset));
 }
 return {end:localDay(localDateOffset(now,last)),marks};
}
export function completionRate(task,history,now){
 let finished=0,missed=0;
 for(let offset=-29;offset<=0;offset++){
  const mark=dayMark(task,history,localDateOffset(now,offset));
  if(mark==='1')finished++;
  else if(mark==='0'&&offset<0)missed++;
 }
 return finished+missed?Math.round(100*finished/(finished+missed)):null;
}
export function localDay(date){return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');}
export function occurrences(schedules,now,adjustments={}){
 const date=new Date(now),day=localDay(date),createdAt=new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime(),expiresAt=new Date(date.getFullYear(),date.getMonth(),date.getDate()+1).getTime();
 const enabled=schedules.filter(s=>s.days.length>0);
 const result=enabled.filter(s=>s.days.includes(date.getDay())&&s.dismissedOn!==day).map(s=>({id:'eternal:'+s.id+':'+day,eternalId:s.id,body:s.body,color:s.color||'brown',createdAt,expiresAt}));
 for(const [id,until] of Object.entries(adjustments)){const match=/^eternal:([0-9a-f-]{36}):(\d{4}-\d{2}-\d{2})$/i.exec(id);if(!match||!Number.isSafeInteger(until))continue;const existing=result.find(n=>n.id===id);if(existing)existing.expiresAt=until;else if(until>now){const schedule=enabled.find(s=>s.id===match[1]);if(schedule&&schedule.dismissedOn!==match[2])result.push({id,eternalId:schedule.id,body:schedule.body,color:schedule.color||'brown',createdAt:new Date(match[2]+'T00:00:00').getTime(),expiresAt:until});}}
 const active=new Map();
 for(const note of result.filter(n=>n.expiresAt>now).sort((a,b)=>a.createdAt-b.createdAt)){const prior=active.get(note.eternalId);if(prior)prior.expiresAt=Math.max(prior.expiresAt,note.expiresAt);else active.set(note.eternalId,note);}
 return [...active.values()];
}
export function validSchedule(body,days){return typeof body==='string'&&!!body.trim()&&body.trim().length<=10000&&Array.isArray(days)&&days.length<=7&&new Set(days).size===days.length&&days.every(d=>Number.isInteger(d)&&d>=0&&d<=6);}
