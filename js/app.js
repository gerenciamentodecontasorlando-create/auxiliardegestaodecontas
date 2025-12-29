
/* BTX Vault — app.js (v2)
   Organizador offline: Contas, Compromissos, Notas, Arquivos, Cofre (senhas), Relatórios
*/
const $ = (q)=>document.querySelector(q);
const $$ = (q)=>Array.from(document.querySelectorAll(q));

const state = {
  view: "dashboard",
  selectedMonth: new Date().toISOString().slice(0,7),
  vaultUnlocked: false,
  vaultMaster: null,
  deferredPrompt: null
};

function isoToday(){ return new Date().toISOString().slice(0,10); }
function addDaysISO(iso, days){
  const d = new Date(iso+"T00:00:00");
  d.setDate(d.getDate()+days);
  return d.toISOString().slice(0,10);
}
function fmtBR(iso){
  if(!iso) return "";
  if(String(iso).includes("/")) return iso;
  const [y,m,d] = String(iso).split("-");
  return `${d}/${m}/${y}`;
}
function esc(s){ return String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;"); }
function toast(msg){
  const t = $("#toast");
  t.textContent = msg;
  t.style.display="block";
  clearTimeout(t._t);
  t._t = setTimeout(()=>t.style.display="none", 2400);
}
function pill(status){
  const map = {
    pago:["Pago","good"], pendente:["Pendente","warn"], atrasado:["Atrasado","bad"],
    ok:["OK","good"], feito:["Feito","good"], cancelado:["Cancelado","bad"]
  };
  const [lab,cls] = map[status] || [status||"—",""];
  return `<span class="pill ${cls}">${esc(lab)}</span>`;
}
function money(v){
  const n = Number(String(v||"").replace(",","."));
  if(!Number.isFinite(n)) return String(v||"");
  return n.toLocaleString("pt-BR",{style:"currency", currency:"BRL"});
}
function downloadBlob(blob, filename){
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 1500);
}
function pickFile(accept){
  return new Promise((resolve)=>{
    const inp = document.createElement("input");
    inp.type="file";
    if(accept) inp.accept = accept;
    inp.onchange = ()=>resolve(inp.files?.[0] || null);
    inp.click();
  });
}

async function init(){
  await BTXDB.open();
  await seedMeta();
  wireNav();
  wireTopActions();
  setupInstall();
  await refreshBadges();
  render();
}
async function seedMeta(){
  const cfg = await BTXDB.get("meta","config");
  if(!cfg){
    await BTXDB.set("meta","config", {
      ownerName:"Orlando",
      whatsapp:"5591XXXXXXXXX",
      accent:"#18c964",
      tagline:"Organizador offline para contas, senhas, notas e arquivos."
    });
  }
}
function wireNav(){
  $$("#nav button").forEach(b=>{
    b.addEventListener("click", ()=>{
      $$("#nav button").forEach(x=>x.classList.remove("active"));
      b.classList.add("active");
      state.view = b.dataset.view;
      render();
      closeMenu();
    });
  });

  $("#btnMenu")?.addEventListener("click", ()=>{
    $("#sidebar").classList.toggle("open");
  });

  document.addEventListener("click",(e)=>{
    const sb = $("#sidebar");
    if(!sb) return;
    if(window.matchMedia("(max-width: 980px)").matches){
      if(!sb.contains(e.target) && e.target.id!=="btnMenu") sb.classList.remove("open");
    }
  });
}
function closeMenu(){ $("#sidebar").classList.remove("open"); }
function activateNav(view){
  $$("#nav button").forEach(x=>x.classList.toggle("active", x.dataset.view===view));
}

function wireTopActions(){
  $("#btnBackup").addEventListener("click", async()=>{
    const payload = await BTXDB.exportAll();
    const blob = new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    downloadBlob(blob, `btx_vault_backup_${Date.now()}.json`);
    toast("Backup baixado.");
  });

  $("#btnRestore").addEventListener("click", async()=>{
    const file = await pickFile(".json");
    if(!file) return;
    const txt = await file.text();
    const payload = JSON.parse(txt);
    await BTXDB.importAll(payload);
    await refreshBadges();
    toast("Backup restaurado.");
    render();
  });

  $("#btnQuick").addEventListener("click", async()=>{
    const kind = prompt("Captura rápida:\n1=Conta\n2=Nota\n3=Compromisso\n4=Senha (cofre)\n\nDigite 1,2,3 ou 4:");
    if(!kind) return;

    if(kind==="1"){
      const nome = prompt("Nome da conta:");
      if(!nome) return;
      const valor = prompt("Valor (opcional):") || "";
      const vencimento = prompt("Vencimento (YYYY-MM-DD):", isoToday()) || isoToday();
      const item = { id: BTXDB.uid("bill"), nome, valor, vencimento, tipo:"recorrente", status:"pendente", notas:"", tags:"", createdAt:Date.now(), updatedAt:Date.now() };
      await BTXDB.set("bills", item.id, item);
      toast("Conta adicionada.");
      await refreshBadges();
      state.view="contas"; activateNav("contas"); render();
      return;
    }
    if(kind==="2"){
      const titulo = prompt("Título:", "Nota") || "Nota";
      const texto = prompt("Texto:", "") || "";
      const n = { id: BTXDB.uid("note"), titulo, texto, tags:"", pinned:false, createdAt:Date.now(), updatedAt:Date.now() };
      await BTXDB.set("notes", n.id, n);
      toast("Nota criada.");
      await refreshBadges();
      state.view="notas"; activateNav("notas"); render();
      return;
    }
    if(kind==="3"){
      const title = prompt("Compromisso (título):");
      if(!title) return;
      const date = prompt("Data (YYYY-MM-DD):", isoToday()) || isoToday();
      const time = prompt("Hora (HH:MM):", "08:00") || "";
      const e = { id: BTXDB.uid("evt"), title, date, time, status:"ok", notes:"", createdAt:Date.now(), updatedAt:Date.now() };
      await BTXDB.set("events", e.id, e);
      toast("Compromisso criado.");
      await refreshBadges();
      state.view="compromissos"; activateNav("compromissos"); render();
      return;
    }
    if(kind==="4"){
      state.view="cofre"; activateNav("cofre"); render();
      toast("Abra o Cofre e salve.");
      return;
    }
  });

  $("#btnWhats").addEventListener("click", async()=>{
    const cfg = await BTXDB.get("meta","config");
    const number = (cfg?.whatsapp||"").replace(/\D/g,"");
    const msg = encodeURIComponent("Olá! Preciso de suporte do BTX Vault.");
    const url = number ? `https://wa.me/${number}?text=${msg}` : `https://wa.me/?text=${msg}`;
    window.open(url, "_blank");
  });
}

function setupInstall(){
  window.addEventListener("beforeinstallprompt",(e)=>{
    e.preventDefault();
    state.deferredPrompt = e;
    $("#btnInstall") && ($("#btnInstall").style.display="inline-block");
  });
  $("#btnInstall")?.addEventListener("click", async()=>{
    if(!state.deferredPrompt) return;
    state.deferredPrompt.prompt();
    await state.deferredPrompt.userChoice;
    state.deferredPrompt = null;
    $("#btnInstall").style.display="none";
  });
}

async function refreshBadges(){
  const bills = await BTXDB.all("bills");
  const notes = await BTXDB.all("notes");
  const events = await BTXDB.all("events");
  const files = await BTXDB.all("files");
  $("#bdBills").textContent = bills.length;
  $("#bdNotes").textContent = notes.length;
  $("#bdEvents").textContent = events.length;
  $("#bdFiles").textContent = files.length;
}

function setHeader(title, subtitle){
  $("#title").textContent = title;
  $("#subtitle").textContent = subtitle;
}

function render(){
  if(state.view==="dashboard") return renderDashboard();
  if(state.view==="contas") return renderBills();
  if(state.view==="compromissos") return renderEvents();
  if(state.view==="notas") return renderNotes();
  if(state.view==="arquivos") return renderFiles();
  if(state.view==="cofre") return renderVault();
  if(state.view==="relatorios") return renderReports();
  if(state.view==="sobre") return renderAbout();
  if(state.view==="config") return renderConfig();
}

// Dashboard
async function renderDashboard(){
  setHeader("Dashboard", "Visão geral: vencimentos, compromissos e notas — tudo offline.");
  const view = $("#view");
  const bills = await BTXDB.all("bills");
  const events = await BTXDB.all("events");
  const notes = await BTXDB.all("notes");

  const today = isoToday();
  const soon = addDaysISO(today, 7);
  const dueSoon = bills.filter(b => b.vencimento && b.vencimento >= today && b.vencimento <= soon && b.status!=="pago")
                       .sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
  const overdue = bills.filter(b => b.vencimento && b.vencimento < today && b.status!=="pago")
                       .sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
  const todayEvents = events.filter(e=>e.date===today).sort((a,b)=>(a.time||"").localeCompare(b.time||""));
  const recentNotes = notes.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).slice(0,5);

  view.innerHTML = `
    <div class="hero"><img src="./assets/chip-hero.svg" alt="BTX Vault"/></div>
    <div style="height:12px;"></div>
    <div class="grid">
      <div class="card">
        <h2>Painel rápido</h2>
        <div class="kpi">
          <div class="box"><div class="t">Vencendo (7 dias)</div><div class="v">${dueSoon.length}</div></div>
          <div class="box"><div class="t">Atrasadas</div><div class="v">${overdue.length}</div></div>
          <div class="box"><div class="t">Hoje</div><div class="v">${todayEvents.length}</div></div>
        </div>
        <hr class="sep"/>
        <h2>Vencimentos próximos</h2>
        ${dueSoon.length ? dueSoon.slice(0,8).map(b=>`
          <div class="card" style="margin:10px 0; padding:12px;">
            <div class="row" style="justify-content:space-between;">
              <div><strong>${esc(b.nome||"")}</strong> <span class="muted small">• ${fmtBR(b.vencimento)}</span></div>
              <div>${pill("pendente")}</div>
            </div>
            <div class="small muted">${b.valor? "Valor: "+esc(money(b.valor)):""} ${b.tags? "• "+esc(b.tags):""}</div>
          </div>
        `).join("") : `<div class="muted small">Nada vencendo nos próximos 7 dias.</div>`}
      </div>

      <div class="card">
        <h2>Bloco de notas rápido</h2>
        <div class="small muted">Uma notinha pra hoje (fica salva e você pode editar depois).</div>
        <div class="field" style="margin-top:10px;">
          <label>Nota do dia</label>
          <textarea id="dashNote" placeholder="Escreva aqui..."></textarea>
        </div>
        <div class="row">
          <button class="btn" id="dashSave">Salvar nota</button>
          <button class="btn secondary" id="dashGoNotes">Abrir notas</button>
        </div>
        <hr class="sep"/>
        <h2>Compromissos de hoje</h2>
        ${todayEvents.length ? todayEvents.map(e=>`
          <div class="card" style="margin:10px 0; padding:12px;">
            <div class="row" style="justify-content:space-between;">
              <div><strong>${esc(e.time||"")}</strong> — ${esc(e.title||"")}</div>
              <div>${pill(e.status)}</div>
            </div>
            ${e.notes? `<div class="small muted">${esc(e.notes)}</div>`:""}
          </div>
        `).join("") : `<div class="muted small">Sem compromissos hoje.</div>`}

        <hr class="sep"/>
        <h2>Notas recentes</h2>
        ${recentNotes.length ? recentNotes.map(n=>`
          <div class="card" style="margin:10px 0; padding:12px;">
            <div><strong>${esc(n.titulo||"")}</strong></div>
            <div class="small muted">${esc((n.texto||"").slice(0,120))}${(n.texto||"").length>120?"…":""}</div>
          </div>
        `).join("") : `<div class="muted small">Sem notas ainda.</div>`}
      </div>
    </div>
  `;

  // load and wire dash note
  const dash = await BTXDB.get("meta","dash_note") || "";
  $("#dashNote").value = dash;
  $("#dashSave").addEventListener("click", async()=>{
    await BTXDB.set("meta","dash_note", $("#dashNote").value);
    toast("Nota do dia salva.");
  });
  $("#dashGoNotes").addEventListener("click", ()=>{
    state.view="notas"; activateNav("notas"); renderNotes();
  });
}

// Contas
async function renderBills(){
  setHeader("Contas", "Vencimentos, parcelas e status (pendente/pago/atrasado).");
  const view = $("#view");
  const bills = await BTXDB.all("bills");
  bills.sort((a,b)=>(a.vencimento||"").localeCompare(b.vencimento||""));

  view.innerHTML = `
    <div class="grid">
      <div class="card">
        <h2>Nova conta</h2>
        <div class="row">
          <div class="field"><label>Nome</label><input id="bNome" placeholder="Ex.: Internet, Energia, Curso"/></div>
          <div class="field"><label>Valor</label><input id="bValor" placeholder="Ex.: 120,00" inputmode="decimal"/></div>
        </div>
        <div class="row">
          <div class="field" style="max-width:240px;"><label>Vencimento</label><input id="bVenc" type="date" value="${isoToday()}"/></div>
          <div class="field" style="max-width:240px;"><label>Tipo</label>
            <select id="bTipo">
              <option value="recorrente">Recorrente</option>
              <option value="parcela">Parcela</option>
              <option value="avulsa">Avulsa</option>
            </select>
          </div>
          <div class="field" style="max-width:240px;"><label>Status</label>
            <select id="bStatus">
              <option value="pendente">Pendente</option>
              <option value="pago">Pago</option>
              <option value="atrasado">Atrasado</option>
            </select>
          </div>
        </div>
        <div class="field"><label>Tags</label><input id="bTags" placeholder="Ex.: casa, clínica, estudo"/></div>
        <div class="field"><label>Notas</label><textarea id="bNotas" placeholder="Observações..."></textarea></div>
        <div class="row">
          <button class="btn" id="bAdd">Adicionar</button>
          <button class="btn secondary" id="bToReport">Relatório do mês</button>
        </div>
      </div>

      <div class="card">
        <h2>Filtro</h2>
        <div class="field"><label>Buscar</label><input id="bSearch" placeholder="nome, tag, status..."/></div>
        <div class="row">
          <div class="field" style="max-width:240px;"><label>Mês</label><input id="bMonth" type="month" value="${state.selectedMonth}"/></div>
        </div>
        <hr class="sep"/>
        <h2>Resumo</h2>
        <div id="bResumo" class="small muted">—</div>
      </div>
    </div>

    <div class="card" style="margin-top:14px;">
      <h2>Lista</h2>
      <div id="bList"></div>
    </div>
  `;

  $("#bAdd").addEventListener("click", async()=>{
    const item = {
      id: BTXDB.uid("bill"),
      nome: $("#bNome").value.trim(),
      valor: $("#bValor").value.trim(),
      vencimento: $("#bVenc").value,
      tipo: $("#bTipo").value,
      status: $("#bStatus").value,
      tags: $("#bTags").value.trim(),
      notas: $("#bNotas").value.trim(),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    if(!item.nome){ alert("Informe o nome."); return; }
    await BTXDB.set("bills", item.id, item);
    toast("Conta salva.");
    await refreshBadges();
    renderBills();
  });

  $("#bMonth").addEventListener("change",(e)=> state.selectedMonth = e.target.value);

  $("#bToReport").addEventListener("click", ()=>{
    state.view="relatorios"; activateNav("relatorios"); renderReports();
    setTimeout(()=>{ $("#rType").value="bills"; $("#rMonth").value=state.selectedMonth; }, 30);
  });

  const search = $("#bSearch");
  const list = $("#bList");
  search.addEventListener("input", ()=>renderList());

  function renderList(){
    const q = (search.value||"").trim().toLowerCase();
    const items = bills.filter(b=>{
      if(!q) return true;
      return (b.nome||"").toLowerCase().includes(q)
        || (b.tags||"").toLowerCase().includes(q)
        || (b.status||"").toLowerCase().includes(q);
    });

    const counts = items.reduce((acc,b)=>{ acc[b.status]=(acc[b.status]||0)+1; return acc; }, {});
    $("#bResumo").innerHTML = `Total: <strong>${items.length}</strong> • ` + Object.entries(counts).map(([k,v])=>`${esc(k)}: <strong>${v}</strong>`).join(" • ");

    list.innerHTML = items.map(b=>`
      <div class="card" style="margin:10px 0; padding:12px;">
        <div class="row" style="justify-content:space-between;">
          <div>
            <strong>${esc(b.nome||"")}</strong>
            <span class="muted small">• ${b.vencimento? fmtBR(b.vencimento):"—"}</span>
            ${b.valor? `<span class="muted small">• ${esc(money(b.valor))}</span>`:""}
          </div>
          <div class="row">
            ${pill(b.status)}
            <button class="btn secondary small" data-act="edit" data-id="${b.id}" style="padding:6px 10px;">Editar</button>
            <button class="btn danger small" data-act="del" data-id="${b.id}" style="padding:6px 10px;">Excluir</button>
          </div>
        </div>
        <div class="small muted">${esc(b.tipo||"")} ${b.tags? "• "+esc(b.tags):""}</div>
        ${b.notas? `<div class="small muted" style="margin-top:6px;">${esc(b.notas)}</div>`:""}
      </div>
    `).join("") || `<div class="muted small">Nenhuma conta cadastrada.</div>`;

    list.querySelectorAll("button[data-act]").forEach(btn=>{
      btn.addEventListener("click", async()=>{
        const id = btn.dataset.id;
        const act = btn.dataset.act;
        const b = bills.find(x=>x.id===id);
        if(!b) return;
        if(act==="del"){
          if(confirm("Excluir esta conta?")){
            await BTXDB.del("bills", id);
            toast("Excluída.");
            await refreshBadges();
            renderBills();
          }
        }
        if(act==="edit"){
          const nome = prompt("Nome:", b.nome||"");
          if(nome===null) return;
          const valor = prompt("Valor:", b.valor||"");
          if(valor===null) return;
          const venc = prompt("Vencimento (YYYY-MM-DD):", b.vencimento||"");
          if(venc===null) return;
          const status = prompt("Status (pendente/pago/atrasado):", b.status||"pendente");
          if(status===null) return;
          b.nome = nome.trim();
          b.valor = valor.trim();
          b.vencimento = venc.trim();
          b.status = status.trim();
          b.updatedAt = Date.now();
          await BTXDB.set("bills", b.id, b);
          toast("Atualizado.");
          renderBills();
        }
      });
    });
  }
  renderList();
}

// Compromissos
async function renderEvents(){
  setHeader("Compromissos", "Agenda simples (com relatório por período).");
  const view = $("#view");
  const events = await BTXDB.all("events");
  events.sort((a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||"")));

  view.innerHTML = `
    <div class="grid">
      <div class="card">
        <h2>Novo compromisso</h2>
        <div class="row">
          <div class="field"><label>Título</label><input id="eTitle" placeholder="Ex.: reunião, prova, clínica"/></div>
          <div class="field" style="max-width:220px;"><label>Data</label><input id="eDate" type="date" value="${isoToday()}"/></div>
          <div class="field" style="max-width:180px;"><label>Hora</label><input id="eTime" placeholder="08:00"/></div>
        </div>
        <div class="field"><label>Notas</label><textarea id="eNotes"></textarea></div>
        <div class="row">
          <button class="btn" id="eAdd">Adicionar</button>
          <button class="btn secondary" id="eWeekReport">Relatório 7 dias</button>
        </div>
      </div>

      <div class="card">
        <h2>Buscar</h2>
        <div class="field"><label>Filtro</label><input id="eSearch" placeholder="título, data..."/></div>
        <hr class="sep"/>
        <h2>Resumo</h2>
        <div id="eResumo" class="small muted">—</div>
      </div>
    </div>

    <div class="card" style="margin-top:14px;">
      <h2>Lista</h2>
      <div id="eList"></div>
    </div>
  `;

  $("#eAdd").addEventListener("click", async()=>{
    const e = {
      id: BTXDB.uid("evt"),
      title: $("#eTitle").value.trim(),
      date: $("#eDate").value,
      time: ($("#eTime").value||"").trim(),
      status: "ok",
      notes: $("#eNotes").value.trim(),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    if(!e.title){ alert("Informe o título."); return; }
    await BTXDB.set("events", e.id, e);
    toast("Compromisso salvo.");
    await refreshBadges();
    renderEvents();
  });

  $("#eWeekReport").addEventListener("click", ()=>{
    state.view="relatorios"; activateNav("relatorios"); renderReports();
    setTimeout(()=>{
      $("#rType").value="events";
      $("#rFrom").value = isoToday();
      $("#rTo").value = addDaysISO(isoToday(), 7);
      $("#rType").dispatchEvent(new Event("change"));
    }, 30);
  });

  const search = $("#eSearch");
  const list = $("#eList");
  search.addEventListener("input", ()=>renderList());

  function renderList(){
    const q = (search.value||"").trim().toLowerCase();
    const items = events.filter(e=>{
      if(!q) return true;
      return (e.title||"").toLowerCase().includes(q) || (e.date||"").includes(q);
    });
    $("#eResumo").innerHTML = `Total: <strong>${items.length}</strong>`;
    list.innerHTML = items.map(e=>`
      <div class="card" style="margin:10px 0; padding:12px;">
        <div class="row" style="justify-content:space-between;">
          <div><strong>${esc(fmtBR(e.date))}</strong> ${esc(e.time||"")} — ${esc(e.title||"")}</div>
          <div class="row">
            ${pill(e.status)}
            <button class="btn secondary small" data-act="done" data-id="${e.id}" style="padding:6px 10px;">Feito</button>
            <button class="btn danger small" data-act="del" data-id="${e.id}" style="padding:6px 10px;">Excluir</button>
          </div>
        </div>
        ${e.notes? `<div class="small muted">${esc(e.notes)}</div>`:""}
      </div>
    `).join("") || `<div class="muted small">Nenhum compromisso cadastrado.</div>`;

    list.querySelectorAll("button[data-act]").forEach(btn=>{
      btn.addEventListener("click", async()=>{
        const id = btn.dataset.id;
        const act = btn.dataset.act;
        const e = items.find(x=>x.id===id);
        if(!e) return;
        if(act==="del"){
          if(confirm("Excluir compromisso?")){
            await BTXDB.del("events", id);
            toast("Excluído.");
            await refreshBadges();
            renderEvents();
          }
        }
        if(act==="done"){
          e.status="feito";
          e.updatedAt=Date.now();
          await BTXDB.set("events", e.id, e);
          toast("Marcado como feito.");
          renderEvents();
        }
      });
    });
  }
  renderList();
}

// Notas
async function renderNotes(){
  setHeader("Bloco de notas", "Escreva e organize com tags (busca instantânea).");
  const view = $("#view");
  const notes = await BTXDB.all("notes");
  notes.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));

  view.innerHTML = `
    <div class="grid">
      <div class="card">
        <h2>Nova nota</h2>
        <div class="field"><label>Título</label><input id="nTitle" placeholder="Ex.: planejamento da semana"/></div>
        <div class="field"><label>Tags</label><input id="nTags" placeholder="Ex.: estudos, clínica, BTX"/></div>
        <div class="field"><label>Texto</label><textarea id="nText" placeholder="Escreva livremente..."></textarea></div>
        <div class="row">
          <button class="btn" id="nAdd">Salvar</button>
        </div>
      </div>

      <div class="card">
        <h2>Buscar</h2>
        <div class="field"><label>Filtro</label><input id="nSearch" placeholder="título, tag, texto..."/></div>
      </div>
    </div>

    <div class="card" style="margin-top:14px;">
      <h2>Lista</h2>
      <div id="nList"></div>
    </div>
  `;

  $("#nAdd").addEventListener("click", async()=>{
    const n = {
      id: BTXDB.uid("note"),
      titulo: $("#nTitle").value.trim() || "Nota",
      tags: $("#nTags").value.trim(),
      texto: $("#nText").value.trim(),
      pinned: false,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await BTXDB.set("notes", n.id, n);
    toast("Nota salva.");
    await refreshBadges();
    renderNotes();
  });

  const search = $("#nSearch");
  const list = $("#nList");
  search.addEventListener("input", ()=>renderList());

  function renderList(){
    const q = (search.value||"").trim().toLowerCase();
    const items = notes.filter(n=>{
      if(!q) return true;
      return (n.titulo||"").toLowerCase().includes(q)
        || (n.tags||"").toLowerCase().includes(q)
        || (n.texto||"").toLowerCase().includes(q);
    });

    list.innerHTML = items.map(n=>`
      <div class="card" style="margin:10px 0; padding:12px;">
        <div class="row" style="justify-content:space-between;">
          <div><strong>${esc(n.titulo||"")}</strong> ${n.tags? `<span class="muted small">• ${esc(n.tags)}</span>`:""}</div>
          <div class="row">
            <button class="btn secondary small" data-act="edit" data-id="${n.id}" style="padding:6px 10px;">Editar</button>
            <button class="btn danger small" data-act="del" data-id="${n.id}" style="padding:6px 10px;">Excluir</button>
          </div>
        </div>
        <div class="small muted" style="margin-top:6px; white-space:pre-wrap;">${esc(n.texto||"")}</div>
      </div>
    `).join("") || `<div class="muted small">Nenhuma nota cadastrada.</div>`;

    list.querySelectorAll("button[data-act]").forEach(btn=>{
      btn.addEventListener("click", async()=>{
        const id = btn.dataset.id;
        const act = btn.dataset.act;
        const n = items.find(x=>x.id===id);
        if(!n) return;
        if(act==="del"){
          if(confirm("Excluir nota?")){
            await BTXDB.del("notes", id);
            toast("Excluída.");
            await refreshBadges();
            renderNotes();
          }
        }
        if(act==="edit"){
          const titulo = prompt("Título:", n.titulo||"");
          if(titulo===null) return;
          const tags = prompt("Tags:", n.tags||"");
          if(tags===null) return;
          const texto = prompt("Texto:", n.texto||"");
          if(texto===null) return;
          n.titulo = titulo;
          n.tags = tags;
          n.texto = texto;
          n.updatedAt = Date.now();
          await BTXDB.set("notes", n.id, n);
          toast("Atualizada.");
          renderNotes();
        }
      });
    });
  }
  renderList();
}

// Arquivos
async function renderFiles(){
  setHeader("Arquivos", "Guarde fotos, PDFs e qualquer coisa com tags — tudo offline.");
  const view = $("#view");
  const files = await BTXDB.all("files");
  files.sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));

  view.innerHTML = `
    <div class="grid">
      <div class="card">
        <h2>Adicionar arquivo</h2>
        <div class="row">
          <div class="field"><label>Arquivo</label><input id="fPick" type="file"/></div>
          <div class="field"><label>Nome</label><input id="fName" placeholder="Ex.: contrato aluguel"/></div>
          <div class="field"><label>Tags</label><input id="fTags" placeholder="Ex.: contratos, casa"/></div>
        </div>
        <div class="row">
          <button class="btn" id="fAdd">Salvar</button>
        </div>
      </div>

      <div class="card">
        <h2>Buscar</h2>
        <div class="field"><label>Filtro</label><input id="fSearch" placeholder="nome, tag, tipo..."/></div>
      </div>
    </div>

    <div class="card" style="margin-top:14px;">
      <h2>Lista</h2>
      <div id="fList"></div>
    </div>
  `;

  $("#fAdd").addEventListener("click", async()=>{
    const inp = $("#fPick");
    const file = inp.files?.[0];
    if(!file){ alert("Selecione um arquivo."); return; }
    const name = $("#fName").value.trim() || file.name;
    const tags = $("#fTags").value.trim();
    const rec = { id: BTXDB.uid("file"), name, tags, type:file.type||"application/octet-stream", size:file.size, createdAt:Date.now(), blob:file };
    await BTXDB.set("files", rec.id, rec);
    toast("Arquivo salvo.");
    await refreshBadges();
    renderFiles();
  });

  const search = $("#fSearch");
  const list = $("#fList");
  search.addEventListener("input", ()=>renderList());

  function renderList(){
    const q = (search.value||"").trim().toLowerCase();
    const items = files.filter(f=>{
      if(!q) return true;
      return (f.name||"").toLowerCase().includes(q) || (f.tags||"").toLowerCase().includes(q) || (f.type||"").toLowerCase().includes(q);
    });

    list.innerHTML = items.map(f=>`
      <div class="card" style="margin:10px 0; padding:12px;">
        <div class="row" style="justify-content:space-between;">
          <div><strong>${esc(f.name||"")}</strong> <span class="muted small">• ${esc(f.type||"")}</span></div>
          <div class="row">
            <button class="btn secondary small" data-act="open" data-id="${f.id}" style="padding:6px 10px;">Abrir</button>
            <button class="btn danger small" data-act="del" data-id="${f.id}" style="padding:6px 10px;">Excluir</button>
          </div>
        </div>
        <div class="small muted">${f.tags? esc(f.tags)+" • ":""}${Math.round((f.size||0)/1024)} KB • ${new Date(f.createdAt||0).toLocaleDateString("pt-BR")}</div>
      </div>
    `).join("") || `<div class="muted small">Nenhum arquivo salvo.</div>`;

    list.querySelectorAll("button[data-act]").forEach(btn=>{
      btn.addEventListener("click", async()=>{
        const id = btn.dataset.id;
        const act = btn.dataset.act;
        if(act==="del"){
          if(confirm("Excluir arquivo?")){
            await BTXDB.del("files", id);
            toast("Excluído.");
            await refreshBadges();
            renderFiles();
          }
        }
        if(act==="open"){
          const f = await BTXDB.get("files", id);
          if(!f?.blob){ alert("Arquivo não encontrado."); return; }
          const url = URL.createObjectURL(f.blob);
          window.open(url, "_blank");
          setTimeout(()=>URL.revokeObjectURL(url), 60000);
        }
      });
    });
  }
  renderList();
}

// Cofre
async function renderVault(){
  setHeader("Cofre (senhas)", "Criptografado (AES-GCM). Senha mestra não é salva.");
  const view = $("#view");

  view.innerHTML = `
    <div class="grid">
      <div class="card">
        <h2>${state.vaultUnlocked? "Cofre desbloqueado" : "Desbloquear cofre"}</h2>
        <div class="field">
          <label>Senha mestra</label>
          <input id="vMaster" type="password" placeholder="Digite sua senha mestra"/>
        </div>
        <div class="row">
          <button class="btn" id="vUnlock">${state.vaultUnlocked? "Revalidar" : "Desbloquear"}</button>
          <button class="btn secondary" id="vLock">Travar</button>
        </div>

        <hr class="sep"/>
        <h2>Novo acesso</h2>
        <div class="row">
          <div class="field"><label>Serviço</label><input id="vService" placeholder="Ex.: Gmail, Banco, Instagram"/></div>
          <div class="field"><label>Usuário</label><input id="vUser" placeholder="email/usuário"/></div>
        </div>
        <div class="row">
          <div class="field"><label>Senha</label><input id="vPass" type="password" placeholder="••••••••"/></div>
          <div class="field" style="max-width:210px;"><label>Categoria</label>
            <select id="vCat">
              <option value="pessoal">Pessoal</option>
              <option value="clinica">Clínica</option>
              <option value="banco">Banco</option>
              <option value="trabalho">Trabalho</option>
              <option value="outros">Outros</option>
            </select>
          </div>
        </div>
        <div class="field"><label>Observações</label><input id="vObs" placeholder="Ex.: 2FA, recuperação, dica..."/></div>
        <div class="row">
          <button class="btn secondary" id="vGen">Gerar senha</button>
          <button class="btn" id="vAdd">Salvar no cofre</button>
        </div>
      </div>

      <div class="card">
        <h2>Buscar</h2>
        <div class="field"><label>Filtro</label><input id="vSearch" placeholder="serviço, categoria..."/></div>
        <hr class="sep"/>
        <h2>Status</h2>
        <div class="small muted" id="vStatus">—</div>
        <div class="small muted" style="margin-top:8px;">
          Dica: copie a senha pelo botão <strong>Ver</strong>.
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:14px;">
      <h2>Itens</h2>
      <div id="vList"></div>
    </div>
  `;

  $("#vUnlock").addEventListener("click", async()=>{
    const pwd = $("#vMaster").value;
    if(!pwd){ alert("Informe a senha mestra."); return; }
    const items = await BTXDB.all("vault");
    if(items.length){
      try{ await BTXCrypto.decryptJSON(pwd, items[0].payload); }
      catch(e){ alert("Senha mestra incorreta."); return; }
    }
    state.vaultUnlocked = true;
    state.vaultMaster = pwd;
    toast("Cofre desbloqueado.");
    renderVaultList();
  });

  $("#vLock").addEventListener("click", ()=>{
    state.vaultUnlocked=false;
    state.vaultMaster=null;
    toast("Cofre travado.");
    renderVaultList();
  });

  $("#vGen").addEventListener("click", ()=> $("#vPass").value = genPassword(16));

  $("#vAdd").addEventListener("click", async()=>{
    if(!state.vaultUnlocked || !state.vaultMaster){ alert("Desbloqueie o cofre."); return; }
    const item = { service:$("#vService").value.trim(), user:$("#vUser").value.trim(), pass:$("#vPass").value, cat:$("#vCat").value, obs:$("#vObs").value.trim(), createdAt:Date.now() };
    if(!item.service){ alert("Informe o serviço."); return; }
    const payload = await BTXCrypto.encryptJSON(state.vaultMaster, item);
    const rec = { id: BTXDB.uid("vault"), cat:item.cat, service:item.service, userHint:(item.user? item.user.slice(0,3)+"…":"—"), payload, createdAt:Date.now() };
    await BTXDB.set("vault", rec.id, rec);
    toast("Salvo no cofre.");
    $("#vService").value=""; $("#vUser").value=""; $("#vPass").value=""; $("#vObs").value="";
    renderVaultList();
  });

  $("#vSearch").addEventListener("input", ()=>renderVaultList());
  renderVaultList();

  async function renderVaultList(){
    const list = $("#vList");
    const status = $("#vStatus");
    const items = await BTXDB.all("vault");
    status.textContent = state.vaultUnlocked ? `Desbloqueado • Itens: ${items.length}` : `Travado • Itens: ${items.length}`;
    const q = ($("#vSearch").value||"").trim().toLowerCase();
    const filtered = items.filter(v=>!q || (v.service||"").toLowerCase().includes(q) || (v.cat||"").toLowerCase().includes(q))
                          .sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));

    list.innerHTML = filtered.map(v=>`
      <div class="card" style="margin:10px 0; padding:12px;">
        <div class="row" style="justify-content:space-between;">
          <div><strong>${esc(v.service||"")}</strong> <span class="muted small">• ${esc(v.cat||"")}</span></div>
          <div class="row">
            <button class="btn secondary small" data-act="show" data-id="${v.id}" style="padding:6px 10px;">Ver</button>
            <button class="btn danger small" data-act="del" data-id="${v.id}" style="padding:6px 10px;">Excluir</button>
          </div>
        </div>
        <div class="small muted">Usuário: ${esc(v.userHint||"")}</div>
      </div>
    `).join("") || `<div class="muted small">Nenhum item no cofre.</div>`;

    list.querySelectorAll("button[data-act]").forEach(btn=>{
      btn.addEventListener("click", async()=>{
        const id = btn.dataset.id;
        const act = btn.dataset.act;
        if(act==="del"){
          if(confirm("Excluir item do cofre?")){
            await BTXDB.del("vault", id);
            toast("Excluído.");
            renderVaultList();
          }
        }
        if(act==="show"){
          if(!state.vaultUnlocked || !state.vaultMaster){ alert("Desbloqueie o cofre."); return; }
          const rec = await BTXDB.get("vault", id);
          try{
            const item = await BTXCrypto.decryptJSON(state.vaultMaster, rec.payload);
            const msg = `Serviço: ${item.service}\nUsuário: ${item.user}\nSenha: ${item.pass}\nCategoria: ${item.cat}\nObs: ${item.obs||""}`;
            const ok = confirm(msg + "\n\nCopiar senha?");
            if(ok){
              await navigator.clipboard.writeText(item.pass);
              toast("Senha copiada.");
            }
          }catch(e){ alert("Falha ao descriptografar (senha incorreta?)."); }
        }
      });
    });
  }
}
function genPassword(len=16){
  const chars="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?";
  let out=""; const arr=crypto.getRandomValues(new Uint32Array(len));
  for(let i=0;i<len;i++) out += chars[arr[i] % chars.length];
  return out;
}

// Relatórios
async function renderReports(){
  setHeader("Relatórios", "PDF premium (sem impressão). Se faltar lib, baixa HTML.");
  const view = $("#view");
  view.innerHTML = `
    <div class="grid">
      <div class="card">
        <h2>Gerar</h2>
        <div class="row">
          <div class="field" style="max-width:240px;">
            <label>Tipo</label>
            <select id="rType">
              <option value="bills">Contas do mês</option>
              <option value="events">Compromissos (período)</option>
            </select>
          </div>
          <div class="field" style="max-width:240px;">
            <label>Mês</label>
            <input id="rMonth" type="month" value="${state.selectedMonth}"/>
          </div>
        </div>

        <div id="rPeriod" class="row" style="display:none;">
          <div class="field" style="max-width:240px;"><label>De</label><input id="rFrom" type="date" value="${isoToday()}"/></div>
          <div class="field" style="max-width:240px;"><label>Até</label><input id="rTo" type="date" value="${addDaysISO(isoToday(),7)}"/></div>
        </div>

        <div class="row">
          <button class="btn" id="rPreview">Prévia</button>
          <button class="btn secondary" id="rPDF">Baixar PDF</button>
          <button class="btn secondary" id="rHTML">Baixar HTML</button>
        </div>

        <div class="small muted" style="margin-top:8px;">
          PDF offline perfeito: coloque <strong>html2pdf.bundle.min.js</strong> em <kbd>/vendor</kbd> e descomente no <kbd>index.html</kbd>.
        </div>
      </div>

      <div class="card">
        <h2>Como funciona</h2>
        <div class="small muted">
          O relatório é montado em A4 com borda e marca BTX. Se a lib de PDF não existir, o app baixa um HTML A4 (você imprime em PDF no PC).
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:14px;">
      <h2>Prévia</h2>
      <hr class="sep"/>
      <div id="rMount" style="overflow:auto; background:#040606; padding:10px; border-radius:14px; border:1px solid var(--line);"></div>
    </div>
  `;

  const rType = $("#rType");
  const rMonth = $("#rMonth");
  const rPeriod = $("#rPeriod");
  const rFrom = $("#rFrom");
  const rTo = $("#rTo");
  const mount = $("#rMount");

  function syncUI(){
    const t = rType.value;
    if(t==="events"){
      rPeriod.style.display="flex";
      rMonth.disabled = true;
    }else{
      rPeriod.style.display="none";
      rMonth.disabled = false;
    }
  }
  rType.addEventListener("change", syncUI);
  syncUI();

  async function buildDoc(){
    if(rType.value==="bills"){
      const allBills = await BTXDB.all("bills");
      const m = rMonth.value;
      const bills = allBills.filter(b => (b.vencimento||"").slice(0,7) === m);
      return BTXReports.billsMonthlyReport({monthISO:m, bills});
    }else{
      const allEvents = await BTXDB.all("events");
      const from = rFrom.value, to = rTo.value;
      const events = allEvents.filter(e => e.date >= from && e.date <= to).sort((a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||"")));
      return BTXReports.eventsReport({fromISO:from, toISO:to, events});
    }
  }

  $("#rPreview").addEventListener("click", async()=>{
    const doc = await buildDoc();
    mount.innerHTML = `<link rel="stylesheet" href="./css/paper.css">` + doc;
    toast("Prévia pronta.");
  });

  $("#rPDF").addEventListener("click", async()=>{
    const doc = await buildDoc();
    const name = rType.value==="bills" ? `relatorio_contas_${rMonth.value}.pdf` : `relatorio_compromissos_${rFrom.value}_a_${rTo.value}.pdf`;
    const ok = await BTXReports.downloadPDFfromHTML(doc, name);
    toast(ok ? "PDF baixado." : "Lib de PDF não encontrada — baixei HTML.");
  });

  $("#rHTML").addEventListener("click", async()=>{
    const doc = await buildDoc();
    const blob = new Blob([`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="./css/paper.css"></head><body>${doc}</body></html>`], {type:"text/html"});
    downloadBlob(blob, `relatorio_${Date.now()}.html`);
    toast("HTML baixado.");
  });
}

// Sobre
async function renderAbout(){
  setHeader("Sobre", "O que esse software faz (e por que ele é diferente).");
  const cfg = await BTXDB.get("meta","config");
  const view = $("#view");
  view.innerHTML = `
    <div class="grid">
      <div class="card">
        <h2>Função do software</h2>
        <div class="small muted" style="line-height:1.6;">
          <p><strong>BTX Vault</strong> é um organizador <strong>offline-first</strong> feito pra virar seu “cofre” do dia a dia:</p>
          <ul>
            <li><strong>Contas</strong>: vencimentos, status e tags.</li>
            <li><strong>Compromissos</strong>: agenda simples e direta.</li>
            <li><strong>Bloco de notas</strong>: notas grandes, busca rápida.</li>
            <li><strong>Arquivos</strong>: fotos/PDFs guardados localmente com tags.</li>
            <li><strong>Cofre</strong>: senhas criptografadas (AES-GCM).</li>
            <li><strong>Relatórios</strong>: exporta em PDF (ou HTML A4 se faltar lib).</li>
          </ul>
          <p>Sem nuvem obrigatória, sem login, sem depender de servidor: <strong>funciona até sem internet</strong>.</p>
        </div>
      </div>

      <div class="card">
        <h2>Filosofia</h2>
        <div class="small muted" style="line-height:1.6;">
          <p>Isso aqui é pra te dar paz: um lugar único pra organizar tudo que vence, tudo que expira e tudo que você precisa achar rápido.</p>
          <p><strong>Backup é seu</strong>: exporta um JSON e você guarda onde quiser (pendrive, Drive, e-mail).</p>
          <p class="muted small">Assinatura visual discreta: BTX no relatório e no app.</p>
        </div>
      </div>
    </div>
  `;
}

// Config
async function renderConfig(){
  setHeader("Config", "Ajuste nome, WhatsApp e preferências.");
  const view = $("#view");
  const cfg = await BTXDB.get("meta","config") || {};

  view.innerHTML = `
    <div class="grid">
      <div class="card">
        <h2>Perfil</h2>
        <div class="row">
          <div class="field"><label>Nome</label><input id="cName" value="${esc(cfg.ownerName||"")}"/></div>
          <div class="field"><label>WhatsApp (com DDI/DDD)</label><input id="cWhats" value="${esc(cfg.whatsapp||"")}" placeholder="Ex.: 5591912345678"/></div>
        </div>
        <div class="field"><label>Descrição curta</label><input id="cTag" value="${esc(cfg.tagline||"")}"/></div>
        <div class="row">
          <button class="btn" id="cSave">Salvar</button>
        </div>
      </div>

      <div class="card">
        <h2>Ferramentas</h2>
        <div class="small muted">Use com cuidado.</div>
        <div style="height:8px;"></div>
        <div class="row">
          <button class="btn danger" id="cWipe">Apagar tudo (local)</button>
        </div>
        <div class="small muted" style="margin-top:10px;">
          Dica: faça backup antes de apagar.
        </div>
      </div>
    </div>
  `;

  $("#cSave").addEventListener("click", async()=>{
    const next = {
      ownerName: $("#cName").value.trim(),
      whatsapp: $("#cWhats").value.trim(),
      tagline: $("#cTag").value.trim(),
      accent: "#18c964"
    };
    await BTXDB.set("meta","config", next);
    toast("Config salva.");
  });

  $("#cWipe").addEventListener("click", async()=>{
    const ok = confirm("Isso vai apagar tudo do dispositivo (IndexedDB). Você tem certeza?");
    if(!ok) return;
    await indexedDB.deleteDatabase("btx_vault_premium");
    toast("Apagado. Recarregue a página.");
  });
}

document.addEventListener("DOMContentLoaded", init);
