import {accessFor,requireManager,withActor,transaction,snapshot,audit,validAmount,validDate,validId,errorResponse} from '../lib/finance.mjs';
import math from '../../finance-math.js';
export default withActor(async(req:Request)=>{
 try{
  const {workspace,role}=await accessFor(req);requireManager(role);
  if(!['GET','PUT','DELETE'].includes(req.method))return new Response('Method not allowed',{status:405});
  const body=req.method==='GET'?null:await req.json().catch(()=>{throw Error('400:Requête invalide.')});
  const result=await transaction(workspace,async c=>{
   const rows=await c.query('SELECT id,date::text,category,detail,amount,payment_method AS "paymentMethod",description,receipt FROM company_expenses WHERE workspace=$1 ORDER BY date DESC,id',[workspace]);
   if(req.method==='GET')return rows.rows;
   if(!validId(body?.id))throw Error('400:Dépense invalide.');
   if(body.id.startsWith('reserve_'))throw Error('400:Cette dépense appartient au registre de réserve et ne peut pas être modifiée.');
   if(body.id.startsWith('pay_'))throw Error('400:Ce paiement de salaire ou de prime se gère depuis la page Salaires et primes.');
   const old=rows.rows.find((e:any)=>e.id===body.id);
   if(body.previous!==undefined&&JSON.stringify(body.previous)!==JSON.stringify(old||null)){
    if(req.method==='DELETE'&&!old)return {ok:true};
    if(req.method==='PUT'&&old&&['id','date','category','detail','amount','paymentMethod','description','receipt'].every(k=>(old[k]||'')===(body[k]||'')))return {ok:true};
    throw Error('409:Cette dépense a changé. Actualisez avant de réessayer.');
   }
   if(req.method==='DELETE'){
    if(old){await c.query('DELETE FROM company_expenses WHERE workspace=$1 AND id=$2',[workspace,body.id]);await audit(c,workspace,'Dépense supprimée',{before:old,after:null})}
   }else{
    const {id,date,category,detail,amount}=body;
    const paymentMethod=body.paymentMethod||'Non précisé',description=body.description||'',receipt=body.receipt||'';
    if(!validDate(date)||!validAmount(amount)||typeof category!=='string'||!category.trim()||category.length>120||typeof detail!=='string'||!detail.trim()||detail.length>300||typeof paymentMethod!=='string'||paymentMethod.length>120||typeof description!=='string'||description.length>2000||typeof receipt!=='string'||(receipt&&!new RegExp('^'+workspace+'/[a-zA-Z0-9_-]+$').test(receipt)))throw Error('400:Vérifiez les champs de la dépense.');
    // Une dépense ne peut pas dépasser l'argent disponible de l'entreprise.
    const previousAmount=Number(old?.amount)||0;
    if(amount>previousAmount){
     const state=await snapshot(c,workspace);
     const available=math.totals(state.weddings,state.expenses,state.movements).cash+previousAmount;
     if(amount>available)throw Error('400:Solde insuffisant : l’argent disponible de l’entreprise est de '+Math.max(0,available).toLocaleString('fr-FR')+' FCFA. La dépense n’a pas été enregistrée.');
    }
    const values={id,date,category:category.trim(),detail:detail.trim(),amount,paymentMethod,description,receipt};
    await c.query('INSERT INTO company_expenses(workspace,id,date,category,detail,amount,payment_method,description,receipt) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(workspace,id) DO UPDATE SET date=EXCLUDED.date,category=EXCLUDED.category,detail=EXCLUDED.detail,amount=EXCLUDED.amount,payment_method=EXCLUDED.payment_method,description=EXCLUDED.description,receipt=EXCLUDED.receipt',[workspace,id,date,values.category,values.detail,amount,paymentMethod,description,receipt]);
    if(JSON.stringify(old)!==JSON.stringify(values))await audit(c,workspace,old?'Dépense modifiée':'Dépense ajoutée',{before:old||null,after:values});
   }
   return {ok:true};
  });return Response.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch(e){return errorResponse(e)}
});
