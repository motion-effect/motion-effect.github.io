(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const apkOK = value => { try { const u=new URL(value); return u.protocol==='https:' && u.hostname==='github.com' && u.pathname.startsWith('/motion-effect/Motion-effect-android/releases/download/') && u.pathname.toLowerCase().endsWith('.apk'); } catch { return false; } };
  const winOK = value => { try { const u=new URL(value); return u.protocol==='https:' && u.hostname==='github.com' && u.pathname.startsWith('/motion-effect/Motion-effect-windows/releases/download/') && /\.(exe|msi|zip)$/i.test(u.pathname); } catch { return false; } };
  const date = value => { if(!value)return 'Tanggal tidak tersedia'; const d=new Date(value); return Number.isNaN(d.getTime())?'Tanggal tidak tersedia':new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric'}).format(d); };
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function render(id,items,validator,emptyText){
    const host=$(id); if(!host)return;
    const valid=(Array.isArray(items)?items:[]).filter(item=>item&&validator(item.url));
    if(!valid.length){host.innerHTML='<div class="empty-state">'+emptyText+'</div>';return;}
    host.innerHTML=valid.map(item=>'<div class="version-row"><div><b>'+escapeHTML(item.version||'Release')+'</b><small>'+escapeHTML(date(item.publishedAt))+' · '+escapeHTML(item.name||'Installer')+'</small></div><a class="btn primary small" href="'+escapeHTML(item.url)+'" target="_blank" rel="noopener noreferrer">↓ Download</a></div>').join('');
  }
  async function init(){
    try{
      const response=await fetch('./versions.json',{cache:'no-store',headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error('Versi tidak dapat dimuat');
      const data=await response.json();
      const android=(data.android||[]).filter(x=>x.prerelease!==true);
      const windows=data.windows||[];
      render('androidVersions',android,apkOK,'Belum ada APK Android yang dipublikasikan.');
      render('windowsVersions',windows,winOK,'Versi Windows belum dipublikasikan.');
      if($('androidState'))$('androidState').textContent=android.some(x=>apkOK(x.url))?'RELEASES AVAILABLE':'NOT RELEASED';
      if($('windowsState'))$('windowsState').textContent=windows.some(x=>winOK(x.url))?'RELEASES AVAILABLE':'IN DEVELOPMENT';
    }catch(error){
      console.warn('Release history unavailable',error);
      if($('androidVersions'))$('androidVersions').innerHTML='<div class="empty-state">Gagal memuat riwayat rilis. Coba muat ulang halaman.</div>';
      if($('windowsVersions'))$('windowsVersions').innerHTML='<div class="empty-state">Data rilis Windows belum tersedia.</div>';
      if($('androidState'))$('androidState').textContent='UNAVAILABLE';
    }
  }
  init();
})();