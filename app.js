const DB_NAME="offline-karaoke-db", DB_VERSION=1, STORE="songs";
let db, currentId=null, currentURL=null, currentFilter="all";
let currentSong=null, currentVersion="original";
const $=id=>document.getElementById(id);
const audio=$("audio"), video=$("video");
function toast(msg){const t=$("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2400)}
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:"id"})};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function tx(mode="readonly"){return db.transaction(STORE,mode).objectStore(STORE)}
function allSongs(){return new Promise((resolve,reject)=>{const r=tx().getAll();r.onsuccess=()=>resolve(r.result.sort((a,b)=>a.title.localeCompare(b.title)));r.onerror=()=>reject(r.error)})}
function saveSong(song){return new Promise((resolve,reject)=>{const r=tx("readwrite").put(song);r.onsuccess=resolve;r.onerror=()=>reject(r.error)})}
function deleteSong(id){return new Promise((resolve,reject)=>{const r=tx("readwrite").delete(id);r.onsuccess=resolve;r.onerror=()=>reject(r.error)})}
function safeTitle(name){return name.replace(/\.[^.]+$/,"").replace(/[_-]+/g," ").trim()}
async function importFiles(files){
  let count=0, lyricsCount=0, minusOneCount=0;

  for(const file of files){
    const name=file.name.toLowerCase();

    if(name.endsWith(".lrc")){
      const base=safeTitle(file.name).toLowerCase();
      const songs=await allSongs();
      const match=songs.find(s=>s.title.toLowerCase()===base);

      if(match){
        match.lyrics=await file.text();
        await saveSong(match);
        lyricsCount++;
      }else{
        toast("Import the matching song first: "+base);
      }
      continue;
    }

    const ext=name.split(".").pop();
    const audioExt=["mp3","m4a","aac","wav","ogg","flac","aiff","caf"];
    const videoExt=["mp4","mov","m4v","webm"];

    const isAudio=audioExt.includes(ext);
    const isVideo=videoExt.includes(ext);

    if(!isAudio&&!isVideo) continue;

    const stem=file.name.replace(/\.[^.]+$/,"").trim();
    const isMinusOne=isAudio && /\s*-1$/i.test(stem);
    const title=safeTitle(
      isMinusOne ? stem.replace(/\s*-1$/i,"") : file.name
    );

    if(isMinusOne){
      const songs=await allSongs();
      const match=songs.find(
        s=>s.title.toLowerCase()===title.toLowerCase()
      );

      if(match){
        match.minusOneBlob=file;
        await saveSong(match);
        minusOneCount++;
      }else{
        toast("Import original song first: "+title);
      }
      continue;
    }

    const song={
      id:crypto.randomUUID(),
      title:safeTitle(file.name),
      artist:"Imported from Files",
      type:isVideo?"video":"audio",
      blob:file,
      minusOneBlob:null,
      lyrics:"",
      favorite:false,
      added:Date.now()
    };

    await saveSong(song);
    count++;
  }

  await render();
  toast(`${count} song(s) added · ${minusOneCount} Minus One added · ${lyricsCount} lyrics added`);
}
function togglePlay(){const media=currentId?((video.src&& !video.hidden)?video:audio):null;if(!media){toast("Choose a song from your library first");return}if(media.paused){media.play();$("playBtn").textContent="Ⅱ";$("playerStatus").textContent="Playing"}else{media.pause();$("playBtn").textContent="▶";$("playerStatus").textContent="Paused"}}
$("importBtn").onclick=$("emptyImport").onclick=()=>$("fileInput").click();
$("fileInput").onchange=async e=>{await importFiles([...e.target.files]);e.target.value=""};
$("search").oninput=render;
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
document.querySelectorAll(".filter").forEach(b=>b.onclick=()=>{currentFilter=b.dataset.filter;document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));render()});
$("playBtn").onclick=togglePlay;$("stopBtn").onclick=stopPlayback;$("backBtn").onclick=()=>setTab("library");
audio.onended=video.onended=()=>{$("playBtn").textContent="▶";$("playerStatus").textContent="Finished"};
(async()=>{try{db=await openDB();await render()}catch(e){toast("Local storage unavailable in this browser")};if("serviceWorker"in navigator){try{await navigator.serviceWorker.register("./sw.js")}catch(e){console.warn("Service worker registration failed",e)}}})();
