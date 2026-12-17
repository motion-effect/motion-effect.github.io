(() => {
  const $ = id => document.getElementById(id);
  const readUser = () => { try { return JSON.parse(localStorage.getItem('me_user') || 'null'); } catch { return null; } };
  const readMeta = () => { try { return JSON.parse(localStorage.getItem('me_profile') || '{}'); } catch { return {}; } };
  const safe = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const initials = s => (String(s || 'ME').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('') || 'ME').toUpperCase();
  const projects = () => { try { return JSON.parse(localStorage.getItem('me_projects') || '[]'); } catch { return []; } };
  const mediaCount = () => Number(localStorage.getItem('me_media_count') || 0);
  const avatar = (u,m) => m.avatar || u?.photoURL || '';
  const userName = (u,m) => m.name || u?.displayName || (u?.email ? u.email.split('@')[0] : 'Creator');
  const notify = msg => typeof window.notify === 'function' ? window.notify(msg) : alert(msg);

  function render() {
    const card = $('profileCard'); if (!card) return;
    const u = readUser(), m = readMeta(), name = userName(u,m), img = avatar(u,m), signed = !!u;
    const avatarHTML = img ? `<img src="${safe(img)}" alt="Foto profil">` : safe(initials(name));
    const pCount = projects().length;
    card.innerHTML = `
      <div class="profile-hero">
        <div class="profile-top">
          <div class="profile-avatar">${avatarHTML}</div>
          <div class="profile-identity"><h2>${safe(name)}</h2><p>${safe(m.username ? '@'+m.username : (u?.email || 'Belum ada email'))}</p><span class="profile-tag">${signed ? '✦ MEMBER MOTION EFFECT' : '✦ GUEST CREATOR'}</span></div>
        </div>
        <div class="profile-actions">
          <button class="btn" onclick="MEProfile.edit()">Edit profil</button>
          <button class="btn" onclick="MEProfile.settings()">Pengaturan profil</button>
        </div>
      </div>
      <div class="profile-stats">
        <div class="profile-stat"><b>${pCount}</b><span>PROJECT</span></div>
        <div class="profile-stat"><b>${mediaCount()}</b><span>ASSET</span></div>
        <div class="profile-stat"><b>${signed ? 'PRO' : 'FREE'}</b><span>ACCOUNT</span></div>
      </div>
      <div class="profile-section-title">AKUN & PERSONALISASI</div>
      <div class="profile-menu">
        <button class="profile-row" onclick="MEProfile.edit()"><span class="pr-icon">♙</span><span class="pr-copy"><b>Informasi pribadi</b><small>Nama, username, bio, dan foto profil</small></span><span class="pr-arrow">›</span></button>
        <button class="profile-row" onclick="MEProfile.settings()"><span class="pr-icon">⚙</span><span class="pr-copy"><b>Preferensi profil</b><small>Privasi, notifikasi, dan pengalaman aplikasi</small></span><span class="pr-arrow">›</span></button>
        <button class="profile-row" onclick="navigate('settings')"><span class="pr-icon">◈</span><span class="pr-copy"><b>Pengaturan aplikasi</b><small>Tampilan, bahasa, dan animasi</small></span><span class="pr-arrow">›</span></button>
        <button class="profile-row" onclick="location.href='akun.html'"><span class="pr-icon">⇄</span><span class="pr-copy"><b>${signed ? 'Kelola login & keamanan' : 'Masuk atau buat akun'}</b><small>${signed ? safe(u.email || 'Atur akun kamu') : 'Sinkronkan akun dan data kreatif'}</small></span><span class="pr-arrow">›</span></button>
      </div>
      <p class="profile-note">MOTION EFFECT · YOUR CREATIVE SPACE</p>`;
  }

  function modal(content) {
    let node = $('meProfileModal');
    if (!node) { node = document.createElement('div'); node.id='meProfileModal'; node.className='me-modal'; node.innerHTML='<div class="me-dialog" role="dialog" aria-modal="true"></div>'; document.body.append(node); node.addEventListener('click',e=>{if(e.target===node)close();}); }
    node.querySelector('.me-dialog').innerHTML = content;
    node.classList.add('open');
  }
  function close(){ $('meProfileModal')?.classList.remove('open'); }
  function edit() {
    const u=readUser(),m=readMeta(),name=userName(u,m);
    modal(`<h2>Edit profil</h2><p>Atur identitas kreatif yang tampil di Motion Effect.</p>
      <div class="me-field"><label>Nama tampilan</label><input id="meName" maxlength="40" value="${safe(name)}"></div>
      <div class="me-field"><label>Username</label><input id="meUsername" maxlength="24" value="${safe(m.username||'')}" placeholder="username_kamu"></div>
      <div class="me-field"><label>Bio</label><textarea id="meBio" maxlength="120" placeholder="Ceritakan sedikit tentang dirimu...">${safe(m.bio||'')}</textarea></div>
      <div class="me-field"><label>URL foto profil</label><input id="meAvatar" type="url" value="${safe(m.avatar||u?.photoURL||'')}" placeholder="https://..."></div>
      <div class="me-dialog-actions"><button class="btn" onclick="MEProfile.close()">Batal</button><button class="btn primary" onclick="MEProfile.save()">Simpan perubahan</button></div>`);
  }
  function save() {
    const u=readUser(),m=readMeta();
    const name=$('meName').value.trim(), username=$('meUsername').value.trim().replace(/^@/,'').replace(/[^a-zA-Z0-9_.]/g,'').toLowerCase(), bio=$('meBio').value.trim(), avatarURL=$('meAvatar').value.trim();
    if(!name) return notify('Nama tampilan tidak boleh kosong.');
    if(avatarURL && !/^https:\/\/|^data:image\//i.test(avatarURL)) return notify('Gunakan URL HTTPS untuk foto profil.');
    const next={...m,name,username,bio,avatar:avatarURL};
    localStorage.setItem('me_profile',JSON.stringify(next));
    if(u){u.displayName=name;if(avatarURL)u.photoURL=avatarURL;localStorage.setItem('me_user',JSON.stringify(u));}
    close();render();notify('Profil berhasil diperbarui.');
  }
  function settings() {
    const m=readMeta();
    modal(`<h2>Preferensi profil</h2><p>Pengaturan ini disimpan di perangkat ini.</p>
      <div class="me-setting-group"><h3>PRIVASI</h3>
        <label class="me-setting-line"><span>Tampilkan username di profil</span><input class="me-switch" type="checkbox" id="mePublic" ${m.showUsername!==false?'checked':''}></label>
        <label class="me-setting-line"><span>Tampilkan statistik project</span><input class="me-switch" type="checkbox" id="meStats" ${m.showStats!==false?'checked':''}></label>
      </div>
      <div class="me-setting-group"><h3>PENGALAMAN</h3>
        <label class="me-setting-line"><span>Notifikasi aktivitas</span><input class="me-switch" type="checkbox" id="meNotif" ${m.notifications!==false?'checked':''}></label>
        <label class="me-setting-line"><span>Efek transisi profil</span><input class="me-switch" type="checkbox" id="meMotion" ${m.profileMotion!==false?'checked':''}></label>
      </div>
      <div class="me-dialog-actions"><button class="btn" onclick="MEProfile.close()">Tutup</button><button class="btn primary" onclick="MEProfile.saveSettings()">Simpan</button></div>`);
  }
  function saveSettings() {
    const m=readMeta();m.showUsername=$('mePublic').checked;m.showStats=$('meStats').checked;m.notifications=$('meNotif').checked;m.profileMotion=$('meMotion').checked;
    localStorage.setItem('me_profile',JSON.stringify(m));close();render();notify('Preferensi profil disimpan.');
  }

  function installAppSettings() {
    const rows = document.querySelectorAll('#settings .item');
    const appearance = [...rows].find(x => x.textContent.includes('Appearance'));
    if (appearance && !document.getElementById('meThemeSelect')) {
      const select = document.createElement('select');
      select.id='meThemeSelect'; select.className='input';
      select.style.cssText='width:auto;max-width:145px;margin:0;padding:8px 10px;font-size:12px';
      select.innerHTML='<option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option>';
      select.value=localStorage.getItem('me_theme')||'dark';
      appearance.querySelector('.theme-value')?.replaceWith(select);
      select.addEventListener('change',()=>{localStorage.setItem('me_theme',select.value);applyTheme();});
    }
    const settings = $('settings');
    if(settings && !document.getElementById('meAccentRow')) {
      const row=document.createElement('div');row.className='item';row.id='meAccentRow';
      row.innerHTML='<div>Accent color<small>Warna utama antarmuka</small></div><select id="meAccentSelect" class="input" style="width:auto;margin:0;padding:8px"><option value="#b49cff">Violet</option><option value="#54d6ff">Cyan</option><option value="#ff83c5">Pink</option><option value="#79dda9">Mint</option></select>';
      settings.querySelector('.list')?.insertBefore(row, rows[1] || null);
      const a=$('meAccentSelect');a.value=localStorage.getItem('me_accent')||'#b49cff';
      a.addEventListener('change',()=>{localStorage.setItem('me_accent',a.value);document.documentElement.style.setProperty('--accent',a.value);});
    }
    applyTheme();
  }
  function applyTheme() {
    const choice=localStorage.getItem('me_theme')||'dark';
    const light=choice==='light' || (choice==='system' && matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.dataset.meTheme=light?'light':'dark';
    document.documentElement.style.colorScheme=light?'light':'dark';
    if(light) {
      document.documentElement.style.setProperty('--bg','#f4f2fa');
      document.documentElement.style.setProperty('--surface','#ffffff');
      document.documentElement.style.setProperty('--line','#e5e0f0');
      document.documentElement.style.setProperty('--text','#211d30');
      document.documentElement.style.setProperty('--muted','#777188');
    } else {
      for(const [k,v] of Object.entries({'--bg':'#0d0b18','--surface':'#17142a','--line':'#2c2749','--text':'#f6f5fa','--muted':'#a19dbb'})) document.documentElement.style.setProperty(k,v);
    }
    document.documentElement.style.setProperty('--accent',localStorage.getItem('me_accent')||'#b49cff');
  }

  window.MEProfile={render,edit,settings,save,saveSettings,close};
  // Replace the original minimal profile renderer and keep it refreshed after navigation.
  window.renderProfile = render;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{render();installAppSettings();});else {render();installAppSettings();}
  window.addEventListener('storage',e=>{if(['me_user','me_profile','me_projects'].includes(e.key))render();});
})();