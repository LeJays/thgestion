import {accessFor,viewFor,keepWeddingFinance,requireManager,isManagerRole,withActor,transaction,snapshot,readSnapshot,syncAlreadyApplied,audit,validAmount,validDate,validId,errorResponse} from '../lib/finance.mjs';
import {getStore} from '../platform/blobs.mjs';
import {randomUUID} from 'node:crypto';
import math from '../../finance-math.js';
export default withActor(async(req:Request)=>{
 try{
  const {workspace,role}=await accessFor(req);
  if(!['GET','POST','PUT'].includes(req.method))return new Response('Method not allowed',{status:405});
  if(req.method==='GET')return Response.json(viewFor(await readSnapshot(workspace),role),{headers:{'Cache-Control':'no-store'}});
  const body=await req.json().catch(()=>{throw Error('400:Requête invalide.')});
  const result=await transaction(workspace,async c=>{
   if(req.method==='PUT'&&!validId(body?.requestId))throw Error('400:Référence de synchronisation invalide.');
   if(req.method==='PUT'&&await syncAlreadyApplied(c,workspace,body.requestId))return snapshot(c,workspace);
   const state=await snapshot(c,workspace);
   if(req.method!=='PUT')requireManager(role);
   if(req.method==='PUT'){
    if(body.revision!==state.revision)throw Error('409:Les dossiers ont changé sur un autre onglet. Actualisez avant de réessayer.');
    if(!Array.isArray(body.weddings)||body.weddings.length>2000)throw Error('400:Dossiers invalides.');
    const ids=new Set();
    for(const w of body.weddings){
     if(!isManagerRole(role)&&w&&typeof w==='object')Object.assign(w,keepWeddingFinance(w,state.weddings.find((x:any)=>x.id===w.id)));
     if(!validId(w.id)||ids.has(w.id)||typeof w.client!=='string'||w.client.length>300||!validAmount(w.price,true)||!validAmount(w.deposit,true)||w.deposit>w.price||!Array.isArray(w.vendors)||!Array.isArray(w.expenses)||!Array.isArray(w.tasks)||!Array.isArray(w.deliverables)||!Array.isArray(w.reminders)||!w.specificCosts)throw Error('400:Vérifiez les dossiers : montants entiers positifs et encaissements inférieurs ou égaux au contrat.');
     if([...Object.values(w.specificCosts),...w.vendors.flatMap((v:any)=>[v.price,v.paid]),...w.expenses.flatMap((e:any)=>[e.planned,e.actual])].some(n=>!validAmount(n,true)))throw Error('400:Montant de dépense invalide.');
     if(w.vendors.some((v:any)=>v.paid>v.price))throw Error('400:Le paiement d’un prestataire dépasse son coût.');
     if(w.date&&!validDate(w.date))throw Error('400:Date de la prestation invalide.');
     if(w.type===undefined||w.type===null||w.type==='')w.type='mariage';
     if(!['mariage','evenement','shooting'].includes(w.type))throw Error('400:Type de prestation invalide.');
     ids.add(w.id);w.reservePct=20;
     if(typeof w.cover!=='string')w.cover='';
     if(w.cover.startsWith('data:image/')){
      const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(w.cover);
      if(!match)throw Error('400:Format de couverture invalide.');
      const file=Buffer.from(match[2],'base64');if(file.length>3*1024*1024)throw Error('400:Couverture trop volumineuse.');
      const key=workspace+'/'+randomUUID();await getStore('finance-files').set(key,file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));w.cover='asset:'+key;
     }else if(w.cover&&!new RegExp('^asset:'+workspace+'/[a-zA-Z0-9_-]+$').test(w.cover))throw Error('400:Couverture invalide.');
     const old=state.weddings.find((x:any)=>x.id===w.id);
     if(old?.cover&&!w.cover)w.cover='';
     if(JSON.stringify(old)!==JSON.stringify(w)){
      await c.query('INSERT INTO wedding_records(workspace,id,data) VALUES($1,$2,$3) ON CONFLICT(workspace,id) DO UPDATE SET data=EXCLUDED.data',[workspace,w.id,JSON.stringify(w)]);
      await audit(c,workspace,({mariage:'Mariage',evenement:'Événement',shooting:'Shooting photo'} as Record<string,string>)[w.type]+(old?' modifié':' créé'),{weddingId:w.id,client:w.client,before:old||null,after:w,paymentDelta:w.deposit-(old?.deposit||0),costDelta:math.weddingSpent(w)-(old?math.weddingSpent(old):0),date:body.operationDate&&validDate(body.operationDate)?body.operationDate:new Date().toISOString().slice(0,10),opening:!old});
     }
    }
    const nextReserve=math.totals(body.weddings,[],state.movements).reserved;
    if(nextReserve<0&&nextReserve<math.totals(state.weddings,[],state.movements).reserved)throw Error('400:Les encaissements ne peuvent pas passer sous la réserve déjà retirée.');
    for(const old of state.weddings.filter((w:any)=>!ids.has(w.id))){
     if(old.deposit||math.weddingSpent(old)||state.movements.some((m:any)=>m.weddingId===old.id))throw Error('400:Une prestation comportant des opérations financières ne peut pas être supprimée.');
     if((state.invoices||[]).some((i:any)=>i.weddingId===old.id))throw Error('400:Cette prestation possède des factures ou proformas. Supprimez-les ou annulez-les avant de supprimer la prestation.');
     await c.query('DELETE FROM wedding_records WHERE workspace=$1 AND id=$2',[workspace,old.id]);
     await c.query('DELETE FROM wedding_programs WHERE workspace=$1 AND wedding_id=$2',[workspace,old.id]);
     await audit(c,workspace,'Mariage supprimé',{before:old});
    }
    await c.query('UPDATE finance_workspaces SET revision=revision+1 WHERE workspace=$1',[workspace]);
    await c.query('INSERT INTO finance_audit(workspace,id,date,action,data) VALUES($1,$2,$3,$4,$5)',[workspace,body.requestId,new Date().toISOString(),'Synchronisation','{}']);
   }else if(body.action==='goal'){
    if(!['security','investment','general'].includes(body.account)||!validAmount(body.amount,true))throw Error('400:Objectif invalide.');
    await c.query('INSERT INTO savings_goals(workspace,account,amount) VALUES($1,$2,$3) ON CONFLICT(workspace,account) DO UPDATE SET amount=EXCLUDED.amount',[workspace,body.account,body.amount]);
    if(state.goals[body.account]!==body.amount)await audit(c,workspace,'Objectif d’épargne modifié',{account:body.account,before:state.goals[body.account]||0,after:body.amount});
   }else if(body.action==='movement'){
    if(!validId(body.id)||!['reserve','security','investment','general'].includes(body.account)||!['deposit','withdraw'].includes(body.kind)||!validAmount(body.amount)||!validDate(body.date)||typeof body.description!=='string'||!body.description.trim()||body.description.length>1000)throw Error('400:Opération invalide. Vérifiez le montant, la date et la description.');
    if(body.date>new Date().toISOString().slice(0,10))throw Error('400:Une opération réelle ne peut pas être datée dans le futur.');
    const existing=state.movements.find((m:any)=>m.id===body.id);
    if(existing){if(['account','kind','amount','date','description','weddingId'].some(k=>(existing[k]||null)!==(body[k]||null)))throw Error('409:Cette référence existe pour une autre opération.');return state}
    const totals=math.totals(state.weddings,state.expenses,state.movements);
    if(body.account==='reserve'){
     // Les 20 % sont mis de côté automatiquement ; seul le retrait annuel du 1er mai est possible.
     if(body.kind==='deposit')throw Error('400:La réserve de 20 % est mise de côté automatiquement à chaque encaissement.');
     const now=new Date().toISOString().slice(0,10);
     if(!math.reserveUnlocked(now)||body.date!==now)throw Error('400:Le fonds de réserve ne peut être retiré que le 1er mai. Prochain retrait : '+math.nextReserveDate(now).split('-').reverse().join('/')+'.');
     if(totals.reserved<body.amount)throw Error('400:Solde du fonds de réserve insuffisant.');
    }else{
    if(body.kind==='withdraw'&&math.balance(state.movements,body.account)<body.amount)throw Error('400:Solde du compartiment insuffisant.');
    if(body.kind==='deposit'&&totals.cash<body.amount)throw Error('400:Argent disponible insuffisant pour ce dépôt.');
    const days=new Map<string,number>();
    for(const m of [...state.movements.filter((m:any)=>m.account===body.account),body])days.set(m.date,(days.get(m.date)||0)+(m.kind==='deposit'?m.amount:-m.amount));
    let running=0;for(const date of [...days.keys()].sort()){running+=days.get(date)!;if(running<0)throw Error('400:Cette date rendrait le solde historique négatif.');}
    }
    await c.query('INSERT INTO finance_movements(workspace,id,account,kind,amount,date,description,wedding_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[workspace,body.id,body.account,body.kind,body.amount,body.date,body.description.trim(),null]);
    await audit(c,workspace,'Mouvement financier',{...body,description:body.description.trim()});
   }else throw Error('400:Action inconnue.');
   return snapshot(c,workspace);
  });
  return Response.json(viewFor(result,role),{headers:{'Cache-Control':'no-store'}});
 }catch(e){return errorResponse(e)}
});
