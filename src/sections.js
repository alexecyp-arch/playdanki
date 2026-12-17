(()=>{'use strict';
const $=id=>document.getElementById(id),frame=$('arithmetic-frame'),menus=[...document.querySelectorAll('.games-menu')],subjects=new Set(['french','german','japanese','spanish','italian','greek','korean','coding','economics','trivia','arithmetic','programming','quant','digit-span','shortcuts']),options=document.querySelectorAll('.navigation .game-option'),embedded={'digit-span':['digit-span/index.html','Digit Span','Digit Span memory game'],arithmetic:['arithmetic.html','Arithmetic','60-second arithmetic game'],programming:['programming.html','Programming','Programming learning cards'],quant:['quant.html','QUANT','QUANT learning cards']};
const menuOpen=()=>menus.some(menu=>menu.open);
let section='german';
const previous=$('previous-card'),embeddedPrevious=$('embedded-previous-card');let previousObserver=null;
function trackPrevious(){
 previousObserver?.disconnect();previousObserver=null;embeddedPrevious.hidden=true;
 if(!['programming','quant'].includes(section))return;
 try{const child=frame.contentDocument?.getElementById('previous-card');if(!child)return;child.style.display='none';const sync=()=>{embeddedPrevious.disabled=child.disabled;};sync();embeddedPrevious.hidden=false;previousObserver=new MutationObserver(sync);previousObserver.observe(child,{attributes:true,attributeFilter:['disabled']});}catch{}
}
embeddedPrevious.addEventListener('click',()=>{if(menuOpen()||!['programming','quant'].includes(section))return;try{frame.contentDocument?.getElementById('previous-card')?.click();}catch{}});
let sizeObserver=null;
function fitEmbedded(){
 sizeObserver?.disconnect();sizeObserver=null;
 if(frame.hidden)return;
 try{
  const doc=frame.contentDocument,main=doc?.querySelector('main');if(!main)return;
  doc.body.style.minHeight='0';main.style.minHeight=innerHeight+'px';
  if(innerWidth<=600)main.style.paddingBottom='240px';
  const fit=()=>{const height=Math.max(innerHeight,Math.ceil(doc.body.getBoundingClientRect().height));if(Math.abs(frame.getBoundingClientRect().height-height)>1)frame.style.height=height+'px';};
  sizeObserver=new ResizeObserver(fit);sizeObserver.observe(doc.body);fit();
 }catch{}
}
frame.addEventListener('load',()=>{trackPrevious();fitEmbedded();});window.addEventListener('resize',fitEmbedded);
function focusArithmetic(){if(!embedded[section]||menuOpen())return;try{const input=section==='arithmetic'&&frame.contentDocument?.getElementById('answer');if(input&&!input.disabled)input.focus({preventScroll:true});else if(input&&frame.contentDocument?.getElementById('start'))frame.contentDocument.getElementById('start').focus({preventScroll:true});else frame.contentWindow?.focus()}catch{frame.focus({preventScroll:true})}}
function closeMenu(focus=false){const current=menus.find(menu=>menu.open);for(const menu of menus){menu.open=false;menu.querySelector('summary').setAttribute('aria-expanded','false')}if(focus&&current)current.querySelector('summary').focus({preventScroll:true})}
function labelGame(){const label=$('current-game-label');if(!label)return;const option=[...options].find(b=>b.dataset.section===section&&b.classList.contains('active'));label.textContent=(option?.textContent||embedded[section]?.[1]||section).replace(/^\d+\.\s*/, '').toUpperCase();const a=$('languages-toggle').getBoundingClientRect(),b=document.querySelector('.temponotes-link').getBoundingClientRect();label.style.left=(innerWidth/2+scrollX)+'px';label.style.top=(a.top+a.height/2+scrollY)+'px';label.style.maxWidth=Math.max(0,Math.min(210,2*(Math.min(innerWidth/2-a.right,b.left-innerWidth/2)-10)))+'px';const total=$('monthly-card-total');if(total){total.style.left=label.style.left;total.style.top=(a.top+a.height/2+scrollY+9)+'px';total.style.maxWidth=label.style.maxWidth;}}
window.addEventListener('resize',labelGame);
const shortcuts=$('shortcut-game');
let trainer;
function showShortcuts(active){
 shortcuts.hidden=!active;
 if(!active)return;
 if(!trainer){
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';sheet.href='/chrome-shortcuts.css?v=SHORTCUT_RELEASE';document.head.append(sheet);
  trainer=import('/chrome-shortcuts.mjs?v=SHORTCUT_RELEASE').then(module=>module.mount(shortcuts)).catch(()=>{
   shortcuts.textContent='Could not load Chrome Shortcuts. Reopen to retry.';trainer=null;sheet.remove();
  });
 }
}
function show(){const hash=location.hash.slice(1);section=subjects.has(hash)?hash:'german';const math=!!embedded[section],practice=section==='shortcuts';showShortcuts(practice);previous.hidden=math||practice;previousObserver?.disconnect();previousObserver=null;embeddedPrevious.hidden=true;document.body.classList.toggle('arithmetic-page',section==='arithmetic');document.body.classList.toggle('economics-page',section==='economics'||section==='trivia');$('game').hidden=math||practice;$('german-tracker').hidden=math||practice;frame.hidden=!math;document.title=practice?'Chrome Shortcuts':math?embedded[section][1]:section[0].toUpperCase()+section.slice(1)+' practice';document.dispatchEvent(new CustomEvent('practice-section',{detail:section}));for(const button of options){const active=button.dataset.section===section&&(!button.classList.contains('mode')||button.classList.contains('active'));button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active))}labelGame();if(math){const [src,,title]=embedded[section];frame.title=title;if(frame.getAttribute('src')!==src)frame.src=src;else{focusArithmetic();trackPrevious()}}}
function select(name){closeMenu();const hash=name==='german'?'':'#'+name;if(location.hash!==hash)location.hash=hash;show();if(embedded[section])focusArithmetic();else (section==='shortcuts'?shortcuts:$('game')).focus({preventScroll:true})}
for(const button of options)button.addEventListener('click',()=>select(button.dataset.section));
for(const menu of menus){menu.querySelector('summary').addEventListener('click',()=>{for(const other of menus)if(other!==menu){other.open=false;other.querySelector('summary').setAttribute('aria-expanded','false')}});menu.addEventListener('toggle',()=>menu.querySelector('summary').setAttribute('aria-expanded',String(menu.open)))}
document.addEventListener('click',e=>{if(menuOpen()&&!e.target.closest('.games-menu'))closeMenu()});
frame.addEventListener('load',()=>{focusArithmetic();try{const doc=frame.contentDocument;doc.addEventListener('click',e=>{if(menuOpen()){e.preventDefault();e.stopImmediatePropagation();closeMenu()}},true);doc.addEventListener('keydown',e=>{if(menuOpen()&&(e.key==='Escape'||e.key==='Enter'||e.key===' '||e.code==='Space')){e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape')closeMenu(true)}},true)}catch{}});window.addEventListener('hashchange',show);
document.addEventListener('click',e=>{if(embedded[section]&&!['arithmetic','digit-span'].includes(section)&&!menuOpen()&&!document.body.matches('.private-route-open,.atlas-open,.timebox-open')&&StudyNavigation.canTap(e))frame.contentDocument?.dispatchEvent(new CustomEvent('study-next'));},true);
document.addEventListener('keydown',e=>{if(!['programming','quant'].includes(section)||frame.hidden||menuOpen()||document.body.matches('.private-route-open,.atlas-open,.timebox-open'))return;const doc=frame.contentDocument;if(doc?.getElementById('stats')?.hidden)frame.contentWindow?.DankiQuiz?.selectKey(e,doc.getElementById('answer'));});
// Typed arithmetic cannot be skipped; other embedded games keep their card keys.
document.addEventListener('keydown',e=>{if(menuOpen()&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeMenu(true);return}if(document.body.matches('.private-route-open,.atlas-open,.timebox-open')||frame.hidden||menuOpen()||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||!(e.key==='Enter'||e.key===' '||e.code==='Space')||e.target.closest?.('input,textarea,select,[contenteditable="true"],summary,a,button'))return;e.preventDefault();e.stopImmediatePropagation();if(['arithmetic','digit-span'].includes(section)){focusArithmetic();return}if(!e.repeat)frame.contentDocument?.dispatchEvent(new CustomEvent('study-next'))},true);
show();
})();
