/* Rappels WhatsApp / SMS aux salariés et aux prestataires.
   Chargé avant finance.js. Le message est préparé ici ; l'envoi se fait depuis WhatsApp ou l'application SMS. */
const R=ReminderMath;
const reminderCompany=()=>(typeof billing==='function'&&billing().companyName)||'TH PHOTOGRAPHY';
// Coordonnées ajoutées au remerciement client pour qu'il puisse les partager (Paramètres de facturation).
const reminderContact=()=>{const b=typeof billing==='function'?billing():{};return [b.phone&&'Tél. : '+b.phone,b.website,b.email].filter(Boolean).join(' · ')};
const sentKey='thRemindersSent';
function sentReminders(){try{return JSON.parse(localStorage.getItem(sentKey)||'{}')||{}}catch(e){return {}}}
function markReminderSent(id){
  try{const all=sentReminders(),limit=new Date(Date.now()-90*864e5).toISOString().slice(0,10);
    for(const k of Object.keys(all))if(all[k]<limit)delete all[k];
    all[id]=today();localStorage.setItem(sentKey,JSON.stringify(all))}catch(e){}
}
function reminderButtonsHTML(r){
  const sent=sentReminders()[r.id];
  const status=`<span class="reminder-sent" data-reminder-status="${esc(r.id)}">${sent?'Envoyé le '+esc(fmtDate(sent)):''}</span>`;
  if(!r.links)return `<span class="reminder-actions"><span class="pill warn" title="Ajoutez un numéro de téléphone pour envoyer le rappel">Numéro manquant</span>${status}</span>`;
  return `<span class="reminder-actions"><a class="reminder-btn wa" href="${esc(r.links.whatsapp)}" target="_blank" rel="noopener" data-reminder-id="${esc(r.id)}" title="${esc(r.message)}">WhatsApp</a><a class="reminder-btn sms" href="${esc(r.links.sms)}" data-reminder-id="${esc(r.id)}" title="${esc(r.message)}">SMS</a>${status}</span>`;
}
function dueReminders(){
  if(typeof financeReady!=='undefined'&&!financeReady)return [];
  return R.due({weddings:db.weddings,employees:finance.employees||[],expenses:finance.expenses||[],daysOf:typeof daysFor==='function'?daysFor:null,today:today(),company:reminderCompany(),contact:reminderContact()});
}
const overviewHeading=n=>n+' rappel'+(n>1?'s':'')+' à envoyer';
// Tableau de bord : seuls les rappels pas encore envoyés s'affichent, en version compacte (message repliable).
function overviewRemindersHTML(){
  const sent=sentReminders(),list=dueReminders().filter(r=>!sent[r.id]);if(!list.length)return '';
  const item=r=>`<div class="reminder-item ${r.type}" data-overview-reminder="${esc(r.id)}"><span class="reminder-text"><strong>${esc(r.name||'—')}</strong><small>${esc(r.detail)}</small><details class="reminder-msg"><summary>Voir le message</summary><em>${esc(r.message)}</em></details></span>${reminderButtonsHTML(r)}</div>`;
  return `<div class="card reminders-card compact"><div class="reminders-head"><div class="eyebrow">Rappels à envoyer aujourd’hui</div><h2 data-overview-reminders-count>${overviewHeading(list.length)}</h2><details class="reminder-help"><summary>?</summary><p class="hint">Salaires : le ${R.PAY_DAY} de chaque mois, pour le mois écoulé. Prestataires : ${R.VENDOR_DAYS_BEFORE} jours avant chaque journée d’événement. Salaire payé : un message de confirmation est proposé pendant ${R.PAID_NOTICE_DAYS} jours. Clients : un remerciement adapté au type de prestation est proposé pendant ${R.THANKS_DAYS} jours après la dernière journée. Employés : un rappel de leurs tâches ${R.TASK_DAYS_BEFORE} jours avant la date à livrer, et tant qu’elles sont en retard. Le bouton ouvre WhatsApp ou vos SMS avec le message prêt ; une fois envoyé, le rappel quitte le tableau de bord.</p></details></div><div class="reminder-list">${list.map(item).join('')}</div></div>`;
}
// Retire du tableau de bord un rappel qui vient d'être envoyé ; la carte disparaît quand tout est envoyé.
function removeOverviewReminder(id){
  document.querySelectorAll('[data-overview-reminder]').forEach(el=>{
    if(el.dataset.overviewReminder!==id)return;
    const card=el.closest('.reminders-card');el.classList.add('leaving');
    setTimeout(()=>{el.remove();if(!card)return;const n=card.querySelectorAll('[data-overview-reminder]').length;
      if(!n)card.remove();else{const h=card.querySelector('[data-overview-reminders-count]');if(h)h.textContent=overviewHeading(n)}},400);
  });
}
// Bouton de la page Salaires : rappel pour le mois de paie affiché.
function employeeReminderHTML(e,period){
  const paid=(finance.expenses||[]).find(x=>x.payKind==='salary'&&x.employeeId===e.id&&x.payPeriod===period);
  if(paid)return reminderButtonsHTML(R.salaryPaidReminder({employee:e,payment:paid,expenses:finance.expenses||[],company:reminderCompany()}));
  const message=R.salaryMessage({employee:e,period,paidOn:paid&&paid.date,today:today(),company:reminderCompany()});
  return reminderButtonsHTML({id:'sal:'+e.id+':'+period,message,links:R.links(e.phone,message)});
}
// Page Salaires : messages de confirmation des salaires payés du mois, à envoyer une fois le paiement fait.
function paidSalaryNoticesHTML(period){
  const staff=finance.employees||[],exp=finance.expenses||[],sent=sentReminders();
  const list=exp.filter(x=>x.payKind==='salary'&&x.payPeriod===period).map(p=>{const e=staff.find(s=>s.id===p.employeeId);return e&&R.salaryPaidReminder({employee:e,payment:p,expenses:exp,company:reminderCompany()})}).filter(Boolean);
  const left=list.filter(r=>!sent[r.id]);if(!left.length)return '';
  const item=r=>`<div class="reminder-item salary"><span class="reminder-text"><strong>${esc(r.name)}</strong><small>${esc(r.detail)}</small><em>${esc(r.message)}</em></span>${reminderButtonsHTML(r)}</div>`;
  return `<div class="card reminders-card paid-notices"><div class="eyebrow">Salaire payé</div><h2>${left.length} message${left.length>1?'s':''} de confirmation à envoyer</h2><p class="hint">Prévenez chaque employé que son salaire est versé. Le bouton ouvre WhatsApp ou vos SMS avec le message prêt.</p><div class="reminder-list">${left.map(item).join('')}</div></div>`;
}
// Boutons de la fiche prestation : prochaine journée de l'événement (ou la principale).
function vendorReminderHTML(w,v){
  if(v.status==='Annulé')return '';
  const days=(typeof daysFor==='function'?daysFor(w):[{id:'primary',date:w.date,venue:w.venue}]).filter(d=>d.date);
  const day=days.find(d=>d.date>=today())||days[days.length-1];
  if(!day)return '<span class="hint">Date à préciser</span>';
  const message=R.vendorMessage({vendor:v,wedding:w,day,today:today(),company:reminderCompany()});
  return reminderButtonsHTML({id:'ven:'+w.id+':'+v.id+':'+day.date,message,links:R.links(v.phone,message)});
}
// Fiche prestation, onglet Livraison : message de remerciement au client.
function renderClientThanks(w){
  const box=document.getElementById('clientThanks');if(!box)return;
  const r=R.clientThanksReminder({wedding:w,company:reminderCompany(),contact:reminderContact()});
  box.innerHTML=`<div class="reminder-item client"><span class="reminder-text"><strong>${esc(w.client||'Client')}</strong><small>${esc(w.phone||'Ajoutez le téléphone du client dans la fiche pour l’envoyer')}</small><em>${esc(r.message)}</em></span>${reminderButtonsHTML(r)}<button type="button" class="secondary smallbtn" data-copy-thanks>Copier le message</button></div>`;
  box.querySelector('[data-copy-thanks]').onclick=()=>navigator.clipboard?.writeText(r.message).then(()=>toast('Message copié.'),()=>toast('Copie impossible : sélectionnez le texte.'));
}
document.addEventListener('click',e=>{
  const a=e.target.closest&&e.target.closest('[data-reminder-id]');if(!a)return;
  const id=a.dataset.reminderId;markReminderSent(id);
  document.querySelectorAll('[data-reminder-status]').forEach(s=>{if(s.dataset.reminderStatus===id)s.textContent='Envoyé le '+fmtDate(today())});
  removeOverviewReminder(id);
});
// Tâches : assignation à un employé et date à livrer (fiche prestation, onglet Tâches).
const activeStaff=()=>(typeof finance!=='undefined'&&finance.employees||[]).filter(e=>e.active);
function taskAssignHTML(w,t){
  const staff=activeStaff(),cur=(typeof finance!=='undefined'&&finance.employees||[]).find(e=>e.id===t.assignee);
  const opts=[...staff,...(cur&&!cur.active?[cur]:[])].map(e=>`<option value="${esc(e.id)}" ${e.id===t.assignee?'selected':''}>${esc(e.name)}</option>`).join('');
  return `<span class="task-assign"><select data-task-assign="${esc(t.id)}" aria-label="Employé responsable de ${esc(t.name)}"><option value="">Non assignée</option>${opts}</select><input type="date" data-task-due="${esc(t.id)}" value="${esc(t.dueDate||'')}" aria-label="Date à livrer" title="Date à livrer${w.deliveryDate&&!t.dueDate?' (par défaut : livraison du '+esc(fmtDate(w.deliveryDate))+')':''}"></span>`;
}
const taskItemHTML=r=>`<div class="reminder-item task"><span class="reminder-text"><strong>${esc(r.name)}</strong><small>${esc(r.detail)}</small><em>${esc(r.message)}</em></span>${reminderButtonsHTML(r)}</div>`;
function staffTaskReminders(weddings){
  return activeStaff().map(e=>{const items=R.employeeTasks({employee:e,weddings,today:today()});return items.length&&R.taskReminder({employee:e,items,today:today(),company:reminderCompany()})}).filter(Boolean);
}
// Notifications des employés pour les tâches de cette prestation.
function renderTaskNotices(w){
  const box=document.getElementById('taskNotices');if(!box)return;
  const staff=activeStaff();
  if(!staff.length){box.innerHTML='<p class="hint">Ajoutez vos employés dans « Salaires et primes » pour leur assigner des tâches et les prévenir.</p>';return}
  const list=staffTaskReminders([w]);
  box.innerHTML=`<div class="task-notices"><h3>Prévenir les employés</h3><p class="hint">Assignez chaque tâche à un employé et fixez sa date à livrer (par défaut, la date de livraison de la prestation). Chaque employé reçoit un message avec la liste de ses tâches.</p>${list.length?`<div class="reminder-list">${list.map(taskItemHTML).join('')}</div>`:'<p class="muted">Aucune tâche en cours n’est assignée.</p>'}</div>`;
}
// Page « Tâches et livraisons » : tâches à livrer de chaque employé, toutes prestations confondues.
function staffTasksBoardHTML(){
  const list=staffTaskReminders(db.weddings||[]);
  return `<div class="card reminders-card"><div class="eyebrow">Notifications des employés</div><h2>Tâches à livrer par employé</h2><p class="hint">Assignez les tâches dans l’onglet « Tâches & livrables » de chaque prestation. Un rappel apparaît aussi sur le tableau de bord ${R.TASK_DAYS_BEFORE} jours avant chaque date à livrer et tant qu’une tâche est en retard.</p>${list.length?`<div class="reminder-list">${list.map(taskItemHTML).join('')}</div>`:'<p class="muted">Aucune tâche en cours n’est assignée à un employé.</p>'}</div>`;
}
