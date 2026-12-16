import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import {getAuth,onAuthStateChanged,beforeAuthStateChanged,GoogleAuthProvider,signInWithPopup} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import {getFirestore,doc,onSnapshot,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
import {createLockedStore} from '../temponotes/locked-store.mjs';
import {unlockNotes} from '../temponotes/locked-crypto.mjs';
import {localDay} from '../temponotes/eternal.mjs';
import {confirmDelete} from '../temponotes/confirm-delete.js';
import {bookTitles} from './catalog.mjs';

const $=id=>document.getElementById(id);
const app=initializeApp(JSON.parse($('auth-config').textContent).firebase),auth=getAuth(app),db=getFirestore(app);
const panel=$('book-log'),form=$('book-form'),title=$('book-title'),add=$('add-book'),past=$('past-reads'),list=$('books'),status=$('books-status'),signIn=$('sign-in');
const importForm=$('book-import-form'),importText=$('book-import-text'),importButton=$('import-books');
let session=null,midnightTimer;
const erase=$('delete-all-books'),prompt=$('clear-books'),secret=$('clear-password'),proceed=$('clear-submit'),hint=$('clear-message');
let attempt=null;
function cancelErase(){
 attempt?.store.dispose();attempt=null;secret.value='';prompt.close();
}
$('clear-cancel').onclick=cancelErase;
prompt.oncancel=cancelErase;
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelErase();});
erase.onclick=()=>{
 const account=session;
 if(!account?.ready||account.saving||!account.rows.length||attempt)return;
 const store=createLockedStore({auth,db,sdk,uid:account.uid});
 const current=attempt={account,store,revision:account.revision};
 proceed.disabled=true;proceed.textContent='Verify';
 secret.parentElement.hidden=false;secret.disabled=false;secret.value='';
 hint.textContent='Checking password settings…';prompt.showModal();secret.focus();
 store.subscribe(state=>{
  if(attempt!==current)return;
  if(current.lock&&state.revision!==current.lock.revision){cancelErase();status.textContent='Locked Notes changed. Try again.';return;}
  if(state.ready&&state.value){
   if(!current.lock){current.lock=state;hint.textContent='';proceed.disabled=false;}
  }else if(state.error||state.ready){
   hint.textContent=state.error||'Set a password in Locked Notes first.';proceed.disabled=true;
  }
 });
};
$('clear-form').onsubmit=async event=>{
 event.preventDefault();
 const current=attempt;
 if(!current?.lock||proceed.disabled||!active(current.account))return;
 const {account,lock,revision}=current;
 if(account.revision!==revision){cancelErase();status.textContent=changedList;return;}
 if(!current.verified){
  proceed.disabled=true;
  const password=secret.value;secret.value='';
  try{await unlockNotes(lock.value,password,account.uid);}
  catch{
   if(attempt===current){hint.textContent='Incorrect password. Try again.';proceed.disabled=false;secret.focus();}
   return;
  }
  if(attempt!==current||!active(account))return;
  current.verified=true;secret.disabled=true;secret.parentElement.hidden=true;
  hint.textContent='Permanently delete all '+account.rows.length+' books? This cannot be undone.';
  proceed.textContent='Delete all';proceed.disabled=false;$('clear-cancel').focus();
  return;
 }
 cancelErase();
 await updateBooks(account,(rows,version)=>{
  if(version!==revision)throw Error(changedList);
  return [];
 },'Could not clear the list. Check your password again.',lock.revision);
};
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
 const previous=account.rows;
 account.revision=revision;account.ready=ready;account.rows=rows;
 const entries=document.createDocumentFragment();
 for(let index=0;index<rows.length;index++){
  const row=rows[index];
  if(index<previous.length){
   if(previous[index].title!==row.title){
    const item=list.children[index];
    item.querySelector('span').textContent=row.title;
    item.querySelector('button').setAttribute('aria-label','Delete '+row.title);
   }
   continue;
  }
  const item=document.createElement('li'),content=document.createElement('div'),label=document.createElement('span'),remove=document.createElement('button');
  content.className='book-row';
  label.textContent=row.title;
  remove.type='button';remove.className='book-remove';remove.dataset.index=index;
  remove.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  remove.setAttribute('aria-label','Delete '+row.title);
  content.append(label,remove);item.append(content);entries.append(item);
 }
 while(list.children.length>rows.length)list.lastElementChild.remove();
 if(entries.childElementCount)list.append(entries);
 counts();controls(account);
}
function controls(account){
 const disabled=!account.ready||account.saving;
 add.disabled=importButton.disabled=disabled;erase.disabled=disabled||!account.rows.length;
 if(account.buttonsDisabled!==disabled||account.buttonCount!==list.children.length){
  for(const button of list.querySelectorAll('button'))button.disabled=disabled;
  account.buttonsDisabled=disabled;account.buttonCount=list.children.length;
 }
}
function clear(){
 cancelErase();
 window.dispatchEvent(new Event('danki-private-auth-clearing'));
 session?.cancel.abort();session?.stop?.();session=null;clearTimeout(midnightTimer);
 panel.hidden=true;list.replaceChildren();title.value=importText.value='';add.disabled=importButton.disabled=true;
}
beforeAuthStateChanged(auth,clear);
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
window.addEventListener('focus',counts);
onAuthStateChanged(auth,user=>{
 clear();signIn.hidden=!!user;
 window.dispatchEvent(new CustomEvent('danki-private-auth',{detail:user?.uid||null}));
 if(!user){status.textContent='Sign in to see your book list.';return;}
 const account={uid:user.uid,ref:doc(db,'users',user.uid,'progress','books-read'),rows:[],revision:-1,ready:false,saving:false,past:false,cancel:new AbortController()};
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
  }catch{status.textContent='Could not read the book list.';account.ready=false;controls(account);}
 },()=>{if(active(account)){status.textContent='Could not load your books.';account.ready=false;controls(account);}});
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
const changedList='The book list changed. Please try again.';
async function updateBooks(account,change,errorMessage,lockRevision=null){
 if(!active(account)||!account.ready||account.saving)return false;
 account.saving=true;controls(account);status.textContent='';
 try{
  const result=await runTransaction(db,async tx=>{
   if(lockRevision!==null){
    const lock=await tx.get(doc(db,'users',account.uid,'progress','locked-notes'));
    if(!lock.exists()||lock.data().revision!==lockRevision)throw Error('Lock changed');
   }
   const snapshot=await tx.get(account.ref);if(!active(account))throw Error('The account changed.');
   const data=snapshot.data(),previous=data?.revision??0,rows=change(readBooks(data),previous),revision=previous+1,value=JSON.stringify(rows);
   if(value.length>700000)throw Error('The book list is full.');
   tx.set(account.ref,{value,revision,version:1,updatedAt:serverTimestamp()});
   return {rows,revision};
  });
  if(!active(account))return false;
  paint(account,result.rows,result.revision,true);return true;
 }catch(error){
  if(active(account))status.textContent=[changedList,'The book list is full.'].includes(error.message)?error.message:errorMessage;
  return false;
 }finally{if(active(account)){account.saving=false;controls(account);}}
}
form.onsubmit=async event=>{
 event.preventDefault();
 const account=session,name=title.value.trim();
 if(!account||!name||name.length>240)return;
 const book={title:name,readOn:account.past?null:localDay(new Date())};
 if(await updateBooks(account,rows=>[...rows,book],'Could not add that book. Try again.')){
  if(title.value.trim()===name)title.value='';
  title.focus();
 }
};
importForm.onsubmit=async event=>{
 event.preventDefault();
 const account=session,input=importText.value;
 if(!account)return;
 const titles=input.split(/\r?\n/).map(line=>line.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
 if(!titles.length||titles.some(name=>name.length>240)){
  status.textContent='Enter one book title per line, up to 240 characters each.';return;
 }
 const imported=titles.map(title=>({title,readOn:null}));
 if(await updateBooks(account,rows=>[...rows,...imported],'Could not import the books. Try again.')){
  if(importText.value===input){importText.value='';importForm.closest('details').open=false;}
  status.textContent='Imported '+imported.length+' past '+(imported.length===1?'book.':'books.');
 }
};
list.onclick=async event=>{
 const remove=event.target.closest('.book-remove'),account=session;
 if(!remove||!account?.ready||account.saving)return;
 const index=Number(remove.dataset.index),book=account.rows[index],revision=account.revision;
 if(!book||!await confirmDelete('Delete “'+book.title+'” from Books Read?',account.cancel.signal))return;
 if(await updateBooks(account,(rows,current)=>{
  if(current!==revision)throw Error(changedList);
  return rows.filter((_,position)=>position!==index);
 },'Could not delete that book. Try again.')){
  (list.querySelector('[data-index="'+index+'"]')||list.querySelector('li:last-child button')||title).focus();
 }
};
