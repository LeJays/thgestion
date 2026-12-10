import {getStore} from '../platform/blobs.mjs';
import {randomBytes} from 'node:crypto';
import {accessFor,requireManager,errorResponse} from '../lib/finance.mjs';
// Crée un lien de consultation pour une facture, une proforma ou un reçu à envoyer à un client,
// un prestataire ou un employé. Le document est figé au moment de l'envoi et affiché par document.mts.
// Les documents contiennent des montants : seul le gérant peut les publier.
export default async(req:Request)=>{
 try{
  if(req.method!=='POST')return new Response('Method not allowed',{status:405});
  const {workspace,role}=await accessFor(req);requireManager(role);
  const body=await req.json().catch(()=>{throw Error('400:Requête invalide.')});
  const {title,html}=body||{};
  if(typeof title!=='string'||!title.trim()||title.length>300)throw Error('400:Titre du document invalide.');
  if(typeof html!=='string'||!html.includes('inv-doc')||html.length>400000)throw Error('400:Document invalide ou trop volumineux.');
  const token=randomBytes(18).toString('base64url');
  await getStore({name:'shared-docs',consistency:'strong'}).setJSON(token,{workspace,title:title.trim(),html,createdAt:new Date().toISOString()});
  return Response.json({url:new URL('/document/'+token,req.url).toString()},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return errorResponse(e)}
};
