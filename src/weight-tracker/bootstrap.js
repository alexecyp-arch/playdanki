import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import {getAuth,onAuthStateChanged,beforeAuthStateChanged,GoogleAuthProvider,signInWithPopup} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
import {createWeightStore} from './store.mjs';
import {clearChart,drawCalories,drawBmi} from './chart.mjs';
import {calorieDay,calorieLastDay,calorieChartData,createCalorieStore} from './calories.mjs';
import {bodyMassIndex,estimateBodyFat,kilograms,weight,forecastTargetTime,formatForecastDate} from './model.mjs';
const $=id=>document.getElementById(id),app=initializeApp(JSON.parse($('auth-config').textContent).firebase),auth=getAuth(app),db=sdk.getFirestore(app);
let pendingChart=0,chartSize='',chartDay='';
const currentChartSize=()=>`${$('chart').parentElement.clientWidth}:${window.innerHeight}`;
function scheduleChart(){
 if(pendingChart)return;
 pendingChart=requestAnimationFrame(()=>{pendingChart=0;render();});
}
function refreshChartSize(){
 if(chartSize!==currentChartSize()||chartDay!==new Date().toDateString())scheduleChart();
}
let store=null,entries=[],unit='KG',ready=false,saving=false,generation=0,selectedId=null,targetKg=null,heightM=null,bodyFatAge=null,targetReady=false;
let calorieStore=null,days={},calorieReady=false,adjusting=false,lastToday='',historyEntries,historyUnit;
const dateField=$('calorie-date'),historyField=$('weight-history');
function controls(){
 const disabled=!ready||saving||!navigator.onLine;
 $('add').disabled=disabled;$('remove').disabled=disabled||!selectedId;
 historyField.disabled=saving;
 $('set-target').disabled=$('set-height').disabled=$('set-age').disabled=!targetReady||saving||!navigator.onLine;
 for(const button of $('calorie-form').querySelectorAll('button'))button.disabled=!calorieReady||adjusting||!navigator.onLine;
}
function showCalories(){
 const day=dateField.value;
 $('calorie-total').textContent=day&&calorieStore?(day===lastToday?'Today':day)+' = '+(days[day]??0).toLocaleString('en-GB')+' kcal':'';
}
function selectDay(day){
 if(adjusting)return false;
 dateField.value=day;$('calorie-status').textContent='';showCalories();
}
dateField.onchange=()=>{selectDay(dateField.value);scheduleChart();};
$('calorie-form').onsubmit=async event=>{
 event.preventDefault();
 if(!calorieStore||!calorieReady||adjusting)return;
 const current=generation,amount=Number($('calories').value)*Number(event.submitter?.value??1);
 adjusting=true;dateField.disabled=true;controls();$('calorie-status').textContent='Saving';
 try{
  await calorieStore.adjust(amount,dateField.value);
  if(current!==generation)return;
  $('calories').value='';$('calorie-status').textContent='';
 }catch(error){
  if(current===generation)$('calorie-status').textContent=error.message==='CALORIES'?'Daily maximum is 10,000 kcal.':'Could not save calories. Try again.';
 }finally{
  if(current===generation){adjusting=false;dateField.disabled=false;controls();}
 }
};
function renderWeightSummary(){
 const latestKg=entries.at(-1)?.kg;
 const bmi=bodyMassIndex(latestKg,heightM);
 const bodyFat=estimateBodyFat(bmi,bodyFatAge);
 const calories=latestKg!==undefined&&targetKg!==null
  ? 'CALORIES TO LOSE = '+Math.round(Math.max(0,latestKg-targetKg)*7000).toLocaleString('en-GB')
  : '';
 const summary=$('calories-to-lose');
 const estimateBasis=bodyFatAge===null?'ADULT':'AGE '+bodyFatAge;
 const fatLabel=bodyFat?'EST. BODY FAT ('+estimateBasis+') · M = '+bodyFat.male.toFixed(1)+'% / F = '+bodyFat.female.toFixed(1)+'%':'';
 summary.textContent=calories;
 summary.hidden=!calories;
 $('bmi-summary').textContent=bmi===null
  ? (heightM===null?'Set your height below to see BMI.':'Add a weight to see BMI.')
  : ['BMI = '+bmi.toFixed(1),fatLabel].filter(Boolean).join(', ');
}
function renderSelection(){
 if(historyEntries!==entries||historyUnit!==unit){
  historyEntries=entries;historyUnit=unit;
  const options=document.createDocumentFragment();
  options.append(new Option('Weight history',''));
  for(let i=entries.length-1;i>=0;i--){
   const point=entries[i];
   options.append(new Option(Number(weight(point.kg,unit).toFixed(2))+' '+unit+' · '+new Date(point.time).toLocaleString('en-GB'),point.id));
  }
  historyField.replaceChildren(options);historyField.hidden=!entries.length;
 }
 const selected=entries.find(p=>p.id===selectedId);
 if(!selected)selectedId=null;
 historyField.value=selectedId||'';
 $('selected-entry').hidden=!selected;
}
historyField.onchange=()=>{selectedId=historyField.value||null;renderSelection();controls();};
function render(){
 renderSelection();
 const targetTime=forecastTargetTime(entries,targetKg);
 $('change-rate').hidden=targetKg===null;
 renderWeightSummary();
 $('change-rate').textContent='ESTIMATED DATE YOU WILL HIT YOUR TARGET = '+formatForecastDate(targetTime);
 chartSize=currentChartSize();chartDay=new Date().toDateString();
 const today=calorieDay();
 if(!dateField.value||dateField.value===lastToday)dateField.value=today;
 lastToday=today;
 dateField.max=calorieLastDay();
 showCalories();
 drawCalories($('chart'),calorieChartData(days),{selectedId:dateField.value,onSelect:selectDay});
 if(!$('bmi-panel').hidden)drawBmi($('bmi-chart'),entries,heightM);
 controls();
}
function clear(){generation++;store?.dispose();store=null;entries=[];selectedId=null;targetKg=null;heightM=null;bodyFatAge=null;targetReady=false;ready=false;saving=false;for(const id of ['weight','target-weight','target-height','target-age'])$(id).value='';$('calories-to-lose').hidden=$('change-rate').hidden=true;$('calories-to-lose').textContent='';$('weight-form').hidden=$('target-controls').hidden=true;$('target-controls').open=false;$('auth-gate').hidden=false;$('status').textContent='';$('bmi-panel').hidden=true;$('bmi-summary').textContent='';clearChart($('bmi-chart'));clearChart($('chart'));scheduleChart();}
const clearAll=()=>{
 window.dispatchEvent(new Event('danki-private-auth-clearing'));
 calorieStore?.dispose();calorieStore=null;days={};calorieReady=adjusting=false;
 dateField.disabled=false;dateField.value=lastToday='';$('calories').value='';$('calorie-form').hidden=true;
 $('calorie-total').textContent=$('calorie-status').textContent=$('change-rate').textContent='';
 clear();renderSelection();
};
beforeAuthStateChanged(auth,clearAll);window.addEventListener('pagehide',clearAll);window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
onAuthStateChanged(auth,user=>{clearAll();window.dispatchEvent(new CustomEvent('danki-private-auth',{detail:user?.uid||null}));if(!user)return;$('bmi-panel').hidden=false;const current=generation;$('auth-gate').hidden=true;$('weight-form').hidden=$('target-controls').hidden=false;
 $('calorie-form').hidden=false;
 calorieStore=createCalorieStore({auth,db,sdk,uid:user.uid,onChange:(data,online)=>{
   if(current!==generation)return;
   calorieReady=online;days=data.days;controls();scheduleChart();
 }});
 store=createWeightStore({auth,db,sdk,uid:user.uid,onTarget:(kg,online,savedHeight,savedAge=null)=>{
   if(current!==generation)return;
   const targetChanged=targetKg!==kg;
   const chartChanged=targetChanged||heightM!==savedHeight;
   if(targetChanged&&document.activeElement!==$('target-weight'))$('target-weight').value=kg===null?'':Number(weight(kg,unit).toFixed(4));
   if(heightM!==savedHeight&&document.activeElement!==$('target-height'))$('target-height').value=savedHeight??'';
   if(bodyFatAge!==savedAge&&document.activeElement!==$('target-age'))$('target-age').value=savedAge??'';
   targetKg=kg;heightM=savedHeight;bodyFatAge=savedAge;targetReady=online;
   if(chartChanged)scheduleChart();
   else{renderWeightSummary();controls();}
  },onChange:rows=>{
   if(current!==generation)return;
   if(entries.length===rows.length&&rows.every((row,i)=>row.id===entries[i].id&&row.time===entries[i].time&&row.kg===entries[i].kg))return;
   entries=rows;scheduleChart();
  },onStatus:(text,online)=>{if(current!==generation)return;ready=online;if(!saving)$('status').textContent=text;controls();}});
});
for(const next of ['KG','LB'])$(next.toLowerCase()).addEventListener('click',()=>{const kg=kilograms($('weight').value,unit),target=kilograms($('target-weight').value,unit);unit=next;if(kg!==null)$('weight').value=Number(weight(kg,unit).toFixed(4));if(target!==null)$('target-weight').value=Number(weight(target,unit).toFixed(4));for(const id of ['weight','target-weight'])$(id).max=unit==='KG'?'1000':'2204.6226';$('target-unit').textContent=unit;$('kg').setAttribute('aria-pressed',String(unit==='KG'));$('lb').setAttribute('aria-pressed',String(unit==='LB'));render();});
$('weight-form').addEventListener('submit',async event=>{event.preventDefault();if(saving||!store||!ready)return;const current=generation;saving=true;controls();$('status').textContent='SAVING';try{await store.add($('weight').value,unit);if(current!==generation)return;$('weight').value='';$('status').textContent='SAVED';}catch(error){if(current===generation)$('status').textContent=navigator.onLine?error.message==='WEIGHT'?'WEIGHT':'RETRY':'OFFLINE';}finally{if(current===generation){saving=false;controls();}}});
$('remove').addEventListener('click',async()=>{if(saving||!store||!ready||!selectedId)return;const id=selectedId,current=generation;saving=true;controls();$('status').textContent='REMOVING';try{await store.remove(id);if(current!==generation)return;selectedId=null;$('status').textContent='REMOVED';render();}catch{if(current===generation)$('status').textContent=navigator.onLine?'RETRY':'OFFLINE';}finally{if(current===generation){saving=false;controls();}}});
$('target-form').addEventListener('submit',async event=>{event.preventDefault();if(saving||!store||!targetReady)return;const current=generation,kg=$('target-weight').value.trim()===''?null:kilograms($('target-weight').value,unit);saving=true;controls();$('status').textContent='SAVING';try{await store.setTarget($('target-weight').value,unit);if(current!==generation)return;targetKg=kg;$('status').textContent='SAVED';render();}catch(error){if(current===generation)$('status').textContent=navigator.onLine?error.message==='WEIGHT'?'WEIGHT':'RETRY':'OFFLINE';}finally{if(current===generation){saving=false;controls();}}});
$('height-form').addEventListener('submit',async event=>{
 event.preventDefault();
 if(saving||!store||!targetReady)return;
 const current=generation;
 saving=true;controls();$('status').textContent='SAVING';
 try{
  const savedHeight=await store.setHeight($('target-height').value);
  if(current!==generation)return;
  heightM=savedHeight;
  $('status').textContent='SAVED';
  render();
 }catch(error){
  if(current===generation)$('status').textContent=navigator.onLine?(error.message==='HEIGHT'?'HEIGHT':'RETRY'):'OFFLINE';
 }finally{
  if(current===generation){saving=false;controls();}
 }
});
$('age-form').addEventListener('submit',async event=>{
 event.preventDefault();
 if(saving||!store||!targetReady)return;
 const current=generation;
 saving=true;controls();$('status').textContent='SAVING';
 try{
  const savedAge=await store.setAge($('target-age').value);
  if(current!==generation)return;
  bodyFatAge=savedAge;
  $('status').textContent='SAVED';
  renderWeightSummary();
 }catch(error){
  if(current===generation)$('status').textContent=navigator.onLine?(error.message==='AGE'?'AGE MUST BE 18–80':'RETRY'):'OFFLINE';
 }finally{
  if(current===generation){saving=false;controls();}
 }
});
$('sign-in').addEventListener('click',async()=>{$('sign-in').disabled=true;try{await signInWithPopup(auth,new GoogleAuthProvider());}catch{$('status').textContent='RETRY';}finally{$('sign-in').disabled=false;}});
for(const type of ['online','offline'])window.addEventListener(type,()=>{if(!navigator.onLine)$('status').textContent='OFFLINE';else if(ready)$('status').textContent='';controls();});
let chartWidth=0;
new ResizeObserver(([entry])=>{
 const width=entry.contentRect.width;
 if(width===chartWidth)return;
 chartWidth=width;
 if(width>0)refreshChartSize();
}).observe($('chart').parentElement);
window.addEventListener('message',event=>{
 if(parent!==window&&event.source===parent&&event.origin===location.origin&&
    event.data?.type==='danki-weight-visibility'&&event.data.visible){
   refreshChartSize();
 }
});window.addEventListener('resize',refreshChartSize);scheduleChart();
setInterval(()=>{if(!document.hidden&&new Date().toDateString()!==chartDay)scheduleChart();},30000);
