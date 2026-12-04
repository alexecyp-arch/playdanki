import('./runtime.js?v=PRIVATE_RELEASE').catch(()=>{
 const status=document.getElementById('auth-status');
 document.getElementById('auth-gate').hidden=false;
 document.getElementById('notes-navigation').hidden=false;
 status.hidden=false;
 status.textContent='Could not load tasks. Refresh to try again.';
});
