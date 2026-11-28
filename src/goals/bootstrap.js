import {createGoalsStore,formatDuration,MONTH_DAYS} from './store.mjs';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import {getAuth,onAuthStateChanged,beforeAuthStateChanged,GoogleAuthProvider,signInWithPopup} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';

const $=id=>document.getElementById(id);
const app=initializeApp(JSON.parse($('auth-config').textContent).firebase);
const auth=getAuth(app),db=sdk.getFirestore(app);
const panel=$('goals-panel'),list=$('goals-list'),name=$('goals-name'),status=$('goals-status');
const durationButtons=[
 ['-1 M','Subtract 1 month',-MONTH_DAYS],
 ['+1 M','Add 1 month',MONTH_DAYS],
 ['-1 D','Subtract 1 day',-1],
 ['+1 D','Add 1 day',1],
];
let store,rows=[],synced=false,busy=false,epoch=0;
const unavailable=()=>busy||!synced||!navigator.onLine;
const percent=new Intl.NumberFormat('en',{style:'percent',maximumFractionDigits:1});

function element(tag,className,text){
 const item=document.createElement(tag);
 if(className)item.className=className;
 if(text!==undefined)item.textContent=text;
 return item;
}

function render(){
 const sorted=[...rows].sort((a,b)=>a.days-b.days);
 const longest=sorted.at(-1)?.days||1;
 const focus=document.activeElement?.dataset?.goalButton;
 $('goals-add').disabled=unavailable();
 const fragment=document.createDocumentFragment();
 for(const goal of sorted){
  const item=element('article','monthly-counter goal-item');
  item.dataset.goal=goal.id;
  const details=element('div','monthly-counter-main');
  const heading=element('h3','',goal.name);
  const duration=element('output','goal-duration',formatDuration(goal.days));
  const controls=element('div','monthly-counter-controls goal-controls');
  for(const [text,label,delta] of durationButtons){
   const button=element('button','',text);
   button.type='button';
   button.dataset.goalButton=goal.id+':'+delta;
   button.setAttribute('aria-label',label+' for '+goal.name);
   button.disabled=unavailable()||(delta<0&&goal.days===0);
   button.onclick=()=>save(()=>store.adjust(goal.id,delta),button.dataset.goalButton);
   controls.append(button);
  }
  details.append(heading,duration,controls);

  const actions=element('div','monthly-counter-actions');
  const remove=element('button','','×');
  remove.type='button';
  remove.disabled=unavailable();
  remove.setAttribute('aria-label','Remove '+goal.name);
  remove.title='Remove target';
  remove.onclick=()=>{
   if(confirm('Remove "'+goal.name+'"?'))save(()=>store.remove(goal.id),'',()=>name.focus());
  };
  actions.append(remove);

  const progress=element('div','monthly-progress');
  const bar=element('progress');
  bar.max=longest;bar.value=goal.days;
  bar.setAttribute('aria-label',goal.name+' duration relative to the longest target');
  const ratio=goal.days/longest;
  const label=element('span','',ratio>0&&ratio<.001?'<0.1%':percent.format(ratio));
  progress.append(bar,label);
  item.append(details,progress,actions);
  fragment.append(item);
 }
 list.replaceChildren(fragment);
 if(focus&&!busy)focusButton(focus);
}

function focusButton(key){
 list.querySelector(`[data-goal-button="${CSS.escape(key)}"]`)?.focus({preventScroll:true});
}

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

function clearAccount(){
 window.dispatchEvent(new Event('danki-private-auth-clearing'));
 epoch++;store?.dispose();store=null;rows=[];synced=busy=false;
 name.value='';status.textContent='';$('auth-status').textContent='';panel.hidden=true;render();
}
beforeAuthStateChanged(auth,clearAccount);
window.addEventListener('pagehide',clearAccount);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
for(const event of ['online','offline'])window.addEventListener(event,render);
onAuthStateChanged(auth,user=>{
 clearAccount();
 window.dispatchEvent(new CustomEvent('danki-private-auth',{detail:user?.uid||null}));
 $('auth-gate').hidden=!!user;
 if(!user)return;
 const current=epoch;
 panel.hidden=false;
 store=createGoalsStore({auth,db,sdk,uid:user.uid,onChange:(data,ready)=>{
  if(current!==epoch)return;
  if(data)rows=data;
  synced=ready;render();
 }});
});
$('sign-in').onclick=async()=>{
 $('sign-in').disabled=true;
 try{await signInWithPopup(auth,new GoogleAuthProvider());}
 catch{$('auth-status').textContent='COULD NOT SIGN IN. TRY AGAIN.';}
 finally{$('sign-in').disabled=false;}
};
