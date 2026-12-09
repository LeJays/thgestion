/* Page « Dettes et argent dehors ».
   - Dettes de l'entreprise : ce que l'entreprise doit (fiches saisies) + ce qui reste à payer aux prestataires.
   - Argent dehors : l'argent prêté ou avancé (fiches saisies) + ce que les clients doivent encore.
   Chaque remboursement est enregistré en base ; le reste dû est recalculé par le serveur. */
const D=DebtMath;
let editingDebt=null,payingDebt=null,newDebtDirection='lent',pendingDebtPayment=null;
const debtList=()=>finance.debts||[];
const debtDirections={owed:'Dette de l’entreprise',lent:'Argent dehors (prêt, avance)'};
function debtStatusBadge(d){
  const s=D.status(d,today()),cls=D.remaining(d)===0?'paid':s==='En retard'?'late':'open';
  return `<span class="doc-status ${cls}">${esc(s)}</span>`;
}
function debtRowHTML(d){
  const left=D.remaining(d),pays=d.payments||[];
  const relance=d.direction==='lent'&&left>0&&window.reminderButtonsHTML?(()=>{const message=D.reminderMessage({debt:d,today:today(),company:reminderCompany()});return reminderButtonsHTML({id:'dette:'+d.id+':'+left,message,links:ReminderMath.links(d.phone,message)})})():'';
  return `<tr class="${D.overdue(d,today())?'debt-late':''}"><td><strong>${esc(d.person)}</strong>${d.reason?`<br><small class="hint">${esc(d.reason)}</small>`:''}${d.phone?`<br><small class="hint">${esc(d.phone)}</small>`:''}</td><td>${esc(fmtDate(d.date))}${d.dueDate?`<br><small class="hint">Échéance ${esc(fmtDate(d.dueDate))}</small>`:''}</td><td class="money">${money(d.amount)}</td><td class="money">${money(D.paid(d))}${pays.length?`<details class="debt-payments"><summary>${pays.length} versement${pays.length>1?'s':''}</summary>${pays.map(p=>`<div>${esc(fmtDate(p.date))} · ${money(p.amount)}${p.note?' · '+esc(p.note):''} <button type="button" class="linkbtn danger-text" data-debt-unpay="${esc(d.id)}" data-pay-id="${esc(p.id)}" aria-label="Annuler ce versement">Annuler</button></div>`).join('')}</details>`:''}</td><td class="money"><strong>${money(left)}</strong></td><td>${debtStatusBadge(d)}</td><td class="doc-actions">${left>0?`<button type="button" class="gold smallbtn" data-debt-pay="${esc(d.id)}">${d.direction==='owed'?'Rembourser':'Encaisser'}</button>`:''}<button type="button" class="secondary smallbtn" data-debt-edit="${esc(d.id)}">Modifier</button><button type="button" class="secondary smallbtn danger-text" data-debt-delete="${esc(d.id)}" aria-label="Supprimer la fiche de ${esc(d.person)}">Supprimer</button>${relance?`<div class="debt-relance">${relance}</div>`:''}</td></tr>`;
}
function debtTableHTML(list,empty){
  return `<div class="tablewrap"><table><thead><tr><th>Personne / motif</th><th>Date</th><th>Montant</th><th>Déjà réglé</th><th>Reste</th><th>Statut</th><th></th></tr></thead><tbody>${list.map(debtRowHTML).join('')||`<tr><td colspan="7" class="muted">${empty}</td></tr>`}</tbody></table></div>`;
}
function sortDebts(list){const now=today();return [...list].sort((a,b)=>(D.remaining(b)>0)-(D.remaining(a)>0)||D.overdue(b,now)-D.overdue(a,now)||(a.dueDate||'9999').localeCompare(b.dueDate||'9999')||b.date.localeCompare(a.date))}
function renderDebtsPage(v){
  const all=debtList(),now=today(),t=D.totals({debts:all,weddings:db.weddings,today:now});
  const ed=all.find(d=>d.id===editingDebt)||null;if(!ed)editingDebt=null;
  const pay=all.find(d=>d.id===payingDebt&&D.remaining(d)>0)||null;if(!pay)payingDebt=null;
  const dir=ed?.direction||newDebtDirection;
  const clients=D.clientBalances(db.weddings).sort((a,b)=>(a.w.date||'').localeCompare(b.w.date||''));
  const vendors=D.vendorBalances(db.weddings).sort((a,b)=>(a.w.date||'').localeCompare(b.w.date||''));
  const late=t.owedLate+t.lentLate;
  v.innerHTML=heading('Dettes et argent dehors','Ce que l’entreprise doit, et tout l’argent qui doit encore lui revenir : prêts, avances et soldes des clients.','12')+
  `<div class="finance-stats">${stat('L’entreprise doit',t.totalOwed,'Dettes + reste à payer aux prestataires')}${stat('Argent dehors',t.totalOut,'Prêts et avances + soldes clients',true)}${stat('Solde net',t.net,t.net>=0?'On vous doit plus que vous ne devez':'Vous devez plus qu’on ne vous doit')}${stat('En retard',late,late?'Échéance dépassée':'Aucune échéance dépassée')}</div>
  <div class="finance-note">Ces montants servent au suivi : ils ne modifient pas l’argent disponible. Quand vous remboursez une dette ou prêtez de l’argent, enregistrez aussi la dépense ou le mouvement correspondant si besoin.</div>
  <div class="debts-layout"><div class="debts-forms">
   ${pay?`<div class="card debt-pay-card"><h2>${pay.direction==='owed'?'Rembourser':'Encaisser un remboursement de'} ${esc(pay.person)}</h2><p class="hint">Reste dû : <strong>${money(D.remaining(pay))}</strong></p><form id="debtPayForm" class="finance-form"><div class="fields"><div class="field"><label for="dpAmount">Montant (FCFA) *</label><input id="dpAmount" type="number" min="1" max="${D.remaining(pay)}" step="1" required value="${D.remaining(pay)}"></div><div class="field"><label for="dpDate">Date *</label><input id="dpDate" type="date" required value="${now}"></div></div><div class="field"><label for="dpNote">Note</label><input id="dpNote" maxlength="300" placeholder="Ex. Mobile Money, espèces…"></div><p class="form-error" id="dpError" role="alert"></p><div class="actions"><button type="button" class="secondary" id="dpCancel">Annuler</button><button class="gold" id="dpSave">Enregistrer</button></div></form></div>`:''}
   <div class="card"><h2>${ed?'Modifier la fiche de '+esc(ed.person):'Nouvelle fiche'}</h2><form id="debtForm" class="finance-form"><div class="fields"><div class="field"><label for="dbDirection">Type *</label><select id="dbDirection" ${ed?'disabled':''}>${Object.entries(debtDirections).map(([k,l])=>`<option value="${k}" ${k===dir?'selected':''}>${l}</option>`).join('')}</select></div><div class="field"><label for="dbPerson" id="dbPersonLabel">${dir==='owed'?'À qui l’entreprise doit *':'Qui doit rendre l’argent *'}</label><input id="dbPerson" required maxlength="200" value="${esc(ed?.person||'')}" placeholder="Nom de la personne ou de l’entreprise"></div><div class="field"><label for="dbPhone">Téléphone</label><input id="dbPhone" type="tel" maxlength="60" value="${esc(ed?.phone||'')}" placeholder="6 XX XX XX XX"></div><div class="field"><label for="dbReason">Motif</label><input id="dbReason" maxlength="300" value="${esc(ed?.reason||'')}" placeholder="${dir==='owed'?'Ex. Achat objectif à crédit':'Ex. Avance sur salaire'}"></div><div class="field"><label for="dbAmount">Montant total (FCFA) *</label><input id="dbAmount" type="number" min="1" max="2147483647" step="1" required value="${ed?ed.amount:''}"></div><div class="field"><label for="dbDate">Date *</label><input id="dbDate" type="date" required value="${esc(ed?.date||now)}"></div><div class="field"><label for="dbDue">Échéance</label><input id="dbDue" type="date" value="${esc(ed?.dueDate||'')}"></div></div><div class="field"><label for="dbNotes">Notes</label><textarea id="dbNotes" rows="2" maxlength="2000">${esc(ed?.notes||'')}</textarea></div><p class="form-error" id="dbError" role="alert"></p><div class="actions">${ed?'<button type="button" class="secondary" id="dbCancel">Annuler</button>':''}<button class="gold" id="dbSave">${ed?'Enregistrer':'Ajouter'}</button></div></form></div>
  </div>
   <div class="card"><div class="row"><div><div class="eyebrow">Ce qu’on vous doit</div><h2>Argent dehors · ${money(t.lent)}</h2></div><button type="button" class="secondary smallbtn" data-debt-new="lent">+ Prêt ou avance</button></div><p class="hint">Argent prêté, avances sur salaire, matériel payé pour quelqu’un… Le bouton WhatsApp prépare une relance polie.</p>${debtTableHTML(sortDebts(all.filter(d=>d.direction==='lent')),'Aucun argent dehors enregistré.')}</div>
   <div class="card"><div class="eyebrow">Automatique · depuis les prestations</div><h2>Soldes clients à encaisser · ${money(t.clients)}</h2><div class="tablewrap"><table><thead><tr><th>Client</th><th>Date</th><th>Contrat</th><th>Reçu</th><th>Reste</th><th></th></tr></thead><tbody>${clients.map(({w,left})=>`<tr><td>${esc(w.client||untitled(w))} <small class="hint">· ${esc(kindLabel(w))}</small>${w.phone?`<br><small class="hint">${esc(w.phone)}</small>`:''}</td><td>${esc(fmtDate(w.date))}</td><td class="money">${money(w.price)}</td><td class="money">${money(w.deposit)}</td><td class="money"><strong>${money(left)}</strong></td><td><button class="secondary smallbtn" data-open-record="${esc(w.id)}">Ouvrir</button></td></tr>`).join('')||'<tr><td colspan="6" class="muted">Tous vos clients ont tout réglé.</td></tr>'}</tbody></table></div></div>
   <div class="card"><div class="row"><div><div class="eyebrow">Ce que vous devez</div><h2>Dettes de l’entreprise · ${money(t.owed)}</h2></div><button type="button" class="secondary smallbtn" data-debt-new="owed">+ Dette</button></div><p class="hint">Emprunts, achats à crédit, factures fournisseurs non payées, loyers en retard…</p>${debtTableHTML(sortDebts(all.filter(d=>d.direction==='owed')),'Aucune dette enregistrée.')}</div>
   <div class="card"><div class="eyebrow">Automatique · depuis les prestations</div><h2>Reste à payer aux prestataires · ${money(t.vendors)}</h2><div class="tablewrap"><table><thead><tr><th>Prestataire</th><th>Prestation</th><th>Prévu</th><th>Payé</th><th>Reste</th><th></th></tr></thead><tbody>${vendors.map(({w,v:x,left})=>`<tr><td>${esc(x.name||x.role||'—')}${x.role&&x.name?` <small class="hint">· ${esc(x.role)}</small>`:''}</td><td>${esc(w.client||untitled(w))}<br><small class="hint">${esc(fmtDate(w.date))}</small></td><td class="money">${money(x.price)}</td><td class="money">${money(x.paid)}</td><td class="money"><strong>${money(left)}</strong></td><td><button class="secondary smallbtn" data-open-record="${esc(w.id)}">Ouvrir</button></td></tr>`).join('')||'<tr><td colspan="6" class="muted">Tous les prestataires sont payés.</td></tr>'}</tbody></table></div></div>
  </div>`;
  bindDebtsPage();
}
function bindDebtsPage(){
  const v=$('workspaceView');
  v.querySelectorAll('[data-debt-new]').forEach(b=>b.onclick=()=>{editingDebt=null;newDebtDirection=b.dataset.debtNew;renderFinancePage();$('dbPerson')?.focus()});
  v.querySelectorAll('[data-debt-edit]').forEach(b=>b.onclick=()=>{editingDebt=b.dataset.debtEdit;renderFinancePage();$('dbPerson')?.focus()});
  v.querySelectorAll('[data-debt-pay]').forEach(b=>b.onclick=()=>{payingDebt=b.dataset.debtPay;pendingDebtPayment=null;renderFinancePage();$('dpAmount')?.focus()});
  v.querySelectorAll('[data-debt-delete]').forEach(b=>b.onclick=async()=>{const d=debtList().find(x=>x.id===b.dataset.debtDelete);if(!d||!confirm(`Supprimer la fiche de ${d.person} (${money(d.amount)}) et ses versements ?`))return;const r=await businessRequest({action:'debt-delete',id:d.id});if(r.error)toast(r.error);else{if(editingDebt===d.id)editingDebt=null;toast('Fiche supprimée.')}});
  v.querySelectorAll('[data-debt-unpay]').forEach(b=>b.onclick=async()=>{if(!confirm('Annuler ce versement ?'))return;const r=await businessRequest({action:'debt-payment-delete',debtId:b.dataset.debtUnpay,id:b.dataset.payId});toast(r.error||'Versement annulé.')});
  if($('dbDirection'))$('dbDirection').onchange=()=>{newDebtDirection=$('dbDirection').value;$('dbPersonLabel').textContent=newDebtDirection==='owed'?'À qui l’entreprise doit *':'Qui doit rendre l’argent *'};
  if($('dbCancel'))$('dbCancel').onclick=()=>{editingDebt=null;renderFinancePage()};
  if($('dpCancel'))$('dpCancel').onclick=()=>{payingDebt=null;renderFinancePage()};
  if($('debtForm'))$('debtForm').onsubmit=async e=>{
    e.preventDefault();$('dbError').textContent='';
    const old=debtList().find(d=>d.id===editingDebt)||null;
    const body={action:'debt',id:old?.id||'debt_'+uuid(),direction:old?.direction||$('dbDirection').value,person:$('dbPerson').value.trim(),phone:$('dbPhone').value.trim(),reason:$('dbReason').value.trim(),amount:Number($('dbAmount').value),date:$('dbDate').value,dueDate:$('dbDue').value||null,notes:$('dbNotes').value.trim()};
    if(!body.person||!Number.isSafeInteger(body.amount)||body.amount<1||!body.date){$('dbError').textContent='Indiquez le nom, un montant entier et la date.';return}
    if(body.dueDate&&body.dueDate<body.date){$('dbError').textContent='L’échéance doit suivre la date.';return}
    $('dbSave').disabled=true;
    const r=await businessRequest(body);
    if(r.error){if($('dbError'))$('dbError').textContent=r.error;if($('dbSave'))$('dbSave').disabled=false;return}
    editingDebt=null;newDebtDirection=body.direction;renderFinancePage();toast(old?'Fiche modifiée.':'Fiche enregistrée.');
  };
  if($('debtPayForm'))$('debtPayForm').onsubmit=async e=>{
    e.preventDefault();$('dpError').textContent='';
    const values={debtId:payingDebt,amount:Number($('dpAmount').value),date:$('dpDate').value,note:$('dpNote').value.trim()};
    if(!Number.isSafeInteger(values.amount)||values.amount<1||!values.date){$('dpError').textContent='Indiquez un montant entier et la date.';return}
    if(!pendingDebtPayment||JSON.stringify(pendingDebtPayment.values)!==JSON.stringify(values))pendingDebtPayment={id:'pay_'+uuid(),values};
    $('dpSave').disabled=true;
    const r=await businessRequest({action:'debt-payment',...values,id:pendingDebtPayment.id});
    if(r.error){if($('dpError'))$('dpError').textContent=r.error;if($('dpSave'))$('dpSave').disabled=false;return}
    pendingDebtPayment=null;payingDebt=null;renderFinancePage();toast('Versement enregistré.');
  };
}
