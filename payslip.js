/* Bulletins de paie : un document A4 par employé et par mois, construit à partir des
   salaires et primes réellement versés (page « Salaires et primes »). */
const payslipMonth=p=>new Date(Number(p.slice(0,4)),Number(p.slice(5,7))-1,1).toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
function payslipPays(employeeId,period){
  return (finance.expenses||[]).filter(e=>e.payKind&&e.employeeId===employeeId&&e.payPeriod===period)
    .sort((a,b)=>(a.payKind===b.payKind?0:a.payKind==='salary'?-1:1)||String(a.date).localeCompare(String(b.date)));
}
function payslipNumber(employeeId,period){
  const idx=Math.max(0,(finance.employees||[]).findIndex(e=>e.id===employeeId));
  return 'BP-'+period.replace('-','')+'-'+String(idx+1).padStart(3,'0');
}
function seniority(start,period){
  const [y,m]=period.split('-').map(Number),[sy,sm]=String(start||'').split('-').map(Number);if(!sy)return '';
  const months=(y-sy)*12+(m-sm);if(months<1)return 'Moins d’un mois';
  const yrs=Math.floor(months/12),rest=months%12;
  return [yrs?yrs+' an'+(yrs>1?'s':''):'',rest?rest+' mois':''].filter(Boolean).join(' et ');
}
function payslipHTML(employeeId,period){
  const e=(finance.employees||[]).find(x=>x.id===employeeId);if(!e)return '';
  const b=billing(),pays=payslipPays(employeeId,period),net=pays.reduce((s,p)=>s+p.amount,0);
  const salary=pays.filter(p=>p.payKind==='salary').reduce((s,p)=>s+p.amount,0),bonus=net-salary;
  const year=period.slice(0,4),ytd=(finance.expenses||[]).filter(x=>x.payKind&&x.employeeId===employeeId&&x.payPeriod.startsWith(year+'-')&&x.payPeriod<=period).reduce((s,x)=>s+x.amount,0);
  const lastDate=pays.reduce((d,p)=>p.date>d?p.date:d,'');
  const month=payslipMonth(period),num=payslipNumber(employeeId,period),legal=docLegal(b);
  const rows=pays.map((p,i)=>`<tr><td class="idx">${String(i+1).padStart(2,'0')}</td><td><strong>${p.payKind==='salary'?'Salaire de base mensuel':'Prime de travail'}</strong>${p.description?`<br><small>${esc(p.description)}</small>`:''}</td><td>${esc(fmtDate(p.date))}</td><td>${esc(p.paymentMethod||'Non précisé')}</td><td class="num">${money(p.amount)}</td></tr>`).join('');
  return `<article class="inv-doc inv-payslip"><div class="inv-sheet">
  <div class="fx-topbar"></div>
  <div class="fx-head">
   <div class="fx-brand"><img src="logo-th-photography.jpeg" alt="${esc(b.companyName)}"><div class="fx-company"><strong>${esc(b.companyName)}</strong><small>Photographie · Vidéographie</small>${docContact(b).map(x=>`<span>${esc(x)}</span>`).join('')}${legal?`<span class="fx-legal">${legal}</span>`:''}</div></div>
   <div class="fx-titlebox"><h1 class="inv-title">BULLETIN<br>DE PAIE</h1><div class="bp-period">${esc(month)}</div></div>
  </div>
  <div class="fx-meta"><div><span>N° de bulletin</span><strong>${esc(num)}</strong></div><div><span>Période de paie</span><strong>${esc(month)}</strong></div><div><span>Date de paiement</span><strong>${lastDate?esc(fmtDate(lastDate)):'—'}</strong></div><div><span>Net payé</span><strong>${money(net)}</strong></div></div>
  <div class="fx-parties">
   <div class="fx-card"><div class="inv-label">Employeur</div><div class="fx-event">${esc(b.companyName)}</div><div class="inv-client-contact">${[b.address,b.phone].filter(Boolean).map(esc).join('<br>')}</div></div>
   <div class="fx-card"><div class="inv-label">Salarié</div><div class="inv-client">${esc(e.name)}</div>
    <dl class="bp-dl"><dt>Poste</dt><dd>${esc(e.role||'—')}</dd>${e.phone?`<dt>Téléphone</dt><dd>${esc(e.phone)}</dd>`:''}<dt>Embauché le</dt><dd>${esc(fmtDate(e.startDate))}</dd><dt>Ancienneté</dt><dd>${esc(seniority(e.startDate,period)||'—')}</dd><dt>Salaire contractuel</dt><dd>${money(e.salary)} / mois</dd></dl></div>
  </div>
  <div class="inv-body">
   <table class="inv-items"><thead><tr><th class="idx">N°</th><th>Rubrique</th><th>Versé le</th><th>Mode de paiement</th><th class="num">Montant</th></tr></thead><tbody>${rows||'<tr><td colspan="5" class="empty">Aucun paiement enregistré pour ce mois.</td></tr>'}</tbody></table>
   <div class="fx-summary"><div class="fx-left">
     <p class="inv-words">Arrêté le présent bulletin à la somme nette de : <strong>${esc(B.amountInWords(net))}</strong> (${money(net)}).</p>
     <div class="bp-cumul"><div><span>Cumul versé en ${esc(year)}</span><strong>${money(ytd)}</strong></div><div><span>Mois de référence</span><strong>${esc(month)}</strong></div></div>
    </div>
    <div class="inv-totals"><div class="inv-subline"><span>Salaire de base</span><span>${money(salary)}</span></div><div class="inv-subline"><span>Primes</span><span>${money(bonus)}</span></div><div class="inv-net"><span>NET PAYÉ</span><strong>${money(net)}</strong></div></div>
   </div>
   <div class="bp-signs"><div class="bp-signbox"><div class="inv-label">L’employeur · cachet et signature</div>${docStamp(b)}<div class="fx-signline">La Direction · ${esc(b.companyName)}</div></div><div class="bp-signbox"><div class="inv-label">Le salarié · pour acquit</div><small>Signature précédée de la mention « Reçu pour acquit »</small><div class="fx-signline">${esc(e.name)}</div></div></div>
   <p class="bp-note">Bulletin établi d’après les paiements enregistrés. À conserver sans limitation de durée.</p>
  </div>
  ${docFooter(b,false)}
 </div></article>`;
}
function payslipEmployeesFor(period){return (finance.employees||[]).filter(e=>payslipPays(e.id,period).length)}
function openPayslip(employeeId,period){
  const e=(finance.employees||[]).find(x=>x.id===employeeId);if(!e)return;
  showDocPreview({title:'Bulletin de paie · '+e.name+' · '+payslipMonth(period),html:payslipHTML(employeeId,period),print:()=>printPayslips([employeeId],period)});
}
function printPayslips(ids,period){
  const list=ids.filter(id=>payslipPays(id,period).length);if(!list.length)return toast('Aucun paiement enregistré pour ce mois.');
  const one=list.length===1&&(finance.employees||[]).find(e=>e.id===list[0]);
  printDocs(list.map(id=>payslipHTML(id,period)).join(''),'Bulletin de paie '+period+(one?' - '+one.name:''));
}
function openAllPayslips(period){
  const list=payslipEmployeesFor(period);if(!list.length)return toast('Aucun paiement enregistré pour ce mois.');
  showDocPreview({title:'Bulletins de paie · '+payslipMonth(period)+' · '+list.length+' salarié'+(list.length>1?'s':''),html:list.map(e=>payslipHTML(e.id,period)).join(''),print:()=>printPayslips(list.map(e=>e.id),period)});
}
document.addEventListener('click',ev=>{
  const t=ev.target.closest('[data-payslip],[data-payslips-all]');if(!t)return;
  if(t.dataset.payslipsAll)openAllPayslips(t.dataset.payslipsAll);
  else{const [id,period]=t.dataset.payslip.split('|');openPayslip(id,period)}
});
