import { auth, watchAuth, loadUserProfile, saveUserProfile } from "./firebase-core.js";

(() => {
  const $ = id => document.getElementById(id);
  const readUser = () => { try { return JSON.parse(localStorage.getItem("me_user") || "null"); } catch { return null; } };
  const readMeta = () => { try { return JSON.parse(localStorage.getItem("me_profile") || "{}"); } catch { return {}; } };
  const safe = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const initials = s => (String(s || "ME").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("") || "ME").toUpperCase();
  const projects = () => { try { return JSON.parse(localStorage.getItem("me_projects") || "[]"); } catch { return []; } };
  const mediaCount = () => Number(localStorage.getItem("me_media_count") || 0);
  const nameOf = (u,m) => m.name || u?.displayName || (u?.email ? u.email.split("@")[0] : "Creator");
  const avatarOf = (u,m) => m.avatar || u?.photoURL || "";
  const notify = msg => typeof window.notify === "function" ? window.notify(msg) : alert(msg);
  let pendingAvatar = null, pendingBanner = null;

  function injectStyles(){
    if($("meProfileStyles"))return;
    const s=document.createElement("style");s.id="meProfileStyles";s.textContent=`
      #profileCard{overflow:hidden;padding:0!important}
      .me-profile-banner{height:154px;position:relative;background:linear-gradient(120deg,#4d36a0,#172b52 58%,#12606a);background-size:cover;background-position:center}
      .me-profile-banner:after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,#100e1dcc,transparent 75%)}
      .me-profile-body{padding:0 18px 20px;position:relative}
      .me-profile-head{display:flex;align-items:flex-end;gap:14px;margin-top:-43px;position:relative;z-index:1}
      .me-profile-avatar{width:92px;height:92px;border-radius:28px;border:4px solid var(--surface,#17142a);background:#292342;display:grid;place-items:center;overflow:hidden;font-size:25px;font-weight:800;flex:none}
      .me-profile-avatar img{width:100%;height:100%;object-fit:cover}
      .me-profile-name{min-width:0;padding-bottom:8px}.me-profile-name h2{font-size:21px;overflow-wrap:anywhere}.me-profile-name p{font-size:12px;color:var(--muted)}
      .me-profile-bio{color:var(--muted);font-size:13px;margin:12px 0 16px;white-space:pre-wrap}
      .me-profile-actions{display:flex;gap:8px;flex-wrap:wrap}
      .me-profile-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0}
      .me-profile-stat{padding:12px 8px;text-align:center;border:1px solid var(--line);border-radius:15px;background:#ffffff06}
      .me-profile-stat b{display:block;font-size:19px}.me-profile-stat span{font-size:10px;color:var(--muted);letter-spacing:1px}
      .me-profile-title{font-size:11px;letter-spacing:1.3px;color:var(--muted);margin:20px 2px 8px}
      .me-profile-menu{display:grid;gap:8px}
      .me-profile-row{width:100%;display:flex;align-items:center;gap:12px;text-align:left;padding:13px;border:1px solid var(--line);border-radius:15px;background:#ffffff05;color:inherit}
      .me-profile-row b{display:block;font-size:13px}.me-profile-row small{display:block;color:var(--muted);font-size:11px}.me-profile-row .arrow{margin-left:auto;color:var(--muted);font-size:22px}
      .me-modal{position:fixed;inset:0;z-index:9999;background:#05040bd9;display:none;align-items:flex-end;justify-content:center;padding:12px}
      .me-modal.open{display:flex}
      .me-dialog{width:min(100%,520px);max-height:88vh;overflow:auto;background:var(--surface,#17142a);color:var(--text,#fff);border:1px solid var(--line);border-radius:25px;padding:20px;box-shadow:0 20px 80px #0008}
      .me-dialog h2{font-size:20px}.me-dialog>p{font-size:12px;color:var(--muted);margin:4px 0 16px}
      .me-field{margin:12px 0}.me-field label{display:block;font-size:12px;color:var(--muted);margin-bottom:6px}
      .me-field input,.me-field textarea{width:100%;padding:12px;border-radius:12px;border:1px solid var(--line);background:var(--bg,#0d0b18);color:inherit;font:inherit;outline:none}
      .me-field textarea{min-height:82px;resize:vertical}
      .me-image-picks{display:grid;grid-template-columns:1fr 1fr;gap:9px}
      .me-image-pick{padding:12px;border:1px dashed var(--line);border-radius:14px;text-align:center;font-size:12px;color:var(--accent,#b49cff);cursor:pointer}
      .me-image-pick input{display:none}
      .me-preview{width:100%;height:76px;object-fit:cover;border-radius:10px;margin-bottom:7px;background:#292342}
      .me-dialog-actions{display:flex;gap:8px;margin-top:18px}.me-dialog-actions button{flex:1}
      .me-setting-line{display:flex;align-items:center;justify-content:space-between;padding:13px 0;border-bottom:1px solid var(--line);font-size:13px}
      .me-setting-group h3{font-size:10px;letter-spacing:1px;color:var(--muted);margin-top:15px}
      .me-switch{accent-color:#8b6cff;width:20px;height:20px}
      .me-note{font-size:11px;color:var(--muted);margin-top:12px}
      @media(min-width:600px){.me-modal{align-items:center}.me-profile-banner{height:190px}}
    `;document.head.append(s);
  }
  function modal(html){
    let node=$("meProfileModal");
    if(!node){node=document.createElement("div");node.id="meProfileModal";node.className="me-modal";node.innerHTML='<div class="me-dialog" role="dialog" aria-modal="true"></div>';document.body.append(node);node.addEventListener("click",e=>{if(e.target===node)close();});}
    node.querySelector(".me-dialog").innerHTML=html;node.classList.add("open");
  }
  function close(){$("meProfileModal")?.classList.remove("open");}
  function render(){
    const card=$("profileCard");if(!card)return;
    const u=readUser(),m=readMeta(),name=nameOf(u,m),avatar=avatarOf(u,m),banner=m.banner||"",signed=!!u;
    const pCount=projects().length;
    card.innerHTML=`
      <div class="me-profile-banner" style="${banner?'background-image:url('+safe(banner)+')':''}"></div>
      <div class="me-profile-body">
        <div class="me-profile-head"><div class="me-profile-avatar">${avatar?'<img src="'+safe(avatar)+'" alt="Foto profil">':safe(initials(name))}</div>
          <div class="me-profile-name"><h2>${safe(name)}</h2><p>${m.showUsername!==false&&m.username?'@'+safe(m.username):(u?.email||'Creator')}</p></div>
        </div>
        <p class="me-profile-bio">${safe(m.bio||"Belum ada bio. Tambahkan sedikit cerita tentang dirimu.")}</p>
        <div class="me-profile-actions"><button class="btn primary" onclick="MEProfile.edit()">✎ Edit profil</button><button class="btn" onclick="MEProfile.settings()">⚙ Pengaturan</button></div>
        <div class="me-profile-stats" ${m.showStats===false?'hidden':''}>
          <div class="me-profile-stat"><b>${pCount}</b><span>PROJECT</span></div><div class="me-profile-stat"><b>${mediaCount()}</b><span>ASSET</span></div><div class="me-profile-stat"><b>${signed?'MEMBER':'GUEST'}</b><span>ACCOUNT</span></div>
        </div>
        <div class="me-profile-title">AKUN & PERSONALISASI</div>
        <div class="me-profile-menu">
          <button class="me-profile-row" onclick="MEProfile.edit()"><span>♙</span><span><b>Informasi pribadi</b><small>Nama, username, bio, foto, dan banner</small></span><span class="arrow">›</span></button>
          <button class="me-profile-row" onclick="MEProfile.settings()"><span>⚙</span><span><b>Preferensi profil</b><small>Privasi, notifikasi, dan pengalaman</small></span><span class="arrow">›</span></button>
          <button class="me-profile-row" onclick="navigate('settings')"><span>◈</span><span><b>Pengaturan aplikasi</b><small>Tampilan, bahasa, dan animasi</small></span><span class="arrow">›</span></button>
          <button class="me-profile-row" onclick="location.href='akun.html'"><span>⇄</span><span><b>${signed?'Kelola login & keamanan':'Masuk atau buat akun'}</b><small>${safe(u?.email||'Sinkronkan akun dan proyek')}</small></span><span class="arrow">›</span></button>
        </div><p class="me-note">MOTION EFFECT · YOUR CREATIVE SPACE · ${signed?'CLOUD PROFILE':'LOCAL PROFILE'}</p>
      </div>`;
    if(typeof window.renderSidebarProfile==="function")window.renderSidebarProfile();
  }
  function edit(){
    const u=readUser(),m=readMeta(),name=nameOf(u,m),avatar=avatarOf(u,m),banner=m.banner||"";
    pendingAvatar=null;pendingBanner=null;
    modal(`<h2>Edit profil</h2><p>Personalisasi identitas kreatif Motion Effect kamu.</p>
      <div class="me-image-picks">
        <label class="me-image-pick"><img id="meAvatarPreview" class="me-preview" src="${avatar||''}" ${avatar?'':'hidden'}><span id="meAvatarLabel">＋ Pilih foto profil</span><input id="meAvatarFile" type="file" accept="image/*"></label>
        <label class="me-image-pick"><img id="meBannerPreview" class="me-preview" src="${banner||''}" ${banner?'':'hidden'}><span id="meBannerLabel">＋ Pilih banner</span><input id="meBannerFile" type="file" accept="image/*"></label>
      </div>
      <div class="me-field"><label>Nama tampilan</label><input id="meName" maxlength="40" value="${safe(name)}"></div>
      <div class="me-field"><label>Username</label><input id="meUsername" maxlength="24" value="${safe(m.username||'')}" placeholder="username_kamu"></div>
      <div class="me-field"><label>Bio</label><textarea id="meBio" maxlength="160" placeholder="Ceritakan sedikit tentang dirimu...">${safe(m.bio||'')}</textarea></div>
      <p class="me-note">Gambar akan dikompres sebelum disimpan. Profil Cloud tersedia saat kamu login. Batas ukuran gambar setelah kompresi dijaga agar aman untuk Firestore.</p>
      <div class="me-dialog-actions"><button class="btn" onclick="MEProfile.close()">Batal</button><button class="btn primary" id="meSaveProfile" onclick="MEProfile.save()">Simpan perubahan</button></div>`);
    $("meAvatarFile").onchange=e=>previewImage(e.target.files[0],"avatar");
    $("meBannerFile").onchange=e=>previewImage(e.target.files[0],"banner");
  }
  function compress(file,kind){
    return new Promise((resolve,reject)=>{
      if(!file)return resolve(null);
      if(!file.type.startsWith("image/"))return reject(new Error("File harus berupa gambar."));
      const url=URL.createObjectURL(file),img=new Image();
      img.onload=()=>{
        const max=kind==="avatar"?480:1440,scale=Math.min(1,max/Math.max(img.width,img.height));
        const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
        const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);
        let quality=.78,data=canvas.toDataURL("image/jpeg",quality);
        while(data.length>(kind==="avatar"?230000:470000)&&quality>.42){quality-=.08;data=canvas.toDataURL("image/jpeg",quality);}
        if(data.length>(kind==="avatar"?230000:470000))return reject(new Error("Gambar terlalu besar. Pilih gambar lain dengan ukuran lebih kecil."));
        resolve(data);
      };
      img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Gambar tidak dapat dibaca."));};img.src=url;
    });
  }
  function previewImage(file,kind){
    if(!file)return;const url=URL.createObjectURL(file),img=$(kind==="avatar"?"meAvatarPreview":"meBannerPreview"),label=$(kind==="avatar"?"meAvatarLabel":"meBannerLabel");
    img.src=url;img.hidden=false;label.textContent=file.name;
    if(kind==="avatar")pendingAvatar=file;else pendingBanner=file;
  }
  async function save(){
    const u=auth.currentUser||null,m=readMeta(),name=$("meName").value.trim(),username=$("meUsername").value.trim().replace(/^@/,"").replace(/[^a-zA-Z0-9_.]/g,"").toLowerCase(),bio=$("meBio").value.trim();
    if(!name)return notify("Nama tampilan tidak boleh kosong.");
    if(username.length<3)return notify("Username minimal 3 karakter.");
    const button=$("meSaveProfile");if(button){button.disabled=true;button.textContent="Menyimpan…";}
    try{
      const avatar=pendingAvatar?await compress(pendingAvatar,"avatar"):(m.avatar||"");
      const banner=pendingBanner?await compress(pendingBanner,"banner"):(m.banner||"");
      const next={...m,name,username,bio,avatar,banner};
      localStorage.setItem("me_profile",JSON.stringify(next));
      const cached=readUser();if(cached){cached.displayName=name;cached.photoURL=avatar;localStorage.setItem("me_user",JSON.stringify(cached));}
      if(u)await saveUserProfile(u,{name,username,bio,avatar,banner,profileVersion:2});
      close();render();notify(u?"Profil berhasil disimpan ke Cloud.":"Profil tersimpan di perangkat. Login untuk sinkronisasi Cloud.");
    }catch(error){notify("Gagal menyimpan profil: "+(error.message||error));if(button){button.disabled=false;button.textContent="Simpan perubahan";}}
  }
  function settings(){
    const m=readMeta();
    modal(`<h2>Pengaturan profil</h2><p>Atur privasi dan pengalaman profil kamu.</p>
      <div class="me-setting-group"><h3>PRIVASI</h3>
        <label class="me-setting-line"><span>Tampilkan username</span><input class="me-switch" type="checkbox" id="mePublic" ${m.showUsername!==false?'checked':''}></label>
        <label class="me-setting-line"><span>Tampilkan statistik project</span><input class="me-switch" type="checkbox" id="meStats" ${m.showStats!==false?'checked':''}></label>
      </div><div class="me-setting-group"><h3>PENGALAMAN</h3>
        <label class="me-setting-line"><span>Notifikasi aktivitas</span><input class="me-switch" type="checkbox" id="meNotif" ${m.notifications!==false?'checked':''}></label>
        <label class="me-setting-line"><span>Efek transisi profil</span><input class="me-switch" type="checkbox" id="meMotion" ${m.profileMotion!==false?'checked':''}></label>
      </div><div class="me-dialog-actions"><button class="btn" onclick="MEProfile.close()">Batal</button><button class="btn primary" onclick="MEProfile.saveSettings()">Simpan</button></div>`);
  }
  async function saveSettings(){
    const m=readMeta();Object.assign(m,{showUsername:$("mePublic").checked,showStats:$("meStats").checked,notifications:$("meNotif").checked,profileMotion:$("meMotion").checked});
    localStorage.setItem("me_profile",JSON.stringify(m));
    try{if(auth.currentUser)await saveUserProfile(auth.currentUser,{showUsername:m.showUsername,showStats:m.showStats,notifications:m.notifications,profileMotion:m.profileMotion});close();render();notify("Preferensi profil disimpan.");}
    catch(e){notify("Preferensi tersimpan lokal, Cloud gagal: "+(e.message||e));}
  }
  async function syncProfile(user){
    if(!user)return;
    try{
      const remote=await loadUserProfile(user);
      if(remote&&remote.profileVersion>=2){
        const local=readMeta(),merged={...local,...remote};
        localStorage.setItem("me_profile",JSON.stringify(merged));
      }else if(!remote){
        const m=readMeta();await saveUserProfile(user,{name:m.name||user.displayName||"",username:m.username||"",bio:m.bio||"",avatar:m.avatar||"",banner:m.banner||"",profileVersion:2});
      }
      render();
    }catch(e){console.warn("Motion Effect profile sync:",e);}
  }
  function installAppSettings(){
    const rows=[...document.querySelectorAll("#settings .item")],appearance=rows.find(x=>x.textContent.includes("Appearance"));
    if(appearance&&!$("meThemeSelect")){
      const select=document.createElement("select");select.id="meThemeSelect";select.className="input";select.style.cssText="width:auto;max-width:145px;margin:0;padding:8px 10px;font-size:12px";
      select.innerHTML='<option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option>';select.value=localStorage.getItem("me_theme")||"dark";appearance.querySelector(".theme-value")?.replaceWith(select);
      select.addEventListener("change",()=>{localStorage.setItem("me_theme",select.value);applyTheme();});
    }
    const settings=$("settings");if(settings&&!$("meAccentRow")){
      const row=document.createElement("div");row.className="item";row.id="meAccentRow";row.innerHTML='<div>Accent color<small>Warna utama antarmuka</small></div><select id="meAccentSelect" class="input" style="width:auto;margin:0;padding:8px"><option value="#b49cff">Violet</option><option value="#54d6ff">Cyan</option><option value="#ff83c5">Pink</option><option value="#79dda9">Mint</option></select>';
      settings.querySelector(".list")?.insertBefore(row,rows[1]||null);const a=$("meAccentSelect");a.value=localStorage.getItem("me_accent")||"#b49cff";a.addEventListener("change",()=>{localStorage.setItem("me_accent",a.value);document.documentElement.style.setProperty("--accent",a.value);});
    }applyTheme();
  }
  function applyTheme(){
    const choice=localStorage.getItem("me_theme")||"dark",light=choice==="light"||(choice==="system"&&matchMedia("(prefers-color-scheme: light)").matches);
    document.documentElement.dataset.meTheme=light?"light":"dark";document.documentElement.style.colorScheme=light?"light":"dark";
    const values=light?{"--bg":"#f4f2fa","--surface":"#ffffff","--line":"#e5e0f0","--text":"#211d30","--muted":"#777188"}:{"--bg":"#0d0b18","--surface":"#17142a","--line":"#2c2749","--text":"#f6f5fa","--muted":"#a19dbb"};
    for(const [k,v] of Object.entries(values))document.documentElement.style.setProperty(k,v);
    document.documentElement.style.setProperty("--accent",localStorage.getItem("me_accent")||"#b49cff");
  }
  window.MEProfile={render,edit,settings,save,saveSettings,close};
  window.renderProfile=render;
  injectStyles();
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{render();installAppSettings();});else{render();installAppSettings();}
  watchAuth(user=>{
    if(user){
      const cached={uid:user.uid,displayName:user.displayName||"",email:user.email||"",photoURL:user.photoURL||""};
      localStorage.setItem("me_user",JSON.stringify(cached));
      if(typeof window.renderSidebarProfile==="function")window.renderSidebarProfile();
      render();syncProfile(user);
    }else{localStorage.removeItem("me_user");if(typeof window.renderSidebarProfile==="function")window.renderSidebarProfile();render();}
  });
  window.addEventListener("storage",e=>{if(["me_user","me_profile","me_projects"].includes(e.key))render();});
})();
