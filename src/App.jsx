import { useCallback, useEffect, useState } from 'react';

const WORKSPACE_KEY='thWeddingProgramKey';
function workspaceKey(){let key=localStorage.getItem(WORKSPACE_KEY);if(!key){key=crypto.randomUUID();localStorage.setItem(WORKSPACE_KEY,key)}return key}
function App(){
  const [account,setAccount]=useState(null),[finance,setFinance]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[view,setView]=useState('login');
  const key=workspaceKey();
  const request=useCallback(async(path,method='GET',body)=>{
    const response=await fetch(path,{method,headers:{'Content-Type':'application/json','X-Workspace-Key':key},...(body?{body:JSON.stringify(body)}:{})});
    const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Le serveur local ne répond pas.');return data;
  },[key]);
  const reload=useCallback(async()=>{
    setLoading(true);setError('');
    try{
      const state=await request('/api/account');setAccount(state);
      if(state.member){setView('dashboard');const data=await request('/api/finances');setFinance(data)}
      else if(state.user)setView(state.setup?.available?'link':'waiting');
      else if(state.setup?.available)setView('setup');
      else setView(state.setup?.reason?'login':'register-manager');
    }catch(e){setError(e.message)}finally{setLoading(false)}
  },[request]);
  useEffect(()=>{reload()},[reload]);
  async function login(form){const data=Object.fromEntries(new FormData(form));await fetchJSON('/api/auth/login',data);await reload()}
  async function createManager(form){const data=Object.fromEntries(new FormData(form));await request('/api/account','POST',{action:'setup',...data});await fetchJSON('/api/auth/login',data);await reload()}
  async function registerManager(form){const data=Object.fromEntries(new FormData(form));const response=await fetch('/api/auth/register-manager',{method:'POST',headers:{'Content-Type':'application/json','X-Workspace-Key':key},body:JSON.stringify(data)});const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'Inscription impossible.');await reload()}
  async function fetchJSON(path,body){const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Authentification indisponible.');return data}
  async function actionForm(event,action){event.preventDefault();setError('');try{await action(event.currentTarget);await reload()}catch(e){setError(e.message)}}
  async function logout(){await fetchJSON('/api/auth/logout',{});setFinance(null);setAccount(null);setView('login')}

  if(loading&&!account)return <Shell><div className="notice">Connexion au serveur local…</div></Shell>;
  if(!account)return <Shell><section className="card auth-card"><Brand/><h1>Serveur local indisponible</h1><p>Vérifie que Neon répond et que <code>DATABASE_URL</code> est configurée dans <code>.env</code>.</p>{error&&<div className="error">{error}</div>}<button onClick={reload}>Réessayer</button></section></Shell>;
  if(view==='login')return <Shell><section className="card auth-card"><Brand/><h1>Connexion</h1><p>Connecte-toi avec le compte du gérant ou de l’administrateur.</p>{error&&<div className="error">{error}</div>}<form onSubmit={e=>actionForm(e,login)}><Field label="Adresse email" name="email" type="email"/><Field label="Mot de passe" name="password" type="password"/><button>Se connecter</button></form><button className="text-button" onClick={async()=>{const email=prompt('Adresse email du compte');if(!email)return;try{await fetchJSON('/api/auth/recovery',{email});alert('Le lien de réinitialisation a été affiché dans le terminal du serveur local.')}catch(e){setError(e.message)}}}>Mot de passe oublié</button><button className="secondary" onClick={()=>setView('register-manager')}>Inscrire le compte du gérant ou de l’administrateur</button></section></Shell>;
  if(view==='setup')return <Shell><section className="card auth-card"><Brand/><h1>Créer le compte du gérant</h1><p>Ce premier compte devient gérant et rattache {account.setup.records||'les'} prestation(s) présentes sur cet appareil.</p>{error&&<div className="error">{error}</div>}<form onSubmit={e=>actionForm(e,createManager)}><Field label="Nom" name="name"/><Field label="Adresse email" name="email" type="email"/><Field label="Mot de passe · 8 caractères minimum" name="password" type="password"/><button>Créer le compte</button></form></section></Shell>;
  if(view==='register-manager')return <Shell><section className="card auth-card"><Brand/><h1>Inscription du gérant ou de l’administrateur</h1><p>Crée tes identifiants locaux pour le compte gérant ou administrateur déjà rattaché à cet espace. Utilise l’adresse email déjà enregistrée pour ce compte.</p>{error&&<div className="error">{error}</div>}<form onSubmit={e=>actionForm(e,registerManager)}><Field label="Nom" name="name"/><Field label="Adresse email du gérant ou de l’administrateur" name="email" type="email"/><Field label="Mot de passe · 8 caractères minimum" name="password" type="password"/><button>Créer mon accès local</button></form><button className="text-button" onClick={()=>setView('login')}>Retour à la connexion</button></section></Shell>;
  if(view==='link')return <Shell><section className="card auth-card"><Brand/><h1>Rattacher cet espace</h1><p>Connecté comme {account.user?.email}. Ce compte deviendra gérant.</p>{error&&<div className="error">{error}</div>}<button onClick={async()=>{try{await request('/api/account','POST',{action:'setup'});await reload()}catch(e){setError(e.message)}}}>Devenir gérant</button><button className="secondary" onClick={logout}>Changer de compte</button></section></Shell>;
  if(view==='waiting')return <Shell><section className="card auth-card"><Brand/><h1>Accès en attente</h1><p>Le compte {account.user?.email} n’a pas encore accès à cet espace. Demande au gérant de t’ajouter.</p>{account.setup.reason&&<div className="notice">{account.setup.reason}</div>}<button className="secondary" onClick={logout}>Se déconnecter</button></section></Shell>;
  const weddings=finance?.weddings||[],manager=['gerant','admin'].includes(account.member?.role),roleLabel=account.member?.role==='admin'?'Administrateur':manager?'Gérant':'Assistant';
  return <Shell><header className="topbar"><Brand/><div className="account"><span>{account.member?.name||account.member?.email}<small>{roleLabel}</small></span><button className="secondary" onClick={logout}>Déconnexion</button></div></header>
    {error&&<div className="error page-error">{error}</div>}
    <div className="page-head"><div><p className="eyebrow">TH PHOTOGRAPHY · ESPACE DE GESTION</p><h1>Vos prestations</h1><p>Mariages, événements et shootings photo</p></div><a className="button" href="/legacy.html">Ouvrir la gestion complète</a></div>
    <div className="stats"><Stat label="Prestations" value={weddings.length}/><Stat label="À livrer" value={weddings.filter(w=>w.status!=='Livré').length}/><Stat label="Chiffre d’affaires prévu" value={manager?formatMoney(weddings.reduce((n,w)=>n+(Number(w.price)||0),0)):'—'}/></div>
    <div className="grid">{weddings.length?weddings.map(w=><article className="card wedding" key={w.id}><div className="stripe" style={{background:w.color||'#c7a66c'}}/><div className="wedding-content"><div className="row"><span className="type">{typeLabel(w.type)}</span><span className="status">{w.status||'À préparer'}</span></div><h2>{w.client||'Prestation sans nom'}</h2><p>{formatDate(w.date)}{w.venue?` · ${w.venue}`:''}</p>{manager&&<div className="amount">{formatMoney(w.price||0)}</div>}<a className="button secondary open" href="/legacy.html">Ouvrir le dossier</a></div></article>):<div className="card empty"><h2>Aucune prestation en ligne</h2><p>Les règles métier et les écrans complets sont disponibles pendant la migration.</p><a className="button" href="/legacy.html">Ouvrir l’application complète</a></div>}</div>
  </Shell>;
}

function Brand(){return <div className="brand"><img src="/logo-th-photography.jpeg" alt=""/><div><strong>TH PHOTOGRAPHY</strong><small>WEDDING DESK</small></div></div>}
function Shell({children}){return <main className="shell">{children}</main>}
function Field({label,...props}){return <label className="field">{label}<input required {...props}/></label>}
function Stat({label,value}){return <div className="card stat"><small>{label}</small><strong>{value}</strong></div>}
function typeLabel(type){return ({mariage:'Mariage',evenement:'Événement',shooting:'Shooting photo'})[type]||'Mariage'}
function formatMoney(value){return new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}).format(Number(value)||0)+' FCFA'}
function formatDate(value){if(!value)return 'Date à définir';const date=new Date(`${value}T00:00:00`);return Number.isNaN(date.valueOf())?'Date à définir':new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium'}).format(date)}
export default App;
