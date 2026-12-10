import {getDatabase} from '../platform/database.mjs';
import {getUser,admin} from '../platform/identity.mjs';
import {ROLES,isManagerRole,normalizeEmail,sameOrigin,workspaceFromKey,errorResponse,accessFor,requireManager} from '../lib/finance.mjs';
// Comptes de l'équipe. Le premier compte (gérant) rattache les dossiers déjà présents sur l'appareil
// habituel ; il crée ensuite les comptes de ses assistants depuis la page « Comptes et accès ».
const headers={'Cache-Control':'no-store'};
const validEmail=(e:string)=>/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);
const text=(s:unknown,max:number)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;

async function setupState(pool:any,req:Request){
 const any=(await pool.query('SELECT 1 FROM workspace_members LIMIT 1')).rows.length>0;
 if(any)return {available:false,reason:''};
 const workspace=workspaceFromKey(req);
 if(!workspace)return {available:false,reason:'Espace introuvable sur cet appareil.'};
 const here=Number((await pool.query('SELECT count(*)::int AS n FROM wedding_records WHERE workspace=$1',[workspace])).rows[0].n);
 const elsewhere=Number((await pool.query('SELECT count(*)::int AS n FROM wedding_records WHERE workspace<>$1',[workspace])).rows[0].n);
 // On ne rattache pas un espace vide quand les dossiers de l'entreprise se trouvent sur un autre appareil.
 if(!here&&elsewhere)return {available:false,reason:'Vos dossiers ne sont pas sur cet appareil. Ouvrez cette page depuis l’ordinateur ou le téléphone que vous utilisez habituellement pour créer le compte du gérant.'};
 return {available:true,reason:'',workspace,records:here};
}

async function createIdentityUser(email:string,password:string,name:string){
 try{await admin.createUser({email,password,data:{user_metadata:{full_name:name}}});return 'created'}
 catch(e:any){
  // 422 : l'adresse a déjà un compte. La personne garde alors son mot de passe actuel.
  if(e?.status===422)return 'existing';
  throw Error('400:Création du compte impossible : '+(e?.message||'réessayez.'));
 }
}

async function members(pool:any,workspace:string){
 return (await pool.query('SELECT email,role,name,added_at AS "addedAt" FROM workspace_members WHERE workspace=$1 ORDER BY role,lower(name),email',[workspace])).rows;
}

export default async(req:Request)=>{
 try{
  sameOrigin(req);
  const pool=getDatabase().pool;
  if(req.method==='GET'){
   const user=await getUser();
   const email=normalizeEmail(user?.email);
   const row=email?(await pool.query('SELECT email,role,name,workspace FROM workspace_members WHERE email=$1',[email])).rows[0]||null:null;
   const setup=row?{available:false,reason:''}:await setupState(pool,req);
   const list=row&&isManagerRole(row.role)?await members(pool,row.workspace):[];
   const member=row?{email:row.email,role:row.role,name:row.name}:null;
   return Response.json({user:user?{email,name:user.name||''}:null,member,setup:{available:setup.available,reason:setup.reason,records:(setup as any).records||0},members:list},{headers});
  }
  if(req.method!=='POST')return new Response('Method not allowed',{status:405});
  const body=await req.json().catch(()=>{throw Error('400:Requête invalide.')});

  if(body?.action==='setup'){
   const user=await getUser();
   const email=user?normalizeEmail(user.email):normalizeEmail(body.email);
   const name=String(body.name||user?.name||'').trim().slice(0,120);
   if(!validEmail(email))throw Error('400:Adresse email invalide.');
   if(!user&&(typeof body.password!=='string'||body.password.length<8||body.password.length>200))throw Error('400:Le mot de passe doit contenir au moins 8 caractères.');
   const c=await pool.connect();
   try{
    await c.query('BEGIN');
    await c.query('LOCK TABLE workspace_members IN EXCLUSIVE MODE');
    const setup=await setupState(c,req);
    if(!setup.available)throw Error('403:'+(setup.reason||'Le compte du gérant existe déjà. Connectez-vous.'));
    let outcome='linked';
    if(!user){
     outcome=await createIdentityUser(email,body.password,name);
     if(outcome==='existing')throw Error('400:Un compte existe déjà avec cette adresse. Connectez-vous avec, puis rattachez vos dossiers.');
    }
    await c.query('INSERT INTO workspace_members(email,workspace,role,name,added_at) VALUES($1,$2,$3,$4,$5)',[email,setup.workspace,'gerant',name,new Date().toISOString()]);
    await c.query('COMMIT');
    return Response.json({ok:true,outcome},{headers});
   }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
  }

  const access=await accessFor(req);requireManager(access.role);
  const {workspace}=access;
  if(body?.action==='add-member'){
   const email=normalizeEmail(body.email),name=String(body.name||'').trim();
   if(!validEmail(email))throw Error('400:Adresse email invalide.');
   if(!text(name,120))throw Error('400:Indiquez le nom de la personne.');
   if(!ROLES.includes(body.role))throw Error('400:Rôle invalide.');
   if(typeof body.password!=='string'||body.password.length<8||body.password.length>200)throw Error('400:Le mot de passe provisoire doit contenir au moins 8 caractères.');
   const existing=(await pool.query('SELECT workspace FROM workspace_members WHERE email=$1',[email])).rows[0];
   if(existing)throw Error('400:Cette adresse a déjà accès à l’espace.');
   const outcome=await createIdentityUser(email,body.password,name);
   await pool.query('INSERT INTO workspace_members(email,workspace,role,name,added_at) VALUES($1,$2,$3,$4,$5)',[email,workspace,body.role,name,new Date().toISOString()]);
   return Response.json({ok:true,outcome,members:await members(pool,workspace)},{headers});
  }
  if(body?.action==='update-member'||body?.action==='remove-member'){
   const email=normalizeEmail(body.email);
   if(email===access.email)throw Error('400:Vous ne pouvez pas modifier ou retirer votre propre accès.');
   const target=(await pool.query('SELECT role FROM workspace_members WHERE email=$1 AND workspace=$2',[email,workspace])).rows[0];
   if(!target)throw Error('400:Membre introuvable.');
   if(body.action==='remove-member')await pool.query('DELETE FROM workspace_members WHERE email=$1 AND workspace=$2',[email,workspace]);
   else{
    if(!ROLES.includes(body.role))throw Error('400:Rôle invalide.');
    await pool.query('UPDATE workspace_members SET role=$3 WHERE email=$1 AND workspace=$2',[email,workspace,body.role]);
   }
   return Response.json({ok:true,members:await members(pool,workspace)},{headers});
  }
  throw Error('400:Action inconnue.');
 }catch(e){return errorResponse(e)}
};
