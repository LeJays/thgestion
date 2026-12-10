import {accessFor,requireManager,withActor,transaction,snapshot,audit,validAmount,validDate,validId,errorResponse} from '../lib/finance.mjs';
import math from '../../finance-math.js';
// Salaires mensuels et primes de travail. Chaque paiement est une dépense de l'entreprise
// (identifiant « pay_… ») : il réduit l'argent disponible et apparaît dans le bilan.
const text=(s:unknown,max:number,required=false)=>typeof s==='string'&&s.length<=max&&(!required||s.trim().length>0);
const validPeriod=(s:unknown)=>typeof s==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export default withActor(async(req:Request)=>{
 try{
  const {workspace,role}=await accessFor(req);requireManager(role);
  if(req.method!=='POST')return new Response('Method not allowed',{status:405});
  const body=await req.json().catch(()=>{throw Error('400:Requête invalide.')});
  const result=await transaction(workspace,async c=>{
   const state=await snapshot(c,workspace);
   const employees=state.employees||[];
   if(body?.action==='employee'){
    const {id,name,role='',phone='',salary,startDate,active=true}=body;
    if(!validId(id)||!text(name,200,true)||!text(role,200)||!text(phone,60)||!validAmount(salary)||!validDate(startDate)||typeof active!=='boolean')throw Error('400:Vérifiez la fiche : nom, salaire mensuel entier et date d’embauche.');
    const old=employees.find((e:any)=>e.id===id);
    const values={id,name:name.trim(),role:role.trim(),phone:phone.trim(),salary,startDate,active};
    await c.query('INSERT INTO employees(workspace,id,name,role,phone,salary,start_date,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(workspace,id) DO UPDATE SET name=EXCLUDED.name,role=EXCLUDED.role,phone=EXCLUDED.phone,salary=EXCLUDED.salary,start_date=EXCLUDED.start_date,active=EXCLUDED.active',[workspace,id,values.name,values.role,values.phone,salary,startDate,active]);
    if(JSON.stringify(old)!==JSON.stringify(values))await audit(c,workspace,old?'Employé modifié':'Employé ajouté',{before:old||null,after:{...values,detail:values.name,amount:salary}});
   }else if(body?.action==='pay'){
    const {id,employeeId,kind,period,amount,date,paymentMethod='Non précisé',description=''}=body;
    const employee=employees.find((e:any)=>e.id===employeeId);
    if(!validId(id)||!id.startsWith('pay_')||!employee||!['salary','bonus'].includes(kind)||!validPeriod(period)||!validAmount(amount)||!validDate(date)||!text(paymentMethod,120)||!text(description,1000)||(kind==='bonus'&&!description.trim()))throw Error(kind==='bonus'&&!String(description||'').trim()?'400:Indiquez le motif de la prime.':'400:Paiement invalide. Vérifiez l’employé, le mois, le montant et la date.');
    if(date>new Date().toISOString().slice(0,10))throw Error('400:Un paiement réel ne peut pas être daté dans le futur.');
    const existing=state.expenses.find((e:any)=>e.id===id);
    if(existing){if(existing.employeeId!==employeeId||existing.amount!==amount||existing.payKind!==kind||existing.payPeriod!==period)throw Error('409:Cette référence existe pour un autre paiement.');return state}
    if(kind==='salary'&&state.expenses.some((e:any)=>e.payKind==='salary'&&e.employeeId===employeeId&&e.payPeriod===period))throw Error('400:Le salaire de '+employee.name+' est déjà payé pour ce mois.');
    if(!employee.active)throw Error('400:Cet employé n’est plus actif. Réactivez sa fiche avant de le payer.');
    const totals=math.totals(state.weddings,state.expenses,state.movements);
    if(totals.cash<amount)throw Error('400:Solde insuffisant : l’argent disponible de l’entreprise est de '+Math.max(0,totals.cash).toLocaleString('fr-FR')+' FCFA. Le paiement n’a pas été enregistré.');
    const monthLabel=period.split('-').reverse().join('/');
    const category=kind==='salary'?'Salaires':'Primes de travail';
    const detail=(kind==='salary'?'Salaire '+monthLabel:'Prime '+monthLabel)+' · '+employee.name;
    await c.query('INSERT INTO company_expenses(workspace,id,date,category,detail,amount,payment_method,description,receipt,employee_id,pay_period,pay_kind) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[workspace,id,date,category,detail,amount,paymentMethod||'Non précisé',description.trim(),'',employeeId,period,kind]);
    await audit(c,workspace,kind==='salary'?'Salaire payé':'Prime versée',{after:{id,date,category,detail,amount,paymentMethod,description:description.trim(),employeeId,period,kind}});
   }else if(body?.action==='cancel'){
    const old=state.expenses.find((e:any)=>e.id===body.id&&e.payKind);
    if(!validId(body.id)||!body.id.startsWith('pay_'))throw Error('400:Paiement invalide.');
    if(old){await c.query('DELETE FROM company_expenses WHERE workspace=$1 AND id=$2',[workspace,body.id]);await audit(c,workspace,old.payKind==='salary'?'Salaire annulé':'Prime annulée',{before:old,after:null})}
   }else throw Error('400:Action inconnue.');
   return snapshot(c,workspace);
  });
  return Response.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch(e){return errorResponse(e)}
});
