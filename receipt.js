/* Reçus de paiement employé : un reçu par salaire ou prime versé (page « Salaires et primes »).
   Chaque feuille A4 porte deux exemplaires identiques à découper : l'original remis au salarié
   et le duplicata conservé par l'entreprise. */
function receiptPays(){
  return (finance.expenses||[]).filter(e=>e.payKind&&e.employeeId).slice()
    .sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.id).localeCompare(String(b.id)));
}
// Numéro séquentiel par année de paiement : TH-RP-2026-0001, TH-RP-2026-0002…
function receiptNumber(pay){
  const year=String(pay.date).slice(0,4),list=receiptPays().filter(p=>String(p.date).slice(0,4)===year);
  return 'TH-RP-'+year+'-'+String(Math.max(0,list.findIndex(p=>p.id===pay.id))+1).padStart(4,'0');
}
function receiptMonth(p){return /^\d{4}-\d{2}$/.test(p||'')?new Date(Number(p.slice(0,4)),Number(p.slice(5,7))-1,1).toLocaleDateString('fr-FR',{month:'long',year:'numeric'}):''}
function receiptPurpose(pay){
  const m=receiptMonth(pay.payPeriod);
  return pay.payKind==='salary'?'Salaire du mois de '+m:'Prime de travail · '+m;
}
// Ville pour « Fait à … » : « Cameroun – Yaoundé » donne « Yaoundé ».
function receiptCity(b){const parts=String(b.address||'').split(/[,·–—-]/).map(x=>x.trim()).filter(Boolean);return parts.find(p=>!/^cameroun$/i.test(p))||parts[0]||'……………'}
function receiptCopy(pay,e,b,copy){
  const num=receiptNumber(pay),words=B.amountInWords(pay.amount),legal=docLegal(b);
  const isSalary=pay.payKind==='salary';
  return `<section class="rc-copy">
   <header class="rc-head">
    <div class="rc-brand"><div class="rc-logo"><img src="logo-th-photography.jpeg" alt="${esc(b.companyName)}"></div><div class="rc-company"><strong>${esc(b.companyName)}</strong><span class="rc-activity">Photographie · Vidéographie</span>${docContact(b).map(x=>`<span>${esc(x)}</span>`).join('')}${legal?`<span class="rc-legal">${legal}</span>`:''}</div></div>
    <div class="rc-titlebox"><div class="rc-copytag">${copy==='original'?'Original · exemplaire du salarié':'Duplicata · exemplaire de l’entreprise'}</div><h1 class="inv-title">Reçu de paiement</h1><div class="rc-number">N° <strong>${esc(num)}</strong></div></div>
   </header>
   <dl class="rc-meta"><div><dt>Date du paiement</dt><dd>${esc(fmtDate(pay.date))}</dd></div><div><dt>Nature</dt><dd>${isSalary?'Salaire':'Prime'}</dd></div><div><dt>Période</dt><dd>${esc(receiptMonth(pay.payPeriod)||'—')}</dd></div><div><dt>Mode de paiement</dt><dd>${esc(pay.paymentMethod||'Non précisé')}</dd></div></dl>
   <div class="rc-main">
    <div class="rc-text">
     <p>Je soussigné(e) <strong>${esc(e.name)}</strong>${e.role?`, <span>${esc(e.role)}</span>`:''}, reconnais avoir reçu de <strong>${esc(b.companyName)}</strong> la somme de :</p>
     <p class="rc-words">${esc(words)}</p>
     <dl class="rc-lines"><dt>Motif</dt><dd>${esc(receiptPurpose(pay))}</dd>${pay.description?`<dt>Détail</dt><dd>${esc(pay.description)}</dd>`:''}${e.phone?`<dt>Téléphone</dt><dd>${esc(e.phone)}</dd>`:''}</dl>
    </div>
    <div class="rc-amount"><span>Montant reçu</span><strong>${money(pay.amount)}</strong><em class="rc-paid">PAYÉ</em></div>
   </div>
   <div class="rc-signs">
    <div class="rc-sign"><div class="inv-label">Pour l’entreprise</div>${docStamp(b)}<div class="rc-signline">La Direction · ${esc(b.companyName)}</div></div>
    <div class="rc-sign"><div class="inv-label">Le bénéficiaire</div><small>Mention manuscrite « Reçu pour acquit », date et signature</small><div class="rc-signline">${esc(e.name)}</div></div>
   </div>
   <p class="rc-foot">Fait à ${esc(receiptCity(b))}, le ${esc(fmtDate(pay.date))} · Reçu n° ${esc(num)} · ${esc(b.companyName)}${b.phone?' · '+esc(b.phone):''}</p>
  </section>`;
}
function receiptHTML(payId){
  const pay=(finance.expenses||[]).find(x=>x.id===payId&&x.payKind);if(!pay)return '';
  const e=(finance.employees||[]).find(x=>x.id===pay.employeeId)||{name:String(pay.detail||'').split(' · ').pop()||'Employé',role:'',phone:''};
  const b=billing();
  return `<article class="inv-doc inv-receipt"><div class="inv-sheet">${receiptCopy(pay,e,b,'original')}<div class="rc-cut" aria-hidden="true"><span>✂ Découper ici</span></div>${receiptCopy(pay,e,b,'duplicata')}</div></article>`;
}
function receiptTitle(pay){const e=(finance.employees||[]).find(x=>x.id===pay.employeeId);return 'Reçu de paiement '+receiptNumber(pay)+(e?' - '+e.name:'')}
function openReceipt(payId){
  const pay=(finance.expenses||[]).find(x=>x.id===payId&&x.payKind);if(!pay)return toast('Paiement introuvable.');
  showDocPreview({title:receiptTitle(pay).replace(' - ',' · '),html:receiptHTML(payId),print:()=>printDocs(receiptHTML(payId),receiptTitle(pay)),send:window.sendEmployeeReceipt?()=>sendEmployeeReceipt(payId):null});
}
document.addEventListener('click',ev=>{
  const t=ev.target.closest('[data-receipt-pay]');if(t)openReceipt(t.dataset.receiptPay);
});
// Carte « Reçus de paiement des employés » affichée en haut des pages Salaires et Factures.
function receiptsCardHTML(opts){
  opts=opts||{};
  const all=receiptPays().slice().reverse(),list=opts.month?all.filter(p=>p.payPeriod===opts.month):all.slice(0,opts.limit||12);
  const name=p=>{const e=(finance.employees||[]).find(x=>x.id===p.employeeId);return e?e.name:String(p.detail||'').split(' · ').pop()||'Employé'};
  const rows=list.map(p=>`<tr><td><strong>${esc(receiptNumber(p))}</strong></td><td>${esc(name(p))}</td><td>${p.payKind==='salary'?'Salaire':'Prime'} · ${esc(receiptMonth(p.payPeriod))}</td><td>${esc(fmtDate(p.date))}</td><td class="money">${money(p.amount)}</td><td class="doc-actions"><button type="button" class="gold smallbtn" data-receipt-send="${esc(p.id)}">Envoyer</button><button type="button" class="secondary smallbtn" data-receipt-pay="${esc(p.id)}">Voir / imprimer le reçu</button></td></tr>`).join('');
  const empty=opts.month?'Aucun salaire ni prime payé pour '+esc(receiptMonth(opts.month))+'. Dès que vous cliquez sur « Payer » ou donnez une prime, le reçu apparaît ici.':'Aucun paiement d’employé pour le moment. Payez un salaire ou une prime dans « Salaires et primes » : le reçu est créé automatiquement.';
  return `<div class="card receipts-card" id="employeeReceipts"><div class="row"><div><h2>Reçus de paiement des employés</h2><div class="hint">Un reçu professionnel (original + duplicata) pour chaque salaire ou prime versé${opts.month?' en '+esc(receiptMonth(opts.month)):''}.</div></div><strong>${list.length} reçu${list.length>1?'s':''}</strong></div><div class="tablewrap"><table><thead><tr><th>N° du reçu</th><th>Employé</th><th>Motif</th><th>Date</th><th>Montant</th><th></th></tr></thead><tbody>${rows||`<tr><td colspan="6" class="muted">${empty}</td></tr>`}</tbody></table></div></div>`;
}
