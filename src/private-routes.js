(() => {
  'use strict';
  const routes = new Map([
    ['/tempotasks/', {id: 'notes', title: 'IMEROLOGIO'}],
    ['/weight-tracker/', {id: 'weight', title: 'W LOGS'}],
    ['/books-read/', {id: 'planner', title: 'Books Read'}],
    ['/sleep-tracker/', {id: 'sleep', title: 'S LOGS', warm: false}],
  ]);
  const links = '.home-page-links a, #notes-navigation a, header .page-links a';
  const regularClick = event =>
    !event.defaultPrevented && event.button === 0 && !event.ctrlKey &&
    !event.metaKey && !event.shiftKey && !event.altKey;
  const homeGames='/games/';
  const canWarm = () => !document.hidden && !navigator.connection?.saveData &&
    !/(^|-)2g$/.test(navigator.connection?.effectiveType || '');
  const linkPath = link => link?.origin === location.origin ? link.pathname : '';
  function onIntent(prepareRoute) {
    const visit = event => {
      const link = event.target.closest?.(links);
      if (!link || link.contains(event.relatedTarget) || !canWarm()) return;
      const path = linkPath(link);
      if (routes.get(path)?.warm !== false && routes.has(path)) prepareRoute(path);
    };
    document.addEventListener('pointerover', visit);
    document.addEventListener('focusin', visit);
  }
  let embedded = false;
  if (parent !== window) {
    try { embedded = window.frameElement?.classList.contains('private-route-frame'); } catch {}
    if (!embedded) return;
    onIntent(path => parent.postMessage({type: 'danki-private-prepare', path}, location.origin));
    document.addEventListener('click', event => {
      const path = linkPath(event.target.closest?.(links));
      if (!regularClick(event) || (path !== homeGames && !routes.has(path))) return;
      event.preventDefault();
      parent.postMessage({type: 'danki-private-navigate', path}, location.origin);
    });
    return;
  }

  const hostPath = location.pathname.replace(/index\.html$/, '');
  const host = routes.get(hostPath);
  if (!host && !document.querySelector('.home-page-links')) return;
  const notebook=document.getElementById('locked-dialog');
  if(notebook){
    const trigger=document.getElementById('home-locked');
    let frame;
    function prepareNotebook(){
      if(frame)return;
      frame=document.createElement('iframe');
      frame.title='Locked notes';
      frame.className='locked-frame';
      frame.style.cssText='position:relative;display:block;width:100%;height:100%;border:0';
      frame.src='/tempotasks/?locked';
      notebook.append(frame);
    }
    function discardNotebook(){
      frame?.remove();frame=null;
    }
    window.addEventListener('danki-auth',event=>{
      if(!event.detail||!canWarm())return;
      const warm=()=>{if(uid===event.detail&&canWarm())prepareNotebook();};
      if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:1200});
      else setTimeout(warm,100);
    });
    trigger.addEventListener('pointerenter',prepareNotebook);
    trigger.addEventListener('focus',prepareNotebook);
    trigger.addEventListener('click',event=>{
      event.preventDefault();
      if(notebook.open)return;
      prepareNotebook();
      notebook.showModal();
      frame.contentWindow.postMessage({type:'danki-locked-open'},location.origin);
    });
    notebook.querySelector('button').onclick=()=>notebook.close();
    notebook.oncancel=event=>{
      if(frame?.contentDocument?.querySelector('#locked-panel:not([hidden])')){
        event.preventDefault();
        frame.contentDocument.querySelector('.locked-close').click();
      }
    };
    notebook.onclose=()=>{
      if(frame?.contentDocument?.querySelector('#locked-panel')?.hidden!==true)discardNotebook();
      trigger.focus({preventScroll:true});
    };
    window.addEventListener('message',event=>{
      if(frame&&event.source===frame.contentWindow&&event.origin===location.origin&&event.data?.type==='danki-locked-close')notebook.close();
    });
    window.addEventListener('danki-auth-clearing',()=>{discardNotebook();notebook.close();});
  }
  const frames = new Map();
  const style = document.createElement('style');
  style.textContent =
    'iframe.private-route-frame{display:block!important;position:fixed;inset:0;width:100%;height:100dvh;border:0;z-index:1000;background:var(--danki-bg,#141518)}' +
    'iframe.private-route-frame[hidden]{visibility:hidden;pointer-events:none}body.private-route-open{overflow:hidden}';
  document.head.append(style);
  let uid = null;
  let active = null;
  let hostUrl = location.pathname + location.search + location.hash;
  let hostTitle = document.title;
  let returnLink = null;
  let warming = null;
  let fallback;

  function showFrame(record, visible) {
    const {frame, route} = record;
    frame.inert = frame.hidden = !visible;
    if (record.visible === visible) return;
    record.visible = visible;
    frame.contentWindow?.postMessage({type: 'danki-' + route.id + '-visibility', visible}, location.origin);
  }

  function prepare(path) {
    if (frames.has(path)) return frames.get(path);
    const route = routes.get(path);
    const frame = document.createElement('iframe');
    frame.className = 'private-route-frame';
    frame.id = 'private-' + route.id + '-frame';
    frame.title = route.title;
    frame.inert = frame.hidden = true;
    frame.src = path + '?v=PRIVATE_ROUTES_RELEASE';
    const record = {frame, route, visible: false, loaded: false};
    frames.set(path, record);
    frame.addEventListener('load', () => {
      if (frames.get(path) !== record) return;
      record.loaded = true;
      record.visible = null;
      showFrame(record, active === path);
      scheduleWarmup();
    });
    document.body.append(frame);
    return record;
  }

  function scheduleWarmup() {
    if (!uid || !canWarm() || warming) return;
    if ([...frames.values()].some(record => !record.loaded)) return;
    const path = [...routes.keys()].find(candidate => routes.get(candidate).warm !== false && candidate !== hostPath && !frames.has(candidate));
    if (!path) return;
    const visit = {uid};
    warming = visit;
    const start = () => {
      if (warming !== visit) return;
      warming = null;
      if (visit.uid !== uid || document.hidden || [...frames.values()].some(record => !record.loaded)) return;
      if (frames.has(path)) scheduleWarmup();
      else prepare(path);
    };
    if (window.requestIdleCallback) window.requestIdleCallback(start, {timeout: 1300});
    else setTimeout(start, 160);
  }

  function hide() {
    clearTimeout(fallback);
    if (active) {
      const record = frames.get(active);
      if (record) showFrame(record, false);
    }
    active = null;
    document.body.classList.remove('notes-open', 'weight-open', 'planner-open', 'sleep-open', 'private-route-open');
    if (host?.id === 'notes') window.dispatchEvent(new CustomEvent('temponotes-visibility', {detail: true}));
    if (host?.id === 'planner') window.dispatchEvent(new CustomEvent('danki-planner-host-visibility', {detail: true}));
  }

  function display(path) {
    const old = active;
    clearTimeout(fallback);
    if (!path) {
      hide();
      document.title = hostTitle;
      returnLink?.focus({preventScroll: true});
      return;
    }
    if (old && old !== path) showFrame(frames.get(old), false);
    active = path;
    const record = prepare(path);
    window.dispatchEvent(new CustomEvent('danki-view-opening', {detail: record.route.id}));
    for (const route of routes.values()) document.body.classList.toggle(route.id + '-open', record.route === route);
    document.body.classList.add('private-route-open');
    if (host?.id === 'notes') window.dispatchEvent(new CustomEvent('temponotes-visibility', {detail: false}));
    if (host?.id === 'planner') window.dispatchEvent(new CustomEvent('danki-planner-host-visibility', {detail: false}));
    document.title = record.route.title;
    showFrame(record, true);
    record.frame.contentWindow?.focus();
    if (!record.loaded) fallback = setTimeout(() => {
      if (active !== path || frames.get(path) !== record) return;
      try {
        if (record.frame.contentDocument && record.frame.contentDocument.URL !== 'about:blank') return;
      } catch {}
      location.assign(path);
    }, 1800);
  }

  function go(path) {
    if (host && path === homeGames) {
      location.assign(homeGames);
      return;
    }
    if (path === hostPath || (!host && path === homeGames)) {
      history.replaceState(null, '', hostUrl);
      display(null);
    } else if (routes.has(path) && active !== path) {
      history.pushState(null, '', path);
      display(path);
    }
  }

  function clearFrames() {
    for (const {frame} of frames.values()) frame.remove();
    frames.clear();
    warming = null;
    uid = null;
  }

  function clearAccount() {
    if (active) {
      history.replaceState(null, '', hostUrl);
      hide();
      document.title = hostTitle;
    }
    clearFrames();
  }
  const authEvent = host ? 'danki-private-auth' : 'danki-auth';
  window.addEventListener(authEvent + '-clearing', clearAccount);
  window.addEventListener(authEvent, event => {
    const next = event.detail || null;
    if (next !== uid) clearAccount();
    uid = next;
    scheduleWarmup();
  });
  document.addEventListener('visibilitychange', scheduleWarmup);
  function prepareOnIntent(path) {
    if (uid && path !== hostPath && routes.has(path) && routes.get(path).warm !== false && canWarm()) prepare(path);
  }
  onIntent(prepareOnIntent);
  document.addEventListener('click', event => {
    const link = event.target.closest?.(links);
    const path = linkPath(link);
    if (!uid || !regularClick(event) || !routes.has(path) || path === hostPath) return;
    event.preventDefault();
    if (!active) {
      hostUrl = location.pathname + location.search + location.hash;
      hostTitle = document.title;
      returnLink = link;
    }
    go(path);
  });
  window.addEventListener('message', event => {
    if (!uid || !active || event.origin !== location.origin || event.source !== frames.get(active)?.frame.contentWindow) return;
    if (event.data?.type === 'danki-private-prepare') prepareOnIntent(event.data.path);
    if (event.data?.type === 'danki-private-navigate') go(event.data.path);
    if (event.data?.type === 'danki-frame-blocked') location.assign(active);
  });
  window.addEventListener('danki-view-opening', event => {
    if (!routes.has(active) || routes.get(active).id === event.detail) return;
    hide();
  });
  window.addEventListener('popstate', () => {
    const path = location.pathname;
    if (path !== hostPath && routes.has(path)) {
      if (uid) display(path);
      else location.reload();
    } else if (active) {
      if (path.startsWith('/data-atlas/')) hide();
      else display(null);
    }
  });
  window.addEventListener('pagehide', () => { clearTimeout(fallback); clearFrames(); });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
})();
