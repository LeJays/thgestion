/* Factures & proformas, matériel, alertes automatiques et indicateurs clés.
   Chargé avant finance.js : les fonctions ci-dessous sont appelées par les pages financières. */
const B=BusinessMath;
let bizBusy=false,kpiYear=String(new Date().getFullYear()),invoiceFilter={q:'',kind:'',status:''},editingEquipment=null,invoiceDraft=null,lastAlertSignature='';
const equipmentCategories=['Boîtier photo','Objectif','Caméra vidéo','Drone','Éclairage','Son','Stabilisateur','Informatique','Stockage','Accessoires','Véhicule','Autre'];
const equipmentStatusList=['En service','En réparation','Hors service','Vendu','Perdu / volé'];
const monthLabels=Array.from({length:12},(_,i)=>new Date(2026,i,1).toLocaleDateString('fr-FR',{month:'short'}));
const billing=()=>({...B.defaultBilling,...(finance.billing||{})});
const allInvoices=()=>finance.invoices||[];
const weddingOf=id=>db.weddings.find(w=>w.id===id);
const employeeOf=id=>id?(finance.employees||[]).find(e=>e.id===id):undefined;
const docLabel=inv=>B.invoiceKinds[inv.kind]||'Document';
const pctText=n=>n===null||n===undefined?'—':(n>0?'':'')+String(n).replace('.',',')+' %';
function bizTotals(){return FinanceMath.totals(db.weddings,finance.expenses,finance.movements)}
function bizAlerts(){if(!financeReady)return [];return B.alerts({weddings:db.weddings,invoices:allInvoices(),employees:finance.employees||[],expenses:finance.expenses||[],cash:bizTotals().cash,today:today()})}
function statusBadge(inv){
  if(B.invoiceOverdue(inv,today()))return '<span class="doc-status late">En retard</span>';
  const cls={'Payée':'paid','Acceptée':'paid','Convertie':'paid','Annulée':'muted','Refusée':'muted','Brouillon':'draft'}[inv.status]||'open';
  return `<span class="doc-status ${cls}">${esc(inv.status)}</span>`;
}

async function businessRequest(body){
  if(bizBusy)return {error:'Une opération est déjà en cours.'};
  if(financeDirty||financeSaving){await flushWeddingSync();if(financeDirty||financeSaving)return {error:'Enregistrez d’abord les modifications en attente de la prestation.'}}
  bizBusy=true;document.body.classList.add('biz-busy');
  try{const data=await apiRequest('business','POST',body);applyFinance(data,!financeDirty&&!financeSaving);return {data}}
  catch(e){return {error:e.message}}
  finally{bizBusy=false;document.body.classList.remove('biz-busy')}
}

/* ---------- Alertes automatiques ---------- */
function alertItemHTML(a){
  const target=a.invoiceId?`data-alert-invoice="${esc(a.invoiceId)}"`:a.weddingId?`data-alert-record="${esc(a.weddingId)}"`:a.go?`data-go="${esc(a.go)}"`:'';
  return `<button type="button" class="alert-item ${a.level}" ${target}><span class="alert-dot" aria-hidden="true"></span><span class="alert-text"><strong>${esc(a.title)}</strong><small>${esc(a.detail)}</small></span><b>${money(a.amount)}</b></button>`;
}
function overviewAlertsHTML(){
  const list=bizAlerts();
  const notify='Notification' in window&&Notification.permission==='default'?'<button type="button" class="secondary smallbtn" id="alertNotify">Recevoir les alertes en notification</button>':'';
  if(!list.length)return `<div class="alerts-card ok"><span class="alert-dot" aria-hidden="true"></span><div><strong>Aucune alerte</strong><small>Factures, paiements clients, prestataires et salaires sont à jour.</small></div>${notify}</div>`;
  const late=list.filter(a=>a.type==='invoice'||a.type==='client').reduce((s,a)=>s+a.amount,0);
  return `<div class="card alerts-card"><div class="row"><div><div class="eyebrow">Alertes automatiques</div><h2>${list.length} point${list.length>1?'s':''} à traiter${late?` · ${money(late)} de paiements clients en retard`:''}</h2></div>${notify}</div><div class="alert-list">${list.slice(0,8).map(alertItemHTML).join('')}</div>${list.length>8?`<details><summary>Voir les ${list.length-8} autres alertes</summary><div class="alert-list">${list.slice(8).map(alertItemHTML).join('')}</div></details>`:''}</div>`;
}
function refreshBusinessAlerts(){
  const list=bizAlerts(),btn=document.querySelector('#mainNav [data-page="overview"]');
  if(btn){btn.querySelector('.nav-badge')?.remove();if(list.length)btn.insertAdjacentHTML('beforeend',`<span class="nav-badge${list.some(a=>a.level==='danger')?' danger':''}" aria-label="${list.length} alertes">${list.length}</span>`)}
  // Notification du navigateur : une fois par jour, ou dès qu'une nouvelle alerte apparaît.
  const signature=today()+':'+list.map(a=>a.type+(a.invoiceId||a.weddingId||'')).join(',');
  if(!list.length||signature===lastAlertSignature||!('Notification' in window)||Notification.permission!=='granted')return;
  lastAlertSignature=signature;
  try{if(localStorage.getItem('thBusinessAlerts')===signature)return;localStorage.setItem('thBusinessAlerts',signature);
    new Notification('TH Photography · '+list.length+' alerte'+(list.length>1?'s':''),{body:list.slice(0,3).map(a=>a.title+' — '+money(a.amount)).join('\n'),icon:'logo-th-photography.jpeg'})}catch(e){}
}

/* ---------- Indicateurs clés ---------- */
function kpiTile(label,value,sub,cls=''){return `<div class="kpi ${cls}"><label>${label}</label><strong>${value}</strong><small>${sub}</small></div>`}
function revenueChart(k){
  const cur=k.revenueByMonth,prev=k.prevRevenueByMonth,max=Math.max(1,...cur,...prev),step=600/12,base=200,range=165;
  const y=v=>base-v/max*range,x=i=>42+i*step+step/2;
  const bars=cur.map((v,i)=>`<g><title>${monthLabels[i]} ${kpiYear} : ${money(v)}</title><rect x="${42+i*step+step*.2}" y="${y(v)}" width="${step*.6}" height="${Math.max(v/max*range,1)}" rx="2"/><text x="${x(i)}" y="222" text-anchor="middle">${monthLabels[i]}</text></g>`).join('');
  const line=prev.some(v=>v>0)?`<polyline class="prev-line" points="${prev.map((v,i)=>x(i)+','+y(v)).join(' ')}"/>${prev.map((v,i)=>`<circle class="prev-dot" cx="${x(i)}" cy="${y(v)}" r="3"><title>${monthLabels[i]} ${Number(kpiYear)-1} : ${money(v)}</title></circle>`).join('')}`:'';
  const growth=k.growthPct===null?'Pas de comparaison possible avec '+(Number(kpiYear)-1)+'.':`${k.growthPct>=0?'+':''}${pctText(k.growthPct)} par rapport à ${Number(kpiYear)-1} sur la même période (${money(k.ytd)} contre ${money(k.prevYtd)}).`;
  return `<div class="card"><h2>Évolution du chiffre d’affaires · ${esc(kpiYear)}</h2><p class="hint">Montant des contrats, classés par date de prestation. ${esc(growth)}</p><div class="chart-legend"><span><i class="lg-bar"></i>${esc(kpiYear)}</span>${line?`<span><i class="lg-line"></i>${Number(kpiYear)-1}</span>`:''}</div><svg class="chart revenue-chart" viewBox="0 0 680 235" role="img" aria-label="Chiffre d’affaires mensuel ${esc(kpiYear)}"><line class="gridline" x1="40" x2="650" y1="${base}" y2="${base}"/><line class="gridline" x1="40" x2="650" y1="${base-range}" y2="${base-range}"/><text x="40" y="${base-range-8}">${money(max)}</text>${bars}${line}</svg><details><summary>Consulter les montants</summary><table><thead><tr><th>Mois</th><th>${esc(kpiYear)}</th><th>${Number(kpiYear)-1}</th></tr></thead><tbody>${monthLabels.map((l,i)=>`<tr><td>${l}</td><td>${money(cur[i])}</td><td>${money(prev[i])}</td></tr>`).join('')}</tbody></table></details></div>`;
}
function overviewKpisHTML(t){
  const k=B.kpis({weddings:db.weddings,expenses:finance.expenses||[],history:finance.history||[],equipment:finance.equipment||[],totals:t,year:kpiYear,today:today()});
  const years=[...new Set([...db.weddings.map(w=>String(w.date||'').slice(0,4)).filter(y=>/^\d{4}$/.test(y)),String(new Date().getFullYear()),kpiYear])].sort().reverse();
  const monthTitle=new Date().toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
  const growth=k.growthPct===null?'CA de l’année':`${k.growthPct>=0?'▲ +':'▼ '}${pctText(k.growthPct)} vs ${Number(kpiYear)-1}`;
  return `<div class="kpi-head"><h2>Indicateurs clés</h2><label>Année <select id="kpiYear">${years.map(y=>`<option ${y===kpiYear?'selected':''}>${y}</option>`).join('')}</select></label></div>
  <div class="kpi-grid">
   ${kpiTile('Marge bénéficiaire',pctText(k.marginPct),k.revenue?`${money(k.profit)} de résultat sur ${money(k.revenue)}`:'Aucune prestation datée sur l’année',k.marginPct!==null&&k.marginPct<0?'neg':'')}
   ${kpiTile('Chiffre d’affaires '+esc(kpiYear),money(k.revenue),growth,k.growthPct!==null&&k.growthPct<0?'neg':'')}
   ${kpiTile('Dépenses du mois',money(k.monthExpenses),'Entreprise et prestations · '+monthTitle)}
   ${kpiTile('Trésorerie disponible',money(k.cash),'Argent disponible à dépenser',k.cash<0?'accent neg':'accent')}
   ${kpiTile('Valeur du matériel',money(k.equipmentValue),`${k.equipmentCount} article${k.equipmentCount>1?'s':''} en inventaire <button type="button" class="linkbtn" data-go="equipment">Gérer</button>`)}
   ${kpiTile('Dettes fournisseurs',money(k.supplierDebt),'Prestataires restant à payer <button type="button" class="linkbtn" data-go="team">Détail</button>',k.supplierDebt?'warn':'')}
  </div>
  <div class="finance-grid">${revenueChart(k)}${chart('Dépenses mensuelles · '+esc(kpiYear),k.expensesByMonth,monthLabels)}</div>`;
}

/* ---------- Document (facture / proforma) ---------- */
function descriptionHTML(text){
  return String(text||'').split('\n').map(l=>{const t=l.trim();if(!t)return '<div class="doc-gap"></div>';if(/^[-•*·]\s*/.test(t))return `<li>${esc(t.replace(/^[-•*·]\s*/,''))}</li>`;return `<p class="${/:\s*$/.test(t)?'doc-sub':''}">${esc(t)}</p>`}).join('').replace(/(<li>.*?<\/li>)+/g,m=>'<ul>'+m+'</ul>');
}
function docContact(b){return [b.address,b.phone,b.email].filter(Boolean)}
function docLegal(b){return [b.registration?'RCCM / N° '+b.registration:'',b.niu?'NIU : '+b.niu:''].filter(Boolean).map(esc).join(' · ')}
function docFooter(b,withMessage=true){const legal=docLegal(b);return `<div class="inv-foot"><div class="inv-foot-row"><strong>${esc(b.companyName)}</strong>${legal?'<span>'+legal+'</span>':''}</div><div class="inv-foot-row">${[b.address,b.phone,b.email,b.website].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('')}</div>${withMessage&&b.footer?`<em>${esc(b.footer)}</em>`:''}</div>`}
// Cachet : PNG léger à fond transparent, encapsulé dans un cadre carré pour qu'il ne soit jamais rogné.
const docStamp=b=>`<span class="inv-cachet"><img src="assets/cachet-th-photography.png?v=2" alt="Cachet ${esc(b.companyName)}" decoding="sync" loading="eager"></span>`;
function invoiceDocHTML(inv){
  const b=billing(),total=B.invoiceTotal(inv),sub=B.invoiceSubtotal(inv),disc=Math.max(0,Number(inv.discount)||0),paid=Math.min(total,Math.max(0,Number(inv.paid)||0)),rest=Math.max(0,total-paid);
  const isPro=inv.kind==='proforma',w=weddingOf(inv.weddingId),emp=inv.employeeId?employeeOf(inv.employeeId)||{name:inv.client,role:''}:null,eventDate=w&&w.date?fmtDate(w.date):'',venue=w&&w.venue?w.venue:'';
  const contact=docContact(b).map(x=>`<span>${esc(x)}</span>`).join(''),legal=docLegal(b);
  const rows=(inv.items||[]).map((l,i)=>`<tr><td class="idx">${String(i+1).padStart(2,'0')}</td><td>${esc(l.label)}</td><td class="num">${Number(l.qty)||0}</td><td class="num">${money(l.unitPrice)}</td><td class="num">${money(B.lineTotal(l))}</td></tr>`).join('');
  const table=`<table class="inv-items"><thead><tr><th class="idx">N°</th><th>Désignation</th><th class="num">Qté</th><th class="num">Prix unitaire</th><th class="num">Montant</th></tr></thead><tbody>${rows||'<tr><td colspan="5" class="empty">—</td></tr>'}</tbody></table>`;
  const totals=`<div class="inv-totals">${disc?`<div class="inv-subline"><span>Sous-total</span><span>${money(sub)}</span></div><div class="inv-subline"><span>Remise</span><span>− ${money(disc)}</span></div>`:''}<div class="inv-net"><span>${isPro?'TOTAL DE L’OFFRE':'NET À PAYER'}</span><strong>${money(total)}</strong></div>${!isPro||paid?`<div class="inv-subline"><span>${isPro?'Acompte reçu':'Avance reçue'}</span><span>${money(paid)}</span></div><div class="inv-subline inv-rest"><span>Reste à payer</span><span>${money(rest)}</span></div>`:''}</div>`;
  const words=`<p class="inv-words">Arrêté${isPro?'e la présente proforma':'e la présente facture'} à la somme de : <strong>${esc(B.amountInWords(total))}</strong> (${money(total)}).</p>`;
  const service=`${inv.title?`<h2 class="inv-service">${esc(inv.title)}</h2>`:''}${inv.description?`<div class="inv-desc">${descriptionHTML(inv.description)}</div>`:''}`;
  const notes=inv.notes?`<div class="inv-notes">${esc(inv.notes).replace(/\n/g,'<br>')}</div>`:'';
  const stamp=isPro?'':docStamp(b),footer=docFooter(b);
  const condList=inv.conditions?descriptionHTML(inv.conditions.split('\n').map(l=>l.trim()&&!/^[-•*·]/.test(l.trim())?'• '+l:l).join('\n')):'';

  // Un seul format pour la facture et la proforma : même mise en page, seuls les libellés changent.
  const status=!isPro&&rest<=0&&total>0?'<span class="inv-paid-badge">PAYÉE</span>':'';
  const fact=(k,v)=>v?`<dt>${k}</dt><dd>${esc(v)}</dd>`:'';
  const sched=isPro?B.paymentSchedule(inv.conditions,total):[];
  const terms=sched.length?`<div class="inv-conditions"><strong>Échéancier de paiement proposé</strong><table class="iv-sched"><tbody>${sched.map(s=>`<tr><td>${esc(s.label)}</td><td class="num">${s.pct} %</td><td class="num"><strong>${money(s.amount)}</strong></td></tr>`).join('')}</tbody></table></div>`:(condList?`<div class="inv-conditions"><strong>Modalités de paiement</strong>${condList}</div>`:'');
  const ref=isPro?`<p class="iv-ref">Ce document est une offre de prix et ne constitue pas une facture. La date est bloquée dès réception de l’acompte.</p><div class="iv-accept"><div class="inv-label">Bon pour accord · client</div><small>Date, nom et signature précédés de la mention « Lu et approuvé »</small></div>`:`<p class="iv-ref">Merci de rappeler la référence <strong>${esc(inv.number||'de la facture')}</strong> lors de votre règlement.</p>`;
  return `<article class="inv-doc inv-facture${isPro?' is-proforma':''}"><div class="inv-sheet">
  <header class="iv-head">
   <div class="iv-logo"><img src="logo-th-photography.jpeg" alt="${esc(b.companyName)}"></div>
   <div class="iv-titlebox"><h1 class="inv-title">${isPro?'Facture proforma':'Facture'}</h1><div class="iv-number">N° <strong>${esc(inv.number||'—')}</strong></div>${status}</div>
  </header>
  <section class="iv-parties">
   <div class="iv-party"><div class="inv-label">Émetteur</div><strong>${esc(b.companyName)}</strong><span class="iv-activity">Photographie · Vidéographie</span>${docContact(b).map(x=>`<span>${esc(x)}</span>`).join('')}</div>
   <div class="iv-party iv-client"><div class="inv-label">${isPro?'Proposé à':'Facturé à'}</div><div class="inv-client">${esc(inv.client)}</div>${inv.clientContact?`<span>${esc(inv.clientContact).replace(/\n/g,'<br>')}</span>`:''}</div>
   <dl class="iv-facts">${fact('Date d’émission',fmtDate(inv.issueDate))}${isPro?fact('Valable jusqu’au',inv.dueDate?fmtDate(inv.dueDate):''):fact('Échéance',inv.dueDate?fmtDate(inv.dueDate):'À réception')}${emp?fact('Destinataire','Employé'+(emp.role?' · '+emp.role:'')):fact('Prestation',w?kindLabel(w):'Prestation')}${fact('Date de l’événement',eventDate||(isPro?'À confirmer':''))}${fact('Lieu',venue)}</dl>
  </section>
  <div class="inv-body">
   ${inv.title||inv.description?`<div class="iv-object"><div class="inv-label">Objet</div><div>${service}</div></div>`:''}
   ${table}
   <div class="iv-summary"><div class="iv-words">${words}</div>${totals}</div>
  </div>
  <div class="iv-bottom">
   <div class="iv-terms">${terms}${notes}${ref}</div>
   ${isPro?'':`<div class="iv-sign">${stamp}<div class="iv-signline">La Direction ${esc(b.companyName)}</div></div>`}
  </div>
  ${footer}
 </div></article>`;
}
/* Une page A4 par document : si le contenu dépasse, il est réduit proportionnellement
   (largeur élargie puis mise à l'échelle) pour tenir exactement sur la feuille. */
function fitDocs(root){
  root.querySelectorAll('.inv-doc').forEach(doc=>{
    const sheet=doc.querySelector('.inv-sheet');if(!sheet)return;
    sheet.style.width='';sheet.style.minHeight='';sheet.style.transform='';doc.classList.remove('inv-fitted');
    const H=doc.clientHeight*0.985;if(!H)return;
    // Hauteur réelle du contenu (sans la hauteur minimale A4), comparée à la feuille.
    const natural=()=>{const m=sheet.style.minHeight;sheet.style.minHeight='0';const h=sheet.scrollHeight;sheet.style.minHeight=m;return h};
    let s=1;
    for(let i=0;i<6;i++){
      const h=natural()*s;if(h<=H)break;
      s=Math.max(0.5,Math.floor(s*H/h*100)/100);
      sheet.style.width=(210/s)+'mm';sheet.style.minHeight=(297/s)+'mm';sheet.style.transform=`scale(${s})`;
      if(s<=0.5)break;
    }
    if(s<1)doc.classList.add('inv-fitted');
  });
}
function whenDocsReady(root){
  const imgs=[...root.querySelectorAll('img')];
  // On attend le chargement ET le décodage complet des images (sinon le cachet peut s'imprimer à moitié).
  const ready=i=>(i.complete&&i.naturalWidth?Promise.resolve():new Promise(r=>{i.addEventListener('load',r,{once:true});i.addEventListener('error',r,{once:true})})).then(()=>i.decode?i.decode().catch(()=>{}):0);
  return Promise.all([document.fonts?.ready||0,...imgs.map(ready)]);
}
function ensurePrintArea(){let a=$('invoicePrintArea');if(!a){a=document.createElement('div');a.id='invoicePrintArea';document.body.appendChild(a)}return a}
// Imprime un ou plusieurs documents (une feuille A4 chacun).
function printDocs(html,docTitle){
  const area=ensurePrintArea();area.innerHTML=html;
  const title=document.title;document.title=docTitle;
  const done=()=>{document.body.classList.remove('printing-invoice');area.innerHTML='';document.title=title;window.removeEventListener('afterprint',done)};
  window.addEventListener('afterprint',done);
  whenDocsReady(area).then(()=>{fitDocs(area);document.body.classList.add('printing-invoice');window.print();setTimeout(()=>{if(document.body.classList.contains('printing-invoice')&&!matchMedia('print').matches)done()},1500)});
}
function printInvoice(inv){printDocs(invoiceDocHTML(inv),docLabel(inv)+' '+(inv.number||'')+' - '+inv.client)}
let docPreview=null;
// Aperçu générique : { title, html, print(), edit() facultatif }
function showDocPreview(p){
  ensureDialogs();docPreview=p;
  $('invPreviewTitle').textContent=p.title;$('invPreviewEdit').hidden=!p.edit;$('invPreviewSend').hidden=!p.send||!window.openSendDialog;
  const page=$('invPreviewPage');page.innerHTML=p.html;$('invoicePreview').showModal();
  fitDocs(page);whenDocsReady(page).then(()=>{if(docPreview===p)fitDocs(page)});
}
function ensureDialogs(){
  if($('invoiceEditor'))return;
  document.body.insertAdjacentHTML('beforeend',`<dialog id="invoiceEditor" class="inv-editor" aria-labelledby="invEditorTitle"></dialog><dialog id="invoicePreview" class="inv-preview" aria-label="Aperçu du document"><div class="inv-preview-bar"><strong id="invPreviewTitle"></strong><div class="page-actions"><button type="button" class="gold" id="invPreviewSend">Envoyer</button><button type="button" class="secondary" id="invPreviewPrint">Imprimer / PDF</button><button type="button" class="secondary" id="invPreviewEdit">Modifier</button><button type="button" class="secondary" id="invPreviewClose">Fermer</button></div></div><div class="inv-preview-page" id="invPreviewPage"></div></dialog>`);
  $('invPreviewClose').onclick=()=>$('invoicePreview').close();
  $('invPreviewPrint').onclick=()=>{if(docPreview)docPreview.print()};
  $('invPreviewSend').onclick=()=>{if(docPreview?.send){$('invoicePreview').close();docPreview.send()}};
  $('invPreviewEdit').onclick=()=>{$('invoicePreview').close();if(docPreview?.edit)docPreview.edit()};
}
function showPreview(inv,fromEditor=false){
  invoiceDraft={...(invoiceDraft||{}),preview:inv};
  const editable=!fromEditor&&allInvoices().some(i=>i.id===inv.id);
  showDocPreview({title:docLabel(inv)+' '+(inv.number||'(numéro automatique)')+' · '+inv.client,html:invoiceDocHTML(inv),print:()=>printInvoice(inv),edit:editable?()=>{if(!$('invoiceEditor').open)openInvoiceEditor(inv.id)}:null,send:editable&&window.sendInvoice?()=>sendInvoice(inv.id):null});
}

/* ---------- Éditeur ---------- */
function newInvoiceFor(w,kind){
  const b=billing(),issue=today(),type=kindOf(w);
  const titles={mariage:'COUVERTURE PHOTO ET VIDÉO DE MARIAGE',evenement:'COUVERTURE PHOTO ET VIDÉO D’ÉVÉNEMENT',shooting:'SÉANCE PHOTO'};
  const delivers=(w.deliverables||[]).map(d=>'• '+d.name).join('\n');
  const description=[w.notes?String(w.notes).trim():'',delivers?'Livrables :\n'+delivers:''].filter(Boolean).join('\n\n');
  return {id:'inv_'+uuid(),weddingId:w.id,kind,number:'',issueDate:issue,dueDate:B.addDays(issue,kind==='proforma'?30:Number(b.dueDays)||0),status:kind==='proforma'?'Envoyée':'Émise',
    client:w.client||'',clientContact:[w.phone,w.venue].filter(Boolean).join('\n'),title:titles[type]||titles.mariage,description,
    items:[{label:(kindLabel(w)+(w.date?' du '+fmtDate(w.date):'')+(w.venue?' · '+w.venue:'')).trim(),qty:1,unitPrice:Math.max(0,Number(w.price)||0)}],
    discount:0,paid:kind==='facture'?Math.max(0,Number(w.deposit)||0):0,conditions:b.conditions,notes:''};
}
function openInvoiceEditor(id,fresh){
  ensureDialogs();
  const inv=fresh||structuredClone(allInvoices().find(i=>i.id===id)||null);if(!inv)return toast('Document introuvable.');
  const w=weddingOf(inv.weddingId),emp=employeeOf(inv.employeeId);
  inv.items=(inv.items||[]).map(l=>({...l}));if(!inv.items.length)inv.items.push({label:'',qty:1,unitPrice:0});
  invoiceDraft={inv,isNew:!!fresh,preview:null};
  const isPro=inv.kind==='proforma',auto=B.nextNumber(allInvoices().filter(i=>i.id!==inv.id),inv.kind,inv.issueDate||today());
  const d=$('invoiceEditor');
  d.innerHTML=`<form id="invForm" method="dialog" novalidate>
   <div class="row inv-editor-head"><div><div class="eyebrow">${esc(w?kindLabel(w)+' · '+w.client:inv.employeeId?'Facture employé · '+(emp?.name||inv.client):'Prestation')}</div><h2 id="invEditorTitle">${fresh?'Nouvelle ':'Modifier la '}${isPro?'proforma':'facture'}</h2></div><button type="button" class="secondary smallbtn" id="invClose" aria-label="Fermer">✕</button></div>
   <div class="fields three">
    <div class="field"><label for="invNumber">Numéro</label><input id="invNumber" readonly aria-readonly="true" value="${esc(inv.number||auto)}" title="Numéro attribué automatiquement"><small class="hint">Attribué automatiquement</small></div>
    <div class="field"><label for="invIssue">Date d’émission</label><input id="invIssue" type="date" required value="${esc(inv.issueDate)}"></div>
    <div class="field"><label for="invDue">${isPro?'Valable jusqu’au':'Échéance de paiement'}</label><input id="invDue" type="date" value="${esc(inv.dueDate||'')}"></div>
   </div>
   <div class="fields">
    <div class="field"><label for="invClient">${inv.employeeId?'Employé *':'Client *'}</label><input id="invClient" required maxlength="300" value="${esc(inv.client)}"></div>
    <div class="field"><label for="invStatus">Statut</label><select id="invStatus">${B.invoiceStatuses[inv.kind].map(s=>`<option ${s===inv.status?'selected':''}>${s}</option>`).join('')}</select></div>
   </div>
   <div class="field"><label for="invContact">Coordonnées ${inv.employeeId?'de l’employé (poste, téléphone…)':'du client (téléphone, adresse…)'}</label><textarea id="invContact" rows="2" maxlength="600">${esc(inv.clientContact||'')}</textarea></div>
   <div class="field"><label for="invTitle">Intitulé de la prestation</label><input id="invTitle" maxlength="300" value="${esc(inv.title||'')}" placeholder="${inv.employeeId?'REMBOURSEMENT DE MATÉRIEL / AVANCE SUR SALAIRE':'COUVERTURE PHOTO ET VIDÉO DE MARIAGE'}"></div>
   <div class="field"><label for="invDesc">Détails de l’offre</label><textarea id="invDesc" rows="7" maxlength="6000" placeholder="Une ligne par élément. Commencez par « • » ou « - » pour une puce, terminez par « : » pour un sous-titre.">${esc(inv.description||'')}</textarea></div>
   <h3>Lignes du document</h3>
   <div class="inv-lines" id="invLines"></div>
   <button type="button" class="secondary smallbtn" id="invAddLine">+ Ajouter une ligne</button>
   <div class="fields three inv-amounts">
    <div class="field"><label for="invDiscount">Remise (FCFA)</label><input id="invDiscount" type="number" min="0" step="1" value="${Number(inv.discount)||0}"></div>
    <div class="field"><label for="invPaid">Avance reçue (FCFA)</label><input id="invPaid" type="number" min="0" step="1" value="${Number(inv.paid)||0}">${w?`<button type="button" class="linkbtn" id="invUseDeposit">Reprendre l’encaissé de la prestation (${money(w.deposit)})</button>`:''}</div>
    <div class="summary inv-live" id="invLive"></div>
   </div>
   <div class="fields">
    <div class="field"><label for="invConditions">Modalités de paiement</label><textarea id="invConditions" rows="4" maxlength="3000">${esc(inv.conditions||'')}</textarea></div>
    <div class="field"><label for="invNotes">Note (facultatif)</label><textarea id="invNotes" rows="4" maxlength="3000">${esc(inv.notes||'')}</textarea></div>
   </div>
   <p class="form-error" id="invError" role="alert"></p>
   <div class="actions inv-editor-actions"><button type="button" class="secondary" id="invCancel">Annuler</button><button type="button" class="secondary" id="invPreviewBtn">Aperçu</button><button type="button" class="secondary" id="invPrintBtn">Imprimer / PDF</button><button type="submit" class="gold" id="invSave">Enregistrer</button></div>
  </form>`;
  renderInvoiceLines();
  const close=()=>{d.close()};
  $('invClose').onclick=close;$('invCancel').onclick=close;
  $('invAddLine').onclick=()=>{readInvoiceForm();invoiceDraft.inv.items.push({label:'',qty:1,unitPrice:0});renderInvoiceLines();$('invLines').querySelector('.inv-line-row:last-child input')?.focus()};
  if($('invUseDeposit'))$('invUseDeposit').onclick=()=>{$('invPaid').value=Math.max(0,Number(w.deposit)||0);updateInvoiceLive()};
  $('invLines').oninput=updateInvoiceLive;$('invDiscount').oninput=updateInvoiceLive;$('invPaid').oninput=updateInvoiceLive;
  $('invLines').onclick=e=>{const b=e.target.closest('[data-del-line]');if(!b)return;readInvoiceForm();invoiceDraft.inv.items.splice(Number(b.dataset.delLine),1);if(!invoiceDraft.inv.items.length)invoiceDraft.inv.items.push({label:'',qty:1,unitPrice:0});renderInvoiceLines()};
  $('invIssue').onchange=()=>{const n=B.nextNumber(allInvoices().filter(i=>i.id!==inv.id),inv.kind,$('invIssue').value||today());if(!inv.number)$('invNumber').value=n};
  $('invPreviewBtn').onclick=()=>{const v=readInvoiceForm();showPreview(v,true)};
  $('invPrintBtn').onclick=()=>{const v=readInvoiceForm();printInvoice(v)};
  $('invForm').onsubmit=async e=>{e.preventDefault();await saveInvoiceForm()};
  d.showModal();$('invClient').focus();
}
function renderInvoiceLines(){
  const items=invoiceDraft.inv.items;
  $('invLines').innerHTML=`<div class="inv-line-row inv-line-head"><span>Désignation</span><span>Qté</span><span>Prix unitaire</span><span>Montant</span><span></span></div>`+items.map((l,i)=>`<div class="inv-line-row"><input aria-label="Désignation ligne ${i+1}" data-line="${i}" data-k="label" maxlength="600" value="${esc(l.label)}" placeholder="${invoiceDraft.inv.employeeId?'Ex. Réparation objectif 24-70 mm':'Pack photo & vidéo'}"><input aria-label="Quantité ligne ${i+1}" data-line="${i}" data-k="qty" type="number" min="1" step="1" value="${Number(l.qty)||1}"><input aria-label="Prix unitaire ligne ${i+1}" data-line="${i}" data-k="unitPrice" type="number" min="0" step="1" value="${Number(l.unitPrice)||0}"><strong data-line-total="${i}">${money(B.lineTotal(l))}</strong><button type="button" class="secondary smallbtn" data-del-line="${i}" aria-label="Supprimer la ligne ${i+1}">✕</button></div>`).join('');
  updateInvoiceLive();
}
function readInvoiceForm(){
  const inv=invoiceDraft.inv;
  inv.items=inv.items.map((l,i)=>{const get=k=>$('invLines').querySelector(`[data-line="${i}"][data-k="${k}"]`)?.value;return {label:(get('label')??l.label).trim?.()??'',qty:Math.round(Number(get('qty')??l.qty)||0),unitPrice:Math.round(Number(get('unitPrice')??l.unitPrice)||0)}});
  Object.assign(inv,{number:$('invNumber').value||inv.number||'',issueDate:$('invIssue').value,dueDate:$('invDue').value||null,client:$('invClient').value.trim(),status:$('invStatus').value,clientContact:$('invContact').value,title:$('invTitle').value,description:$('invDesc').value,discount:Math.round(Number($('invDiscount').value)||0),paid:Math.round(Number($('invPaid').value)||0),conditions:$('invConditions').value,notes:$('invNotes').value});
  return {...inv,items:inv.items.map(l=>({...l}))};
}
function updateInvoiceLive(){
  if(!$('invLive'))return;
  const items=invoiceDraft.inv.items.map((l,i)=>{const get=k=>Number($('invLines').querySelector(`[data-line="${i}"][data-k="${k}"]`)?.value)||0;const x={qty:get('qty'),unitPrice:get('unitPrice')};const cell=$('invLines').querySelector(`[data-line-total="${i}"]`);if(cell)cell.textContent=money(B.lineTotal(x));return x});
  const discount=Number($('invDiscount').value)||0,paid=Number($('invPaid').value)||0,total=B.invoiceTotal({items,discount});
  $('invLive').innerHTML=`<div class="summaryline"><span>Net à payer</span><strong>${money(total)}</strong></div><div class="summaryline"><span>Avance</span><strong>${money(paid)}</strong></div><div class="summaryline ${paid>total?'loss':''}"><span>Reste</span><strong>${money(Math.max(0,total-paid))}</strong></div>`;
}
async function saveInvoiceForm(){
  const v=readInvoiceForm(),err=$('invError');err.textContent='';
  if(!v.client)return err.textContent=v.employeeId?'Indiquez le nom de l’employé.':'Indiquez le nom du client.';
  if(!v.issueDate)return err.textContent='Indiquez la date d’émission.';
  if(v.items.some(l=>!l.label))return err.textContent='Chaque ligne doit avoir une désignation.';
  if(v.items.some(l=>l.qty<1))return err.textContent='La quantité doit être d’au moins 1.';
  const total=B.invoiceTotal(v);
  if(v.paid>total)return err.textContent='L’avance ne peut pas dépasser le net à payer.';
  if(v.kind==='facture'&&v.status==='Émise'&&total>0&&v.paid>=total)v.status='Payée';
  $('invSave').disabled=true;$('invSave').textContent='Enregistrement…';
  const r=await businessRequest({action:'invoice',...v});
  if(!$('invSave'))return;$('invSave').disabled=false;$('invSave').textContent='Enregistrer';
  if(r.error)return err.textContent=r.error;
  const saved=allInvoices().find(i=>i.id===v.id);
  $('invoiceEditor').close();toast(docLabel(v)+' '+(saved?.number||'')+' enregistrée.');
}

/* ---------- Actions communes ---------- */
async function convertProforma(id){
  const p=allInvoices().find(i=>i.id===id);if(!p)return;
  if(!confirm(`Transformer la proforma ${p.number} en facture ? Une nouvelle facture numérotée sera créée.`))return;
  const newId='inv_'+uuid(),r=await businessRequest({action:'convert',id,newId,issueDate:today()});
  if(r.error)return toast(r.error);
  const f=allInvoices().find(i=>i.id===newId);toast('Facture '+(f?.number||'')+' créée à partir de la proforma.');if(f)openInvoiceEditor(f.id);
}
async function deleteInvoice(id){
  const inv=allInvoices().find(i=>i.id===id);if(!inv)return;
  if(!confirm(`Supprimer la ${docLabel(inv).toLowerCase()} ${inv.number} ?${inv.kind==='facture'&&inv.status!=='Brouillon'?' Pour une facture déjà remise au client, préférez le statut « Annulée ».':''} La suppression reste dans l’historique.`))return;
  const r=await businessRequest({action:'invoice-delete',id});if(r.error)toast(r.error);else toast('Document supprimé.');
}
function invoiceRowsHTML(list,showWedding){
  if(!list.length)return `<tr><td colspan="${showWedding?9:8}" class="muted">Aucun document pour le moment.</td></tr>`;
  return list.map(i=>{const w=weddingOf(i.weddingId);return `<tr class="${B.invoiceOverdue(i,today())?'row-late':''}"><td><strong>${esc(i.number)}</strong></td><td>${esc(docLabel(i))}</td>${showWedding?`<td>${esc(i.client)}${w?`<br><small class="hint">${esc(kindLabel(w))} · ${esc(fmtDate(w.date))}</small>`:i.employeeId?'<br><small class="hint">Employé</small>':''}</td>`:''}<td>${esc(fmtDate(i.issueDate))}</td><td>${i.dueDate?esc(fmtDate(i.dueDate)):'—'}</td><td>${money(i.total)}</td><td>${money(B.invoiceBalance(i))}</td><td>${statusBadge(i)}</td><td class="doc-actions"><button type="button" class="gold smallbtn" data-inv-send="${esc(i.id)}">Envoyer</button><button type="button" class="secondary smallbtn" data-inv-edit="${esc(i.id)}">Modifier</button><button type="button" class="secondary smallbtn" data-inv-preview="${esc(i.id)}">Aperçu</button><button type="button" class="secondary smallbtn" data-inv-print="${esc(i.id)}">PDF</button>${i.kind==='proforma'&&i.status!=='Convertie'&&i.status!=='Refusée'?`<button type="button" class="gold smallbtn" data-inv-convert="${esc(i.id)}">→ Facture</button>`:''}<button type="button" class="secondary smallbtn danger-text" data-inv-delete="${esc(i.id)}" aria-label="Supprimer ${esc(i.number)}">Supprimer</button></td></tr>`}).join('');
}
const tableHead=showWedding=>`<thead><tr><th>N°</th><th>Type</th>${showWedding?'<th>Client / prestation</th>':''}<th>Date</th><th>Échéance</th><th>Net à payer</th><th>Reste</th><th>Statut</th><th></th></tr></thead>`;
function startNewDoc(weddingId,kind){
  const w=weddingOf(weddingId);if(!w)return toast('Choisissez une prestation.');
  if(!financeReady)return toast('Attendez la synchronisation des dossiers.');
  openInvoiceEditor(null,newInvoiceFor(w,kind));
}
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-inv-edit],[data-inv-preview],[data-inv-print],[data-inv-send],[data-inv-convert],[data-inv-delete],[data-new-doc],[data-alert-invoice],[data-alert-record],[data-eq-edit],[data-eq-delete],#alertNotify');
  if(!t||bizBusy)return;
  const d=t.dataset,find=id=>allInvoices().find(i=>i.id===id);
  if(d.invEdit)openInvoiceEditor(d.invEdit);
  else if(d.alertInvoice)openInvoiceEditor(d.alertInvoice);
  else if(d.alertRecord)openWedding(d.alertRecord);
  else if(d.invPreview){const i=find(d.invPreview);if(i)showPreview(i)}
  else if(d.invPrint){const i=find(d.invPrint);if(i)printInvoice(i)}
  else if(d.invSend)sendInvoice(d.invSend);
  else if(d.invConvert)convertProforma(d.invConvert);
  else if(d.invDelete)deleteInvoice(d.invDelete);
  else if(d.newDoc)startNewDoc(d.weddingId||($('newDocWedding')?.value)||currentId,d.newDoc);
  else if(d.eqEdit){editingEquipment=d.eqEdit;renderFinancePage();$('eqName')?.focus()}
  else if(d.eqDelete)deleteEquipment(d.eqDelete);
  else if(t.id==='alertNotify')Notification.requestPermission().then(()=>{lastAlertSignature='';refreshBusinessAlerts();renderFinancePage()});
});

/* ---------- Onglet de la prestation ---------- */
function renderWeddingInvoices(){
  const box=$('weddingInvoices'),w=current();if(!box||!w)return;
  if(!financeReady){box.innerHTML='<h2>Factures & proformas</h2><p class="muted">Chargement des documents…</p>';return}
  const list=allInvoices().filter(i=>i.weddingId===w.id).sort((a,b)=>b.issueDate.localeCompare(a.issueDate)||b.number.localeCompare(a.number));
  const factures=list.filter(i=>i.kind==='facture'&&i.status!=='Annulée'&&i.status!=='Brouillon');
  const billed=factures.reduce((s,i)=>s+i.total,0),due=factures.reduce((s,i)=>s+B.invoiceBalance(i),0);
  box.innerHTML=`<div class="row"><div><h2>Factures & proformas</h2><div class="hint">Créez des documents pré-remplis avec les informations de la ${esc(kindLabel(w).toLowerCase())}, modifiez-les librement puis imprimez-les, enregistrez-les en PDF ou envoyez-les au client.</div></div><div class="page-actions"><button type="button" class="secondary" data-new-doc="proforma" data-wedding-id="${esc(w.id)}">+ Proforma</button><button type="button" class="gold" data-new-doc="facture" data-wedding-id="${esc(w.id)}">+ Facture</button></div></div>
  <div class="stats" style="margin-top:16px"><div class="stat"><label>Contrat</label><strong>${money(w.price)}</strong></div><div class="stat"><label>Facturé</label><strong>${money(billed)}</strong></div><div class="stat"><label>Reste dû sur factures</label><strong>${money(due)}</strong></div></div>
  <div class="tablewrap"><table>${tableHead(false)}<tbody>${invoiceRowsHTML(list,false)}</tbody></table></div>`;
}
const bizRenderDetail=renderDetail;
renderDetail=function(){bizRenderDetail.apply(this,arguments);renderWeddingInvoices()};

/* ---------- Page Factures et proformas ---------- */
function renderInvoicesPage(v){
  const list=allInvoices(),year=today().slice(0,4),now=today();
  const yearFactures=list.filter(i=>i.kind==='facture'&&!['Annulée','Brouillon'].includes(i.status)&&i.issueDate.startsWith(year));
  const late=list.filter(i=>B.invoiceOverdue(i,now)),pending=list.filter(i=>i.kind==='proforma'&&i.status==='Envoyée');
  const q=invoiceFilter.q.toLowerCase();
  const rows=list.filter(i=>(!invoiceFilter.kind||i.kind===invoiceFilter.kind)&&(!invoiceFilter.status||(invoiceFilter.status==='late'?B.invoiceOverdue(i,now):i.status===invoiceFilter.status))&&(!q||[i.number,i.client,i.title].join(' ').toLowerCase().includes(q)));
  const b=billing(),statuses=[...new Set(Object.values(B.invoiceStatuses).flat())];
  const weddings=db.weddings.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  v.innerHTML=heading('Factures et proformas','Créez une facture ou une proforma modifiable pour chaque mariage, événement ou shooting. Les factures échues non payées déclenchent une alerte automatique.','05')+
  `<div class="finance-stats">${stat('Facturé en '+year,yearFactures.reduce((s,i)=>s+i.total,0),yearFactures.length+' facture'+(yearFactures.length>1?'s':''))}${stat('Encaissé sur factures',yearFactures.reduce((s,i)=>s+Math.min(i.total,i.paid),0),'Avances indiquées sur les factures')}${stat('Reste à encaisser',yearFactures.reduce((s,i)=>s+B.invoiceBalance(i),0),pending.length?pending.length+' proforma'+(pending.length>1?'s':'')+' en attente de réponse':'Factures émises de l’année')}${stat('Factures en retard',late.reduce((s,i)=>s+B.invoiceBalance(i),0),late.length?late.length+' facture'+(late.length>1?'s':'')+' échue'+(late.length>1?'s':''):'Aucune facture en retard',true)}</div>
  <div class="card new-doc-card"><h2>Nouveau document</h2>${weddings.length?`<div class="new-doc-row"><label class="field">Prestation<select id="newDocWedding">${weddings.map(w=>`<option value="${esc(w.id)}" ${w.id===currentId?'selected':''}>${esc(w.client||'Sans nom')} · ${esc(kindLabel(w))} · ${esc(fmtDate(w.date))}</option>`).join('')}</select></label><button type="button" class="secondary" data-new-doc="proforma">+ Proforma</button><button type="button" class="gold" data-new-doc="facture">+ Facture</button></div>`:'<p class="muted">Créez d’abord une prestation dans « Mes prestations ».</p>'}</div>
  <div class="card"><div class="filters"><label>Rechercher<input id="invSearch" value="${esc(invoiceFilter.q)}" placeholder="N°, client, intitulé…"></label><label>Type<select id="invKindFilter"><option value="">Tous</option><option value="facture" ${invoiceFilter.kind==='facture'?'selected':''}>Factures</option><option value="proforma" ${invoiceFilter.kind==='proforma'?'selected':''}>Proformas</option></select></label><label>Statut<select id="invStatusFilter"><option value="">Tous</option><option value="late" ${invoiceFilter.status==='late'?'selected':''}>En retard</option>${statuses.map(s=>`<option ${invoiceFilter.status===s?'selected':''}>${s}</option>`).join('')}</select></label></div><div class="tablewrap"><table>${tableHead(true)}<tbody>${invoiceRowsHTML(rows,true)}</tbody></table></div></div>
  ${window.receiptsCardHTML&&financeReady?receiptsCardHTML({limit:12}):''}
  ${window.vendorReceiptsCardHTML&&financeReady?vendorReceiptsCardHTML({limit:12}):''}
  <details class="card billing-card"><summary><strong>Coordonnées imprimées sur les documents</strong> <span class="hint">· ${esc(b.companyName)} · ${esc(b.phone)}</span></summary><form id="billingForm" class="finance-form"><div class="fields"><div class="field"><label for="bilName">Nom de l’entreprise *</label><input id="bilName" required maxlength="300" value="${esc(b.companyName)}"></div><div class="field"><label for="bilAddress">Ville / adresse</label><input id="bilAddress" maxlength="300" value="${esc(b.address)}"></div><div class="field"><label for="bilPhone">Téléphone</label><input id="bilPhone" maxlength="300" value="${esc(b.phone)}"></div><div class="field"><label for="bilEmail">E-mail</label><input id="bilEmail" maxlength="300" value="${esc(b.email)}"></div><div class="field"><label for="bilReg">N° d’immatriculation</label><input id="bilReg" maxlength="300" value="${esc(b.registration)}"></div><div class="field"><label for="bilNiu">NIU</label><input id="bilNiu" maxlength="300" value="${esc(b.niu)}"></div><div class="field"><label for="bilWeb">Site internet</label><input id="bilWeb" maxlength="300" value="${esc(b.website)}"></div><div class="field"><label for="bilDue">Délai de paiement des factures (jours)</label><input id="bilDue" type="number" min="0" max="365" step="1" value="${Number(b.dueDays)||0}"></div></div><div class="fields"><div class="field"><label for="bilConditions">Modalités de paiement par défaut</label><textarea id="bilConditions" rows="4" maxlength="3000">${esc(b.conditions)}</textarea></div><div class="field"><label for="bilFooter">Message de bas de page</label><textarea id="bilFooter" rows="4" maxlength="300">${esc(b.footer)}</textarea></div></div><p class="form-error" id="billingError" role="alert"></p><div class="actions"><button class="gold" id="billingSave">Enregistrer les coordonnées</button></div></form></details>`;
}

/* ---------- Page Matériel ---------- */
function estimateValue(price,date){if(!price||!date)return price||0;const years=(Date.parse(today())-Date.parse(date))/(365.25*864e5);return Math.max(0,Math.round(price*Math.max(0,1-years/5)))}
function renderEquipmentPage(v){
  const items=(finance.equipment||[]).slice().sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
  const active=items.filter(e=>e.status!=='Vendu'&&e.status!=='Perdu / volé');
  const value=active.reduce((s,e)=>s+e.currentValue,0),bought=active.reduce((s,e)=>s+e.purchasePrice,0);
  const ed=items.find(e=>e.id===editingEquipment)||null;if(!ed)editingEquipment=null;
  const byCat=[...active.reduce((m,e)=>m.set(e.category||'Autre',(m.get(e.category||'Autre')||0)+e.currentValue),new Map())].sort((a,b)=>b[1]-a[1]);
  v.innerHTML=heading('Matériel','Inventaire de vos appareils et accessoires. La valeur actuelle de chaque article alimente l’indicateur « Valeur du matériel » du tableau de bord.','10')+
  `<div class="finance-stats">${stat('Valeur actuelle du matériel',value,active.length+' article'+(active.length>1?'s':'')+' en inventaire',true)}${stat('Valeur d’achat',bought,'Prix payés à l’achat')}${stat('Dépréciation',Math.max(0,bought-value),bought?Math.round(Math.max(0,bought-value)/bought*100)+' % de la valeur d’achat':'—')}<div class="stat"><label>En réparation / hors service</label><strong>${items.filter(e=>e.status==='En réparation'||e.status==='Hors service').length}</strong><small>Articles indisponibles</small></div></div>
  <div class="finance-grid"><div class="card"><h2>Inventaire</h2><div class="tablewrap"><table><thead><tr><th>Article</th><th>Catégorie</th><th>Achat</th><th>Prix d’achat</th><th>Valeur actuelle</th><th>Statut</th><th></th></tr></thead><tbody>${items.map(e=>`<tr class="${e.status==='Vendu'||e.status==='Perdu / volé'?'row-muted':''}"><td><strong>${esc(e.name)}</strong>${e.serial?`<br><small class="hint">N° ${esc(e.serial)}</small>`:''}${e.notes?`<br><small class="hint">${esc(e.notes)}</small>`:''}</td><td>${esc(e.category||'—')}</td><td>${e.purchaseDate?esc(fmtDate(e.purchaseDate)):'—'}</td><td>${money(e.purchasePrice)}</td><td><strong>${money(e.currentValue)}</strong></td><td>${esc(e.status)}</td><td class="doc-actions"><button type="button" class="secondary smallbtn" data-eq-edit="${esc(e.id)}">Modifier</button><button type="button" class="secondary smallbtn danger-text" data-eq-delete="${esc(e.id)}" aria-label="Supprimer ${esc(e.name)}">Supprimer</button></td></tr>`).join('')||'<tr><td colspan="7" class="muted">Ajoutez votre premier appareil avec le formulaire.</td></tr>'}</tbody></table></div>${byCat.length?`<h3 style="margin-top:20px">Valeur par catégorie</h3><div class="summary">${byCat.map(([c,n])=>`<div class="summaryline"><span>${esc(c)}</span><strong>${money(n)}</strong></div>`).join('')}</div>`:''}</div>
  <div class="card"><h2>${ed?'Modifier '+esc(ed.name):'Ajouter du matériel'}</h2><form id="equipmentForm" class="finance-form"><div class="field"><label for="eqName">Nom de l’article *</label><input id="eqName" required maxlength="200" value="${esc(ed?.name||'')}" placeholder="Sony A7 III"></div><div class="fields"><div class="field"><label for="eqCategory">Catégorie</label><select id="eqCategory">${[...new Set([...equipmentCategories,ed?.category].filter(Boolean))].map(c=>`<option ${c===(ed?.category||'Boîtier photo')?'selected':''}>${esc(c)}</option>`).join('')}</select></div><div class="field"><label for="eqSerial">N° de série</label><input id="eqSerial" maxlength="120" value="${esc(ed?.serial||'')}"></div><div class="field"><label for="eqDate">Date d’achat</label><input id="eqDate" type="date" value="${esc(ed?.purchaseDate||'')}"></div><div class="field"><label for="eqPrice">Prix d’achat (FCFA)</label><input id="eqPrice" type="number" min="0" step="1" value="${ed?ed.purchasePrice:''}"></div><div class="field"><label for="eqValue">Valeur actuelle (FCFA) *</label><input id="eqValue" type="number" min="0" step="1" required value="${ed?ed.currentValue:''}"><button type="button" class="linkbtn" id="eqEstimate">Estimer (amortissement sur 5 ans)</button></div><div class="field"><label for="eqStatus">Statut</label><select id="eqStatus">${equipmentStatusList.map(s=>`<option ${s===(ed?.status||'En service')?'selected':''}>${s}</option>`).join('')}</select></div></div><div class="field"><label for="eqNotes">Notes</label><textarea id="eqNotes" rows="2" maxlength="2000">${esc(ed?.notes||'')}</textarea></div><p class="form-error" id="eqError" role="alert"></p><div class="actions">${ed?'<button type="button" class="secondary" id="eqCancel">Annuler</button>':''}<button class="gold" id="eqSave">${ed?'Enregistrer':'Ajouter à l’inventaire'}</button></div><p class="hint">Pour enregistrer l’achat comme une dépense, ajoutez-le aussi dans « Gestion des dépenses » (catégorie Matériel photographique ou vidéo).</p></form></div></div>`;
}
async function deleteEquipment(id){
  const e=(finance.equipment||[]).find(x=>x.id===id);if(!e||!confirm(`Retirer « ${e.name} » de l’inventaire ? Pour un article vendu, préférez le statut « Vendu ».`))return;
  const r=await businessRequest({action:'equipment-delete',id});if(r.error)toast(r.error);else{if(editingEquipment===id)editingEquipment=null;toast('Article retiré de l’inventaire.')}
}

/* ---------- Liaisons après chaque rendu de page ---------- */
function bindBusiness(){
  if($('kpiYear'))$('kpiYear').onchange=()=>{kpiYear=$('kpiYear').value;renderFinancePage()};
  if($('invSearch')){
    let timer;$('invSearch').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{invoiceFilter.q=$('invSearch').value;const pos=$('invSearch').selectionStart;renderFinancePage();$('invSearch').focus();$('invSearch').setSelectionRange(pos,pos)},250)};
    $('invKindFilter').onchange=()=>{invoiceFilter.kind=$('invKindFilter').value;renderFinancePage()};
    $('invStatusFilter').onchange=()=>{invoiceFilter.status=$('invStatusFilter').value;renderFinancePage()};
  }
  if($('billingForm'))$('billingForm').onsubmit=async e=>{e.preventDefault();$('billingError').textContent='';const body={action:'billing',companyName:$('bilName').value.trim(),address:$('bilAddress').value.trim(),phone:$('bilPhone').value.trim(),email:$('bilEmail').value.trim(),registration:$('bilReg').value.trim(),niu:$('bilNiu').value.trim(),website:$('bilWeb').value.trim(),dueDays:Math.round(Number($('bilDue').value)||0),conditions:$('bilConditions').value.trim(),footer:$('bilFooter').value.trim()};if(!body.companyName){$('billingError').textContent='Indiquez le nom de l’entreprise.';return}const r=await businessRequest(body);if(r.error){if($('billingError'))$('billingError').textContent=r.error}else toast('Coordonnées de facturation enregistrées.')};
  if($('equipmentForm')){
    $('eqEstimate').onclick=()=>{const p=Math.round(Number($('eqPrice').value)||0);if(!p){$('eqError').textContent='Indiquez d’abord le prix d’achat.';return}$('eqValue').value=estimateValue(p,$('eqDate').value)};
    if($('eqCancel'))$('eqCancel').onclick=()=>{editingEquipment=null;renderFinancePage()};
    $('equipmentForm').onsubmit=async e=>{e.preventDefault();$('eqError').textContent='';const body={action:'equipment',id:editingEquipment||'eq_'+uuid(),name:$('eqName').value.trim(),category:$('eqCategory').value,serial:$('eqSerial').value.trim(),purchaseDate:$('eqDate').value||null,purchasePrice:Math.round(Number($('eqPrice').value)||0),currentValue:$('eqValue').value===''?NaN:Math.round(Number($('eqValue').value)),status:$('eqStatus').value,notes:$('eqNotes').value.trim()};
      if(!body.name){$('eqError').textContent='Indiquez le nom de l’article.';return}
      if(!Number.isSafeInteger(body.currentValue)||body.currentValue<0){$('eqError').textContent='Indiquez la valeur actuelle (montant entier).';return}
      const wasEditing=!!editingEquipment;const r=await businessRequest(body);if(r.error){if($('eqError'))$('eqError').textContent=r.error;return}editingEquipment=null;renderFinancePage();toast(wasEditing?'Article modifié.':'Article ajouté à l’inventaire.')};
  }
}
