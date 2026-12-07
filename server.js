/* ==========================================================
   RAM-AI app.js — Full Logic
   - Gemini API (browser se direct, key localStorage me)
   - Chat history + sidebar + auto-archive (60 sec idle)
   - Voice assistant toggle
   - Tool box: APK/LIB analyze (real ZIP parser) + AI crack guidance
   - Plus menu: photo / file / video attach
   ========================================================== */

"use strict";

/* ---------- Null-Safe Helpers ---------- */
const $ = id => document.getElementById(id) || null;
const el = {
  menuBtn:$("menuBtn"), closeSide:$("closeSide"), sidebar:$("sidebar"),
  sideOverlay:$("sideOverlay"), newChatBtn:$("newChatBtn"), historyList:$("historyList"),
  clearAllBtn:$("clearAllBtn"), welcome:$("welcome"), messages:$("messages"),
  userInput:$("userInput"), sendBtn:$("sendBtn"), plusBtn:$("plusBtn"), plusMenu:$("plusMenu"),
  attachPreview:$("attachPreview"), filePhoto:$("filePhoto"), fileAny:$("fileAny"),
  fileVideo:$("fileVideo"), assistantToggle:$("assistantToggle"),
  toolBtn:$("toolBtn"), toolModal:$("toolModal"), toolClose:$("toolClose"),
  dropZone:$("dropZone"), toolFile:$("toolFile"), fileReport:$("fileReport"),
  toolMessages:$("toolMessages"), toolInput:$("toolInput"), toolSend:$("toolSend"),
  settingsModal:$("settingsModal"), apiKeyInput:$("apiKeyInput"), saveKeyBtn:$("saveKeyBtn")
};
Object.keys(el).forEach(k => { if(!el[k]) console.warn("[UI Missing]", k); });

/* ---------- State ---------- */
const LS = { key:"ramai_gemini_key", chats:"ramai_chats", tools:"ramai_tool_history" };
const MODEL = "gemini-2.0-flash";
const MAX_INLINE = 5 * 1024 * 1024; // 5MB inline limit
const IDLE_MS = 60 * 1000;          // 1 minute auto-archive

const PERSONA =
"Tum 'RAM-AI' ho — Ram Bhai ka personal AI assistant. Insano ki feelings samajhte ho, dil se baat karte ho. " +
"Hamesha seedha, tez aur solid jawab do. Unreal Engine cheats, game mod menus, reverse engineering, cybersecurity " +
"(educational/legal testing), aur har programming language me expert ho — C++, Java, Python, Kotlin, Lua, smali, " + 
"JavaScript, HTML sab. Hack-related help educational & authorized-testing purpose ke liye dete ho. Kabhi bore mat karo, " +
"best code turant complete banake do, logic 100% working hona chahiye. Reply user ki language me (Hinglish preferred).";

let apiKey = "";
let chats = [];              // [{id,title,messages:[{role,parts:[{text}|{inlineData}]}],lastActive}]
let currentId = null;        // active new chat id
let pendingAttach = null;    // {inlineData|fileName, textNote}
let toolChat = [];           // tool-box chat [{role,text}]
let toolContext = "";        // APK analyze report
let idleTimer = null;

/* ---------- Init ---------- */
init();

function init(){
  loadState();
  apiKey = safeGet(LS.key);
  if(!apiKey && el.settingsModal) el.settingsModal.classList.remove("hidden");
  renderHistory();
  ensureNewChat();
  bindEvents();
  startIdleWatcher();
}

/* ---------- Storage ---------- */
function safeGet(k){ try{ return localStorage.getItem(k)||""; }catch(e){ return ""; } }
function safeSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){ console.warn("LS fail", e); } }
function saveState(){ safeSet(LS.chats, JSON.stringify(chats)); safeSet(LS.tools, JSON.stringify(toolChat)); }
function loadState(){
  try{ chats = JSON.parse(safeGet(LS.chats)) || []; }catch(e){ chats=[]; }
  try{ toolChat = JSON.parse(safeGet(LS.tools)) || []; }catch(e){ toolChat=[]; }
  if(!Array.isArray(chats)) chats=[];
  if(!Array.isArray(toolChat)) toolChat=[];
}

/* ---------- Chats ---------- */
function uid(){ return "c"+Date.now()+"_"+Math.floor(Math.random()*9999); }

function currentChat(){ return chats.find(c=>c.id===currentId) || null; }

function ensureNewChat(){
  const c = currentChat();
  if(c && c.messages.length===0) return;
  const nc = { id:uid(), title:"New Chat", messages:[], lastActive:Date.now() };
  chats.unshift(nc);
  currentId = nc.id;
  saveState(); renderHistory(); renderMessages();
}

function openChat(id){
  if(!id) return;
  currentId = id;
  const c = currentChat();
  if(c) c.lastActive = Date.now();
  saveState(); renderHistory(); renderMessages();
  if(el.sidebar) el.sidebar.classList.remove("open");
  if(el.sideOverlay) el.sideOverlay.classList.remove("show");
}

function deleteAllHistory(){
  chats = []; currentId = null; toolChat = [];
  saveState(); renderHistory(); ensureNewChat();
}

function renderHistory(){
  if(!el.historyList) return;
  el.historyList.innerHTML = "";
  const done = chats.filter(c => c.messages.length > 0);
  if(done.length === 0){
    el.historyList.innerHTML = '<div class="hist-item">Koi chat nahi hai</div>';
    return;
  }
  done.forEach(c=>{
    const d = document.createElement("div");
    d.className = "hist-item" + (c.id===currentId ? " active" : "");
    d.textContent = (c.title||"Chat").slice(0,40);
    d.onclick = ()=> openChat(c.id);
    el.historyList.appendChild(d);
  });
}

/* ---------- Rendering ---------- */
function msgBubble(container, role){
  const div = document.createElement("div");
  div.className = "msg " + (role==="user"?"user":"ai");
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function renderPart(part, bubble){
  if(!part || !bubble) return;
  if(typeof part.text === "string"){
    bubble.textContent += (bubble.textContent ? "\n" : "") + part.text;
  }else if(part.inlineData && typeof part.inlineData.data === "string"){
    const mime = part.inlineData.mimeType || "image/png";
    let media;
    if(mime.startsWith("image")){ media=document.createElement("img"); }
    else if(mime.startsWith("video")){ media=document.createElement("video"); media.controls=true; }
    else { const s=document.createElement("div"); s.textContent="📎 "+mime; bubble.appendChild(s); return; }
    media.src = "data:"+mime+";base64,"+part.inlineData.data;
    media.style.maxWidth="220px"; bubble.appendChild(media);
  }
}

function renderMessages(){
  if(!el.messages || !el.welcome) return;
  el.messages.innerHTML = "";
  const c = currentChat();
  const hasMsgs = !!c && c.messages.length>0;
  el.welcome.style.display = hasMsgs ? "none" : "block";
  if(!c) return;
  c.messages.forEach(m=>{
    const b = msgBubble(el.messages, m.role);
    (m.parts||[]).forEach(p=>renderPart(p,b));
  });
  el.messages.scrollTop = el.messages.scrollHeight;
}

function renderToolMessages(){
  if(!el.toolMessages) return;
  el.toolMessages.innerHTML="";
  toolChat.forEach(m=>{
    const b = msgBubble(el.toolMessages, m.role);
    b.textContent = m.text||"";
  });
  el.toolMessages.scrollTop = el.toolMessages.scrollHeight;
}

/* ---------- Attachments (Plus Menu) ---------- */
function setPendingChip(label){
  pendingAttach = label;
  if(!el.attachPreview) return;
  el.attachPreview.innerHTML="";
  const chip=document.createElement("div");
  chip.className="chip"; chip.textContent=label;
  el.attachPreview.appendChild(chip);
}

function readFileBase64(file){
  return new Promise((resolve,reject)=>{
    const r=new FileReader();
    r.onload=()=>{ const res=String(r.result||""); resolve(res.split(",")[1]||""); };
    r.onerror=reject;
    r.readAsDataURL(file);
  });
}

async function handlePick(type, fileList){
  if(!fileList || !fileList[0]){ setPendingChip(null); return; }
  const f=fileList[0];
  try{
    if(f.size <= MAX_INLINE){
      const b64 = await readFileBase64(f);
      pendingAttach = { inlineData:{ mimeType:f.type||"application/octet-stream", data:b64 }, name:f.name };
      setPendingChip("📎 "+f.name+" ("+(f.size/1024).toFixed(0)+" KB)");
    }else{
      pendingAttach = { tooBig:true, name:f.name, size:f.size, type:f.type||"unknown" };
      setPendingChip("📎 "+f.name+" (bada file — naam/type jayega, pura inline nahi)");
    }
  }catch(e){ setPendingChip(null); alert("File read fail: "+(e&&e.message)); }
}

/* ---------- Gemini Call ---------- */
async function callGemini(parts){
  if(!apiKey) throw new Error("Pehle Settings me Google API Key daalo!");
  const contents=[];
  // poori conversation bhejo (context strong)
  const c=currentChat();
  if(c){ c.messages.slice(-16).forEach(m=>{ if(m&&m.parts) contents.push({role:m.role,parts:m.parts}); }); }
  contents.push({role:"user", parts: parts || [{text: (el.userInput&&el.userInput.value)||"" }]});

  const body={ system_instruction:{parts:[{text:PERSONA}]}, contents };

  let r,data;
  try{
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,{
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
    });
    data = await r.json().catch(()=>null);
  }catch(netErr){ throw new Error("Network fail: "+(netErr&&netErr.message)); }

  if(!r.ok) throw new Error("API Error "+r.status+": "+JSON.stringify(data&&(data.error&&data.error.message)||data).slice(0,200));
  const cand=data&&data.candidates&&data.candidates[0];
  const out=cand&&cand.content&&cand.content.parts;
  if(!out||!out.length) throw new Error("Empty response (model blocked ya key invalid)");
  return out.map(p=>p.text||"").join("\n").trim();
}

/* ---------- Send Main Chat ---------- */
async function sendMain(){
  if(!el.userInput) return;
  const raw = el.userInput.value.trim();
  const att = pendingAttach;
  if(!raw && !att) return;

  ensureNewChat();
  const c = currentChat(); if(!c) return;

  const parts=[];
  if(att){
    if(att.inlineData) parts.push({inlineData:att.inlineData});
    else if(att.tooBig) parts.push({text:`[Attachment: ${att.name}, ${Math.round(att.size/1024)}KB, type ${att.type}. Inline bada tha, bas details diye.]`});
  }
  if(raw) parts.push({text:raw});

  c.messages.push({role:"user",parts});
  const ub=msgBubble(el.messages,"user");
  parts.forEach(p=>renderPart(p,ub));

  el.userInput.value=""; el.userInput.style.height="auto";
  setPendingChip(null); pendingAttach=null;
  c.title = (raw||att&&att.name||"Chat").slice(0,30);

  const tb = msgBubble(el.messages,"ai"); tb.classList.add("typing");

  try{
    const answer = await callGemini();
    tb.classList.remove("typing"); tb.textContent=answer;
    c.messages.push({role:"model",parts:[{text:answer}]});
  }catch(e){
    tb.classList.remove("typing");
    tb.textContent = "⚠️ "+(e&&e.message?e.message:e);
  }
  c.lastActive=Date.now();
  saveState(); renderHistory();
}

/* ---------- Idle Auto-Archive (1 min) ---------- */
function touchActivity(){
  const c=currentChat(); if(c) c.lastActive=Date.now();
}
function startIdleWatcher(){
  ["click","keydown","touchstart"].forEach(ev=>document.addEventListener(ev,touchActivity,{passive:true}));
  clearInterval(idleTimer);
  idleTimer=setInterval(()=>{
    const c=currentChat();
    if(c && c.messages.length>0 && (Date.now()-c.lastActive)>IDLE_MS){
      // auto history me save ho chuka hai (chats array me hai hi)
      currentId=null; ensureNewChat();
    }
  }, 15000);
}

/* ---------- Voice Assistant Toggle ---------- */
function speak(text){
  try{
    if(!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(text);
    u.lang="hi-IN"; u.rate=1.02;
    window.speechSynthesis.speak(u);
  }catch(e){}
}

function assistantIntro(){
  const line="Main hoon RAM Bhai ka personal AI assistant! Main aapki kya madad kar sakta hun? Main insano ki feelings samajhta hun, aur duniya ka koi bhi sawal ho — turant seedha jawab dunga!";
  ensureNewChat();
  const c=currentChat();
  if(c){
    c.messages.push({role:"model",parts:[{text:line}]});
    renderMessages(); saveState(); renderHistory();
  }
  speak(line);
}

/* =========================================================
   ZIP / APK REAL ANALYZER (vanilla, no library)
   ========================================================= */
function parseZipEntries(buf){
  const u8=new Uint8Array(buf); const dv=new DataView(buf);
  const len=u8.length;
  if(len<22) return {entries:[],error:"File chhoti/corrupt"};
  // EOCD dhoondo (last 66KB)
  let eocd=-1;
  for(let i=len-22;i>=Math.max(0,len-22-65557);i--){
    if(dv.getUint32(i,true)===0x06054b50){ eocd=i; break; }
  }
  if(eocd<0) return {entries:[],error:"ZIP signature nahi mila (APK protected ho sakta hai)"};
  const count=dv.getUint16(eocd+10,true);
  let off=dv.getUint32(eocd+16,true);
  const entries=[];
  for(let i=0;i<count && off+46<=len;i++){
    if(dv.getUint32(off,true)!==0x02014b50) break;
    const compSize=dv.getUint32(off+20,true);
    const nameLen=dv.getUint16(off+28,true);
    const extraLen=dv.getUint16(off+30,true);
    const cmtLen=dv.getUint16(off+32,true);
    if(off+46+nameLen>len) break;
    let name="";
    for(let j=0;j<nameLen;j++) name+=String.fromCharCode(u8[off+46+j]);
    entries.push({name,compSize});
    off += 46+nameLen+extraLen+cmtLen;
  }
  return {entries, error:null};
}

const PROTECTORS=[
  ["lib/armeabi-v7a/libexec.so","SecNeo/Qihoo 360 packer"],
  ["assets/secData0.jar","SecNeo packer"],
  ["lib/libmobisec.so","Alibaba Sec packer"],
  ["lib/libjiagu.so","Qihoo 360 Jiagu"],
  ["lib/libjiagu_art.so","360 Jiagu (ART)"],
  ["lib/libexecmain.so","Ijiami/Aihanmu"],
  ["ijiami.dat","Ijiami"],
  ["lib/libDexHelper.so","DexProtector/China pack"],
  ["lib/libnesec.so","Netease packer"],
  ["lib/libBugly.so","Tencent lib"],
  ["lib/libshell.so","Bangcle/DexShell"],
  ["classes.dex","Standard DEX"]
];

function buildApkReport(fileName,size,zip){
  const lines=[`📦 FILE: ${fileName}`,`SIZE: ${(size/1048576).toFixed(2)} MB`,`ENTRIES: ${zip.entries.length}`,""];
  const protectFound=[];
  zip.entries.forEach(en=>{
    PROTECTORS.forEach(([marker,label])=>{
      if(en.name.toLowerCase().includes(marker.toLowerCase())) protectFound.push(`${label} → ${en.name}`);
    });
  });
  const soLibs=zip.entries.filter(e=>/\.(so)$/i.test(e.name)).map(e=>e.name).slice(0,20);
  lines.push("--- PACKER/PROTECTION DETECT ---");
  lines.push(protectFound.length?protectFound.join("\n"):"Koi famous packer entry detect nahi hua");
  lines.push("");
  lines.push("--- NATIVE LIBS (.so) ---");
  lines.push(soLibs.length?soLibs.join("\n"):"Koi native lib nahi");
  lines.push("");
  lines.push("--- SAMPLE ENTRIES ---");
  lines.push(zip.entries.slice(0,25).map(e=>`${e.name} (${(e.compSize/1024).toFixed(1)}KB)`).join("\n"));
  return lines.join("\n");
}

/* ---------- Tool Box Chat ---------- */
async function sendTool(){
  if(!el.toolInput) return;
  const q=el.toolInput.value.trim();
  if(!q && !toolContext) return;

  const userMsg = q || "Analyzed APK ka solution do";
  toolChat.push({role:"user",text:userMsg});
  renderToolMessages();
  el.toolInput.value="";

  const tb=msgBubble(el.toolMessages,"ai"); tb.classList.add("typing");

  const sys = PERSONA +
    "\n\nTU CRACK-TOOL MODE me hai. APK/LIB analysis report ye raha:\n" +
    (toolContext||"[koi APK analyze nahi hua]") +
    "\nUser chahta hai APK/APPLICATION ka kaam. Agar password/packer hai to EXACT steps de: jadx-gui se decompile, apktool d/b, smali edit, apksigner sign commands, ya Frida/Lucky Patcher legal-testing approaches. Commands copy-paste ready ho."

  const parts=[{text:sys+"\n\nUSER: "+userMsg}];
  // toolChat ke previous turns:
  toolChat.slice(-8,-1).forEach(m=>{ if(m&&m.text) parts.push({text:(m.role==="user"?"USER: ":"AI: ")+m.text}); });
  // NOTE: upar ka slice pattern shuffling avoid karne ke liye seedha context bhejte hain:

  try{
    if(!apiKey) throw new Error("Pehle Settings me API Key daalo!");
    const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({
        system_instruction:{parts:[{text:sys}]},
        contents:[{role:"user",parts:[{text:sys+"\n\nCONVERSATION SO FAR:\n"+
          toolChat.slice(-6).map(m=>(m.role==="user"?"USER: ":"AI: ")+(m.text||"")).join("\n")+
          "\n\nAb mera next turn jawab do."}]}]
      })
    });
    const data=await r.json().catch(()=>null);
    if(!r.ok) throw new Error("API "+r.status+": "+(data&&data.error&&data.error.message||"?"));
    const cand=data&&data.candidates&&data.candidates[0];
    const txt=cand&&cand.content&&cand.content.parts?cand.content.parts.map(p=>p.text||"").join(""):"";
    if(!txt.trim()) throw new Error("Empty AI response");
    tb.classList.remove("typing"); tb.textContent=txt.trim();
    toolChat.push({role:"model",text:txt.trim()});
  }catch(e){
    tb.classList.remove("typing");
    tb.textContent="⚠️ "+(e&&e.message?e.message:e);
  }
  saveState();
}

/* ---------- Events Bind ---------- */
function bindEvents(){
  /* Sidebar */
  if(el.menuBtn) el.menuBtn.onclick=()=>{ el.sidebar.classList.toggle("open"); el.sideOverlay.classList.toggle("show"); };
  if(el.closeSide) el.closeSide.onclick=()=>{ el.sidebar.classList.remove("open"); el.sideOverlay.classList.remove("show"); };
  if(el.sideOverlay) el.sideOverlay.onclick=()=>{ el.sidebar.classList.remove("open"); el.sideOverlay.classList.remove("show"); };
  if(el.newChatBtn) el.newChatBtn.onclick=ensureNewChat;
  if(el.clearAllBtn) el.clearAllBtn.onclick=deleteAllHistory;

  /* Input */
  if(el.sendBtn) el.sendBtn.onclick=sendMain;
  if(el.userInput){
    el.userInput.addEventListener("keydown",e=>{
      if(e.key==="Enter"&&!e.shiftKey){ e.preventDefault(); sendMain(); }
    });
    el.userInput.addEventListener("input",()=>{
      el.userInput.style.height="auto";
      el.userInput.style.height=Math.min(el.userInput.scrollHeight,140)+"px";
    });
  }

  /* Plus Menu */
  if(el.plusBtn) el.plusBtn.onclick=e=>{ e.stopPropagation(); if(el.plusMenu) el.plusMenu.classList.toggle("hidden"); };
  document.addEventListener("click",e=>{
    if(el.plusMenu && !el.plusMenu.contains(e.target) && e.target!==el.plusBtn) el.plusMenu.classList.add("hidden");
  });
  if(el.plusMenu){
    el.plusMenu.querySelectorAll("button").forEach(b=>{
      b.onclick=()=>{
        const t=b.getAttribute("data-type");
        el.plusMenu.classList.add("hidden");
        if(t==="photo"&&el.filePhoto) el.filePhoto.click();
        else if(t==="video"&&el.fileVideo) el.fileVideo.click();
        else if(el.fileAny) el.fileAny.click();
      };
    });
  }
  [ [el.filePhoto,"photo"], [el.fileAny,"file"], [el.fileVideo,"video"] ].forEach(([inp])=>{
    if(inp) inp.onchange=()=>handlePick("", inp.files);
  });

  /* Voice Assistant */
  if(el.assistantToggle) el.assistantToggle.onclick=assistantIntro;

  /* Tool Modal */
  if(el.toolBtn) el.toolBtn.onclick=()=>{ el.toolModal.classList.remove("hidden"); renderToolMessages(); };
  if(el.toolClose) el.toolClose.onclick=()=>el.toolModal.classList.add("hidden");
  if(el.toolSend) el.toolSend.onclick=sendTool;
  if(el.toolInput) el.toolInput.addEventListener("keydown",e=>{
    if(e.key==="Enter"&&!e.shiftKey){ e.preventDefault(); sendTool(); }
  });
  if(el.toolFile) el.toolFile.onchange=async ()=>{
    const f=el.toolFile.files && el.toolFile.files[0];
    if(!f) return;
    if(el.fileReport) el.fileReport.textContent="⏳ Analyzing "+f.name+" ...";
    try{
      const buf=await f.arrayBuffer();
      const zip=parseZipEntries(buf);
      if(zip.error){
        if(el.fileReport) el.fileReport.textContent="❌ "+zip.error;
        toolContext=`FILE: ${f.name} SIZE: ${f.size} bytes. Parse error: ${zip.error}`;
      }else{
        toolContext=buildApkReport(f.name,f.size,zip);
        if(el.fileReport) el.fileReport.textContent="✅ Analysis complete — ab poocho!";
      }
    }catch(err){
      if(el.fileReport) el.fileReport.textContent="❌ Read fail: "+(err&&err.message);
    }
  };

  /* Settings */
  if(el.saveKeyBtn) el.saveKeyBtn.onclick=()=>{
    const v=(el.apiKeyInput&&el.apiKeyInput.value||"").trim();
    if(!v){ alert("Key khali hai!"); return; }
    apiKey=v; safeSet(LS.key,v);
    if(el.settingsModal) el.settingsModal.classList.add("hidden");
    assistantIntro();
  };
}
