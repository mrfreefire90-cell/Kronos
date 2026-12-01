const $ = (s, el = document) => el.querySelector(s);
const api = (p, o) => fetch(p, o).then(async r => { if (!r.ok) throw new Error(await r.text()); return r.json(); });
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let MODULES = [], current = null, activeJob = null, SYS = null;

async function init() {
  MODULES = await api("/api/modules");
  const cats = {};
  MODULES.forEach(m => (cats[m.cat] ||= []).push(m));
  $("#nav").innerHTML = Object.entries(cats).map(([c, ms]) => `<h4>${esc(c)}</h4>` + ms.map(m =>
    `<button data-id="${m.id}"><span class="num">${String(m.num).padStart(2, "0")}</span>${esc(m.name)}<span class="dot ${m.status}" title="${m.status}"></span></button>`).join("")).join("");
  $("#nav").addEventListener("click", e => { const b = e.target.closest("button"); if (b) open(b.dataset.id); });
  open(location.hash.slice(1) || "video-director");
  loadSys(); refreshJobs(); setInterval(refreshJobs, 2500);
}

async function loadSys() {
  try {
    SYS = await api("/api/system");
    const hw = SYS.hardware, gpu = hw.gpus[0];
    $("#sys").innerHTML = `ComfyUI <b class="${SYS.comfyui.up ? "ok" : "bad"}">${SYS.comfyui.up ? "online" : "offline"}</b> · ` +
      `${gpu ? esc(gpu.name) + " " + gpu.vram_gb + " GB" : "sin GPU (CPU)"} · RAM ${hw.ram_gb} GB · tier <b>${esc(hw.recommendation.tier)}</b>`;
  } catch (e) { $("#sys").textContent = "backend no disponible"; }
}

function fieldHTML(f) {
  const v = f.default ?? "", wide = f.type === "textarea" ? "wide" : "";
  let input;
  if (f.type === "textarea") input = `<textarea name="${f.name}">${esc(v)}</textarea>`;
  else if (f.type === "select") input = `<select name="${f.name}">${f.options.map(o => `<option ${o == v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  else if (f.type === "file") input = `<input type="file" name="${f.name}">`;
  else input = `<input name="${f.name}" type="${f.type === "number" ? "number" : "text"}" step="any" value="${esc(v)}">`;
  return `<label class="${wide}">${esc(f.label)}${input}</label>`;
}

function open(id) {
  current = MODULES.find(m => m.id === id) || MODULES[0];
  location.hash = current.id;
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("active", b.dataset.id === current.id));
  const m = current;
  if (m.id === "asset-library") return library();
  const engines = Object.entries(m.engines).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`).join(" · ");
  $("#panel").innerHTML = `
    <h2>${esc(m.name)}</h2>
    <div class="meta"><span class="badge ${m.status}">${m.status}</span>${esc(engines)}</div>
    ${m.requires ? `<p class="note">Requiere: ${esc(m.requires)}</p>` : ""}
    ${m.note ? `<p class="meta">${esc(m.note)}</p>` : ""}
    <form id="form">
      <label>Proyecto<input name="__project" value="${esc(m.id)}"></label>
      <label>Tier<select name="__tier"><option value="">auto</option><option>lite</option><option>pro</option></select></label>
      ${m.fields.map(fieldHTML).join("")}
      <div class="actions"><button class="btn" id="go">Generar</button>
      <button type="button" class="btn ghost" id="stop">Cancelar</button><span id="hint" class="meta"></span></div>
    </form>
    <div id="log" class="log" hidden></div>
    <div id="out" class="outputs"></div>`;
  $("#form").addEventListener("submit", submit);
  $("#stop").addEventListener("click", () => activeJob && api(`/api/jobs/${activeJob}/cancel`, { method: "POST" }));
}

async function submit(e) {
  e.preventDefault();
  const fd = new FormData(e.target), params = {};
  $("#go").disabled = true; $("#hint").textContent = "subiendo archivos…";
  try {
    for (const [k, v] of fd.entries()) {
      if (k.startsWith("__")) continue;
      if (v instanceof File) {
        if (!v.size) continue;
        const up = new FormData(); up.append("file", v);
        params[k] = (await api("/api/upload", { method: "POST", body: up })).path;
      } else if (v !== "") params[k] = isFinite(v) && v.trim() !== "" && !["prompt", "text", "idea", "script"].includes(k) ? Number(v) : v;
    }
    const body = { params, project: fd.get("__project"), tier: fd.get("__tier") || null };
    const { job_id } = await api(`/api/run/${current.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    activeJob = job_id; $("#hint").textContent = "en cola…"; watch(job_id);
  } catch (err) { $("#hint").textContent = "Error: " + err.message; $("#go").disabled = false; }
}

async function watch(id) {
  const j = await api(`/api/jobs/${id}`);
  const log = $("#log");
  if (log) { log.hidden = false; log.textContent = j.log.join("\n") + (j.error ? "\n" + j.error : ""); log.scrollTop = 1e9; }
  if ($("#hint")) $("#hint").textContent = j.state;
  if (j.state === "done" || j.state === "error") {
    if ($("#go")) $("#go").disabled = false;
    if (j.result) showOutputs(j.result);
    return;
  }
  setTimeout(() => watch(id), 1500);
}

function media(path) {
  const url = "/files" + path, name = path.split("/").pop();
  if (/\.(mp4|webm|mov)$/i.test(path)) return `<figure><video src="${url}" controls playsinline loop></video><figcaption>${esc(name)}</figcaption></figure>`;
  if (/\.(wav|mp3|flac|ogg)$/i.test(path)) return `<figure><audio src="${url}" controls></audio><figcaption>${esc(name)}</figcaption></figure>`;
  if (/\.(png|jpe?g|webp|gif)$/i.test(path)) return `<figure><a href="${url}" target="_blank"><img src="${url}" alt="${esc(name)}"></a><figcaption>${esc(name)}</figcaption></figure>`;
  return `<figure><figcaption><a href="${url}" target="_blank">${esc(name)}</a></figcaption></figure>`;
}

function showOutputs(res) {
  const outs = res.outputs || [];
  if ($("#out")) $("#out").innerHTML = outs.map(media).join("") + (res.warnings?.length ? `<p class="note">${res.warnings.map(esc).join("<br>")}</p>` : "");
}

async function refreshJobs() {
  try {
    const js = await api("/api/jobs");
    $("#jobs").innerHTML = js.slice(0, 20).map(j => `<div class="job" data-id="${j.id}"><div class="st ${j.state}">${j.state}</div>
      <b>${esc(j.module)}</b><div class="meta">${esc(j.project || "")} · ${new Date(j.created * 1000).toLocaleTimeString()}</div></div>`).join("") || `<p class="meta">Sin trabajos todavía.</p>`;
    $("#jobs").onclick = e => { const d = e.target.closest(".job"); if (d) { const j = js.find(x => x.id === d.dataset.id); open(j.module); activeJob = j.id; watch(j.id); } };
  } catch (_) {}
}

async function library() {
  const ps = await api("/api/projects");
  $("#panel").innerHTML = `<h2>Asset Library</h2><div class="meta">${ps.length} proyectos en /projects</div>` + ps.map(p => {
    const root = p.files ? Object.entries(p.files) : [];
    return `<div class="lib-proj"><h3>${esc(p.name)}</h3><div class="outputs">${root.flatMap(([sub, fs]) =>
      fs.filter(f => /\.(png|jpe?g|mp4|wav)$/i.test(f)).slice(-8).map(f => media(`${SYS_ROOT(p)}/${sub}/${f}`))).join("")}</div></div>`;
  }).join("");
}
const SYS_ROOT = p => p.root || "";

init();
