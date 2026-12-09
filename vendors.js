/* Répertoire des prestataires : le nom et le numéro de chaque prestataire sont enregistrés en base.
   - Tout prestataire saisi dans une prestation est ajouté automatiquement au répertoire.
   - Dans une prestation, taper le nom d'un prestataire connu complète son numéro et son rôle.
   - Modifier un numéro dans le répertoire le met à jour dans les prestations à venir. */
const vendorRoles=['Photographe','Vidéaste','Créateur de contenu','Assistant','Retoucheur','Drone','Autre'];
let editingVendorContact=null,vendorSearch='',vendorMergeTimer=null,vendorMergeRunning=false,vendorMergeAgain=false;
const vendorKey=name=>String(name||'').trim().replace(/\s+/g,' ').toLowerCase();
const vendorContacts=()=>finance.vendors||[];
function vendorContactByName(name){const k=vendorKey(name);return k?vendorContacts().find(v=>vendorKey(v.name)===k)||null:null}

/* ---------- Saisie automatique dans la fiche prestation ---------- */
function refreshVendorDatalist(){
  let list=document.getElementById('vendorContactList');
  if(!list){list=document.createElement('datalist');list.id='vendorContactList';document.body.appendChild(list)}
  list.innerHTML=vendorContacts().map(v=>`<option value="${esc(v.name)}" label="${esc([v.role,v.phone].filter(Boolean).join(' · '))}"></option>`).join('');
  refreshVendorPicker();
}
// Liste déroulante « Choisir dans le répertoire » de l'onglet Équipe d'une prestation.
function refreshVendorPicker(){
  const sel=document.getElementById('pickVendor');if(!sel)return;
  const contacts=[...vendorContacts()].sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));
  sel.innerHTML=`<option value="">${contacts.length?'Choisir dans le répertoire…':'Répertoire vide'}</option>`+contacts.map(c=>`<option value="${esc(c.id)}">${esc(c.name+' — '+[c.role,c.phone||'sans numéro'].filter(Boolean).join(' · '))}</option>`).join('');
  sel.disabled=!contacts.length;
}
function addVendorFromDirectory(id){
  const w=current(),c=vendorContacts().find(x=>x.id===id);if(!w||!c)return;
  const already=(w.vendors||[]).some(v=>vendorKey(v.name)===vendorKey(c.name));
  w.vendors.push({id:uid(),role:vendorRoles.includes(c.role)?c.role:(c.role?'Autre':'Photographe'),name:c.name,phone:c.phone||'',price:0,paid:0,status:'À contacter'});
  persistAndRender(already?c.name+' est déjà dans cette prestation : une ligne de plus a été ajoutée.':c.name+' ajouté'+(c.phone?' avec son numéro.':'. Son numéro n’est pas encore enregistré.'));
}
document.getElementById('pickVendor')?.addEventListener('change',e=>{const id=e.target.value;e.target.value='';if(id)addVendorFromDirectory(id)});
// Appelé quand le nom d'un prestataire change dans une prestation.
function fillVendorFromDirectory(v){
  const c=vendorContactByName(v.name);if(!c)return;
  if(!String(v.phone||'').trim()&&c.phone)v.phone=c.phone;
  if(c.role&&vendorRoles.includes(c.role)&&(!v.role||v.role==='Photographe'))v.role=c.role;
}

/* ---------- Enregistrement automatique des prestataires des prestations ---------- */
function unregisteredVendors(){
  const known=new Map(vendorContacts().map(v=>[vendorKey(v.name),v])),out=new Map();
  for(const w of db.weddings)for(const v of w.vendors||[]){
    const k=vendorKey(v.name);if(!k)continue;
    const phone=String(v.phone||'').trim(),c=known.get(k);
    if(c&&(c.phone||!phone)&&(c.role||!v.role))continue;
    const prev=out.get(k);
    if(!prev||(!prev.phone&&phone))out.set(k,{name:String(v.name).trim().replace(/\s+/g,' ').slice(0,200),phone:phone.slice(0,60),role:String(v.role||'').slice(0,120)});
  }
  return [...out.values()].slice(0,500);
}
function scheduleVendorDirectorySync(){clearTimeout(vendorMergeTimer);vendorMergeTimer=setTimeout(syncVendorDirectory,1200)}
async function syncVendorDirectory(){
  if(!financeReady)return;
  if(vendorMergeRunning){vendorMergeAgain=true;return}
  const items=unregisteredVendors();if(!items.length)return;
  vendorMergeRunning=true;
  try{
    const data=await apiRequest('business','POST',{action:'vendor-contacts-merge',items});
    finance.vendors=data.vendors||[];refreshVendorDatalist();
    const typing=document.activeElement&&$('workspaceView')?.contains(document.activeElement);
    if(activePage==='team'&&!typing)renderFinancePage();
  }catch(e){/* nouvel essai à la prochaine modification */}
  finally{vendorMergeRunning=false;if(vendorMergeAgain){vendorMergeAgain=false;scheduleVendorDirectorySync()}}
}

/* ---------- Page Équipe et prestataires ---------- */
function vendorEngagements(name){
  const k=vendorKey(name);
  return db.weddings.flatMap(w=>(w.vendors||[]).filter(v=>vendorKey(v.name)===k).map(v=>({w,v})));
}
function phoneLinksHTML(phone){
  const n=ReminderMath.normalizePhone?ReminderMath.normalizePhone(phone):'';
  if(!phone)return '<span class="pill warn">Numéro manquant</span>';
  return `<a href="tel:${esc(n?'+'+n:phone)}" class="vendor-phone">${esc(phone)}</a>${n?` <a class="reminder-btn wa" href="https://wa.me/${esc(n)}" target="_blank" rel="noopener">WhatsApp</a>`:''}`;
}
function renderVendorsPage(v){
  const contacts=vendorContacts(),now=today();
  const ed=contacts.find(c=>c.id===editingVendorContact)||null;if(!ed)editingVendorContact=null;
  const q=vendorKey(vendorSearch);
  const rows=contacts.map(c=>{const eng=vendorEngagements(c.name);return {c,eng,price:eng.reduce((s,x)=>s+(Number(x.v.price)||0),0),paid:eng.reduce((s,x)=>s+(Number(x.v.paid)||0),0),next:eng.map(x=>x.w.date).filter(d=>d&&d>=now).sort()[0]||''}})
    .filter(r=>!q||[r.c.name,r.c.phone,r.c.role,r.c.notes].join(' ').toLowerCase().includes(q));
  const missing=contacts.filter(c=>!c.phone).length,pending=unregisteredVendors().length;
  const engagements=db.weddings.flatMap(w=>(w.vendors||[]).map(x=>({w,x}))).sort((a,b)=>(b.w.date||'').localeCompare(a.w.date||''));
  const count=(label,n,sub,cls='')=>`<div class="stat ${cls}"><label>${label}</label><strong>${n}</strong><small>${sub}</small></div>`;
  v.innerHTML=heading('Équipe et prestataires','Le répertoire de vos prestataires : nom et numéro de chacun, enregistrés une fois pour toutes. Les prestataires ajoutés dans une prestation y sont enregistrés automatiquement.','07')+
  `<div class="finance-stats">${count('Prestataires enregistrés',contacts.length,'Dans votre répertoire','accent')}${count('Sans numéro',missing,missing?'Ajoutez leur numéro pour les rappels':'Tous ont un numéro')}${count('Engagements',engagements.length,'Toutes prestations confondues')}${stat('Reste à payer aux prestataires',engagements.reduce((s,e)=>s+Math.max(0,(Number(e.x.price)||0)-(Number(e.x.paid)||0)),0),'Coûts prévus − montants payés')}</div>
  ${pending?`<div class="card vendor-pending"><span>${pending} prestataire${pending>1?'s':''} des prestations ${pending>1?'ne sont':'n’est'} pas encore dans le répertoire.</span><button type="button" class="gold smallbtn" id="vendorMergeNow">Enregistrer maintenant</button></div>`:''}
  <div class="finance-grid"><div class="card"><div class="row"><h2>Répertoire des prestataires</h2><label class="vendor-search">Rechercher<input id="vendorSearch" value="${esc(vendorSearch)}" placeholder="Nom, numéro, rôle…"></label></div><div class="tablewrap"><table><thead><tr><th>Nom</th><th>Rôle</th><th>Numéro</th><th>Prestations</th><th>Engagé / payé</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td><strong>${esc(r.c.name)}</strong>${r.c.notes?`<br><small class="hint">${esc(r.c.notes)}</small>`:''}</td><td>${esc(r.c.role||'—')}</td><td>${phoneLinksHTML(r.c.phone)}</td><td>${r.eng.length}${r.next?`<br><small class="hint">Prochaine : ${esc(fmtDate(r.next))}</small>`:''}</td><td>${money(r.price)}<br><small class="hint">payé ${money(r.paid)}</small></td><td class="doc-actions"><button type="button" class="gold smallbtn" data-vr-contact="${esc(r.c.id)}">Reçu</button><button type="button" class="secondary smallbtn" data-vc-edit="${esc(r.c.id)}">Modifier</button><button type="button" class="secondary smallbtn danger-text" data-vc-delete="${esc(r.c.id)}" aria-label="Supprimer ${esc(r.c.name)}">Supprimer</button></td></tr>`).join('')||`<tr><td colspan="6" class="muted">${contacts.length?'Aucun prestataire ne correspond à la recherche.':'Ajoutez votre premier prestataire avec le formulaire.'}</td></tr>`}</tbody></table></div></div>
  <div class="card"><h2>${ed?'Modifier '+esc(ed.name):'Ajouter un prestataire'}</h2><form id="vendorContactForm" class="finance-form"><div class="field"><label for="vcName">Nom *</label><input id="vcName" required maxlength="200" value="${esc(ed?.name||'')}" placeholder="Nom et prénom"></div><div class="field"><label for="vcPhone">Numéro de téléphone</label><input id="vcPhone" type="tel" maxlength="60" value="${esc(ed?.phone||'')}" placeholder="6 XX XX XX XX"></div><div class="field"><label for="vcRole">Rôle</label><select id="vcRole"><option value="">—</option>${[...new Set([...vendorRoles,ed?.role].filter(Boolean))].map(r=>`<option ${r===(ed?.role||'')?'selected':''}>${esc(r)}</option>`).join('')}</select></div><div class="field"><label for="vcNotes">Notes</label><textarea id="vcNotes" rows="2" maxlength="2000" placeholder="Tarif habituel, matériel, disponibilités…">${esc(ed?.notes||'')}</textarea></div><p class="form-error" id="vcError" role="alert"></p><div class="actions">${ed?'<button type="button" class="secondary" id="vcCancel">Annuler</button>':''}<button class="gold" id="vcSave">${ed?'Enregistrer':'Ajouter au répertoire'}</button></div><p class="hint">Un numéro à 9 chiffres est considéré comme camerounais (+237). Le numéro sert aux rappels WhatsApp et SMS.</p></form></div></div>
  <div class="card"><h2>Engagements par prestation</h2><div class="tablewrap"><table><thead><tr><th>Prestataire</th><th>Rôle</th><th>Prestation</th><th>Date</th><th>Numéro</th><th>Engagé</th><th>Payé</th><th></th></tr></thead><tbody>${engagements.map(({w,x})=>`<tr><td>${esc(x.name||'—')}</td><td>${esc(x.role||'—')}</td><td>${esc(w.client||'Sans nom')} <small class="hint">· ${esc(kindLabel(w))}</small></td><td>${esc(fmtDate(w.date)||'—')}</td><td>${esc(x.phone||'—')}</td><td>${money(x.price)}</td><td>${money(x.paid)}</td><td class="doc-actions"><button type="button" class="gold smallbtn" data-vr-engagement="${esc(w.id+'|'+x.id)}" ${x.name?'':'disabled'}>Reçu</button><button class="secondary smallbtn" data-open-record="${esc(w.id)}">Ouvrir</button></td></tr>`).join('')||'<tr><td colspan="8" class="muted">Les engagements apparaissent quand vous ajoutez des prestataires à vos prestations.</td></tr>'}</tbody></table></div></div>
  ${window.vendorReceiptsCardHTML?vendorReceiptsCardHTML():''}`;
  bindVendorsPage();
}
function bindVendorsPage(){
  if($('vendorMergeNow'))$('vendorMergeNow').onclick=()=>{clearTimeout(vendorMergeTimer);syncVendorDirectory().then(()=>toast('Prestataires enregistrés dans le répertoire.'))};
  if($('vendorSearch')){let timer;$('vendorSearch').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{vendorSearch=$('vendorSearch').value;const pos=$('vendorSearch').selectionStart;renderFinancePage();$('vendorSearch').focus();$('vendorSearch').setSelectionRange(pos,pos)},250)}}
  $('workspaceView').querySelectorAll('[data-vc-edit]').forEach(b=>b.onclick=()=>{editingVendorContact=b.dataset.vcEdit;renderFinancePage();$('vcName')?.focus()});
  $('workspaceView').querySelectorAll('[data-vc-delete]').forEach(b=>b.onclick=()=>deleteVendorContact(b.dataset.vcDelete));
  if($('vcCancel'))$('vcCancel').onclick=()=>{editingVendorContact=null;renderFinancePage()};
  if($('vendorContactForm'))$('vendorContactForm').onsubmit=async e=>{
    e.preventDefault();$('vcError').textContent='';
    const old=vendorContacts().find(c=>c.id===editingVendorContact)||null;
    const body={action:'vendor-contact',id:old?.id||'vc_'+uuid(),name:$('vcName').value.trim().replace(/\s+/g,' '),phone:$('vcPhone').value.trim(),role:$('vcRole').value,notes:$('vcNotes').value.trim()};
    if(!body.name){$('vcError').textContent='Indiquez le nom du prestataire.';return}
    const dup=vendorContactByName(body.name);if(dup&&dup.id!==body.id){$('vcError').textContent='« '+dup.name+' » est déjà dans le répertoire. Utilisez « Modifier ».';return}
    const r=await businessRequest(body);if(r.error){if($('vcError'))$('vcError').textContent=r.error;return}
    const updated=old?propagateVendorContact(old,body):0;
    editingVendorContact=null;renderFinancePage();
    toast(old?'Prestataire modifié.'+(updated?' Numéro mis à jour dans '+updated+' prestation'+(updated>1?'s':'')+' à venir.':''):'Prestataire ajouté au répertoire.');
  };
}
// Reporte le nouveau nom / numéro dans les prestations à venir où ce prestataire est engagé.
function propagateVendorContact(old,next){
  const now=today();let n=0;
  for(const w of db.weddings){
    if(!(w.date&&w.date>=now))continue;let changed=false;
    for(const v of w.vendors||[])if(vendorKey(v.name)===vendorKey(old.name)&&(v.name!==next.name||v.phone!==next.phone)){
      if(next.phone||!v.phone)v.phone=next.phone;v.name=next.name;changed=true;
    }
    if(changed)n++;
  }
  if(n){persist();renderDashboard();if(currentId&&current())renderDetail()}
  return n;
}
async function deleteVendorContact(id){
  const c=vendorContacts().find(x=>x.id===id);if(!c)return;
  const used=vendorEngagements(c.name).length;
  if(!confirm(`Retirer « ${c.name} » du répertoire ?`+(used?` Il reste affiché dans ${used} prestation${used>1?'s':''} et sera réenregistré si vous modifiez sa ligne dans une prestation.`:'')))return;
  const r=await businessRequest({action:'vendor-contact-delete',id});
  if(r.error)toast(r.error);else{if(editingVendorContact===id)editingVendorContact=null;toast('Prestataire retiré du répertoire.')}
}
