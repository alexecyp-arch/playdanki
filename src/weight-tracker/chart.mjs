import {bodyMassIndex,weight} from './model.mjs';
import {sleepChartData,formatSleepDuration,sleepDay} from './sleep.mjs';
const namespace='http://www.w3.org/2000/svg';
const numberFormat=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
const entryDateTime=new Intl.DateTimeFormat('en-GB',{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric'});
const dayMs=86400000;
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const monthFormat=new Intl.DateTimeFormat('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
const bmiColor='#ff9b42';
const dateLabel=time=>dateFormat.format(time).toUpperCase();
function localChartTime(time){
 const date=new Date(time);
 const day=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate());
 return day+((date.getHours()*60+date.getMinutes())*60+date.getSeconds())*1000-dayMs/2;
}
function tickStep(max,minimum=0){
 const interval=(max-minimum)/6;
 const magnitude=10**Math.floor(Math.log10(interval));
 return [1,2,5,10].map(n=>n*magnitude).find(n=>n>=interval);
}
function extrema(points){
 if(!points.length)return [];
 let low=points[0],high=low;
 for(const point of points){
  if(point.value<=low.value)low=point;
  if(point.value>=high.value)high=point;
 }
 return low.value===high.value?[[low,'LOW / HIGH']]:[[low,'LOW'],[high,'HIGH']];
}
export function clearChart(svg){
 const scroll=svg.parentElement;
 for(const axis of scroll.parentElement.querySelectorAll('.log-scale'))axis.replaceChildren();
 scroll.nextElementSibling.setAttribute('hidden','');
 scroll.removeAttribute('tabindex');
 scroll.scrollLeft=0;
 svg.replaceChildren();
 svg.style.removeProperty('width');
}
export function drawWeight(svg,data,unit,{selectedId=null,onSelect=null}={}){
 const minimum=weight(40,unit);
 const upper=Math.max(minimum+weight(10,unit),data.y[1]);
 const step=tickStep(upper,minimum);
 const y=[minimum,minimum+Math.ceil((upper-minimum)/step)*step];
 const points=data.points.map(point=>({...point,plotTime:localChartTime(point.time)}));
 drawSeries(svg,{...data,points,y},{unit,axis:'WEIGHT ('+unit+')',selectedId,onSelect,step,today:Date.parse(sleepDay())});
}
export function drawCalories(svg,data,{selectedId,onSelect}){
 const step=tickStep(data.y[1]);
 const y=[0,Math.ceil(data.y[1]/step)*step];
 drawSeries(svg,{...data,y},{unit:'KCAL',axis:'CALORIES',step,today:Date.parse(sleepDay()),daily:true,selectedId,onSelect});
}
export function drawBmi(svg,weights,heightM){
 const days=new Map();
 for(const point of weights){
  const value=bodyMassIndex(point.kg,heightM);
  if(value===null)continue;
  const day=sleepDay(point.time),time=Date.parse(day);
  days.set(day,{time,value,id:day});
 }
 const points=[...days.values()];
 const upper=points.reduce((max,p)=>Math.max(max,p.value),26);
 const step=Math.max(1,tickStep(upper,18));
 const y=[18,18+Math.ceil((upper-18)/step)*step];
 drawSeries(svg,{points,y,target:null},{axis:'BMI',unit:'',step,today:Date.parse(sleepDay()),daily:true});
}
function drawSeries(svg,data,{unit,axis,step,today,daily=false,selectedId=null,onSelect=null}){
 const scroll=svg.parentElement;
 if(!scroll.clientWidth)return;
 const leftScale=scroll.previousElementSibling,rightScale=scroll.nextElementSibling;
 const atEnd=scroll.scrollWidth-scroll.clientWidth-scroll.scrollLeft<4;
 const isBmi=axis==='BMI',isCalories=axis==='CALORIES';
 const first=data.points[0],latest=data.points.at(-1);
 const firstDay=first?(daily?first.time:Date.parse(sleepDay(first.time))):today;
 const lastDay=Math.max(today,latest?(daily?latest.time:Date.parse(sleepDay(latest.time))):today);
 const start=Math.min(firstDay,lastDay-2*dayMs);
 const dayCount=(lastDay-start)/dayMs+1;
 const width=Math.max(scroll.clientWidth,dayCount*18+12);
 const height=window.innerWidth>600?Math.max(260,window.innerHeight-255):Math.max(260,Math.min(420,scroll.parentElement.clientWidth*.48));
 const left=6,right=width-6,top=25,bottom=height-55;
 const x=t=>left+((t-start)/dayMs+.5)/dayCount*(right-left),y=v=>bottom-(Math.max(data.y[0],v)-data.y[0])/(data.y[1]-data.y[0])*(bottom-top);
 const pointX=p=>x(p.plotTime??p.time);
 const contents=document.createDocumentFragment(),leftTicks=document.createDocumentFragment(),rightTicks=document.createDocumentFragment();
 svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.style.height=height+'px';svg.style.width=width+'px';
 for(const scale of [leftScale,rightScale]){
  scale.style.height=height+'px';
  if(scale.clientWidth)scale.setAttribute('viewBox',`0 0 ${scale.clientWidth} ${height}`);
 }
 const add=(tag,attrs={},text,parent=contents)=>{const e=document.createElementNS(namespace,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;parent.append(e);return e;};
 const number=n=>numberFormat.format(Number(n.toFixed(1)));
 const valueLabel=n=>axis==='SLEEP (HOURS)'?formatSleepDuration(n):isBmi?'BMI '+n.toFixed(1):number(n)+' '+unit;
 const occupied=[];
 function pointLabel(px,py,label,className,size,preferBelow=false){
  const textWidth=label.length*size*.66;
  const preferredX=px-left<textWidth+12?px+12:px-12-textWidth;
  const alternateX=preferredX>px?px-12-textWidth:px+12;
  const above=py-9,below=py+size+6;
  const rows=preferBelow?[below,above]:[above,below];
  let box;
  for(const baseline of [...rows,above-size-4,below+size+4]){
   for(const xpos of [preferredX,alternateX]){
    const l=Math.max(left,Math.min(xpos,right-textWidth)),r=l+textWidth;
    const y=Math.max(size+2,Math.min(baseline,bottom-2)),t=y-size,b=y+3;
    box={l,r,t,b,y};
    if(occupied.some(other=>l<other.r+3&&r>other.l-3&&t<other.b+2&&b>other.t-2))continue;
    occupied.push(box);
    return add('text',{x:l,y,class:className,'pointer-events':'none'},label);
   }
  }
  return add('text',{x:box.l,y:box.y,class:className,'pointer-events':'none'},label);
 }
 const leftWidth=leftScale.clientWidth;
 for(let i=0;i<=Math.round((data.y[1]-data.y[0])/step);i++){const value=data.y[0]+i*step,py=y(value);add('line',{x1:left,x2:right,y1:py,y2:py,stroke:'#c4c8cf','stroke-width':1.5,class:'chart-grid'});add('text',{x:leftWidth-3,y:py+4,'text-anchor':'end',class:isBmi?'chart-y-tick bmi-y-tick bmi-axis-label':'chart-y-tick'},number(value),leftTicks);}
 add('line',{x1:left,x2:left,y1:top,y2:bottom,stroke:'#fff','stroke-width':2,class:'chart-axis'});add('line',{x1:left,x2:right,y1:bottom,y2:bottom,stroke:'#fff','stroke-width':2,class:'chart-axis'});
 if(data.target!==null){const py=y(data.target),kind=daily?'daily':'weight';add('line',{x1:left,x2:right,y1:py,y2:py,stroke:daily?'#ff626b':'#92e0b1','stroke-width':2.5,'stroke-opacity':1,'stroke-dasharray':'5 5',class:kind+'-target-line'});add('text',{x:right-5,y:py-8,'text-anchor':'end',class:kind+'-target-label'},'TARGET '+number(data.target)+' '+unit+(data.target<data.y[0]?' ↓':''));}
 let monthRight=-Infinity;
 for(let time=start;time<=lastDay;time+=dayMs){
  const px=x(time),date=new Date(time),day=date.getUTCDate();
  add('line',{x1:px,x2:px,y1:bottom,y2:bottom+4,stroke:'#8994a5'});
  const label=add('text',{x:px,y:bottom+15,'text-anchor':'middle','data-date':date.toISOString().slice(0,10),class:time===today?'chart-day-label chart-today':'chart-day-label'},day);
  add('title',{},dateLabel(time)+(time===today?' · TODAY':''),label);
  if((time===start||day===1)&&px>=monthRight){
   add('text',{x:Math.min(px,right-48),y:bottom+30,class:'chart-month-label','data-month':date.toISOString().slice(0,7)},monthFormat.format(date).toUpperCase());
   monthRight=px+50;
  }
 }
 add('text',{transform:`translate(13 ${(top+bottom)/2}) rotate(-90)`,'text-anchor':'middle',class:isBmi?'bmi-axis-label':''},axis,leftTicks);
 if(data.points.length>1)add('polyline',{class:isBmi?'bmi-line':'chart-line',points:data.points.map(p=>pointX(p)+','+y(p.value)).join(' '),fill:'none',stroke:isBmi?bmiColor:'#fff','stroke-width':3.5,'stroke-linejoin':'round','stroke-linecap':'round'});
 let selectedPoint=null;
 function markSelected(point,selected){
  point.group.setAttribute('aria-pressed',String(selected));
  point.dot.setAttribute('r',point.latest?(selected?8:7):selected?5:3);
  point.dot.setAttribute('fill',selected?'#a9c7ff':point.latest?'#92e0b1':'#fff');
 }
 for(const p of data.points){
  const label=valueLabel(p.value)+' · '+(daily?dateLabel(p.time):entryDateTime.format(p.time)),selected=p.id===selectedId;
  const group=add('g',{'aria-label':label,'data-entry':p.id,class:isBmi?'bmi-point':isCalories?'calorie-point':daily?'protein-point':'weight-point',...(isBmi?{'data-bmi':p.value,'data-date':p.id}:{}),...(onSelect?{role:'button',tabindex:0,'aria-pressed':String(selected)}:{})});
  for(const attrs of [{cx:pointX(p),cy:y(p.value),r:14,fill:'transparent'},{cx:pointX(p),cy:y(p.value),r:p===latest?(selected?8:7):selected?5:3,fill:isBmi?bmiColor:selected?'#a9c7ff':p===latest?'#92e0b1':'#fff',...(p===latest?{stroke:'var(--danki-bg, #071e48)','stroke-width':2}:{})}]){const circle=document.createElementNS(namespace,'circle');for(const [k,v]of Object.entries(attrs))circle.setAttribute(k,v);group.append(circle);}
  const dot=group.lastElementChild;
  if(p.value<data.y[0]){
   const px=pointX(p);
   add('path',{d:`M ${px-4} ${bottom+2} l 8 0 -4 5 z`,fill:isBmi?bmiColor:'#fff'},undefined,group);
  }
  if(onSelect){
   const point={group,dot,latest:p===latest};
   if(selected)selectedPoint=point;
   const select=()=>{
    if(onSelect(p.id)===false||selectedPoint===point)return;
    if(selectedPoint)markSelected(selectedPoint,false);
    markSelected(point,true);selectedPoint=point;
   };
   group.addEventListener('click',select);
   group.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();if(!event.repeat)select();}});
  }
  const title=document.createElementNS(namespace,'title');title.textContent=label;group.append(title);
 }
 if(latest){
  const px=pointX(latest),py=y(latest.value);
  const targetNearby=data.target!==null&&Math.abs(py-y(data.target))<24;
  pointLabel(px,py,valueLabel(latest.value),isBmi?'bmi-latest-label':'weight-latest-label',13,targetNearby&&py+20<bottom);
 }
 if(!daily||isBmi||isCalories){
  for(const [point,name] of extrema(data.points)){
   const label=name+' '+(isBmi?point.value.toFixed(1):valueLabel(point.value));
   pointLabel(pointX(point),y(point.value),label,isBmi?'bmi-extreme-label':'weight-extreme-label',8);
  }
 }
 if(axis.startsWith('WEIGHT')||isBmi||isCalories){
  const markers=new Map();
  for(const p of data.points){
   const day=daily?new Date(p.time).toISOString().slice(0,10):sleepDay(p.time);
   if(!['01','10','20'].includes(day.slice(-2)))continue;
   if(!markers.has(day)||p.time>=markers.get(day).time)markers.set(day,p);
  }
  for(const [day,p] of markers){
   if(p===latest)continue; // Already labelled at the same point.
   const label=pointLabel(pointX(p),y(p.value),number(p.value),isBmi?'chart-date-value bmi-date-value':'chart-date-value',10);
   label.dataset.date=day;
  }
 }
 svg.replaceChildren(contents);
 leftScale.replaceChildren(leftTicks);rightScale.replaceChildren(rightTicks);
 if(width>scroll.clientWidth)scroll.tabIndex=0;
 else scroll.removeAttribute('tabindex');
 if(atEnd)scroll.scrollLeft=scroll.scrollWidth;
}

export function drawSleep(svg,days,{target=null,now=Date.now(),selectedId=null,onSelect=null}={}){
 const data=sleepChartData(days,target,now);
 const max=data.y[1];
 const step=max<=5?.5:max<=12?1:2;
 data.y[1]=Math.ceil(max/step)*step;
 drawSeries(svg,data,{unit:'HOURS',axis:'SLEEP (HOURS)',daily:true,step,today:Date.parse(sleepDay(now)),selectedId,onSelect});
}
