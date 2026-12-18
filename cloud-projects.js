/* Motion Effect Cloud Projects — Firestore metadata sync. */
import { auth, watchAuth, ensureUserProfile, saveCloudProject, listCloudProjects } from "./firebase-core.js";

const $ = id => document.getElementById(id);
const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const localProjects = () => { try { const value=JSON.parse(localStorage.getItem("me_projects")||"[]"); return Array.isArray(value)?value:[]; } catch { return []; } };
const notify = message => typeof window.notify === "function" ? window.notify(message) : (typeof window.notify === "undefined" && $("toast") ? ( $("toast").textContent=message, $("toast").style.display="block") : alert(message));
let currentUser = null;
let busy = false;

function mount() {
  const page = $("projects");
  if (!page || $("meCloudProjects")) return;
  const section = document.createElement("section");
  section.id = "meCloudProjects";
  section.style.cssText = "margin-top:28px;padding:16px;border:1px solid var(--line);border-radius:20px;background:linear-gradient(145deg,#17142aee,#101522ee)";
  section.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
      <div><h2 style="font-size:18px">Motion Effect Cloud</h2><p style="color:var(--muted);font-size:12px">Sinkronkan proyek antar perangkat.</p></div>
      <span id="meCloudStatus" style="font-size:11px;color:var(--muted)">Memeriksa akun…</span>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0">
      <button class="btn primary" id="meCloudUpload">↑ Simpan proyek lokal ke Cloud</button>
      <button class="btn" id="meCloudRefresh">↻ Muat Cloud</button>
    </div>
    <div id="meCloudList" class="list"><div class="empty">Memuat status Cloud…</div></div>
    <p style="font-size:11px;color:var(--muted);margin-top:12px">Cloud menyimpan struktur dan pengaturan proyek. File video, audio, dan gambar tetap berada di perangkat sampai sistem media cloud tersedia.</p>`;
  page.appendChild(section);
  $("meCloudUpload").addEventListener("click", uploadAll);
  $("meCloudRefresh").addEventListener("click", refreshCloud);
}
function status(text) { const node=$("meCloudStatus"); if(node) node.textContent=text; }
function renderCloud(items) {
  const list=$("meCloudList"); if(!list)return;
  if(!items.length){list.innerHTML='<div class="empty">Belum ada proyek di Cloud.</div>';return;}
  list.innerHTML=items.map(item=>`
    <div class="item">
      <div><b>${safe(item.name||"Untitled project")}</b><small>Cloud · ${item.updatedAt?.toDate ? item.updatedAt.toDate().toLocaleString() : "Tersimpan"}</small></div>
      <button class="btn" data-cloud-load="${safe(item.cloudId)}">Buka</button>
    </div>`).join("");
  list.querySelectorAll("[data-cloud-load]").forEach(button=>button.addEventListener("click",()=>loadOne(items.find(x=>x.cloudId===button.dataset.cloudLoad))));
}
async function uploadAll() {
  if(busy)return;
  if(!currentUser){notify("Masuk ke akun Motion Effect terlebih dahulu.");location.href="akun.html";return;}
  const projects=localProjects();
  if(!projects.length){notify("Belum ada proyek lokal untuk disimpan.");return;}
  busy=true;status("Menyimpan…");
  try {
    await ensureUserProfile(currentUser);
    for(const project of projects) await saveCloudProject(currentUser,project);
    status("Tersinkronisasi");
    notify(projects.length+" proyek berhasil disimpan ke Cloud.");
    await refreshCloud();
  } catch(error) {
    status("Gagal menyinkronkan");
    notify("Cloud gagal: "+(error.message||error));
    console.error("Motion Effect Cloud:",error);
  } finally {busy=false;}
}
async function refreshCloud() {
  if(!currentUser){status("Belum masuk");renderCloud([]);return;}
  status("Memuat Cloud…");
  try { const items=await listCloudProjects(currentUser);renderCloud(items);status("Terhubung · "+items.length+" proyek"); }
  catch(error){status("Cloud belum siap");renderCloud([]);notify("Tidak dapat memuat Cloud: "+(error.message||error));}
}
function loadOne(item) {
  if(!item || !item.data){notify("Data proyek Cloud tidak ditemukan.");return;}
  const projects=localProjects();
  const copy=JSON.parse(JSON.stringify(item.data));
  const id=String(copy.id);
  const index=projects.findIndex(p=>String(p.id)===id);
  if(index>=0) projects[index]=copy; else projects.unshift(copy);
  localStorage.setItem("me_projects",JSON.stringify(projects));
  localStorage.setItem("me_last_project",id);
  if(typeof window.render==="function")window.render();
  notify("Proyek dimuat. Media lokal mungkin perlu diimpor ulang di perangkat ini.");
  if(typeof window.openEditor==="function")window.openEditor(id);
}
mount();
watchAuth(async user=>{
  currentUser=user||null;
  if(user){
    try{await ensureUserProfile(user);status("Terhubung sebagai "+(user.displayName||user.email||"Creator"));await refreshCloud();}
    catch(error){status("Profil Cloud belum siap");console.error(error);}
  }else{status("Belum masuk");renderCloud([]);}
});
