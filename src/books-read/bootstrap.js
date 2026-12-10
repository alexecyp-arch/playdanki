import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import {getAuth,onAuthStateChanged,beforeAuthStateChanged,GoogleAuthProvider,signInWithPopup} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import {getFirestore,doc,onSnapshot,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
import {localDay} from '../temponotes/eternal.mjs';
import {bookTitles} from './catalog.mjs';

const $=id=>document.getElementById(id);
const app=initializeApp(JSON.parse($('auth-config').textContent).firebase),auth=getAuth(app),db=getFirestore(app);
const panel=$('book-log'),form=$('book-form'),title=$('book-title'),add=$('add-book'),past=$('past-reads'),list=$('books'),status=$('books-status'),signIn=$('sign-in');
let session=null,midnightTimer;
for(const name of bookTitles){
 const option=document.createElement('option');option.value=name;$('book-suggestions').append(option);
}
const active=account=>session===account&&auth.currentUser?.uid===account.uid;
function readBooks(data){
 if(!data)return [];
 const rows=JSON.parse(data.value);
 if(!Array.isArray(rows)||!rows.every(row=>row&&typeof row.title==='string'&&(row.readOn===null||/^\d{4}-\d{2}-\d{2}$/.test(row.readOn))))throw Error('Could not read the book list.');
 return rows;
}
function counts(){
 clearTimeout(midnightTimer);
 if(!session)return;
 const now=new Date(),date=localDay(now),monday=new Date(now),next=new Date(now);
 monday.setDate(now.getDate()-(now.getDay()+6)%7);
 next.setHours(24,0,0,0);
 const weekStart=localDay(monday),year=date.slice(0,4),month=date.slice(0,7);
 let yearTotal=0,monthTotal=0,weekTotal=0;
 for(const {readOn} of session.rows){
  if(!readOn||readOn>date)continue;
  if(readOn.startsWith(year))yearTotal++;
  if(readOn.startsWith(month))monthTotal++;
  if(readOn>=weekStart)weekTotal++;
 }
 $('total').textContent=session.rows.length;
 $('year-total').textContent=yearTotal;
 $('month-total').textContent=monthTotal;
 $('week-total').textContent=weekTotal;
 midnightTimer=setTimeout(counts,next-now+100);
}
function paint(account,rows,revision,ready){
 if(!active(account)||revision<account.revision)return;
 account.revision=revision;account.ready=ready;account.rows=rows;
 const entries=document.createDocumentFragment();
 for(const row of rows){
  const item=document.createElement('li');item.textContent=row.title;entries.append(item);
 }
 list.replaceChildren(entries);counts();add.disabled=!ready||account.saving;
}
function clear(){
 window.dispatchEvent(new Event('danki-private-auth-clearing'));
 session?.stop?.();session=null;clearTimeout(midnightTimer);
 panel.hidden=true;list.replaceChildren();title.value='';add.disabled=true;
}
beforeAuthStateChanged(auth,clear);
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
window.addEventListener('focus',counts);
onAuthStateChanged(auth,user=>{
 clear();signIn.hidden=!!user;
 window.dispatchEvent(new CustomEvent('danki-private-auth',{detail:user?.uid||null}));
 if(!user){status.textContent='Sign in to see your book list.';return;}
 const account={uid:user.uid,ref:doc(db,'users',user.uid,'progress','books-read'),rows:[],revision:-1,ready:false,saving:false,past:false};
 session=account;
 try{account.past=localStorage.getItem('danki:books-read:past:'+account.uid)==='true';}catch{}
 past.setAttribute('aria-pressed',String(account.past));
 panel.hidden=false;counts();status.textContent='Loading…';
 account.stop=onSnapshot(account.ref,{includeMetadataChanges:true},snapshot=>{
  if(!active(account)||snapshot.metadata?.hasPendingWrites)return;
  try{
   const data=snapshot.data(),ready=!snapshot.metadata?.fromCache;
   paint(account,readBooks(data),data?.revision??0,ready);
   status.textContent=ready?'':'Waiting to sync…';
  }catch{status.textContent='Could not read the book list.';add.disabled=true;account.ready=false;}
 },()=>{if(active(account)){status.textContent='Could not load your books.';add.disabled=true;account.ready=false;}});
});
signIn.onclick=async()=>{
 signIn.disabled=true;
 try{await signInWithPopup(auth,new GoogleAuthProvider());}
 catch{status.textContent='Could not sign in. Try again.';}
 finally{signIn.disabled=false;}
};
past.onclick=()=>{
 const account=session;if(!account)return;
 account.past=!account.past;past.setAttribute('aria-pressed',String(account.past));
 try{localStorage.setItem('danki:books-read:past:'+account.uid,String(account.past));}catch{}
};
form.onsubmit=async event=>{
 event.preventDefault();
 const account=session,name=title.value.trim();
 if(!account?.ready||account.saving||!name||name.length>240)return;
 const book={title:name,readOn:account.past?null:localDay(new Date())};
 account.saving=true;add.disabled=true;status.textContent='';
 try{
  const result=await runTransaction(db,async tx=>{
   const snapshot=await tx.get(account.ref);if(!active(account))throw Error('The account changed.');
   const data=snapshot.data(),rows=[...readBooks(data),book],revision=(data?.revision??0)+1,value=JSON.stringify(rows);
   if(value.length>700000)throw Error('The book list is full.');
   tx.set(account.ref,{value,revision,version:1,updatedAt:serverTimestamp()});
   return {rows,revision};
  });
  if(active(account)){paint(account,result.rows,result.revision,true);if(title.value.trim()===name)title.value='';title.focus();}
 }catch(error){if(active(account))status.textContent=error.message==='The book list is full.'?error.message:'Could not add that book. Try again.';}
 finally{if(active(account)){account.saving=false;add.disabled=!account.ready;}}
};
