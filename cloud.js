'use strict';
async function pocketCloud(shareId) {
  const endpoint='https://pocket-review-api-7g3m.vercel.app/api/sync';
  const $=s=>document.querySelector(s);
  const enc=new TextEncoder(),hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
  const digest=s=>crypto.subtle.digest('SHA-256',enc.encode(s));
  const key=await crypto.subtle.importKey('raw',await digest('pocket-review/data/'+shareId),'AES-GCM',false,['encrypt','decrypt']);
  const sessionKey='pocketReview.account.'+hex(await digest(shareId)).slice(0,12);
  const $gate=$('#gate');
  let credentials=null;
  try{credentials=JSON.parse(localStorage.getItem(sessionKey))}catch{}
  function forget(){
    credentials=null;
    try{localStorage.removeItem(sessionKey)}catch{}
  }
  async function request(op,fields={},ms=18000) {
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),ms);
    try {
      const headers={'Content-Type':'application/json'};
      if(credentials&&op!=='login')headers.Authorization='Bearer '+credentials.token;
      const response=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',
        redirect:'error',referrerPolicy:'no-referrer',headers,signal:ctl.signal,body:JSON.stringify({op,...fields})});
      if(!response.ok)throw Object.assign(new Error('sync'),{status:response.status});
      return await response.json();
    } finally{ clearTimeout(timer) }
  }
  if(!credentials?.token||!(credentials.expires>Date.now())){
    forget();
    $gate.innerHTML=`<div class="loginIcon" aria-hidden="true"><svg viewBox="0 0 36 36" width="42" height="42"><rect width="36" height="36" rx="10" fill="#104b49"/><path d="M5 24 14 9l5 8m-4 8 9-14 7 13" fill="none" stroke="#f3e8c6" stroke-width="2.4"/></svg></div>
      <h1>随身练习册</h1><p class="sub">登录后同步手机和电脑上的练习记录</p>
      <form id="accountForm"><label>账号<input required autocomplete="username" autocapitalize="none" spellcheck="false" id="accountName" maxlength="60"></label>
      <label>密码<input type="password" required autocomplete="current-password" id="accountPassword" maxlength="256"></label>
      <button type="submit" class="btn primary">登录</button><p class="loginMessage" role="alert"></p></form>`;
    await new Promise(resolve=>{
      $('#accountForm').onsubmit=async e=>{
        e.preventDefault();
        const btn=$('#accountForm button'),message=$('.loginMessage');
        const name=$('#accountName').value.trim(),password=$('#accountPassword');
        if(btn.disabled||!name)return;
        btn.disabled=true;btn.textContent='登录中…';message.textContent='';
        try{
          const material=await crypto.subtle.importKey('raw',enc.encode(password.value),'PBKDF2',false,['deriveBits']);
          const salt=enc.encode('pocket-review/v1/'+shareId+'/'+name);
          const proof=hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,256));
          const result=await request('login',{proof});
          if(!result.token||!result.expires)throw Error();
          credentials={name,token:result.token,expires:result.expires};
          try{localStorage.setItem(sessionKey,JSON.stringify(credentials))}catch{}
          password.value='';btn.textContent='正在同步…';resolve();
        }catch(error){
          message.textContent=error.status===401?'账号或密码不正确':error.status===429?'尝试次数过多，请稍后再试':'无法连接登录服务，请检查网络后重试';
          btn.disabled=false;btn.textContent='登录';
        }
      };
    });
  }
  window.addEventListener('storage',e=>{if(e.key===sessionKey&&e.newValue===null)location.reload()});
  window.addEventListener('pageshow',e=>{if(e.persisted&&credentials?.expires<=Date.now())location.reload()});
  async function encode(text){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const payload=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(text)));
    let out=String.fromCharCode(...iv);
    for(let i=0;i<payload.length;i+=8192)out+=String.fromCharCode(...payload.subarray(i,i+8192));
    return btoa(out);
  }
  async function decode(data){
    const raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.subarray(0,12)},key,raw.subarray(12)));
  }
  let connected=false,active=null,version='',base='',dirty=true,stamp=0,started=0;
  let retry=0,timer,lastSync=0,phase='正在同步',hooks;
  function status(t){
    phase=t;
    const label=$('#syncState'),info=$('#syncInfo');
    if(label)label.textContent=t;
    if(info)info.textContent=t+(lastSync?' · 上次成功 '+new Date(lastSync).toLocaleTimeString():'');
  }
  function later(ms){
    clearTimeout(timer);timer=setTimeout(()=>sync(),ms);
  }
  function changed(){
    if(!connected)return;
    dirty=true;stamp++;started=started||Date.now();
    status(navigator.onLine?'待同步':'离线 · 已暂存');
    later(Math.max(0,Math.min(1700,started+9000-Date.now())));
  }
  async function exchange(){
    if(!navigator.onLine)throw Error('offline');
    status('正在同步');
    for(let i=0;i<4;i++){
      if(!version||!dirty||i){
        const remote=await request('pull',{version:i?'':version},version?18000:9000);
        if(remote.data){
          const text=await decode(remote.data);
          if(text!==base)hooks.merge(JSON.parse(text));
          base=text;version=remote.version;
        } else if(!remote.version){
          base='';version='';
        }
      }
      const at=stamp,doc=JSON.stringify(hooks.snapshot());
      try {
        if(doc!==base){
          const data=await encode(doc);
          if(data.length>3800000)throw Object.assign(Error('size'),{status:413});
          const result=await request('push',{version,data});
          version=result.version;base=doc;
        }
        dirty=at!==stamp;started=dirty?Date.now():0;retry=0;lastSync=Date.now();
        status(dirty?'待同步':'已同步');
        return !dirty;
      }catch(e){
        if(e.status!==409)throw e;
        version='';
      }
    }
    throw Error('conflict');
  }
  function sync(){
    if(active)return active;
    clearTimeout(timer);
    active=exchange().catch(e=>{
      retry=Math.min(retry+1,6);
      if(e.status===401){forget();location.reload();return false}
      status(e.status===413?'容量不足，请备份':navigator.onLine?'同步失败':'离线 · 已暂存');
      return false;
    }).finally(()=>{
      active=null;
      if(!credentials)return;
      if(retry)later(Math.min(60000,2500*2**retry));
      else if(dirty)later(500);
      else if(!document.hidden)later(60000);
    });
    return active;
  }
  async function start(opts){
    hooks=opts;
    const old=$('#status'),button=document.createElement('button');
    button.type='button';button.className='accountButton';button.dataset.a='account';
    old.replaceWith(button);
    button.innerHTML='<span id="loginName"></span><span id="syncState"></span>';
    $('#loginName').textContent=credentials.name;old.hidden=true;button.appendChild(old);
    connected=true;
    window.addEventListener('online',()=>sync());
    window.addEventListener('offline',()=>status('离线 · 已暂存'));
    window.addEventListener('focus',()=>{if(!document.hidden&&Date.now()-lastSync>1200)sync()});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden||dirty)sync()});
    window.addEventListener('pagehide',()=>{if(dirty)sync()});
    await sync();
  }
  function show(modal){
    modal('我的账号',`<p id="accountIdentity"></p><p class="sub" id="syncInfo"></p>
      <div class="actions btnrow"><button class="btn primary" data-a="syncNow">立即同步</button>
      <button class="btn" data-a="records">记录与备份</button><button class="btn" data-a="signOut">退出登录</button></div>`);
    $('#accountIdentity').textContent=credentials.name;status(phase);
  }
  async function logout(){
    if(!credentials)return;
    if(!await sync()&&dirty&&!confirm('还有未同步的内容。退出后仅保留在本机，确定退出？'))return;
    try{await request('logout',{},4500)}catch{}
    forget();location.reload();
  }
  return {start,changed,sync,show,logout};
}
