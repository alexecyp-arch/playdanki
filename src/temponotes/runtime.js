import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import {getAuth,onAuthStateChanged,beforeAuthStateChanged,GoogleAuthProvider,signInWithPopup} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
import {mount} from './ui.js';
import {createCalendarStore} from './calendar-store.mjs';
import {createNotesStore} from './notes-store.mjs';
import {mountLocked} from './locked-ui.js';
import {createLockedStore} from './locked-store.mjs';
const config=JSON.parse(document.getElementById('auth-config').textContent);
const app=initializeApp(config.firebase),auth=getAuth(app),db=sdk.getFirestore(app);
const root=document.getElementById('root'),gate=document.getElementById('auth-gate'),status=document.getElementById('auth-status'),button=document.getElementById('sign-in'),navigation=document.getElementById('notes-navigation');
const notebook=window.parent!==window&&window.frameElement?.classList.contains('locked-frame');
const dismiss=()=>parent.postMessage({type:'danki-locked-close'},location.origin);
if(notebook){
  navigation.replaceChildren();
  window.addEventListener('message',event=>{
    if(event.source!==parent||event.origin!==location.origin||event.data?.type!=='danki-locked-open')return;
    if(window.frameElement?.closest('dialog')?.open&&navigation.querySelector('#locked-panel')?.hidden)
      navigation.querySelector('#locked-toggle').click();
  });
  const exit=document.createElement('button');
  exit.type='button';exit.textContent='×';exit.setAttribute('aria-label','Close locked notes');
  exit.style.cssText='position:fixed;right:12px;top:10px;z-index:101;font-size:24px';
  exit.onclick=dismiss;gate.append(exit);
}
let generation=0,dispose=()=>{},unmount=()=>{},loading,lockedStore;
function clear(){window.dispatchEvent(new Event('danki-private-auth-clearing'));lockedStore?.dispose();lockedStore=null;++generation;loading?.abort();unmount();dispose();unmount=dispose=()=>{};root.replaceChildren();button.hidden=true;status.hidden=true;status.textContent='';gate.hidden=true;navigation.hidden=true;}
beforeAuthStateChanged(auth,clear);
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
if(window.parent!==window){
 window.addEventListener('message',event=>{if(event.origin===location.origin&&event.source===window.parent&&event.data?.type==='danki-notes-visibility')window.dispatchEvent(new CustomEvent('temponotes-visibility',{detail:!!event.data.visible}));});
}
button.disabled=false;
button.addEventListener('click',async()=>{button.disabled=true;try{await signInWithPopup(auth,new GoogleAuthProvider());}catch(error){status.textContent='Could not sign in. Please try again.';button.hidden=false;}finally{button.disabled=false;}});
onAuthStateChanged(auth,async user=>{
  clear();const current=generation;loading=new AbortController();
  button.hidden=!!user;status.textContent=user?'':'Sign in to use your private tasks.';status.hidden=!!user;
  window.dispatchEvent(new CustomEvent('danki-private-auth',{detail:user?.uid||null}));if(!user){gate.hidden=false;navigation.hidden=false;return;}
  try{
    if(notebook){
      lockedStore=createLockedStore({auth,db,sdk,uid:user.uid});
      unmount=mountLocked(navigation,lockedStore,dismiss);
      const toggle=navigation.querySelector('#locked-toggle');
      toggle.hidden=true;navigation.hidden=false;
      if(window.frameElement?.closest('dialog')?.open)toggle.click();
      return;
    }
    const pending=createNotesStore({auth,db,sdk,uid:user.uid,signal:loading.signal,calendarOnly:true});
    const calendar=createCalendarStore({auth,db,sdk,uid:user.uid});
    dispose=()=>calendar.dispose();
    const watchSchedules=listener=>{
      let active=true,stop=()=>{};
      void pending.then(store=>{if(active)stop=store.subscribeSchedules(listener);},()=>{});
      return()=>{active=false;stop();};
    };
    unmount=mount(root,(...args)=>pending.then(store=>store.request(...args)),{visible:window.parent===window||!window.frameElement?.hidden,calendar,watchSchedules});
    navigation.hidden=false;
    const store=await pending;
    if(current!==generation){store.dispose();return;}
    dispose=()=>{calendar.dispose();store.dispose();};
  }catch(error){if(current!==generation)return;unmount();lockedStore?.dispose();lockedStore=null;dispose();dispose=()=>{};gate.hidden=false;navigation.hidden=false;status.hidden=false;status.textContent='Could not load your tasks. Refresh to try again.';}
});
