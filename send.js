/* Envoi des documents et reçus de paiement des prestataires.
   - Factures et proformas : « Envoyer » crée un lien de consultation du document, figé au moment de l'envoi,
     puis prépare le message pour WhatsApp, SMS ou e-mail.
   - Reçus : aucun lien. Le reçu est converti en PDF dans le navigateur et envoyé directement en pièce jointe
     (partage du téléphone vers WhatsApp, e-mail…) ; sur ordinateur, le PDF est téléchargé pour être joint.
   - Le destinataire se choisit librement : client, prestataire, employé ou toute autre personne.
   Chargé après vendors.js et avant finance.js. */
const vendorReceipts=()=>finance.vendorReceipts||[];
const payMethods=['Espèces','Mobile Money','Orange Money','Virement bancaire','Chèque','Non précisé'];

/* ---------- Document du reçu prestataire (original + duplicata) ---------- */
function vendorReceiptCopy(r,b,copy){
  const w=r.weddingId?weddingOf(r.weddingId):null,legal=docLegal(b);
  const event=w?kindLabel(w)+(w.client?' · '+w.client:'')+(w.date?' du '+fmtDate(w.date):'')+(w.venue?' · '+w.venue:''):'';
  return `<section class="rc-copy">
   <header class="rc-head">
    <div class="rc-brand"><div class="rc-logo"><img src="logo-th-photography.jpeg" alt="${esc(b.companyName)}"></div><div class="rc-company"><strong>${esc(b.companyName)}</strong><span class="rc-activity">Photographie · Vidéographie</span>${docContact(b).map(x=>`<span>${esc(x)}</span>`).join('')}${legal?`<span class="rc-legal">${legal}</span>`:''}</div></div>
    <div class="rc-titlebox"><div class="rc-copytag">${copy==='original'?'Original · exemplaire du prestataire':'Duplicata · exemplaire de l’entreprise'}</div><h1 class="inv-title">Reçu de paiement</h1><div class="rc-number">N° <strong>${esc(r.number)}</strong></div></div>
   </header>
   <dl class="rc-meta"><div><dt>Date du paiement</dt><dd>${esc(fmtDate(r.date))}</dd></div><div><dt>Nature</dt><dd>Prestataire</dd></div><div><dt>Fonction</dt><dd>${esc(r.role||'—')}</dd></div><div><dt>Mode de paiement</dt><dd>${esc(r.paymentMethod||'Non précisé')}</dd></div></dl>
   <div class="rc-main">
    <div class="rc-text">
     <p>Je soussigné(e) <strong>${esc(r.person)}</strong>${r.role?`, <span>${esc(r.role.toLowerCase())}</span>`:''} intervenant comme prestataire, reconnais avoir reçu de <strong>${esc(b.companyName)}</strong> la somme de :</p>
     <p class="rc-words">${esc(B.amountInWords(r.amount))}</p>
     <dl class="rc-lines"><dt>Motif</dt><dd>${esc(r.purpose||'Paiement de prestation')}</dd>${event?`<dt>Prestation</dt><dd>${esc(event)}</dd>`:''}${r.notes?`<dt>Détail</dt><dd>${esc(r.notes)}</dd>`:''}${r.phone?`<dt>Téléphone</dt><dd>${esc(r.phone)}</dd>`:''}</dl>
    </div>
    <div class="rc-amount"><span>Montant reçu</span><strong>${money(r.amount)}</strong><em class="rc-paid">PAYÉ</em></div>
   </div>
   <div class="rc-signs">
    <div class="rc-sign"><div class="inv-label">Pour l’entreprise</div>${docStamp(b)}<div class="rc-signline">La Direction · ${esc(b.companyName)}</div></div>
    <div class="rc-sign"><div class="inv-label">Le prestataire</div><small>Mention manuscrite « Reçu pour acquit », date et signature</small><div class="rc-signline">${esc(r.person)}</div></div>
   </div>
   <p class="rc-foot">Fait à ${esc(receiptCity(b))}, le ${esc(fmtDate(r.date))} · Reçu n° ${esc(r.number)} · ${esc(b.companyName)}${b.phone?' · '+esc(b.phone):''}</p>
  </section>`;
}
function vendorReceiptHTML(r){const b=billing();return `<article class="inv-doc inv-receipt"><div class="inv-sheet">${vendorReceiptCopy(r,b,'original')}<div class="rc-cut" aria-hidden="true"><span>✂ Découper ici</span></div>${vendorReceiptCopy(r,b,'duplicata')}</div></article>`}
const vendorReceiptTitle=r=>'Reçu de paiement '+r.number+' - '+r.person;
function previewVendorReceipt(id){
  const r=vendorReceipts().find(x=>x.id===id);if(!r)return toast('Reçu introuvable.');
  showDocPreview({title:vendorReceiptTitle(r).replace(' - ',' · '),html:vendorReceiptHTML(r),print:()=>printDocs(vendorReceiptHTML(r),vendorReceiptTitle(r)),edit:()=>openVendorReceiptEditor(r.id),send:()=>sendVendorReceipt(r.id)});
}

/* ---------- Saisie d'un reçu prestataire ---------- */
// Montant déjà couvert par des reçus pour ce prestataire et cette prestation.
function receiptedFor(name,weddingId){return vendorReceipts().filter(r=>vendorKey(r.person)===vendorKey(name)&&(r.weddingId||'')===(weddingId||'')).reduce((s,r)=>s+r.amount,0)}
function vendorPurpose(role,w){return 'Paiement de la prestation'+(role?' de '+role.toLowerCase():'')+(w?' · '+kindLabel(w)+(w.client?' '+w.client:''):'')}
// Pré-remplit un reçu à partir d'une ligne prestataire d'une prestation : le montant proposé est ce qui a été payé
// et n'a pas encore fait l'objet d'un reçu.
function receiptDraftFromLine(w,v){
  const c=vendorContactByName(v.name),left=Math.max(0,(Number(v.paid)||0)-receiptedFor(v.name,w.id));
  return {person:v.name||'',phone:v.phone||c?.phone||'',role:v.role||c?.role||'',weddingId:w.id,amount:left||Number(v.paid)||0,purpose:vendorPurpose(v.role,w)};
}
function openVendorReceiptEditor(id,draft){
  if(!financeReady)return toast('Attendez la synchronisation des dossiers.');
  ensureDialogs();
  let d=$('vrEditor');if(!d){document.body.insertAdjacentHTML('beforeend','<dialog id="vrEditor" class="inv-editor" aria-labelledby="vrTitle"></dialog>');d=$('vrEditor')}
  const old=id?vendorReceipts().find(r=>r.id===id):null;
  const r={id:old?.id||'vr_'+uuid(),date:old?.date||today(),person:'',phone:'',role:'',amount:0,paymentMethod:'Espèces',purpose:'',weddingId:'',notes:'',...(old||{}),...(draft||{})};
  const weddings=db.weddings.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  d.innerHTML=`<form id="vrForm" method="dialog" novalidate>
   <div class="row inv-editor-head"><div><div class="eyebrow">Reçu de paiement · prestataire${old?' · '+esc(old.number):''}</div><h2 id="vrTitle">${old?'Modifier le reçu':'Nouveau reçu de paiement'}</h2></div><button type="button" class="secondary smallbtn" id="vrClose" aria-label="Fermer">✕</button></div>
   <div class="fields">
    <div class="field"><label for="vrPerson">Prestataire *</label><input id="vrPerson" required maxlength="200" list="vendorContactList" autocomplete="off" value="${esc(r.person)}" placeholder="Nom du prestataire"></div>
    <div class="field"><label for="vrPhone">Téléphone</label><input id="vrPhone" type="tel" maxlength="60" value="${esc(r.phone)}"></div>
    <div class="field"><label for="vrRole">Fonction</label><input id="vrRole" maxlength="120" list="vrRoles" value="${esc(r.role)}" placeholder="Photographe, vidéaste…"><datalist id="vrRoles">${vendorRoles.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
    <div class="field"><label for="vrWedding">Prestation concernée</label><select id="vrWedding"><option value="">— Aucune —</option>${weddings.map(w=>`<option value="${esc(w.id)}" ${w.id===r.weddingId?'selected':''}>${esc((w.client||'Sans nom')+' · '+kindLabel(w)+' · '+fmtDate(w.date))}</option>`).join('')}</select></div>
   </div>
   <div class="fields three">
    <div class="field"><label for="vrAmount">Montant payé (FCFA) *</label><input id="vrAmount" type="number" min="1" step="1" required value="${Number(r.amount)||''}"></div>
    <div class="field"><label for="vrDate">Date du paiement *</label><input id="vrDate" type="date" required value="${esc(r.date)}"></div>
    <div class="field"><label for="vrMethod">Mode de paiement</label><select id="vrMethod">${[...new Set([...payMethods,r.paymentMethod].filter(Boolean))].map(m=>`<option ${m===r.paymentMethod?'selected':''}>${esc(m)}</option>`).join('')}</select></div>
   </div>
   <div class="field"><label for="vrPurpose">Motif</label><input id="vrPurpose" maxlength="300" value="${esc(r.purpose)}" placeholder="Paiement de la prestation de photographe"></div>
   <div class="field"><label for="vrNotes">Détail (facultatif)</label><textarea id="vrNotes" rows="2" maxlength="2000" placeholder="Avance, solde, frais de transport…">${esc(r.notes)}</textarea></div>
   <p class="hint" id="vrHint"></p>
   <p class="form-error" id="vrError" role="alert"></p>
   <div class="actions inv-editor-actions"><button type="button" class="secondary" id="vrCancel">Annuler</button><button type="submit" class="secondary" id="vrSave">Enregistrer</button><button type="button" class="gold" id="vrSaveSend">Enregistrer et envoyer</button></div>
  </form>`;
  const hint=()=>{const w=weddingOf($('vrWedding').value),v=w?(w.vendors||[]).find(x=>vendorKey(x.name)===vendorKey($('vrPerson').value)):null;
    $('vrHint').textContent=v?`Dans cette prestation : coût prévu ${money(v.price)}, payé ${money(v.paid)}, déjà couvert par des reçus ${money(receiptedFor(v.name,w.id)-(old&&vendorKey(old.person)===vendorKey(v.name)&&old.weddingId===w.id?old.amount:0))}.`:'Le reçu est un justificatif : pensez à indiquer le montant payé dans la fiche de la prestation.'};
  $('vrPerson').onchange=()=>{const c=vendorContactByName($('vrPerson').value);if(c){if(!$('vrPhone').value.trim())$('vrPhone').value=c.phone||'';if(!$('vrRole').value.trim())$('vrRole').value=c.role||''}hint()};
  $('vrWedding').onchange=()=>{const w=weddingOf($('vrWedding').value);if(!$('vrPurpose').value.trim()||/^Paiement de la prestation/.test($('vrPurpose').value))$('vrPurpose').value=vendorPurpose($('vrRole').value,w);hint()};
  hint();
  $('vrClose').onclick=$('vrCancel').onclick=()=>d.close();
  const save=async andSend=>{
    const err=$('vrError');err.textContent='';
    const body={action:'vendor-receipt',id:r.id,person:$('vrPerson').value.trim().replace(/\s+/g,' '),phone:$('vrPhone').value.trim(),role:$('vrRole').value.trim(),weddingId:$('vrWedding').value||null,amount:Math.round(Number($('vrAmount').value)||0),date:$('vrDate').value,paymentMethod:$('vrMethod').value,purpose:$('vrPurpose').value.trim(),notes:$('vrNotes').value.trim()};
    if(!body.person)return err.textContent='Indiquez le nom du prestataire.';
    if(!(body.amount>0))return err.textContent='Indiquez le montant payé (nombre entier).';
    if(!body.date)return err.textContent='Indiquez la date du paiement.';
    $('vrSave').disabled=$('vrSaveSend').disabled=true;
    const res=await businessRequest(body);
    if(!$('vrSave'))return;$('vrSave').disabled=$('vrSaveSend').disabled=false;
    if(res.error)return err.textContent=res.error;
    d.close();const saved=vendorReceipts().find(x=>x.id===r.id);
    toast('Reçu '+(saved?.number||'')+' enregistré.');
    if(andSend)sendVendorReceipt(r.id);else previewVendorReceipt(r.id);
  };
  $('vrForm').onsubmit=e=>{e.preventDefault();save(false)};
  $('vrSaveSend').onclick=()=>save(true);
  d.showModal();(r.person?$('vrAmount'):$('vrPerson')).focus();
}
async function deleteVendorReceipt(id){
  const r=vendorReceipts().find(x=>x.id===id);if(!r||!confirm(`Supprimer le reçu ${r.number} de ${r.person} (${money(r.amount)}) ? La suppression reste dans l’historique.`))return;
  const res=await businessRequest({action:'vendor-receipt-delete',id});toast(res.error||'Reçu supprimé.');
}
function vendorReceiptsCardHTML(opts){
  opts=opts||{};
  const list=vendorReceipts().filter(r=>!opts.weddingId||r.weddingId===opts.weddingId).slice(0,opts.limit||50);
  const rows=list.map(r=>{const w=r.weddingId?weddingOf(r.weddingId):null;return `<tr><td><strong>${esc(r.number)}</strong></td><td>${esc(r.person)}${r.role?`<br><small class="hint">${esc(r.role)}</small>`:''}</td><td>${w?esc((w.client||'Sans nom')+' · '+kindLabel(w)):'<span class="hint">—</span>'}</td><td>${esc(fmtDate(r.date))}</td><td class="money">${money(r.amount)}</td><td class="doc-actions"><button type="button" class="gold smallbtn" data-vr-send="${esc(r.id)}">Envoyer</button><button type="button" class="secondary smallbtn" data-vr-preview="${esc(r.id)}">Aperçu</button><button type="button" class="secondary smallbtn" data-vr-print="${esc(r.id)}">PDF</button><button type="button" class="secondary smallbtn" data-vr-edit="${esc(r.id)}">Modifier</button><button type="button" class="secondary smallbtn danger-text" data-vr-delete="${esc(r.id)}" aria-label="Supprimer ${esc(r.number)}">Supprimer</button></td></tr>`}).join('');
  return `<div class="card receipts-card" id="vendorReceipts"><div class="row"><div><h2>Reçus de paiement des prestataires</h2><div class="hint">Un reçu (original + duplicata) pour chaque paiement fait à un prestataire, à imprimer ou à lui envoyer.</div></div><button type="button" class="gold smallbtn" data-vr-new>+ Nouveau reçu</button></div><div class="tablewrap"><table><thead><tr><th>N° du reçu</th><th>Prestataire</th><th>Prestation</th><th>Date</th><th>Montant</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="6" class="muted">Aucun reçu prestataire. Cliquez sur « Reçu » à côté d’un prestataire, ou sur « + Nouveau reçu ».</td></tr>'}</tbody></table></div></div>`;
}

/* ---------- Choix du destinataire ---------- */
function recipientsList(){
  const out=[],seen=new Set(),add=(group,name,phone,role,key)=>{name=String(name||'').trim();if(!name)return;const k=group+'|'+vendorKey(name)+'|'+(phone||'');if(seen.has(k))return;seen.add(k);out.push({key:key||k,group,name,phone:phone||'',role:role||''})};
  db.weddings.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')).forEach(w=>add('Clients',w.client,w.phone,kindLabel(w)+(w.date?' · '+fmtDate(w.date):''),'client:'+w.id));
  [...vendorContacts()].sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'})).forEach(v=>add('Prestataires',v.name,v.phone,v.role,'vendor:'+v.id));
  (finance.employees||[]).filter(e=>e.active!==false).forEach(e=>add('Employés',e.name,e.phone,e.role,'employee:'+e.id));
  return out;
}
let sendCtx=null;
/* ---------- Reçu en PDF (envoi direct, sans lien) ---------- */
let pdfLibs=null;
function loadScript(src){return new Promise((ok,ko)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>ko(Error('Chargement du générateur PDF impossible.'));document.head.appendChild(s)})}
function loadPdfLibs(){
  return pdfLibs||(pdfLibs=Promise.all([window.html2canvas||loadScript('assets/vendor/html2canvas.min.js'),window.jspdf||loadScript('assets/vendor/jspdf.umd.min.js')]).catch(e=>{pdfLibs=null;throw e}));
}
// Convertit un ou plusieurs documents A4 en fichier PDF (une page par document).
async function docsToPdf(html,fileName){
  await loadPdfLibs();
  const box=document.createElement('div');box.style.cssText='position:absolute;left:-10000px;top:0;width:210mm;pointer-events:none';box.innerHTML=html;document.body.appendChild(box);
  try{
    await whenDocsReady(box);fitDocs(box);
    const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',compress:true});
    const docs=[...box.querySelectorAll('.inv-doc')];
    for(let i=0;i<docs.length;i++){
      const canvas=await window.html2canvas(docs[i],{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false});
      if(i)pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/jpeg',0.92),'JPEG',0,0,210,297);
    }
    return new File([pdf.output('blob')],fileName,{type:'application/pdf'});
  }finally{box.remove()}
}
const pdfName=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w.-]+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'')+'.pdf';
function downloadFile(file){const a=document.createElement('a'),u=URL.createObjectURL(file);a.href=u;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
const canShareFile=file=>!!(file&&navigator.canShare&&navigator.share&&navigator.canShare({files:[file]}));

// ctx : { title, docPhrase, html, recipient:{key?,name,phone}, file?:nom du PDF (reçus : envoi direct sans lien) }
async function openSendDialog(ctx){
  ensureDialogs();
  let d=$('sendDialog');if(!d){document.body.insertAdjacentHTML('beforeend','<dialog id="sendDialog" class="inv-editor send-dialog" aria-labelledby="sendTitle"></dialog>');d=$('sendDialog')}
  const list=recipientsList(),b=billing();
  let pre=ctx.recipient||{};
  const match=list.find(x=>pre.key&&x.key===pre.key)||list.find(x=>vendorKey(x.name)===vendorKey(pre.name)&&(!pre.group||x.group===pre.group));
  sendCtx={...ctx,url:'',pdf:null,edited:false,company:b.companyName,companyPhone:b.phone};
  const direct=!!ctx.file;
  const groups=['Clients','Prestataires','Employés'];
  d.innerHTML=`<form id="sendForm" method="dialog" novalidate>
   <div class="row inv-editor-head"><div><div class="eyebrow">Envoyer un document</div><h2 id="sendTitle">${esc(ctx.title)}</h2></div><button type="button" class="secondary smallbtn" id="sendClose" aria-label="Fermer">✕</button></div>
   <div class="field"><label for="sendTo">Envoyer à</label><select id="sendTo"><option value="">Autre personne (saisir le nom et le numéro)</option>${groups.map(g=>{const items=list.filter(x=>x.group===g);return items.length?`<optgroup label="${g}">${items.map(x=>`<option value="${esc(x.key)}" ${match&&match.key===x.key?'selected':''}>${esc(x.name+(x.role?' — '+x.role:'')+(x.phone?' · '+x.phone:' · sans numéro'))}</option>`).join('')}</optgroup>`:''}).join('')}</select></div>
   <div class="fields three">
    <div class="field"><label for="sendName">Nom du destinataire</label><input id="sendName" maxlength="200" value="${esc(match?.name||pre.name||'')}"></div>
    <div class="field"><label for="sendPhone">Téléphone (WhatsApp / SMS)</label><input id="sendPhone" type="tel" maxlength="60" value="${esc(match?.phone||pre.phone||'')}" placeholder="6 XX XX XX XX"></div>
    <div class="field"><label for="sendEmail">E-mail (facultatif)</label><input id="sendEmail" type="email" maxlength="200" placeholder="nom@exemple.com"></div>
   </div>
   <div class="field"><label for="sendMessage">Message</label><textarea id="sendMessage" rows="8" maxlength="3000"></textarea></div>
   <p class="hint send-link" id="sendLink">${direct?'Préparation du reçu en PDF…':'Préparation du lien du document…'}</p>
   <p class="form-error" id="sendError" role="alert"></p>
   ${direct?`<div class="actions send-actions"><button type="button" class="gold send-btn" id="sendFile">Envoyer le reçu (PDF)</button><a class="reminder-btn wa send-btn" id="sendWa" target="_blank" rel="noopener">WhatsApp</a><a class="reminder-btn send-btn send-mail" id="sendMail">E-mail</a><button type="button" class="secondary send-btn" id="sendDownload">Télécharger le PDF</button><button type="button" class="secondary" id="sendCopy">Copier le message</button></div>
   <p class="hint">Le reçu part directement en pièce jointe, sans lien. Sur téléphone, « Envoyer le reçu » ouvre le partage : choisissez WhatsApp puis le contact. Sur ordinateur, le PDF est téléchargé et la conversation s’ouvre : joignez-y le fichier.</p>`
   :`<div class="actions send-actions"><a class="reminder-btn wa send-btn" id="sendWa" target="_blank" rel="noopener">WhatsApp</a><a class="reminder-btn sms send-btn" id="sendSms">SMS</a><a class="reminder-btn send-btn send-mail" id="sendMail">E-mail</a>${navigator.share?'<button type="button" class="secondary" id="sendShare">Partager…</button>':''}<button type="button" class="secondary" id="sendCopy">Copier le message</button></div>
   <p class="hint">Le destinataire ouvre le document depuis le lien et peut l’enregistrer en PDF. Sans numéro, WhatsApp vous laisse choisir le contact.</p>`}
  </form>`;
  const msg=$('sendMessage');
  const refresh=()=>{
    if(!sendCtx.edited)msg.value=sendMessageText();
    const text=msg.value,n=ReminderMath.normalizePhone($('sendPhone').value),email=$('sendEmail').value.trim(),ready=direct?!!sendCtx.pdf:!!sendCtx.url,enc=encodeURIComponent(text);
    $('sendWa').href=ready?'https://wa.me/'+(n||'')+'?text='+enc:'#';
    if($('sendSms'))$('sendSms').href=ready?'sms:'+(n?'+'+n:'')+'?body='+enc:'#';
    $('sendMail').href=ready?'mailto:'+encodeURIComponent(email)+'?subject='+encodeURIComponent(ctx.title+' · '+sendCtx.company)+'&body='+enc:'#';
    d.querySelectorAll('.send-btn').forEach(a=>a.classList.toggle('disabled',!ready));
    $('sendMail').classList.toggle('disabled',!ready||!email);
  };
  $('sendTo').onchange=()=>{const x=list.find(r=>r.key===$('sendTo').value);$('sendName').value=x?.name||'';$('sendPhone').value=x?.phone||'';sendCtx.edited=false;refresh();if(!x)$('sendName').focus()};
  $('sendName').oninput=()=>{refresh()};$('sendPhone').oninput=refresh;$('sendEmail').oninput=refresh;
  msg.oninput=()=>{sendCtx.edited=true;refresh()};
  const shareFile=()=>navigator.share({files:[sendCtx.pdf],title:ctx.title,text:msg.value}).then(()=>toast('Reçu envoyé.'),e=>{if(e?.name!=='AbortError')toast('Partage impossible : '+(e?.message||'erreur'))});
  d.querySelectorAll('.send-btn').forEach(a=>a.addEventListener('click',e=>{
    if(a.classList.contains('disabled')){e.preventDefault();if(direct?!sendCtx.pdf:!sendCtx.url)toast(direct?'Le reçu PDF est en cours de préparation.':'Le lien du document est en cours de préparation.');else toast('Indiquez l’adresse e-mail du destinataire.');return}
    if(!direct)return setTimeout(()=>toast('Message préparé pour '+($('sendName').value||'le destinataire')+'.'),300);
    // Reçu : envoi du fichier lui-même. Partage natif si possible, sinon téléchargement + ouverture de la conversation.
    if(a.id==='sendDownload'){downloadFile(sendCtx.pdf);return toast('Reçu PDF téléchargé.')}
    if(canShareFile(sendCtx.pdf)){e.preventDefault();return shareFile()}
    if(a.id==='sendFile'){e.preventDefault();downloadFile(sendCtx.pdf);window.open($('sendWa').href,'_blank','noopener');return toast('Reçu PDF téléchargé : joignez-le dans la conversation WhatsApp.')}
    downloadFile(sendCtx.pdf);setTimeout(()=>toast('Reçu PDF téléchargé : joignez-le au message.'),300);
  }));
  $('sendCopy').onclick=()=>navigator.clipboard?.writeText(msg.value).then(()=>toast('Message copié.'),()=>toast('Copie impossible : sélectionnez le texte.'));
  if($('sendShare'))$('sendShare').onclick=()=>{if(!sendCtx.url)return toast('Le lien du document est en cours de préparation.');navigator.share({title:ctx.title,text:msg.value}).catch(()=>{})};
  $('sendClose').onclick=()=>d.close();
  refresh();d.showModal();
  const mine=sendCtx;
  if(direct){
    try{
      const file=await docsToPdf(ctx.html,ctx.file);
      if(sendCtx!==mine)return;
      mine.pdf=file;$('sendLink').textContent='Reçu prêt à envoyer en pièce jointe : '+file.name+' ('+Math.max(1,Math.round(file.size/1024))+' Ko).';refresh();
    }catch(e){if(sendCtx===mine){$('sendLink').textContent='';$('sendError').textContent='Impossible de préparer le reçu PDF : '+e.message+' Fermez et réessayez.'}}
    return;
  }
  try{
    const html=await snapshotDocs(ctx.html);
    const data=await apiRequest('shared-docs','POST',{title:ctx.title+' · '+b.companyName,html});
    if(sendCtx!==mine)return;
    mine.url=data.url;$('sendLink').innerHTML=`Lien du document : <a href="${esc(data.url)}" target="_blank" rel="noopener">${esc(data.url)}</a>`;refresh();
  }catch(e){if(sendCtx===mine){$('sendLink').textContent='';$('sendError').textContent='Impossible de préparer le lien : '+e.message+' Fermez et réessayez.'}}
}
function sendMessageText(){
  const c=sendCtx,name=String($('sendName')?.value||'').trim().replace(/\s+/g,' ');
  if(c.file)return `Bonjour${name?' '+name:''},\n\nVeuillez trouver ci-joint ${c.docPhrase} de ${c.company}${c.amount?', d’un montant de '+money(c.amount):''}.\n\nCordialement,\n${c.company}${c.companyPhone?'\n'+c.companyPhone:''}`;
  return `Bonjour${name?' '+name:''},\n\nVeuillez trouver ${c.docPhrase} de ${c.company}${c.amount?', d’un montant de '+money(c.amount):''}.\n\nConsulter et télécharger le document :\n${c.url||'[lien en préparation…]'}\n\nCordialement,\n${c.company}${c.companyPhone?'\n'+c.companyPhone:''}`;
}
// Fige le document tel qu'il s'imprime (mise à l'échelle sur une page A4 comprise).
async function snapshotDocs(html){
  const box=document.createElement('div');box.style.cssText='position:absolute;left:-10000px;top:0;width:210mm;pointer-events:none';box.innerHTML=html;document.body.appendChild(box);
  try{await whenDocsReady(box);fitDocs(box);return box.innerHTML}finally{box.remove()}
}

/* ---------- Envoi de chaque type de document ---------- */
function sendInvoice(id){
  const inv=allInvoices().find(i=>i.id===id);if(!inv)return toast('Document introuvable.');
  const w=weddingOf(inv.weddingId),emp=employeeOf(inv.employeeId),isPro=inv.kind==='proforma';
  openSendDialog({title:docLabel(inv)+' '+inv.number,docPhrase:(isPro?'votre facture proforma':'votre facture')+' N° '+inv.number,amount:inv.total,html:invoiceDocHTML(inv),
    recipient:emp?{key:'employee:'+emp.id,name:emp.name,phone:emp.phone}:w?{key:'client:'+w.id,name:inv.client,phone:w.phone}:{name:inv.client}});
}
function sendEmployeeReceipt(payId){
  const pay=(finance.expenses||[]).find(x=>x.id===payId&&x.payKind);if(!pay)return toast('Paiement introuvable.');
  const e=employeeOf(pay.employeeId),num=receiptNumber(pay);
  openSendDialog({title:'Reçu de paiement '+num,docPhrase:'votre reçu de paiement N° '+num+' ('+receiptPurpose(pay).toLowerCase()+')',amount:pay.amount,html:receiptHTML(payId),file:pdfName(receiptTitle(pay)),recipient:e?{key:'employee:'+e.id,name:e.name,phone:e.phone}:{}});
}
function sendVendorReceipt(id){
  const r=vendorReceipts().find(x=>x.id===id);if(!r)return toast('Reçu introuvable.');
  const c=vendorContactByName(r.person);
  openSendDialog({title:'Reçu de paiement '+r.number,docPhrase:'votre reçu de paiement N° '+r.number,amount:r.amount,html:vendorReceiptHTML(r),file:pdfName(vendorReceiptTitle(r)),recipient:c?{key:'vendor:'+c.id,name:c.name,phone:r.phone||c.phone}:{name:r.person,phone:r.phone}});
}

document.addEventListener('click',ev=>{
  const t=ev.target.closest('[data-inv-send],[data-receipt-send],[data-vr-send],[data-vr-preview],[data-vr-print],[data-vr-edit],[data-vr-delete],[data-vr-new],[data-vr-line],[data-vr-contact],[data-vr-engagement]');
  if(!t||bizBusy)return;
  const d=t.dataset;
  if(d.invSend)sendInvoice(d.invSend);
  else if(d.receiptSend)sendEmployeeReceipt(d.receiptSend);
  else if(d.vrSend)sendVendorReceipt(d.vrSend);
  else if(d.vrPreview)previewVendorReceipt(d.vrPreview);
  else if(d.vrPrint){const r=vendorReceipts().find(x=>x.id===d.vrPrint);if(r)printDocs(vendorReceiptHTML(r),vendorReceiptTitle(r))}
  else if(d.vrEdit)openVendorReceiptEditor(d.vrEdit);
  else if(d.vrDelete)deleteVendorReceipt(d.vrDelete);
  else if(d.vrLine!==undefined){const w=current(),v=w?.vendors.find(x=>x.id===d.vrLine);if(!v)return;if(!String(v.name||'').trim())return toast('Indiquez d’abord le nom du prestataire.');openVendorReceiptEditor(null,receiptDraftFromLine(w,v))}
  else if(d.vrEngagement){const [wid,vid]=d.vrEngagement.split('|'),w=weddingOf(wid),v=w?.vendors.find(x=>x.id===vid);if(w&&v)openVendorReceiptEditor(null,receiptDraftFromLine(w,v))}
  else if(d.vrContact){const c=vendorContacts().find(x=>x.id===d.vrContact);if(c)openVendorReceiptEditor(null,{person:c.name,phone:c.phone,role:c.role,purpose:vendorPurpose(c.role,null)})}
  else if(d.vrNew!==undefined)openVendorReceiptEditor(null,{});
});
