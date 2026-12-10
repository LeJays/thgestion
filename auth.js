/* Comptes et rôles : connexion obligatoire avant d'ouvrir l'espace de gestion.
   - Gérant/admin : voit et gère tout, crée les comptes de l'équipe.
   - Assistant : prestations, programme, équipe, tâches, livraison et rappels, sans aucun montant. */
(function(){
 const I=window.LocalIdentity;
 const KEY='thWeddingProgramKey';
 // L'ancienne clé de l'appareil permet au gérant de rattacher les dossiers déjà enregistrés.
 let deviceKey=null;try{deviceKey=localStorage.getItem(KEY);if(!deviceKey){deviceKey=crypto.randomUUID();localStorage.setItem(KEY,deviceKey)}}catch{}
 let resolveReady,entered=false;
 window.authReady=new Promise(r=>resolveReady=r);
 window.authInfo=null;
 window.isManager=()=>['gerant','admin'].includes(window.authInfo?.member?.role);
 const ROLE_LABELS={gerant:'Gérant',admin:'Administrateur',assistant:'Assistant'};
 const ROLE_HINTS={gerant:'Accès complet : finances, salaires, factures, comptes.',admin:'Accès complet : finances, salaires, factures, comptes.',assistant:'Prestations, programme, équipe, tâches et livraison. Aucun montant visible.'};
 const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

 const gate=document.createElement('section');
 gate.id='authGate';gate.setAttribute('aria-live','polite');
 gate.innerHTML='<div class="auth-card"><img class="auth-logo" src="logo-th-photography.jpeg" alt="Logo TH Photography"><div class="auth-eyebrow">ESPACE DE GESTION · TH PHOTOGRAPHY</div><div id="authBody"><p class="muted">Vérification de votre session…</p></div></div>';
 document.body.appendChild(gate);
 document.body.classList.add('auth-locked');
 const body=()=>document.getElementById('authBody');

 async function api(method,payload){
  const r=await fetch('/api/account',{method,headers:{'Content-Type':'application/json',...(deviceKey?{'X-Workspace-Key':deviceKey}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(data.error||'Service indisponible. Réessayez.');
  return data;
 }
 function authMessage(e){
  if(I&&e instanceof I.MissingIdentityError)return 'La connexion n’est pas encore activée sur ce site. Réessayez après le prochain déploiement.';
  if(I&&e instanceof I.AuthError){
   if(e.status===401||e.status===400)return 'Email ou mot de passe incorrect.';
   if(e.status===429)return 'Trop de tentatives. Patientez quelques minutes puis réessayez.';
   if(e.status===422)return 'Vérifiez l’email et le mot de passe (8 caractères minimum).';
  }
  return e?.message||'Une erreur est survenue. Réessayez.';
 }
 function form(html,onSubmit){
  body().innerHTML=html;
  const f=body().querySelector('form');
  if(f)f.onsubmit=async e=>{
   e.preventDefault();const btn=f.querySelector('button[type=submit]'),err=f.querySelector('.auth-error');
   btn.disabled=true;err.textContent='';
   try{await onSubmit(new FormData(f))}catch(x){err.textContent=authMessage(x)}finally{btn.disabled=false}
  };
  body().querySelectorAll('[data-auth]').forEach(b=>b.onclick=()=>views[b.dataset.auth]());
 }
 const field=(name,label,type='text',extra='')=>`<div class="field"><label for="auth_${name}">${label}</label><input id="auth_${name}" name="${name}" type="${type}" required ${extra}></div>`;

 const views={
  login(note=''){
   form(`<h1>Connexion</h1><p class="muted">Connectez-vous avec le compte créé par le gérant.</p>${note?`<p class="auth-note">${h(note)}</p>`:''}<form>${field('email','Adresse email','email','autocomplete="email"')}${field('password','Mot de passe','password','autocomplete="current-password"')}<p class="auth-error" role="alert"></p><button type="submit" class="gold">Se connecter</button></form><button class="link-btn" data-auth="forgot">Mot de passe oublié ?</button>`,
    async d=>{await I.login(String(d.get('email')).trim(),String(d.get('password')));await refresh()});
  },
  forgot(){
   form(`<h1>Mot de passe oublié</h1><p class="muted">Recevez un lien par email pour choisir un nouveau mot de passe.</p><form>${field('email','Adresse email','email','autocomplete="email"')}<p class="auth-error" role="alert"></p><button type="submit" class="gold">Créer un lien de réinitialisation</button></form><button class="link-btn" data-auth="login">← Retour à la connexion</button>`,
    async d=>{await I.requestPasswordRecovery(String(d.get('email')).trim());body().querySelector('form').outerHTML='<p class="auth-note">Si un compte existe, un lien valable 30 minutes a été affiché dans le terminal du serveur local.</p>'});
  },
  reset(){
   form(`<h1>Nouveau mot de passe</h1><p class="muted">Choisissez votre nouveau mot de passe (8 caractères minimum).</p><form>${field('password','Nouveau mot de passe','password','minlength="8" autocomplete="new-password"')}<p class="auth-error" role="alert"></p><button type="submit" class="gold">Enregistrer</button></form>`,
    async d=>{await I.updateUser({password:String(d.get('password'))});await refresh()});
  },
  invite(token){
   form(`<h1>Bienvenue</h1><p class="muted">Choisissez votre mot de passe pour activer votre compte.</p><form>${field('password','Mot de passe','password','minlength="8" autocomplete="new-password"')}<p class="auth-error" role="alert"></p><button type="submit" class="gold">Activer mon compte</button></form>`,
    async d=>{await I.acceptInvite(token,String(d.get('password')));await refresh()});
  },
  setup(records){
   form(`<h1>Créer le compte du gérant</h1><p class="muted">L’espace de gestion est désormais protégé par un compte. Ce premier compte devient <strong>gérant</strong> et récupère ${records?`les <strong>${records} prestation(s)</strong> enregistrées sur cet appareil`:'cet espace'}. Vous ajouterez ensuite votre équipe depuis « Comptes et accès ».</p><form>${field('name','Votre nom')}${field('email','Adresse email','email','autocomplete="email"')}${field('password','Mot de passe (8 caractères minimum)','password','minlength="8" autocomplete="new-password"')}<p class="auth-error" role="alert"></p><button type="submit" class="gold">Créer le compte et ouvrir l’espace</button></form><button class="link-btn" data-auth="login">J’ai déjà un compte</button>`,
    async d=>{
     const email=String(d.get('email')).trim(),password=String(d.get('password'));
     await api('POST',{action:'setup',name:String(d.get('name')).trim(),email,password});
     await I.login(email,password);await refresh();
    });
  },
  link(s){
   form(`<h1>Rattacher vos dossiers</h1><p class="muted">Vous êtes connecté avec <strong>${h(s.user.email)}</strong>. Ce compte devient <strong>gérant</strong> et récupère ${s.setup.records?`les <strong>${s.setup.records} prestation(s)</strong> enregistrées sur cet appareil`:'cet espace'}.</p><form><p class="auth-error" role="alert"></p><button type="submit" class="gold">Devenir gérant de cet espace</button></form><button class="link-btn" data-auth="logout">Changer de compte</button>`,
    async()=>{await api('POST',{action:'setup'});await refresh()});
  },
  noaccess(s){
   form(`<h1>Accès en attente</h1><p class="muted">Vous êtes connecté avec <strong>${h(s.user.email)}</strong>, mais ce compte n’a pas encore accès à l’espace de gestion. Demandez au gérant de vous ajouter dans « Comptes et accès ».</p>${s.setup.reason?`<p class="auth-note">${h(s.setup.reason)}</p>`:''}<button class="secondary" data-auth="logout">Se déconnecter</button>`);
  },
  error(message){
   form(`<h1>Connexion indisponible</h1><p class="auth-error">${h(message)}</p><button class="gold" data-auth="retry">Réessayer</button>`);
  },
  async logout(){try{await I.logout()}catch{}location.reload()},
  retry(){refresh()}
 };

 async function refresh(){
  let s;
  try{s=await api('GET')}catch(e){views.error(e.message);return}
  window.authInfo=s;
  if(s.member)return enter(s);
  if(s.user)return s.setup.available?views.link(s):views.noaccess(s);
  if(s.setup.available)return views.setup(s.setup.records);
  views.login(s.setup.reason);
 }

 function enter(s){
  document.body.classList.remove('auth-locked','role-gerant','role-admin','role-assistant');
  document.body.classList.add('role-'+s.member.role);
  gate.hidden=true;
  renderUserChip(s);
  if(!entered){entered=true;resolveReady(s)}
 }

 function renderUserChip(s){
  const bar=document.querySelector('header .toolbar');if(!bar)return;
  document.getElementById('userChip')?.remove();
  const chip=document.createElement('div');chip.id='userChip';chip.className='user-chip';
  chip.innerHTML=`<span><strong>${h(s.member.name||s.member.email)}</strong><small>${h(ROLE_LABELS[s.member.role]||s.member.role)}</small></span><button class="secondary" id="logoutBtn" type="button">Se déconnecter</button>`;
  bar.prepend(chip);
  chip.querySelector('#logoutBtn').onclick=async()=>{
   if(typeof financeDirty!=='undefined'&&financeDirty&&!confirm('Des modifications sont encore en cours d’enregistrement. Se déconnecter quand même ?'))return;
   try{await I.logout()}catch{}
   // Sur un appareil partagé, on ne laisse pas les dossiers en cache après la déconnexion.
   try{localStorage.removeItem('thWeddingDeskPro')}catch{}
   location.reload();
  };
 }

 // Session expirée pendant le travail : on redemande la connexion sans perdre la page.
 window.authExpired=()=>{if(!entered||!gate.hidden)return;gate.hidden=false;document.body.classList.add('auth-locked');views.login('Votre session a expiré. Reconnectez-vous pour continuer : vos modifications en cours sont conservées.')};

 /* Page « Comptes et accès » (gérant). */
 window.renderAccessPage=function(v){
  const s=window.authInfo;if(!s?.member)return;
  if(!window.isManager()){v.innerHTML='<div class="card"><p class="muted">Cette page est réservée au gérant ou à l’administrateur.</p></div>';return}
  const rows=(s.members||[]).map(m=>`<tr><td><strong>${h(m.name||'—')}</strong><br><small>${h(m.email)}</small></td><td>${m.email===s.member.email?`${ROLE_LABELS[m.role]} <small>(vous)</small>`:`<select data-role-for="${h(m.email)}" aria-label="Rôle de ${h(m.name||m.email)}">${Object.entries(ROLE_LABELS).map(([k,l])=>`<option value="${k}" ${k===m.role?'selected':''}>${l}</option>`).join('')}</select>`}</td><td>${h(new Date(m.addedAt).toLocaleDateString('fr-FR'))}</td><td>${m.email===s.member.email?'':`<button class="secondary danger-text" data-remove="${h(m.email)}">Retirer l’accès</button>`}</td></tr>`).join('');
  v.innerHTML=`<div class="page-heading"><div><div class="eyebrow">TH Photography / Pilotage de l’entreprise</div><h1>Comptes et accès</h1><p class="muted page-intro">Chaque membre de l’équipe se connecte avec son propre compte. Le rôle décide de ce qu’il voit. Toutes les modifications sont signées dans le journal d’activité du bilan financier.</p></div></div>
  <div class="finance-grid">
   <div class="card"><h2>Ajouter un membre</h2><form id="memberForm" class="finance-form">
    <div class="fields"><div class="field"><label for="memberName">Nom</label><input id="memberName" required maxlength="120"></div><div class="field"><label for="memberEmail">Adresse email</label><input id="memberEmail" type="email" required></div></div>
    <div class="fields"><div class="field"><label for="memberRole">Rôle</label><select id="memberRole">${Object.entries(ROLE_LABELS).map(([k,l])=>`<option value="${k}" ${k==='assistant'?'selected':''}>${l}</option>`).join('')}</select><div class="hint" id="memberRoleHint">${ROLE_HINTS.assistant}</div></div><div class="field"><label for="memberPassword">Mot de passe provisoire</label><input id="memberPassword" type="text" minlength="8" required autocomplete="off"><div class="hint">8 caractères minimum. Transmettez-le à la personne ; elle pourra le changer avec « Mot de passe oublié ».</div></div></div>
    <p class="auth-error" id="memberError" role="alert"></p><button type="submit" class="gold" id="memberSave">Créer le compte</button></form></div>
   <div class="card"><h2>Rôles</h2><div class="summary">${Object.entries(ROLE_LABELS).map(([k,l])=>`<div class="summaryline"><span><strong>${l}</strong><br><small class="hint">${ROLE_HINTS[k]}</small></span></div>`).join('')}</div></div>
  </div>
  <div class="card" style="margin-top:20px"><h2>Équipe ayant accès</h2><div class="tablewrap"><table><thead><tr><th>Membre</th><th>Rôle</th><th>Ajouté le</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="4" class="muted">Aucun membre.</td></tr>'}</tbody></table></div></div>`;
  const toastMsg=m=>window.toast?toast(m):alert(m);
  const update=async(payload,ok)=>{try{const d=await api('POST',payload);s.members=d.members;toastMsg(ok);window.renderAccessPage(v)}catch(e){toastMsg(e.message);window.renderAccessPage(v)}};
  v.querySelector('#memberRole').onchange=e=>{v.querySelector('#memberRoleHint').textContent=ROLE_HINTS[e.target.value]};
  v.querySelector('#memberForm').onsubmit=async e=>{
   e.preventDefault();const btn=v.querySelector('#memberSave'),err=v.querySelector('#memberError');btn.disabled=true;err.textContent='';
   try{const d=await api('POST',{action:'add-member',name:v.querySelector('#memberName').value,email:v.querySelector('#memberEmail').value,role:v.querySelector('#memberRole').value,password:v.querySelector('#memberPassword').value});s.members=d.members;toastMsg(d.outcome==='existing'?'Accès ajouté. Cette personne avait déjà un compte : elle garde son mot de passe actuel.':'Compte créé. Transmettez l’email et le mot de passe provisoire à la personne.');window.renderAccessPage(v)}
   catch(x){err.textContent=x.message;btn.disabled=false}
  };
  v.querySelectorAll('[data-role-for]').forEach(sel=>sel.onchange=()=>update({action:'update-member',email:sel.dataset.roleFor,role:sel.value},'Rôle mis à jour.'));
  v.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{if(confirm('Retirer l’accès de '+b.dataset.remove+' ? La personne ne pourra plus ouvrir l’espace.'))update({action:'remove-member',email:b.dataset.remove},'Accès retiré.')});
 };

 (async()=>{
  if(!I){views.error('Le module de connexion n’a pas pu se charger. Vérifiez votre connexion puis rechargez la page.');return}
  try{
   const cb=await I.handleAuthCallback();
   if(cb?.type==='recovery')return views.reset();
   if(cb?.type==='invite')return views.invite(cb.token);
  }catch(e){views.login(authMessage(e));return}
  refresh();
 })();
})();
