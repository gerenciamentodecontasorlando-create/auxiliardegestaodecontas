
const BTXCrypto = (() => {
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function bufToB64(buf){
    const bytes = new Uint8Array(buf);
    let s = "";
    for(const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  }
  function b64ToBuf(b64){
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
    return bytes.buffer;
  }

  async function getOrCreateSalt(){
    let salt = await BTXDB.get("meta","vault_salt");
    if(!salt){
      const arr = crypto.getRandomValues(new Uint8Array(16));
      salt = bufToB64(arr.buffer);
      await BTXDB.set("meta","vault_salt", salt);
    }
    return b64ToBuf(salt);
  }

  async function deriveKey(masterPassword){
    const salt = await getOrCreateSalt();
    const keyMaterial = await crypto.subtle.importKey(
      "raw", enc.encode(masterPassword), {name:"PBKDF2"}, false, ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      {name:"PBKDF2", salt, iterations: 150000, hash:"SHA-256"},
      keyMaterial,
      {name:"AES-GCM", length:256},
      false,
      ["encrypt","decrypt"]
    );
  }

  async function encryptJSON(masterPassword, obj){
    const key = await deriveKey(masterPassword);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = enc.encode(JSON.stringify(obj));
    const ct = await crypto.subtle.encrypt({name:"AES-GCM", iv}, key, plaintext);
    return { iv: bufToB64(iv.buffer), ct: bufToB64(ct) };
  }

  async function decryptJSON(masterPassword, payload){
    const key = await deriveKey(masterPassword);
    const iv = new Uint8Array(b64ToBuf(payload.iv));
    const ct = b64ToBuf(payload.ct);
    const pt = await crypto.subtle.decrypt({name:"AES-GCM", iv}, key, ct);
    return JSON.parse(dec.decode(pt));
  }

  return { encryptJSON, decryptJSON };
})();
