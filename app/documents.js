'use strict';
function getBowWordmarkSvg(color = '#FFFFFF'){
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 132" width="380" height="132" fill="none">
    <path fill-rule="evenodd" clip-rule="evenodd" d="M4 6 H76 C97 6 109 15 109 30 C109 40 102 47 91 50 C104 53 112 61 112 73 C112 90 98 100 75 100 H4 V6 Z M26 24 V43 H71 C81 43 87 39 87 33.5 C87 28 81 24 71 24 H26 Z M26 60 V82 H73 C84 82 90 78 90 71 C90 64 84 60 73 60 H26 Z" fill="${color}"/>
    <path d="M167 6 H178 L170 25 H165 C144 25 134 36 134 53 C134 70 144 81 165 81 H166 L158 100 H163 C129 100 112 83 112 53 C112 23 129 6 167 6 Z" fill="${color}"/>
    <polygon points="182,6 208,6 200,25 174,25" fill="${color}"/>
    <polygon points="170,81 196,81 188,100 162,100" fill="${color}"/>
    <path d="M212 6 H207 C241 6 258 23 258 53 C258 83 241 100 207 100 H192 L200 81 H205 C226 81 236 70 236 53 C236 36 226 25 205 25 H204 L212 6 Z" fill="${color}"/>
    <path d="M254 6 H276 L291 72 L307 6 H325 L341 72 L356 6 H376 L352 100 H332 L316 37 L300 100 H280 L254 6 Z" fill="${color}"/>
    <path d="M126 112 C126 108.5 122.5 107 115 107 C107.5 107 104 108.8 104 112.2 C104 115.5 107.2 116.8 115 117.2 C121 117.5 123 118.3 123 120.2 C123 122.2 120.5 123.2 115 123.2 C109.5 123.2 106.8 122 106.8 119.5 H103.5 C103.5 123.8 107.5 126 115 126 C122.8 126 126.5 123.8 126.5 120 C126.5 116.3 123.2 115 115 114.6 C109.5 114.3 107.5 113.6 107.5 111.9 C107.5 110.2 110 109.5 115 109.5 C119.8 109.5 122.5 110.4 122.5 112.2 H126 Z" fill="${color}"/>
    <path d="M130 107 H152 V109.8 H142.8 V125.8 H139.2 V109.8 H130 V107 Z" fill="${color}"/>
    <path d="M156 107 H159.6 V118.5 C159.6 121.8 162.2 123.2 167 123.2 C171.8 123.2 174.4 121.8 174.4 118.5 V107 H178 V118.7 C178 123.6 173.8 126 167 126 C160.2 126 156 123.6 156 118.7 V107 Z" fill="${color}"/>
    <g transform="translate(185, 111) rotate(-18)">
      <path fill-rule="evenodd" clip-rule="evenodd" d="M0 0 H12.5 C18.5 0 22 3.4 22 9.4 C22 15.4 18.5 18.8 12.5 18.8 H0 V0 Z M3.5 2.8 V16 H12.2 C16.3 16 18.4 13.6 18.4 9.4 C18.4 5.2 16.3 2.8 12.2 2.8 H3.5 Z" fill="${color}"/>
    </g>
    <path d="M214 107 H217.6 V125.8 H214 V107 Z" fill="${color}"/>
    <path fill-rule="evenodd" clip-rule="evenodd" d="M236 106.8 C244.5 106.8 249.5 110.6 249.5 116.4 C249.5 122.2 244.5 126 236 126 C227.5 126 222.5 122.2 222.5 116.4 C222.5 110.6 227.5 106.8 236 106.8 Z M236 109.6 C229.8 109.6 226.2 112.2 226.2 116.4 C226.2 120.6 229.8 123.2 236 123.2 C242.2 123.2 245.8 120.6 245.8 116.4 C245.8 112.2 242.2 109.6 236 109.6 Z" fill="${color}"/>
  </svg>`;
}

const DEFAULT_WORDMARK_SVG = getBowWordmarkSvg('#FFFFFF');
const DEFAULT_WORDMARK_DARK_SVG = getBowWordmarkSvg('#161614');

let cachedDarkWordmarkPng = '';
function prepareWordmarkPngForPdf(){
  try {
    const blob = new Blob([DEFAULT_WORDMARK_DARK_SVG], {type: 'image/svg+xml;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 760; canvas.height = 264;
      canvas.getContext('2d').drawImage(img, 0, 0, 760, 264);
      cachedDarkWordmarkPng = canvas.toDataURL('image/png');
      URL.revokeObjectURL(url);
    };
    img.src = url;
  } catch (_) { /* O documento pode usar a assinatura vetorial. */ }
}
prepareWordmarkPngForPdf();
const brl = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
const money = value => brl.format(Number(value) || 0);
const prettyDate = value => value && !isNaN(BowDomain.dateOf(value)) ? BowDomain.dateOf(value).toLocaleDateString('pt-BR') : '—';
const normStr = BowDomain.norm;
const iso = BowDomain.iso;
let currentInvoiceClientLogo = '', currentInvoiceClientId = null, currentScheduleClientId = null;
function openClientSchedulePdfModal(clientId, month = null, editorialOnly = false){
  currentScheduleClientId = clientId;
  const c = (db.clients || []).find(x => String(x.id) === String(clientId));
  if(!c) throw new Error('Selecione um cliente para exportar.');
  const scheduleDate = row => row.editorial?.publishedAt || row.editorial?.scheduledAt || row.date || '';
  const clientDemands = BowDomain.forClient(db, db.services, c.id).filter(row => (!month || scheduleDate(row).slice(0, 7) === month) && (!editorialOnly || row.editorial || row.contentType || normStr(row.category) === 'social media')).sort((a,b) => scheduleDate(a).localeCompare(scheduleDate(b)));
  const bowLogoSrc = safeImage(db.brandSettings?.wordmarkData) || cachedDarkWordmarkPng || ('data:image/svg+xml;utf8,' + encodeURIComponent(DEFAULT_WORDMARK_DARK_SVG));

  const rowsHtml = clientDemands.map(d => `
    <tr>
      <td style="font-weight:700;width:18%">${prettyDate(scheduleDate(d).slice(0, 10))}${(scheduleDate(d).slice(11,16) || d.time) ? `<div style="font-size:11px;color:#787873;font-weight:500">${esc(scheduleDate(d).slice(11,16) || d.time)}</div>` : ''}</td>
      <td style="font-weight:600">${esc(d.title)}</td>
      <td style="width:18%;text-align:right"><span style="padding:4px 9px;border-radius:12px;font-size:10px;background:#e6ecf2;color:#161614;font-weight:700">${esc(d.status || 'Agendado')}</span></td>
    </tr>
  `).join('') || `<tr><td colspan="3" style="text-align:center;padding:28px;color:#787873">Nenhuma demanda agendada para este cliente.</td></tr>`;

  document.getElementById('a4ScheduleSheet').innerHTML = `
    <div>
      <div class="inv-header">
        <div class="inv-logos-partnership">
          <div class="inv-wordmark"><img src="${esc(bowLogoSrc)}" alt="BOW STUDIO"></div>
          ${c.logoData ? `<div class="inv-partner-divider" style="display:inline-flex">×</div><div class="inv-client-logo-box" style="display:inline-flex"><img src="${esc(safeImage(c.logoData))}" alt="${esc(c.name)}"></div>` : ''}
        </div>
        <div class="inv-doc-meta">
          <div class="inv-badge">CRONOGRAMA DE CONTEÚDO</div>
          <div class="inv-doc-number">${esc(c.name)}</div>
          <div style="font-size:12px;color:#787873;margin-top:4px">Emissão: <strong style="color:#161614">${new Date().toLocaleDateString('pt-BR')}</strong></div>
        </div>
      </div>
      <div style="background:#e6ecf2;border-radius:12px;padding:14px 18px;margin-bottom:22px;display:flex;justify-content:space-between;align-items:center">
        <div>
          <span style="font-size:10px;text-transform:uppercase;color:#555;font-weight:700;letter-spacing:1px">CLIENTE PARCEIRO</span>
          <div style="font-size:16px;font-weight:700;margin-top:2px">${esc(c.name)} — ${esc(c.service || 'Gestão Criativa')}</div>
        </div>
        <div style="text-align:right">
          <span style="font-size:10px;text-transform:uppercase;color:#555;font-weight:700;letter-spacing:1px">TOTAL PROGRAMADO</span>
          <div style="font-size:18px;font-weight:700;margin-top:2px">${clientDemands.length} entregas</div>
        </div>
      </div>
      <table class="inv-table">
        <thead><tr><th>Data & Hora</th><th>Conteúdo / Formato / Pauta</th><th style="text-align:right">Status</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="inv-footer">
      <span><strong>BOW STUDIO</strong> — Planejamento & Gestão Criativa</span>
      <span>Cronograma sujeito a aprovação</span>
    </div>
  `;
  document.getElementById('schedulePdfBackdrop').showModal();
}

function closeSchedulePdfModal(){ document.getElementById('schedulePdfBackdrop').close(); }

function openContractViewer(clientId){
  const c = (db.clients || []).find(x => String(x.id) === String(clientId));
  if(!c) return;
  if (!BowStore.hasFinance()) return;
  const pdfSrc = safePdf(c.contractPdfData || c.contractPdfUrl);
  if(!pdfSrc) { BowApp.clientEditor(c.id); return; }
  document.getElementById('viewContractTitle').textContent = `Contrato — ${c.name}`;
  const downloadBtn = document.getElementById('btnDownloadContractPdf');
  downloadBtn.href = pdfSrc;
  downloadBtn.download = c.contractPdfName || `Contrato_${c.name.replace(/\s+/g,'_')}.pdf`;
  document.getElementById('btnEditClientContract').onclick = () => { closeContractView(); BowApp.clientEditor(c.id); };
  document.getElementById('viewContractBody').innerHTML = `
    <div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--muted)">
      <span>Arquivo: <b>${esc(c.contractPdfName || 'Contrato PDF')}</b></span>
      <span>Valor: <b>${money(c.value)}</b></span>
    </div>
    ${pdfSrc.startsWith("data:") ? `<iframe class="pdf-viewer-frame" referrerpolicy="no-referrer" src="${esc(pdfSrc)}" title="Contrato PDF"></iframe>` : '<p>Use o botão abaixo para abrir o PDF no serviço de origem.</p>'}
  `;
  document.getElementById('contractViewBackdrop').showModal();
}
function closeContractView(){
  document.getElementById('contractViewBackdrop').close();
  document.getElementById('viewContractBody').innerHTML = '';
}
document.getElementById('contractViewBackdrop').addEventListener('click', e => { if(e.target.id === 'contractViewBackdrop') closeContractView(); });

// GERADOR DE NOTA DE COBRANÇA A4 EM PDF
function quickChargeClient(clientId){
  const c = (db.clients || []).find(x => String(x.id) === String(clientId));
  if(!c) return;
  openInvoiceGenerator({
    clientId: c.id, clientName: c.name || '', clientLogo: c.logoData || '',
    clientContact: [c.contact, c.phone].filter(Boolean).join(' · ') || 'Cliente Parceiro',
    serviceCategory: c.clientCategory === 'Projeto' ? 'Projeto Pontual' : 'Serviço Recorrente Mensal',
    serviceScope: c.service ? `Prestação de serviços criativos e digitais: ${c.service}` : 'Prestação de serviços criativos e gestão digital.',
    value: Number(c.value || 0), due: BowDomain.nowDay(), method: c.payment || 'Pix', autoRegister: true
  });
}

function openInvoiceFromReceivable(incomeId){
  const inc = (db.incomes || []).find(x => String(x.id) === String(incomeId));
  if(!inc) return;
  const c = BowDomain.clientOf(db, inc);
  openInvoiceGenerator({
    clientId: c ? c.id : null, clientName: inc.client || 'Cliente', clientLogo: c ? (c.logoData || '') : '',
    clientContact: c ? ([c.contact, c.phone].filter(Boolean).join(' · ') || 'Cliente Parceiro') : 'Cliente Parceiro',
    serviceCategory: c && c.clientCategory === 'Projeto' ? 'Projeto Pontual' : 'Serviço / Mensalidade',
    serviceScope: inc.description || (c ? c.service : 'Serviços contratados'),
    value: Number(inc.value || 0), due: inc.due || BowDomain.nowDay(), method: inc.method || 'Pix', autoRegister: false
  });
}

function openInvoiceGenerator(opts = {}){
  if (!BowStore.hasFinance()) return;
  const def = db.invoiceDefaults || { pixKey: '', receiver: 'BOW STUDIO — Gestão Criativa' };
  const firstPartnerWithPix = (db.partners || []).find(p => p.pix || p.cnpj);
  const defaultPix = def.pixKey || (firstPartnerWithPix ? (firstPartnerWithPix.pix || firstPartnerWithPix.cnpj) : '');
  const defaultReceiver = def.receiver || (firstPartnerWithPix && firstPartnerWithPix.cnpj ? `BOW STUDIO (CNPJ: ${firstPartnerWithPix.cnpj})` : 'BOW STUDIO — Gestão Criativa');
  const randNum = `B0W-${BowDomain.nowDay().slice(0,7).replace('-','')}-${BowDomain.uid().slice(0,8).toUpperCase()}`;

  currentInvoiceClientId = opts.clientId || null;
  currentInvoiceClientLogo = safeImage(opts.clientLogo);

  document.getElementById('invDocNum').value = opts.docNum || randNum;
  document.getElementById('invClientName').value = opts.clientName || '';
  document.getElementById('invClientContact').value = opts.clientContact || '';
  document.getElementById('invServiceCategory').value = opts.serviceCategory || 'Serviço Recorrente Mensal';
  document.getElementById('invServiceScope').value = opts.serviceScope || '';
  document.getElementById('invValue').value = opts.value !== undefined ? opts.value : '';
  document.getElementById('invDue').value = opts.due || BowDomain.nowDay();
  document.getElementById('invMethod').value = ['Pix','Transferência Bancária','Boleto Bancário','Cartão de Crédito'].includes(opts.method) ? opts.method : 'Pix';
  document.getElementById('invPixKey').value = defaultPix;
  document.getElementById('invStudioReceiver').value = defaultReceiver;
  document.getElementById('invNotes').value = opts.notes || 'Agradecemos a parceria e confiança! Após a realização do pagamento, gentileza encaminhar o comprovante pelo WhatsApp.';
  document.getElementById('invAutoRegisterCheck').checked = opts.autoRegister !== false;

  const clientLogoInput = document.getElementById('invClientLogoInput');
  if(clientLogoInput) clientLogoInput.value = '';
  document.getElementById('invClientLogoStatus').textContent = currentInvoiceClientLogo
    ? '✓ Logo do cliente carregada! Envie outra caso queira trocar.'
    : 'Selecione uma imagem para exibir a logo do cliente ao lado da BOW.';

  const bowLogoSrc = safeImage(db.brandSettings?.wordmarkData) || cachedDarkWordmarkPng || ('data:image/svg+xml;utf8,' + encodeURIComponent(DEFAULT_WORDMARK_DARK_SVG));
  document.getElementById('invLogoWordmark').innerHTML = `<img src="${esc(bowLogoSrc)}" alt="BOW STUDIO">`;

  updateInvoicePreview();
  document.getElementById('invoiceModalBackdrop').showModal();
}

document.getElementById('invClientLogoInput').addEventListener('change', async e => {
  const file = e.target.files[0];
  if(!file) return;
  try {
    const res = await processMediaFile(file, 500);
    currentInvoiceClientLogo = safeImage(res.data);
    if (!currentInvoiceClientLogo) throw new Error('Formato de imagem incompatível.');
    document.getElementById('invClientLogoStatus').textContent = `✓ Logo "${file.name}" aplicada!`;
    if(currentInvoiceClientId){
      const c = (db.clients || []).find(x => String(x.id) === String(currentInvoiceClientId));
      if(c){ c.logoData = currentInvoiceClientLogo; await BowApp.save(null, { quiet: true }); }
    }
    updateInvoicePreview();
  } catch(err){ alert('Não foi possível carregar esta imagem.'); }
});

function updateInvoicePreview(){
  const docNum = document.getElementById('invDocNum').value || '#BOW-2026';
  const clientName = document.getElementById('invClientName').value || 'Nome do Cliente';
  const clientContact = document.getElementById('invClientContact').value || '—';
  const serviceCategory = document.getElementById('invServiceCategory').value || 'Serviço';
  const serviceScope = document.getElementById('invServiceScope').value || 'Descrição dos serviços prestados';
  const val = Number(document.getElementById('invValue').value || 0);
  const due = document.getElementById('invDue').value;
  const method = document.getElementById('invMethod').value || 'Pix';
  const pixKey = document.getElementById('invPixKey').value || '—';
  const receiver = document.getElementById('invStudioReceiver').value || 'BOW STUDIO';
  const notes = document.getElementById('invNotes').value || '';

  if(!currentInvoiceClientLogo && clientName){
    const matchedClient = (db.clients || []).find(c => normStr(c.name) === normStr(clientName));
    if(matchedClient && matchedClient.logoData) currentInvoiceClientLogo = safeImage(matchedClient.logoData);
  }

  const dividerEl = document.getElementById('invPartnerDivider');
  const topClientLogoBox = document.getElementById('invClientLogoBox');
  const cardClientLogoBox = document.getElementById('prevClientCardLogo');

  if(currentInvoiceClientLogo){
    dividerEl.style.display = 'inline-flex';
    topClientLogoBox.style.display = 'inline-flex';
    topClientLogoBox.innerHTML = `<img src="${esc(currentInvoiceClientLogo)}" alt="${esc(clientName)}">`;
    cardClientLogoBox.style.display = 'grid';
    cardClientLogoBox.innerHTML = `<img src="${esc(currentInvoiceClientLogo)}" alt="${esc(clientName)}">`;
  } else {
    dividerEl.style.display = 'none';
    topClientLogoBox.style.display = 'none';
    topClientLogoBox.innerHTML = '';
    cardClientLogoBox.style.display = 'none';
    cardClientLogoBox.innerHTML = '';
  }

  document.getElementById('prevDocNum').textContent = docNum;
  document.getElementById('prevIssueDate').textContent = new Date().toLocaleDateString('pt-BR');
  document.getElementById('prevStudioInfo').textContent = receiver;
  document.getElementById('prevClientName').textContent = clientName;
  document.getElementById('prevClientContact').textContent = clientContact;
  document.getElementById('prevServiceCategory').textContent = serviceCategory;
  document.getElementById('prevServiceScope').textContent = serviceScope;
  document.getElementById('prevRowValue').textContent = money(val);
  document.getElementById('prevDueDate').textContent = prettyDate(due);
  document.getElementById('prevMethodBadge').textContent = method;
  document.getElementById('prevTotalValue').textContent = money(val);
  document.getElementById('prevPaymentMethodTag').textContent = method.toUpperCase();
  document.getElementById('prevPixKey').textContent = pixKey;
  document.getElementById('prevReceiverName').textContent = receiver;

  const notesBox = document.getElementById('prevNotesBox');
  if(notes.trim()){
    notesBox.style.display = 'block';
    notesBox.innerHTML = `<strong>Observações & Instruções:</strong><br>${esc(notes).replace(/\n/g,'<br>')}`;
  } else {
    notesBox.style.display = 'none';
  }
}
function closeInvoiceModal(){ document.getElementById('invoiceModalBackdrop').close(); }
document.getElementById('invoiceModalBackdrop').addEventListener('click', e => { if(e.target.id === 'invoiceModalBackdrop') closeInvoiceModal(); }); 
function processMediaFile(file, maxWidth = 1000){
  return new Promise((resolve, reject) => {
    if(file.type.startsWith('image/') && !file.type.includes('gif') && !file.type.includes('svg')){
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          let w = img.width, h = img.height;
          if(w > maxWidth){ h = Math.round(h * (maxWidth / w)); w = maxWidth; }
          const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve({ data: canvas.toDataURL('image/png', 0.9), type: 'image/png' });
        };
        img.onerror = reject; img.src = ev.target.result;
      };
      reader.onerror = reject; reader.readAsDataURL(file);
    } else {
      if(file.size > 7 * 1024 * 1024) return reject(new Error('O arquivo excede 7 MB.'));
      const reader = new FileReader();
      reader.onload = ev => resolve({ data: ev.target.result, type: file.type });
      reader.onerror = reject; reader.readAsDataURL(file);
    }
  });
}


let documentPdfScript;
function loadPdfFactory() {
  if (window.html2pdf) return Promise.resolve(window.html2pdf);
  if (!documentPdfScript) documentPdfScript = new Promise((resolve,reject)=>{
    const script = document.createElement('script');
    script.src = './vendor/html2pdf.bundle.min.js';
    script.onload = () => window.html2pdf ? resolve(window.html2pdf) : reject(new Error('Gerador de PDF indisponível.'));
    script.onerror = () => { script.remove(); documentPdfScript = null; reject(new Error('Gerador de PDF indisponível. Use Imprimir.')); };
    document.head.append(script);
  });
  return documentPdfScript;
}

async function downloadA4(sheetId, filename) {
  const factory = await loadPdfFactory();
  const stage = document.createElement('div');
  stage.className = 'pdf-stage';
  stage.setAttribute('aria-hidden','true');
  const clone = document.getElementById(sheetId).cloneNode(true);
  clone.removeAttribute('id');
  clone.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
  clone.classList.add('export-sheet');
  stage.append(clone);
  document.body.append(stage);
  try {
    await document.fonts.ready;
    await Promise.allSettled([...clone.querySelectorAll('img')].map(img=>img.decode()));
    await factory().set({
      margin: 0, filename, image: { type:'jpeg',quality:.98 },
      html2canvas: { scale:2,useCORS:true,backgroundColor:'#ffffff',width:794,windowWidth:794,x:0,y:0,scrollX:0,scrollY:0 },
      jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},pagebreak:{mode:['css','legacy'],avoid:['tr']}
    }).from(clone).save();
  } finally { stage.remove(); }
}

async function downloadInvoiceA4Pdf() {
  if (!BowStore.hasFinance()) return;
  const valueOf = name => document.getElementById(name).value.trim();
  const docNum = valueOf('invDocNum'), clientName = valueOf('invClientName'), scope = valueOf('invServiceScope');
  const amount = Number(valueOf('invValue')), due = valueOf('invDue');
  const method = valueOf('invMethod'), category = valueOf('invServiceCategory');
  const registration = document.getElementById('invAutoRegisterCheck');
  if (!clientName || !docNum || !due || !Number.isFinite(amount) || amount < 0 || (registration.checked && !amount)) {
    throw new Error('Preencha o cliente, número, vencimento e valor da nota.');
  }
  const btn = document.getElementById('btnDownloadInvoicePdf');
  btn.disabled = true;
  try {
    await loadPdfFactory();
    await BowApp.save(data=>{
      data.invoiceDefaults = { pixKey:valueOf('invPixKey'), receiver:valueOf('invStudioReceiver') };
      if (registration.checked) {
        const client = BowDomain.find(data.clients,currentInvoiceClientId) || BowDomain.active(data.clients).find(row=>normStr(row.name) === normStr(clientName));
        const invoiceId = `invoice-${client ? client.id : normStr(clientName)}-${normStr(docNum)}`;
        const existing = BowDomain.find(data.incomes,invoiceId);
        if (existing) {
          if (BowDomain.euro(existing.value) !== BowDomain.euro(amount) || existing.due !== due) throw new Error('Já há uma cobrança com este número. Use outra referência ou edite o lançamento existente.');
        } else {
          data.incomes.push({
            id:invoiceId,invoiceRef:docNum,description:[category,scope.slice(0,60)].filter(Boolean).join(' · '),clientId:client?.id || '',client:clientName,
            due,method,value:amount,status:'Pendente',serviceCategory:category,createdAt:new Date().toISOString()
          });
        }
      }
    },{quiet:true});
    registration.checked = false;
    await downloadA4('a4InvoiceSheet',`Nota-Cobranca-${clientName.replace(/[^\p{L}\d_-]+/gu,'-')}-${due}.pdf`);
    BowApp.toast('Nota de cobrança exportada.');
  } finally { btn.disabled = false; }
}

async function downloadClientScheduleA4Pdf() {
  const button = document.getElementById('btnDownloadSchedulePdf');
  const client = BowDomain.find(db.clients,currentScheduleClientId);
  const name = client?.name.replace(/[^\p{L}\d_-]+/gu,'-') || 'Cliente';
  button.disabled = true;
  try {
    await downloadA4('a4ScheduleSheet',`Cronograma-${name}.pdf`);
    BowApp.toast('Cronograma exportado.');
  } finally { button.disabled = false; }
}

function bindDocuments() {
  const invoice = document.getElementById('invoiceModalBackdrop');
  invoice.addEventListener('input', event => { if (event.target.id !== 'invClientLogoInput') updateInvoicePreview(); });
  document.getElementById('contractViewBackdrop').addEventListener('close',()=>{
    document.getElementById('viewContractBody').textContent = '';
    document.getElementById('btnDownloadContractPdf').removeAttribute('href');
  });
  BowApp.handle('invoice-download',downloadInvoiceA4Pdf);
  BowApp.handle('schedule-download',downloadClientScheduleA4Pdf);
  BowApp.handle('invoice-close',closeInvoiceModal);
  BowApp.handle('schedule-close',closeSchedulePdfModal);
  BowApp.handle('contract-close',closeContractView);
  BowApp.handle('document-print',()=>window.print());
}

function clearDocuments() {
  currentInvoiceClientId = currentScheduleClientId = null;
  currentInvoiceClientLogo = '';
  for (const element of document.querySelectorAll('#invoiceModalBackdrop input:not([type="checkbox"]), #invoiceModalBackdrop textarea')) element.value = '';
  for (const element of document.querySelectorAll('#a4InvoiceSheet [id]:not(#invPartnerDivider), #invClientLogoStatus')) element.replaceChildren();
  document.getElementById('a4ScheduleSheet').replaceChildren();
  document.getElementById('viewContractBody').replaceChildren();
  document.getElementById('btnDownloadContractPdf').removeAttribute('href');
}

