'use strict';
// Keep a synchronous outbox until the IndexedDB transaction commits.
// Closing a mobile webview between a tap and oncomplete can interrupt the write.
function openNotebook(onStatus) {
  const prefix = 'pocketReview.v3.', journal = prefix+'pending.', stateKey = prefix+'state';
  let connection, latest = 0, failed = false, count = 0, storage;
  const freshId = () => Array.from(crypto.getRandomValues(new Uint32Array(3)), x=>x.toString(36)).join('-');
  const request = r => new Promise((resolve,reject)=>{
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
  });
  const read = key => {
    try { return JSON.parse(storage.getItem(key)) } catch { return null }
  };
  const status = () => onStatus(failed?'error':count?'saving':connection?'ok':storage?'local':'error');
  function transaction() {
    let stores=['attempts','papers','state'];
    try {return connection.transaction(stores,'readwrite',{durability:'strict'})}
    catch {return connection.transaction(stores,'readwrite')}
  }
  function flush(item, key, safe) {
    if (!connection) {
      if(!safe)failed=true;
      status();
      return;
    }
    try {
      const tx=transaction();
      count++; status();
      tx.oncomplete=()=>{
        if(key && storage)try{storage.removeItem(key)}catch{}
        count--; status();
      };
      tx.onabort=()=>{
        count--; failed=true;status();
      };
      for(let row of item.attempts)tx.objectStore('attempts').put(row);
      for(let paper of item.papers)tx.objectStore('papers').put(paper);
      tx.objectStore('state').put(item.state,'current');
    }catch{
      failed=true; status();
    }
  }
  function save(state,attempts=[],papers=[]) {
    state={...state,revision:latest=Math.max(Date.now(),latest+1)};
    const item={state,attempts,papers};
    let key=null,safe=false;
    if(storage)try{
      if(attempts.length||papers.length){
        key=journal+freshId();
        storage.setItem(key,JSON.stringify(item));
      }
      storage.setItem(stateKey,JSON.stringify(state));
      safe=true;
    }catch{}
    flush(item,key,safe);
  }
  async function load() {
    let state=null,attempts=new Map(),papers=new Map();
    try{storage=window.localStorage;storage.getItem(stateKey)}catch{storage=null}
    const newer=s=>{if(s&&(!state||state.revision<s.revision))state=s};
    const merge=(map,list)=>{for(let row of list)if(!map.has(row.uid)||(map.get(row.uid).updated||0)<=(row.updated||0))map.set(row.uid,row)};
    try {
      const q=indexedDB.open('pocket-review-v3',1);
      q.onupgradeneeded=()=>{
        const db=q.result;
        const attempts=db.createObjectStore('attempts',{keyPath:'uid'});
        attempts.createIndex('question','id');
        attempts.createIndex('date','date');
        db.createObjectStore('papers',{keyPath:'uid'});
        db.createObjectStore('state');
      };
      connection=await Promise.race([request(q),new Promise((_,reject)=>setTimeout(reject,4500))]);
      connection.onversionchange=()=>{connection.close();connection=null;failed=true;status()};
      const tx=connection.transaction(['attempts','papers','state'],'readonly');
      const [a,p,s]=await Promise.all([request(tx.objectStore('attempts').getAll()),request(tx.objectStore('papers').getAll()),request(tx.objectStore('state').get('current'))]);
      merge(attempts,a);merge(papers,p);newer(s);
    }catch{
      if(connection)connection.close();
      connection=null;
    }
    const pending=[];
    if(storage)try{
      newer(read(stateKey));
      for(const key of Object.keys(storage)){
        if(!key.startsWith(journal))continue;
        const v=read(key);if(!v){failed=true;continue}
        pending.push(key);newer(v.state);merge(attempts,v.attempts);merge(papers,v.papers);
      }
    }catch{failed=true}
    latest=state?.revision||0;
    if(connection&&state&&pending.length){
      try{
        const tx=transaction();
        const finished=new Promise((yes,no)=>{tx.oncomplete=yes;tx.onabort=no});
        for(let a of attempts.values())tx.objectStore('attempts').put(a);
        for(let p of papers.values())tx.objectStore('papers').put(p);
        tx.objectStore('state').put(state,'current');
        await finished;
        for(const k of pending)storage.removeItem(k);
      }catch{failed=true}
    }
    if(!connection&&state?.hasHistory&&!attempts.size)failed=true;
    status();
    return {state,attempts,papers:[...papers.values()]};
  }
  return {save,load,freshId};
}
