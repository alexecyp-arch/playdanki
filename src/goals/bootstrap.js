import {createGoalsStore,dueDate,formatDuration,remainingDays,MONTH_DAYS,YEAR_DAYS} from './store.mjs';
import {createLockedStore} from '../temponotes/locked-store.mjs';
import {unlockNotes,validPassword} from '../temponotes/locked-crypto.mjs';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import {getAuth,onAuthStateChanged,beforeAuthStateChanged,GoogleAuthProvider,signInWithPopup} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';

const $=id=>document.getElementById(id);
const app=initializeApp(JSON.parse($('auth-config').textContent).firebase);
const auth=getAuth(app),db=sdk.getFirestore(app);
const panel=$('goals-panel'),list=$('goals-list'),name=$('goals-name'),status=$('goals-status');
const durationButtons=[
 ['+1 D','Add 1 day',1],
 ['-1 D','Subtract 1 day',-1],
 ['+1 M','Add 1 month',MONTH_DAYS],
 ['-1 M','Subtract 1 month',-MONTH_DAYS],
 ['+1 Y','Add 1 year',YEAR_DAYS],
];
let store,rows=[],synced=false,busy=false,epoch=0;
let orderSnapshot=null,orderTimer;
let dayRefreshTimer;
const pressedPointers=new Set(),pressedKeys=new Set();
const unavailable=()=>busy||!synced||!navigator.onLine;
const lockPanel=$('plans-lock'),password=$('plans-password'),lockStatus=$('plans-lock-status');
const embedded=parent!==window&&window.frameElement?.classList.contains('private-route-frame');
let visible=!embedded,lockedStore=null,lockSnapshot=null,checking=false,unlockedSalt=null;
let autoGeneration=0,autoPrefix='',autoRunning=0;
const autoQueue=[];

function element(tag,className,text){
 const item=document.createElement(tag);
 if(className)item.className=className;
 if(text!==undefined)item.textContent=text;
 return item;
}

function render(){
 const orderDays=goal=>orderSnapshot?.get(goal.id)??goal.days;
 const sorted=[...rows].sort((a,b)=>orderDays(a)-orderDays(b));
 const now=Date.now();
 const focus=document.activeElement?.dataset?.goalButton;
 $('goals-add').disabled=unavailable();
 const fragment=document.createDocumentFragment();
 for(const goal of sorted){
  const item=element('article','monthly-counter goal-item');
  item.dataset.goal=goal.id;
  const details=element('div','monthly-counter-main');
  const heading=element('h3','',goal.name);
  const due=goal.days?dueDate(goal.startedOn,goal.days):null;
  details.append(heading);
  if(goal.days){
   const duration=element('output','goal-duration',formatDuration(goal.days));
   if(due){
    const date=element('time','plan-date',due.label);
    date.dateTime=due.iso;
    duration.append(' · ',date);
   }
   details.append(duration);
  }
  const actions=element('div','monthly-counter-actions');
  for(const [text,label,delta] of durationButtons){
   const button=element('button','goal-adjust',text);
   button.type='button';
   button.dataset.goalButton=goal.id+':'+delta;
   button.setAttribute('aria-label',label+' for '+goal.name);
   button.disabled=unavailable()||(delta<0&&goal.days===0);
   button.onclick=()=>{
    if(unavailable())return;
    orderSnapshot??=new Map(rows.map(row=>[row.id,row.days]));
    resumeOrderTimer();
    save(()=>store.adjust(goal.id,delta),button.dataset.goalButton);
   };
   actions.append(button);
  }

  const remove=element('button','','×');
  remove.type='button';
  remove.disabled=unavailable();
  remove.setAttribute('aria-label','Remove '+goal.name);
  remove.title='Remove plan';
  remove.onclick=()=>{
   if(confirm('Remove "'+goal.name+'"?'))save(()=>store.remove(goal.id),'',()=>name.focus());
  };
  actions.append(remove);

  item.append(details,actions);
  if(goal.days){
   const progress=element('div','monthly-progress');
   const bar=element('progress');
   const daysLeft=due?remainingDays(due.iso,now):goal.days;
   bar.max=YEAR_DAYS;bar.value=Math.min(daysLeft,YEAR_DAYS);
   bar.setAttribute('aria-label',goal.name+' time left on a 12-month scale');
   bar.setAttribute('aria-valuetext',daysLeft?formatDuration(daysLeft)+' left':'Due date reached');
   const fill=element('span','plan-time-fill');
   fill.setAttribute('aria-hidden','true');
   fill.style.setProperty('--plan-empty',100-bar.position*100+'%');
   progress.classList.toggle('plan-due',daysLeft===0);
   progress.append(bar,fill);item.append(progress);
  }
  fragment.append(item);
 }
 list.replaceChildren(fragment);
 if(focus&&!busy)focusButton(focus);
}

function focusButton(key){
 list.querySelector(`[data-goal-button="${CSS.escape(key)}"]`)?.focus({preventScroll:true});
}

function resumeOrderTimer(){
 clearTimeout(orderTimer);
 if(!orderSnapshot||pressedPointers.size||pressedKeys.size)return;
 orderTimer=setTimeout(()=>{
  orderSnapshot=null;
  render();
 },10000);
}
list.addEventListener('pointerdown',event=>{
 if(!event.target.closest('[data-goal-button]:enabled'))return;
 pressedPointers.add(event.pointerId);clearTimeout(orderTimer);
});
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,event=>{
 if(pressedPointers.delete(event.pointerId))resumeOrderTimer();
});
list.addEventListener('keydown',event=>{
 if(![' ','Enter'].includes(event.key)||!event.target.closest('[data-goal-button]:enabled'))return;
 pressedKeys.add(event.key);clearTimeout(orderTimer);
});
window.addEventListener('keyup',event=>{if(pressedKeys.delete(event.key))resumeOrderTimer();});
window.addEventListener('blur',()=>{
 if(!pressedPointers.size&&!pressedKeys.size)return;
 pressedPointers.clear();pressedKeys.clear();resumeOrderTimer();
});

async function save(action,focus='',done=()=>{}){
 if(unavailable()||!store)return;
 const current=epoch;
 busy=true;status.textContent='';render();
 try{await action();if(current===epoch)done();}
 catch(error){if(current===epoch)status.textContent=!navigator.onLine?'OFFLINE':error.code?'COULD NOT SAVE. TRY AGAIN.':error.message;}
 finally{if(current===epoch){busy=false;render();if(focus)focusButton(focus);}}
}

$('goals-form').onsubmit=event=>{
 event.preventDefault();
 save(()=>store.add(name.value),'',()=>{name.value='';name.focus();});
};

function clearPlans(){
 epoch++;store?.dispose();store=null;rows=[];synced=busy=false;
 clearTimeout(orderTimer);orderSnapshot=null;pressedPointers.clear();pressedKeys.clear();
 clearTimeout(dayRefreshTimer);
 name.value='';status.textContent='';panel.hidden=true;unlockedSalt=null;render();
}
function closeAccess(){
 lockedStore?.dispose();lockedStore=null;lockSnapshot=null;checking=false;
 resetAutoUnlock();
 password.value='';lockStatus.textContent='';lockPanel.hidden=true;clearPlans();
}
function clearAccount(){
 closeAccess();
 $('auth-status').textContent='';
 window.dispatchEvent(new Event('danki-private-auth-clearing'));
}
function lockControls(){
 const ready=!!lockSnapshot?.ready&&!!lockSnapshot.value;
 password.disabled=$('plans-open').disabled=checking||!ready;
}
function offerAccess(){
 const uid=auth.currentUser?.uid;
 if(!visible||!uid||lockedStore)return;
 lockPanel.hidden=false;lockControls();
 lockedStore=createLockedStore({auth,db,sdk,uid});
 lockedStore.subscribe(snapshot=>{
  if(snapshot.value?.salt!==lockSnapshot?.value?.salt)resetAutoUnlock();
  lockSnapshot=snapshot;
  if(unlockedSalt&&snapshot.ready&&snapshot.value?.salt!==unlockedSalt){
   clearPlans();lockPanel.hidden=false;
  }
  lockStatus.textContent=snapshot.error||(!snapshot.ready?'LOADING LOCKED NOTES…':!snapshot.value?'SET A PASSWORD IN LOCKED NOTES FIRST.':'');
  lockControls();
 });
}
function showPlans(uid){
 const current=epoch;
 lockPanel.hidden=true;panel.hidden=false;
 store=createGoalsStore({auth,db,sdk,uid,onChange:(data,ready)=>{
  if(current!==epoch)return;
  if(data)rows=data;
  synced=ready;render();
 }});
 scheduleDayRefresh();
}
function scheduleDayRefresh(){
 clearTimeout(dayRefreshTimer);
 if(panel.hidden)return;
 const now=new Date();
 const nextDay=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
 dayRefreshTimer=setTimeout(()=>{render();scheduleDayRefresh();},nextDay-now+30);
}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&!panel.hidden){render();scheduleDayRefresh();}
});
function resetAutoUnlock(){
 autoGeneration++;autoPrefix='';autoQueue.length=0;
}
function finishUnlock(service,envelope){
 resetAutoUnlock();
 password.value='';unlockedSalt=envelope.salt;lockStatus.textContent='';
 showPlans(service.uid);
}
function runAutoUnlock(){
 while(autoRunning<2&&autoQueue.length){
  const {service,envelope,secret,generation}=autoQueue.shift();
  autoRunning++;
  unlockNotes(envelope,secret,service.uid).then(()=>{
   if(generation!==autoGeneration||service!==lockedStore||lockPanel.hidden||checking||
      !lockSnapshot?.ready||lockSnapshot.value?.salt!==envelope.salt||!password.value.startsWith(secret))return;
   finishUnlock(service,envelope);
  }).catch(()=>{
   // An incomplete password stays silent while the user is still typing.
  }).finally(()=>{autoRunning--;runAutoUnlock();});
 }
}
password.addEventListener('input',event=>{
 if(event.isComposing||checking||lockPanel.hidden||!lockSnapshot?.ready||!lockSnapshot.value||!lockedStore)return;
 const secret=password.value;
 if(!secret.startsWith(autoPrefix))resetAutoUnlock();
 if(secret===autoPrefix||!validPassword(secret))return;
 autoPrefix=secret;
 lockStatus.textContent='';
 autoQueue.push({service:lockedStore,envelope:lockSnapshot.value,secret,generation:autoGeneration});
 runAutoUnlock();
});
$('plans-unlock').onsubmit=async event=>{
 event.preventDefault();
 const service=lockedStore,envelope=lockSnapshot?.value;
 if(!service||!lockSnapshot?.ready||!envelope||checking)return;
 const secret=password.value;
 resetAutoUnlock();
 password.value='';checking=true;lockControls();lockStatus.textContent='OPENING…';
 try{
  await unlockNotes(envelope,secret,service.uid);
  if(service!==lockedStore)return;
  if(lockSnapshot.value?.salt!==envelope.salt)throw Error('PASSWORD CHANGED. TRY AGAIN.');
  finishUnlock(service,envelope);
 }catch(error){if(service===lockedStore)lockStatus.textContent=error.message;}
 finally{if(service===lockedStore){checking=false;lockControls();if(!lockPanel.hidden)password.focus();}}
};
function setVisible(value){
 visible=value;
 if(visible)offerAccess();
 else closeAccess();
}
window.addEventListener('message',event=>{
 if(embedded&&event.source===parent&&event.origin===location.origin&&event.data?.type==='danki-planner-visibility')setVisible(event.data.visible===true);
});
window.addEventListener('danki-planner-host-visibility',event=>{if(!embedded)setVisible(event.detail===true);});
beforeAuthStateChanged(auth,clearAccount);
window.addEventListener('pagehide',clearAccount);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
for(const event of ['online','offline'])window.addEventListener(event,render);
onAuthStateChanged(auth,user=>{
 clearAccount();
 window.dispatchEvent(new CustomEvent('danki-private-auth',{detail:user?.uid||null}));
 $('auth-gate').hidden=!!user;
 if(user)offerAccess();
});
$('sign-in').onclick=async()=>{
 $('sign-in').disabled=true;
 try{await signInWithPopup(auth,new GoogleAuthProvider());}
 catch{$('auth-status').textContent='COULD NOT SIGN IN. TRY AGAIN.';}
 finally{$('sign-in').disabled=false;}
};
