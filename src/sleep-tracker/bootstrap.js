import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import {getAuth,onAuthStateChanged,beforeAuthStateChanged,GoogleAuthProvider,signInWithPopup} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
import {mountSleep} from '../weight-tracker/sleep-ui.js';

const $=id=>document.getElementById(id);
const app=initializeApp(JSON.parse($('auth-config').textContent).firebase);
const auth=getAuth(app),db=sdk.getFirestore(app);
const sleepLogs=mountSleep({auth,db,sdk});
const gate=$('auth-gate'),signIn=$('sign-in'),status=$('auth-status');
function clear(){
 sleepLogs.clear();
 window.dispatchEvent(new Event('danki-private-auth-clearing'));
 gate.hidden=true;
 status.textContent='';
}
beforeAuthStateChanged(auth,clear);
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
onAuthStateChanged(auth,user=>{
 clear();
 gate.hidden=!!user;
 if(user)sleepLogs.open(user);
 window.dispatchEvent(new CustomEvent('danki-private-auth',{detail:user?.uid||null}));
});
signIn.addEventListener('click',async()=>{
 signIn.disabled=true;
 status.textContent='';
 try{await signInWithPopup(auth,new GoogleAuthProvider());}
 catch{status.textContent='Could not sign in. Please try again.';}
 finally{signIn.disabled=false;}
});
window.addEventListener('message',event=>{
 if(parent!==window&&event.source===parent&&event.origin===location.origin&&event.data?.type==='danki-sleep-visibility'&&event.data.visible)sleepLogs.renderIfResized();
});
