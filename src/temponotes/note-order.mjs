import {endOfDay,MAX_NOTE_ORDER_ITEMS,orderKey} from './daily-notes.mjs';
import {localDay} from './eternal.mjs';
const recurring=id=>id.startsWith('eternal:');

export function createDayOrder(notes,ids,now){
 const expiries={};
 for(const note of notes){
  const key=orderKey(note.id);
  if(recurring(key))expiries[key]=note.expiresAt;
 }
 return {day:localDay(new Date(now)),ids,expiries};
}

// Explicit ordering changes display order only, never expiry or note text.
export function orderNotes(notes,order=[],now=Date.now(),dayOrder=null){
 const ranks=new Map((Array.isArray(order)?order:[]).map((id,i)=>[id,i]));
 const sameDay=dayOrder?.day===localDay(new Date(now));
 const dayRanks=new Map((sameDay?dayOrder.ids:[]).map((id,i)=>[id,i]));
 const midnight=endOfDay(now);
 const rank=note=>{
  const key=orderKey(note.id),isRecurring=recurring(key);
  if(dayRanks.has(key)&&(!isRecurring||dayOrder.expiries?.[key]===note.expiresAt))return dayRanks.get(key);
  if(isRecurring&&note.expiresAt>midnight)return Infinity;
  return dayRanks.size+(ranks.get(key)??Infinity);
 };
 return [...notes].sort((a,b)=>rank(a)-rank(b)||a.expiresAt-b.expiresAt||b.createdAt-a.createdAt||b.id.localeCompare(a.id));
}

export function mergeNoteOrder(previous,ordered,existingRecurring,oneDayRecurring){
 const visibleOrder=ordered.filter(id=>!recurring(id)||oneDayRecurring.has(id));
 const visible=new Set(visibleOrder);
 let spare=MAX_NOTE_ORDER_ITEMS-visible.size;
 const retained=previous.filter(id=>{
  if(!existingRecurring.has(id))return false;
  if(visible.has(id))return true;
  if(spare<=0)return false;
  spare--;
  return true;
 });
 const known=new Set(retained);
 const newAnchors=visibleOrder.filter(id=>known.has(id));
 let nextAnchor=0;
 // Rewrite only the slots of recurring notes that took part in this order.
 const anchors=retained.map(id=>visible.has(id)?newAnchors[nextAnchor++]:id);
 const before=new Map();
 let pending=[];
 for(const id of visibleOrder){
  if(known.has(id)){before.set(id,pending);pending=[];}
  else pending.push(id);
 }
 return [...anchors.flatMap(id=>[...(before.get(id)??[]),id]),...pending];
}
