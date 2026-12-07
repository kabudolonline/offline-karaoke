
const DB_NAME="offline-karaoke-db", DB_VERSION=1, STORE="songs";

let db, currentId=null, currentURL=null, currentFilter="all";
let currentSong=null, currentVersion="original";
let currentLyricsUpdate=()=>{};

const $=id=>document.getElementById(id);
const audio=$("audio"), video=$("video");

function toast(msg){
  const t=$("toast");
  t.textContent=msg;
  t.classList.add("show");
  setTimeout(()=>t.classList.remove("show"),2400);
}

function openDB(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=()=>{
      const d=req.result;
      if(!d.objectStoreNames.contains(STORE)){
        d.createObjectStore(STORE,{keyPath:"id"});
      }
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}

function tx(mode="readonly"){
  return db.transaction(STORE,mode).objectStore(STORE);
}

function allSongs(){
  return new Promise((resolve,reject)=>{
    const r=tx().getAll();
    r.onsuccess=()=>resolve(
      r.result.sort((a,b)=>a.title.localeCompare(b.title))
    );
    r.onerror=()=>reject(r.error);
  });
}

function saveSong(song){
  return new Promise((resolve,reject)=>{
    const r=tx("readwrite").put(song);
    r.onsuccess=resolve;
    r.onerror=()=>reject(r.error);
  });
}

function deleteSong(id){
  return new Promise((resolve,reject)=>{
    const r=tx("readwrite").delete(id);
    r.onsuccess=resolve;
    r.onerror=()=>reject(r.error);
  });
}

function safeTitle(name){
  return name.replace(/\.[^.]+$/,"").replace(/[_-]+/g," ").trim();
}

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

  toast(
    `${count} song(s) added · ${minusOneCount} Minus One added · ${lyricsCount} lyrics added`
  );
}

async function render(){
  const songs=await allSongs();
  const q=$("search").value.toLowerCase();

  let list=songs.filter(s=>
    (s.title+" "+s.artist).toLowerCase().includes(q)
  );

  if(currentFilter!=="all"){
    list=list.filter(s=>s.type===currentFilter);
  }

  drawList($("songList"),list);

  const fav=songs.filter(s=>s.favorite);
  drawList($("favoriteList"),fav);

  $("emptyState").hidden=songs.length>0;
  $("favoriteEmpty").hidden=fav.length>0;
}

function drawList(host,songs){
  host.innerHTML="";

  for(const s of songs){
    const row=document.createElement("div");
    row.className="song-row";

    const cover=document.createElement("div");
    cover.className="cover";
    cover.textContent=s.type==="video"?"▣":"♫";

    const meta=document.createElement("div");
    meta.className="song-meta";

    const title=document.createElement("strong");
    title.textContent=s.title;

    const artist=document.createElement("small");
    artist.textContent=
      (s.type==="video"?"VIDEO · ":"AUDIO · ")+s.artist;

    meta.append(title,artist);

    const actions=document.createElement("div");
    actions.className="row-actions";

    const fav=document.createElement("button");
    fav.className="icon-btn";
    fav.textContent=s.favorite?"♥":"♡";
    fav.setAttribute("aria-label","Toggle favorite");

    fav.onclick=async()=>{
      s.favorite=!s.favorite;
      await saveSong(s);
      render();
    };

    const play=document.createElement("button");
    play.className="play-mini";
    play.textContent="▶";
    play.onclick=()=>playSong(s);

    const del=document.createElement("button");
    del.className="icon-btn";
    del.textContent="⋯";
    del.title="Remove song";

    del.onclick=async()=>{
      if(confirm(`Remove ${s.title} from this device?`)){
        if(currentId===s.id)stopPlayback();
        await deleteSong(s.id);
        render();
      }
    };

    actions.append(fav,play,del);
    row.append(cover,meta,actions);
    host.append(row);
  }
}

function setTab(name){
  document.querySelectorAll(".tab").forEach(b=>
    b.classList.toggle("active",b.dataset.tab===name)
  );

  document.querySelectorAll(".screen").forEach(s=>
    s.classList.toggle("active",s.id===name)
  );
}

function stopPlayback(){
  audio.pause();
  video.pause();

  audio.ontimeupdate=null;
  video.ontimeupdate=null;
  audio.onloadedmetadata=null;

  audio.removeAttribute("src");
  video.removeAttribute("src");

  audio.load();
  video.load();

  if(currentURL){
    URL.revokeObjectURL(currentURL);
  }

  currentURL=null;
  currentId=null;
  currentSong=null;
  currentVersion="original";
  currentLyricsUpdate=()=>{};

  $("versionSwitch").hidden=true;
  $("originalBtn").classList.add("active");
  $("minusOneBtn").classList.remove("active");

  $("mediaHost").innerHTML=
    '<div class="music-symbol">♫</div>';

  $("nowTitle").textContent="Choose a song";
  $("nowArtist").textContent="Select a track from your library";
  $("lyricsText").textContent="Lyrics file not added yet.";

  $("playBtn").textContent="▶";
  $("playerStatus").textContent="Ready to sing";
}

function playVersion(version,autoplay=false){
  if(!currentSong || currentSong.type!=="audio")return;

  const blob=version==="minusOne"
    ?currentSong.minusOneBlob
    :currentSong.blob;

  if(!blob){
    toast("Minus One file not available");
    return;
  }

  const previousTime=audio.currentTime||0;
  const wasPlaying=autoplay||!audio.paused;

  audio.pause();

  if(currentURL){
    URL.revokeObjectURL(currentURL);
  }

  currentVersion=version;
  currentURL=URL.createObjectURL(blob);

  $("originalBtn").classList.toggle(
    "active",version==="original"
  );

  $("minusOneBtn").classList.toggle(
    "active",version==="minusOne"
  );

  audio.onloadedmetadata=()=>{
    if(Number.isFinite(audio.duration) && audio.duration>0){
      audio.currentTime=Math.min(
        previousTime,
        Math.max(0,audio.duration-0.1)
      );
    }else{
      audio.currentTime=previousTime;
    }

    audio.onloadedmetadata=null;
    currentLyricsUpdate();

    if(wasPlaying){
      audio.play().then(()=>{
        $("playBtn").textContent="Ⅱ";
        $("playerStatus").textContent=
          version==="minusOne"?"Playing Minus One":"Playing Original";
      }).catch(()=>{
        toast("Tap play to start audio");
      });
    }else{
      $("playBtn").textContent="▶";
      $("playerStatus").textContent="Paused";
    }
  };

  audio.src=currentURL;
  audio.ontimeupdate=currentLyricsUpdate;
  audio.load();
}

function playSong(song){
  stopPlayback();

  currentId=song.id;
  currentSong=song;
  currentVersion="original";

  $("nowTitle").textContent=song.title;
  $("nowArtist").textContent=song.artist;

  $("versionSwitch").hidden=!(
    song.type==="audio" && !!song.minusOneBlob
  );

  const lyricsBox=$("lyricsText");

  const lines=(song.lyrics||"").split(/\r?\n/).map(line=>{
    const match=line.match(
      /\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\](.*)/
    );

    if(!match)return null;

    return {
      time:parseInt(match[1])*60+parseFloat(match[2]),
      text:match[3].trim()
    };
  }).filter(Boolean).sort((a,b)=>a.time-b.time);

  let active=-1;
  const lineElements=[];

  lyricsBox.replaceChildren();

  if(lines.length){
    lines.forEach(line=>{
      const row=document.createElement("div");
      row.className="lyrics-line";
      row.textContent=line.text;

      lyricsBox.appendChild(row);
      lineElements.push(row);
    });
  }else{
    lyricsBox.textContent="Lyrics file not added yet.";
  }

  function updateLyrics(){
    const media=song.type==="video"?video:audio;
    const time=media.currentTime;
    let newActive=-1;

    lines.forEach((line,i)=>{
      if(time>=line.time)newActive=i;
    });

    if(newActive===active)return;

    active=newActive;

    lineElements.forEach((row,i)=>{
      row.classList.toggle("active-lyric",i===active);
      row.replaceChildren();

      if(i===active){
        const mic=document.createElement("span");
        mic.className="lyric-icon";
        mic.textContent="🎤";

        const text=document.createElement("span");
        text.textContent=lines[i].text;

        const notes=document.createElement("span");
        notes.className="lyric-icon";
        notes.textContent="🎵";

        row.append(mic,text,notes);
      }else{
        row.textContent=lines[i].text;
      }
    });

    if(active>=0){
      lineElements[active].scrollIntoView({
        behavior:"smooth",
        block:"center"
      });
    }
  }

  currentLyricsUpdate=updateLyrics;

  if(song.type==="video"){
    video.hidden=false;
    audio.hidden=true;

    currentURL=URL.createObjectURL(song.blob);
    video.src=currentURL;

    $("mediaHost").innerHTML="";
    $("mediaHost").append(video);

    video.ontimeupdate=updateLyrics;

    video.play().catch(()=>{
      toast("Tap play to start video");
    });

  }else{
    video.hidden=true;
    audio.hidden=false;

    $("mediaHost").innerHTML=
      '<div class="music-symbol">♫</div>';

    playVersion("original",true);
  }

  updateLyrics();

  $("playBtn").textContent="Ⅱ";
  $("playerStatus").textContent="Playing from this device";

  setTab("player");
}

function togglePlay(){
  const media=currentId
    ?((video.src&&!video.hidden)?video:audio)
    :null;

  if(!media){
    toast("Choose a song from your library first");
    return;
  }

  if(media.paused){
    media.play();
    $("playBtn").textContent="Ⅱ";
    $("playerStatus").textContent="Playing";
  }else{
    media.pause();
    $("playBtn").textContent="▶";
    $("playerStatus").textContent="Paused";
  }
}

$("importBtn").onclick=$("emptyImport").onclick=()=>{
  $("fileInput").click();
};

$("fileInput").onchange=async e=>{
  await importFiles([...e.target.files]);
  e.target.value="";
};

$("search").oninput=render;

document.querySelectorAll(".tab").forEach(b=>
  b.onclick=()=>setTab(b.dataset.tab)
);

document.querySelectorAll(".filter").forEach(b=>
  b.onclick=()=>{
    currentFilter=b.dataset.filter;

    document.querySelectorAll(".filter").forEach(x=>
      x.classList.toggle("active",x===b)
    );

    render();
  }
);

$("originalBtn").onclick=()=>{
  playVersion("original");
};

$("minusOneBtn").onclick=()=>{
  playVersion("minusOne");
};

$("playBtn").onclick=togglePlay;
$("stopBtn").onclick=stopPlayback;
$("backBtn").onclick=()=>setTab("library");

audio.onended=video.onended=()=>{
  $("playBtn").textContent="▶";
  $("playerStatus").textContent="Finished";
};

(async()=>{
  try{
    db=await openDB();
    await render();
  }catch(e){
    toast("Local storage unavailable in this browser");
  }

  if("serviceWorker"in navigator){
    try{
      await navigator.serviceWorker.register("./sw.js");
    }catch(e){
      console.warn("Service worker registration failed",e);
    }
  }
})();
