
const BTXDB = (() => {
  const DB_NAME = "btx_vault_premium";
  const DB_VER = 2;
  let db = null;

  function open(){
    return new Promise((resolve,reject)=>{
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = ()=>{
        const d = req.result;
        if(!d.objectStoreNames.contains("meta")) d.createObjectStore("meta");
        if(!d.objectStoreNames.contains("bills")) d.createObjectStore("bills",{keyPath:"id"});
        if(!d.objectStoreNames.contains("notes")) d.createObjectStore("notes",{keyPath:"id"});
        if(!d.objectStoreNames.contains("events")) d.createObjectStore("events",{keyPath:"id"});
        if(!d.objectStoreNames.contains("files")) d.createObjectStore("files",{keyPath:"id"});
        if(!d.objectStoreNames.contains("vault")) d.createObjectStore("vault",{keyPath:"id"});
      };
      req.onsuccess = ()=>{ db=req.result; resolve(db); };
      req.onerror = ()=>reject(req.error);
    });
  }

  function store(name, mode="readonly"){
    const tx = db.transaction(name, mode);
    return tx.objectStore(name);
  }

  function get(storeName, key){
    return new Promise((resolve,reject)=>{
      const req = store(storeName).get(key);
      req.onsuccess = ()=>resolve(req.result);
      req.onerror = ()=>reject(req.error);
    });
  }

  function set(storeName, key, value){
    return new Promise((resolve,reject)=>{
      const os = store(storeName,"readwrite");
      const req = storeName==="meta" ? os.put(value, key) : os.put(value);
      req.onsuccess = ()=>resolve(true);
      req.onerror = ()=>reject(req.error);
    });
  }

  function del(storeName, key){
    return new Promise((resolve,reject)=>{
      const os = store(storeName,"readwrite");
      const req = os.delete(key);
      req.onsuccess = ()=>resolve(true);
      req.onerror = ()=>reject(req.error);
    });
  }

  function all(storeName){
    return new Promise((resolve,reject)=>{
      const req = store(storeName).getAll();
      req.onsuccess = ()=>resolve(req.result || []);
      req.onerror = ()=>reject(req.error);
    });
  }

  async function allMeta(){
    return new Promise((resolve,reject)=>{
      const os = store("meta");
      const req = os.getAllKeys();
      req.onsuccess = async ()=>{
        const keys = req.result || [];
        const out = {};
        for(const k of keys) out[k] = await get("meta", k);
        resolve(out);
      };
      req.onerror = ()=>reject(req.error);
    });
  }

  function uid(prefix="id"){
    return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  }

  function blobToBase64(blob){
    return new Promise((resolve,reject)=>{
      const r = new FileReader();
      r.onload = ()=>resolve(String(r.result).split(",")[1] || "");
      r.onerror = ()=>reject(r.error);
      r.readAsDataURL(blob);
    });
  }
  function base64ToBlob(b64, mime){
    const byteChars = atob(b64);
    const bytes = new Uint8Array(byteChars.length);
    for(let i=0;i<byteChars.length;i++) bytes[i]=byteChars.charCodeAt(i);
    return new Blob([bytes], {type:mime});
  }

  async function exportAll(){
    const meta = await allMeta();
    const bills = await all("bills");
    const notes = await all("notes");
    const events = await all("events");
    const files = await all("files");
    const filesOut = [];
    for(const f of files){
      const b64 = await blobToBase64(f.blob);
      filesOut.push({...f, blobBase64: b64, blob: undefined});
    }
    const vault = await all("vault");
    return { app:"BTX Vault Premium", version:2, exportedAt: new Date().toISOString(), meta, bills, notes, events, files: filesOut, vault };
  }

  async function importAll(payload){
    const {meta={}, bills=[], notes=[], events=[], files=[], vault=[]} = payload || {};
    for(const k of Object.keys(meta)) await set("meta", k, meta[k]);
    for(const x of bills) await set("bills", x.id, x);
    for(const x of notes) await set("notes", x.id, x);
    for(const x of events) await set("events", x.id, x);

    for(const f of files){
      const blob = f.blobBase64 ? base64ToBlob(f.blobBase64, f.type || "application/octet-stream") : null;
      await set("files", f.id, {...f, blob});
    }
    for(const v of vault) await set("vault", v.id, v);
  }

  return { open, get, set, del, all, uid, exportAll, importAll };
})();
