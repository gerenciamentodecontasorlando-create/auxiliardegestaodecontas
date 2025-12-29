
const BTXReports = (() => {
  const esc = (s)=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const fmtMoney = (v)=>{
    const n = Number(String(v||"").replace(",","."));
    if(!Number.isFinite(n)) return String(v||"");
    return n.toLocaleString("pt-BR",{style:"currency", currency:"BRL"});
  };
  const fmtDateBR = (iso)=>{
    if(!iso) return "";
    if(iso.includes("/")) return iso;
    const [y,m,d] = iso.split("-");
    return `${d}/${m}/${y}`;
  };

  function wrap(title, metaRight, body){
    const gen = new Date().toLocaleString("pt-BR");
    return `
    <div class="btx-page">
      <div class="btx-frame"></div>
      <div class="btx-doc">
        <div class="btx-header">
          <div>
            <div class="btx-brand">BTX Vault</div>
            <div style="font-size:10pt;color:#2c3b33;">Organizador Premium</div>
          </div>
          <div class="btx-meta">
            <div><strong>${esc(title)}</strong></div>
            ${metaRight || ""}
            <div>Gerado em: ${esc(gen)}</div>
          </div>
        </div>
        <div class="btx-title">${esc(title)}</div>
        <div class="btx-body">${body}</div>
        <div class="btx-footer">
          <div>BTX • organização total</div>
          <div style="display:flex; gap:8px; align-items:center;">
            <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#18c964;"></span>
            <span>Documento premium</span>
          </div>
        </div>
        <div class="btx-mark" aria-hidden="true"><span class="dot"></span><span>BTX</span></div>
      </div>
    </div>`;
  }

  function billsMonthlyReport({monthISO, bills}){
    const [y,m] = monthISO.split("-");
    const meta = `<div>Mês: ${m}/${y}</div>`;
    const rows = bills.map(b=>`
      <tr>
        <td>${esc(b.nome||"")}</td>
        <td>${esc(b.tipo||"")}</td>
        <td>${esc(fmtDateBR(b.vencimento))}</td>
        <td>${esc(b.status||"")}</td>
        <td style="text-align:right;">${esc(fmtMoney(b.valor))}</td>
      </tr>
    `).join("");
    const total = bills.reduce((acc,b)=>{
      const n = Number(String(b.valor||"").replace(",","."));
      return acc + (Number.isFinite(n)?n:0);
    },0);
    const body = `
      <div class="btx-box">
        <div class="btx-h3">Resumo</div>
        <div>Total de lançamentos: <strong>${bills.length}</strong></div>
        <div>Total (valores numéricos): <strong>${fmtMoney(total)}</strong></div>
      </div>
      <div class="btx-box">
        <div class="btx-h3">Itens</div>
        <table class="btx-table">
          <thead><tr><th>Nome</th><th>Tipo</th><th>Venc.</th><th>Status</th><th style="text-align:right;">Valor</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="5">—</td></tr>`}</tbody>
        </table>
      </div>
    `;
    return wrap("Relatório de Contas do Mês", meta, body);
  }

  function eventsReport({fromISO, toISO, events}){
    const meta = `<div>Período: ${fmtDateBR(fromISO)} a ${fmtDateBR(toISO)}</div>`;
    const rows = events.map(e=>`
      <tr>
        <td>${esc(fmtDateBR(e.date))}</td>
        <td>${esc(e.time||"")}</td>
        <td>${esc(e.title||"")}</td>
        <td>${esc(e.status||"")}</td>
      </tr>
    `).join("");
    const body = `
      <div class="btx-box">
        <div class="btx-h3">Compromissos</div>
        <table class="btx-table">
          <thead><tr><th>Data</th><th>Hora</th><th>Título</th><th>Status</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="4">—</td></tr>`}</tbody>
        </table>
      </div>
    `;
    return wrap("Relatório de Compromissos", meta, body);
  }

  async function downloadPDFfromHTML(docHTML, filename){
    const wrapEl = document.createElement("div");
    wrapEl.style.position="fixed";
    wrapEl.style.left="-99999px";
    wrapEl.style.top="0";
    wrapEl.style.width="210mm";
    wrapEl.style.background="#fff";
    wrapEl.innerHTML = `<link rel="stylesheet" href="./css/paper.css">` + docHTML;
    document.body.appendChild(wrapEl);

    try{
      if(window.html2pdf){
        const opt = {
          margin: 0,
          filename,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
        };
        await window.html2pdf().set(opt).from(wrapEl).save();
        return true;
      }
      const blob = new Blob([`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="./css/paper.css"></head><body>${docHTML}</body></html>`], {type:"text/html"});
      const a = document.createElement("a");
      const url = URL.createObjectURL(blob);
      a.href=url; a.download=filename.replace(/\.pdf$/i,".html");
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(url), 1500);
      return false;
    } finally{
      wrapEl.remove();
    }
  }

  return { billsMonthlyReport, eventsReport, downloadPDFfromHTML };
})();
