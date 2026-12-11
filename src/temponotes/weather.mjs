import {localDay} from './eternal.mjs';

const cacheKey='danki:median-weather:v1';
const freshness=30*60*1000;

export function attachWeather(button,link,signal){
 let busy=false,lastCheck=-Infinity,shownDay,shownPlace;
 function clear(){
  button.textContent='—°C';
  button.title='Jump to the current time';
  button.setAttribute('aria-label','Jump to the current time and show today’s temperature');
  link.hidden=true;
 }
 function show(value,day,place){
  shownDay=day;shownPlace=place;
  button.title='Jump to the current time · Open-Meteo forecast, rounded daily median';
  button.setAttribute('aria-label',value+' degrees Celsius, today’s median forecast. Jump to the current time');
  button.textContent=value+'°C';link.hidden=false;
 }
 return async function refresh(prompt=false){
  if(signal.aborted||busy||!navigator.geolocation||(!prompt&&Date.now()-lastCheck<60_000))return;
  if(!prompt){
   let permission;
   try{permission=await navigator.permissions?.query({name:'geolocation'});}catch{return;}
   if(permission?.state!=='granted'||signal.aborted||busy)return;
  }
  const day=localDay(new Date());
  if(day!==shownDay)clear();
  busy=true;
  try{
   lastCheck=Date.now();
   const coords=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(
    position=>resolve(position.coords),reject,{maximumAge:15*60*1000,timeout:4500}
   ));
   if(signal.aborted)return;
   const latitude=coords.latitude.toFixed(1),longitude=coords.longitude.toFixed(1);
   const place=latitude+','+longitude;
   if(place!==shownPlace)clear();
   let cached;
   try{cached=JSON.parse(localStorage.getItem(cacheKey));}catch{}
   if(cached?.place===place&&cached.day===day&&Date.now()-cached.at<freshness&&Number.isFinite(cached.value)){show(cached.value,day,place);return;}
   const query=new URLSearchParams({latitude,longitude,hourly:'temperature_2m',temperature_unit:'celsius',timezone:'auto',forecast_days:'1'});
   const response=await fetch('https://api.open-meteo.com/v1/forecast?'+query,{
    priority:'low',referrerPolicy:'no-referrer',signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])
   });
   if(!response.ok)throw Error('Weather unavailable');
   const result=await response.json();
   const hours=result.hourly?.temperature_2m?.filter(Number.isFinite).sort((a,b)=>a-b);
   if(signal.aborted||!hours?.length)return;
   const middle=Math.floor(hours.length/2);
   const value=Math.round(hours.length%2?hours[middle]:(hours[middle-1]+hours[middle])/2);
   show(value,day,place);
   try{localStorage.setItem(cacheKey,JSON.stringify({place,day,value,at:Date.now()}));}catch{}
  }catch{
   if(!signal.aborted&&link.hidden){button.setAttribute('aria-label','Jump to the current time. Today’s weather unavailable');}
  }finally{busy=false;}
 };
}
