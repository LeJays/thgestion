import {randomUUID} from 'node:crypto';
import {accessFor,requireManager,viewFor,withActor,transaction,snapshot,audit,validAmount,validDate,validId,errorResponse} from '../lib/finance.mjs';
import biz from '../../business-math.js';
// Factures / proformas de chaque prestation, inventaire du matériel et coordonnées de facturation.
// Les totaux sont toujours recalculés ici à partir des lignes : le navigateur ne fait que proposer.
const text=(s:unknown,max:number,required=false)=>typeof s==='string'&&s.length<=max&&(!required||s.trim().length>0);
const optionalDate=(s:unknown)=>s===null||s===undefined||s===''||validDate(s);
const equipmentStatuses=['En service','En réparation','Hors service','Vendu','Perdu / volé'];

// owner : la prestation facturée, ou l'employé destinataire ({id:'',employeeId}).
function cleanInvoice(body:any,owner:any){
 const kind=body.kind;
 if(!validId(body.id)||!['facture','proforma'].includes(kind))throw Error('400:Document invalide.');
 if(!biz.invoiceStatuses[kind].includes(body.status))throw Error('400:Statut du document invalide.');
 if(!validDate(body.issueDate)||!optionalDate(body.dueDate))throw Error('400:Vérifiez les dates du document.');
 if(body.dueDate&&body.dueDate<body.issueDate)throw Error('400:L’échéance doit suivre la date d’émission.');
 if(!text(body.client,300,true))throw Error('400:Indiquez le nom du client.');
 if(!text(body.number??'',40)||!/^[\p{L}\p{N} ._\/-]*$/u.test(body.number??''))throw Error('400:Numéro de document invalide (lettres, chiffres, tirets).');
 for(const [k,max] of [['clientContact',600],['title',300],['description',6000],['conditions',3000],['notes',3000]] as const)if(!text(body[k]??'',max))throw Error('400:Texte trop long ou invalide.');
 if(!Array.isArray(body.items)||body.items.length<1||body.items.length>60)throw Error('400:Ajoutez au moins une ligne (60 maximum).');
 const items=body.items.map((l:any)=>{
  if(!text(l?.label,600,true)||!Number.isSafeInteger(l.qty)||l.qty<1||l.qty>10000||!validAmount(l.unitPrice,true))throw Error('400:Chaque ligne doit avoir une désignation, une quantité entière et un prix entier.');
  return {label:l.label.trim(),qty:l.qty,unitPrice:l.unitPrice};
 });
 if(!validAmount(body.discount??0,true)||!validAmount(body.paid??0,true))throw Error('400:Montants de remise ou d’avance invalides.');
 const data:any={clientContact:(body.clientContact||'').trim(),title:(body.title||'').trim(),description:body.description||'',items,discount:body.discount||0,conditions:body.conditions||'',notes:body.notes||''};
 if(owner.employeeId)data.employeeId=owner.employeeId;
 const total=biz.invoiceTotal(data);
 if(!validAmount(total,true))throw Error('400:Montant total trop élevé.');
 if((body.paid||0)>total)throw Error('400:L’avance ne peut pas dépasser le net à payer.');
 return {id:body.id,weddingId:owner.id,kind,number:(body.number||'').trim(),issueDate:body.issueDate,dueDate:body.dueDate||null,status:body.status,client:body.client.trim(),total,paid:body.paid||0,data};
}
async function saveInvoice(c:any,workspace:string,state:any,inv:any,sourceId:string|null){
 const others=(state.invoices||[]).filter((i:any)=>i.id!==inv.id);
 if(!inv.number)inv.number=biz.nextNumber(others,inv.kind,inv.issueDate);
 if(others.some((i:any)=>i.number.toLowerCase()===inv.number.toLowerCase()))throw Error('400:Le numéro '+inv.number+' est déjà utilisé par un autre document.');
 await c.query('INSERT INTO invoices(workspace,id,wedding_id,kind,number,issue_date,due_date,status,client,total,paid,data,source_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT(workspace,id) DO UPDATE SET number=EXCLUDED.number,issue_date=EXCLUDED.issue_date,due_date=EXCLUDED.due_date,status=EXCLUDED.status,client=EXCLUDED.client,total=EXCLUDED.total,paid=EXCLUDED.paid,data=EXCLUDED.data',
  [workspace,inv.id,inv.weddingId,inv.kind,inv.number,inv.issueDate,inv.dueDate,inv.status,inv.client,inv.total,inv.paid,JSON.stringify(inv.data),sourceId]);
 state.invoices=[...others,{...inv.data,...inv,sourceId}];
}

export default withActor(async(req:Request)=>{
 try{
  const {workspace,role}=await accessFor(req);
  if(req.method!=='POST')return new Response('Method not allowed',{status:405});
  const body=await req.json().catch(()=>{throw Error('400:Requête invalide.')});
  // L'assistant gère seulement le carnet des prestataires ; factures, matériel, dettes et facturation restent au gérant.
  if(!['vendor-contact','vendor-contacts-merge','vendor-contact-delete'].includes(body?.action))requireManager(role);
  const result=await transaction(workspace,async c=>{
   const state=await snapshot(c,workspace);
   const invoices=state.invoices||[];
   const action=body?.action;
   if(action==='invoice'){
    let owner:any;
    if(body.employeeId){
     // Facture adressée à un employé (matériel abîmé, avance à rembourser, achat…).
     if(!(state.employees||[]).some((e:any)=>e.id===body.employeeId))throw Error('400:Employé introuvable.');
     if(body.kind!=='facture')throw Error('400:Seules des factures peuvent être adressées à un employé.');
     owner={id:'',employeeId:body.employeeId};
    }else{
     const wedding=state.weddings.find((w:any)=>w.id===body.weddingId);
     if(!wedding)throw Error('400:Prestation introuvable. Enregistrez la prestation avant de créer un document.');
     owner={id:wedding.id};
    }
    const inv=cleanInvoice(body,owner),old=invoices.find((i:any)=>i.id===inv.id);
    if(old&&(old.kind!==inv.kind||old.weddingId!==inv.weddingId||(old.employeeId||'')!==(inv.data.employeeId||'')))throw Error('409:Cette référence existe pour un autre document.');
    // Numérotation automatique : un document garde son numéro, un nouveau reçoit le suivant.
    inv.number=old?.number||'';
    await saveInvoice(c,workspace,state,inv,old?.sourceId||null);
    const label=biz.invoiceKinds[inv.kind]+(inv.data.employeeId?' employé':'');
    await audit(c,workspace,label+(old?' modifiée':' créée'),{before:old||null,after:{detail:label+' '+inv.number+' · '+inv.client,amount:inv.total,status:inv.status},weddingId:inv.weddingId||null});
   }else if(action==='convert'){
    const source=invoices.find((i:any)=>i.id===body.id&&i.kind==='proforma');
    if(!source||!validId(body.newId)||!validDate(body.issueDate))throw Error('400:Proforma introuvable.');
    if(source.status==='Convertie'||invoices.some((i:any)=>i.sourceId===source.id)){
     if(invoices.some((i:any)=>i.id===body.newId))return state; // double clic : déjà converti
     throw Error('400:Cette proforma a déjà été convertie en facture.');
    }
    const dueDays=Number(state.billing?.dueDays??biz.defaultBilling.dueDays);
    const inv=cleanInvoice({...source,id:body.newId,kind:'facture',status:'Émise',number:'',issueDate:body.issueDate,dueDate:biz.addDays(body.issueDate,Number.isSafeInteger(dueDays)?dueDays:15)},{id:source.weddingId,employeeId:source.employeeId});
    await saveInvoice(c,workspace,state,inv,source.id);
    await c.query("UPDATE invoices SET status='Convertie' WHERE workspace=$1 AND id=$2",[workspace,source.id]);
    await audit(c,workspace,'Proforma convertie en facture',{after:{detail:source.number+' → '+inv.number+' · '+inv.client,amount:inv.total},weddingId:inv.weddingId});
   }else if(action==='invoice-delete'){
    const old=invoices.find((i:any)=>i.id===body.id);
    if(!validId(body.id))throw Error('400:Document invalide.');
    if(old){
     await c.query('DELETE FROM invoices WHERE workspace=$1 AND id=$2',[workspace,body.id]);
     await audit(c,workspace,biz.invoiceKinds[old.kind]+' supprimée',{before:old,after:{detail:old.number+' · '+old.client,amount:old.total},weddingId:old.weddingId||null});
    }
   }else if(action==='equipment'){
    const {id,name,category='',serial='',purchaseDate=null,purchasePrice=0,currentValue,status='En service',notes=''}=body;
    if(!validId(id)||!text(name,200,true)||!text(category,120)||!text(serial,120)||!optionalDate(purchaseDate)||!validAmount(purchasePrice,true)||!validAmount(currentValue,true)||!equipmentStatuses.includes(status)||!text(notes,2000))throw Error('400:Vérifiez la fiche du matériel : nom, montants entiers et statut.');
    const old=(state.equipment||[]).find((e:any)=>e.id===id);
    const values={id,name:name.trim(),category:category.trim(),serial:serial.trim(),purchaseDate:purchaseDate||null,purchasePrice,currentValue,status,notes:notes.trim()};
    await c.query('INSERT INTO equipment(workspace,id,name,category,serial,purchase_date,purchase_price,current_value,status,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(workspace,id) DO UPDATE SET name=EXCLUDED.name,category=EXCLUDED.category,serial=EXCLUDED.serial,purchase_date=EXCLUDED.purchase_date,purchase_price=EXCLUDED.purchase_price,current_value=EXCLUDED.current_value,status=EXCLUDED.status,notes=EXCLUDED.notes',
     [workspace,id,values.name,values.category,values.serial,values.purchaseDate,purchasePrice,currentValue,status,values.notes]);
    if(JSON.stringify(old)!==JSON.stringify(values))await audit(c,workspace,old?'Matériel modifié':'Matériel ajouté',{before:old||null,after:{...values,detail:values.name,amount:currentValue}});
   }else if(action==='equipment-delete'){
    const old=(state.equipment||[]).find((e:any)=>e.id===body.id);
    if(!validId(body.id))throw Error('400:Matériel invalide.');
    if(old){await c.query('DELETE FROM equipment WHERE workspace=$1 AND id=$2',[workspace,body.id]);await audit(c,workspace,'Matériel supprimé',{before:old,after:{detail:old.name,amount:old.currentValue}})}
   }else if(action==='vendor-contact'){
    const {id,name,phone='',role='',notes=''}=body;
    if(!validId(id)||!text(name,200,true)||!text(phone,60)||!text(role,120)||!text(notes,2000))throw Error('400:Indiquez au moins le nom du prestataire (numéro de 60 caractères maximum).');
    const values={id,name:name.trim().replace(/\s+/g,' '),phone:phone.trim(),role:role.trim(),notes:notes.trim()};
    const contacts=state.vendors||[],old=contacts.find((v:any)=>v.id===id);
    if(contacts.some((v:any)=>v.id!==id&&v.name.toLowerCase()===values.name.toLowerCase()))throw Error('400:Un prestataire nommé « '+values.name+' » est déjà enregistré.');
    await c.query('INSERT INTO vendor_contacts(workspace,id,name,phone,role,notes) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(workspace,id) DO UPDATE SET name=EXCLUDED.name,phone=EXCLUDED.phone,role=EXCLUDED.role,notes=EXCLUDED.notes',[workspace,id,values.name,values.phone,values.role,values.notes]);
    if(JSON.stringify(old)!==JSON.stringify(values))await audit(c,workspace,old?'Prestataire modifié':'Prestataire enregistré',{before:old||null,after:{...values,detail:values.name+(values.phone?' · '+values.phone:'')}});
   }else if(action==='vendor-contacts-merge'){
    // Enregistrement automatique des prestataires saisis dans les prestations :
    // ajoute les noms inconnus et complète un numéro manquant, sans écraser une fiche existante.
    if(!Array.isArray(body.items)||body.items.length>500)throw Error('400:Liste de prestataires invalide.');
    const byName=new Map((state.vendors||[]).map((v:any)=>[v.name.toLowerCase(),v]));
    let added=0,completed=0;
    for(const it of body.items){
     if(!text(it?.name,200,true)||!text(it.phone??'',60)||!text(it.role??'',120))continue;
     const name=it.name.trim().replace(/\s+/g,' '),phone=(it.phone||'').trim(),role=(it.role||'').trim(),old:any=byName.get(name.toLowerCase());
     if(!old){const v={id:'vc_'+randomUUID(),name,phone,role,notes:''};await c.query('INSERT INTO vendor_contacts(workspace,id,name,phone,role,notes) VALUES($1,$2,$3,$4,$5,$6)',[workspace,v.id,name,phone,role,'']);byName.set(name.toLowerCase(),v);added++}
     else if((!old.phone&&phone)||(!old.role&&role)){const p=old.phone||phone,r=old.role||role;await c.query('UPDATE vendor_contacts SET phone=$3,role=$4 WHERE workspace=$1 AND id=$2',[workspace,old.id,p,r]);old.phone=p;old.role=r;completed++}
    }
    if(added||completed)await audit(c,workspace,'Prestataires enregistrés',{after:{detail:added+' ajouté(s), '+completed+' complété(s) depuis les prestations'}});
   }else if(action==='vendor-contact-delete'){
    const old=(state.vendors||[]).find((v:any)=>v.id===body.id);
    if(!validId(body.id))throw Error('400:Prestataire invalide.');
    if(old){await c.query('DELETE FROM vendor_contacts WHERE workspace=$1 AND id=$2',[workspace,body.id]);await audit(c,workspace,'Prestataire supprimé du répertoire',{before:old,after:{detail:old.name}})}
   }else if(action==='debt'){
    // Dette de l'entreprise (owed) ou argent dehors (lent). Le montant ne peut pas descendre sous les remboursements déjà reçus.
    const {id,direction,person,phone='',reason='',amount,date,dueDate=null,notes=''}=body;
    if(!validId(id)||!['owed','lent'].includes(direction)||!text(person,200,true)||!text(phone,60)||!text(reason,300)||!text(notes,2000)||!validAmount(amount)||!validDate(date)||!optionalDate(dueDate))throw Error('400:Vérifiez la fiche : nom, montant entier et dates.');
    if(dueDate&&dueDate<date)throw Error('400:L’échéance doit suivre la date de la dette.');
    const old=(state.debts||[]).find((d:any)=>d.id===id);
    if(old&&old.direction!==direction)throw Error('409:Cette référence existe déjà pour une autre fiche.');
    const payments=old?.payments||[],paid=payments.reduce((s:number,p:any)=>s+p.amount,0);
    if(amount<paid)throw Error('400:Le montant ne peut pas être inférieur aux remboursements déjà enregistrés ('+paid+' FCFA).');
    const values={id,direction,person:person.trim(),phone:phone.trim(),reason:reason.trim(),amount,date,dueDate:dueDate||null,notes:notes.trim()};
    await c.query('INSERT INTO debts(workspace,id,direction,person,phone,reason,amount,date,due_date,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(workspace,id) DO UPDATE SET person=EXCLUDED.person,phone=EXCLUDED.phone,reason=EXCLUDED.reason,amount=EXCLUDED.amount,date=EXCLUDED.date,due_date=EXCLUDED.due_date,notes=EXCLUDED.notes',
     [workspace,id,direction,values.person,values.phone,values.reason,amount,date,values.dueDate,values.notes]);
    const label=direction==='owed'?'Dette':'Argent dehors';
    await audit(c,workspace,label+(old?' modifiée':' enregistrée'),{before:old||null,after:{...values,detail:label+' · '+values.person+(values.reason?' · '+values.reason:''),amount}});
   }else if(action==='debt-payment'){
    const d=(state.debts||[]).find((x:any)=>x.id===body.debtId);
    if(!d)throw Error('400:Fiche introuvable.');
    if(!validId(body.id)||!validAmount(body.amount)||!validDate(body.date)||!text(body.note??'',300))throw Error('400:Vérifiez le remboursement : montant entier et date.');
    if(!d.payments.some((p:any)=>p.id===body.id)){ // double clic : déjà enregistré
     const left=d.amount-d.payments.reduce((s:number,p:any)=>s+p.amount,0);
     if(body.amount>left)throw Error('400:Le remboursement dépasse le reste dû ('+left+' FCFA).');
     const p={id:body.id,date:body.date,amount:body.amount,note:(body.note||'').trim()};
     await c.query('UPDATE debts SET payments=payments||$3::jsonb WHERE workspace=$1 AND id=$2',[workspace,d.id,JSON.stringify([p])]);
     await audit(c,workspace,d.direction==='owed'?'Dette remboursée':'Argent dehors récupéré',{after:{detail:d.person+(p.note?' · '+p.note:''),amount:p.amount,date:p.date}});
    }
   }else if(action==='debt-payment-delete'){
    const d=(state.debts||[]).find((x:any)=>x.id===body.debtId),p=d?.payments.find((x:any)=>x.id===body.id);
    if(p){
     await c.query('UPDATE debts SET payments=$3::jsonb WHERE workspace=$1 AND id=$2',[workspace,d.id,JSON.stringify(d.payments.filter((x:any)=>x.id!==p.id))]);
     await audit(c,workspace,'Remboursement annulé',{before:p,after:{detail:d.person,amount:p.amount}});
    }
   }else if(action==='debt-delete'){
    const old=(state.debts||[]).find((d:any)=>d.id===body.id);
    if(!validId(body.id))throw Error('400:Fiche invalide.');
    if(old){await c.query('DELETE FROM debts WHERE workspace=$1 AND id=$2',[workspace,body.id]);await audit(c,workspace,(old.direction==='owed'?'Dette':'Argent dehors')+' supprimé(e)',{before:old,after:{detail:old.person,amount:old.amount}})}
   }else if(action==='vendor-receipt'){
    // Reçu de paiement remis à un prestataire. Numéro automatique TH-RV-AAAA-0001 par année.
    const {id,date,person,phone='',role='',amount,paymentMethod='',purpose='',weddingId=null,notes=''}=body;
    if(!validId(id)||!validDate(date)||!text(person,200,true)||!text(phone,60)||!text(role,120)||!validAmount(amount)||!text(paymentMethod,60)||!text(purpose,300)||!text(notes,2000))throw Error('400:Vérifiez le reçu : nom du prestataire, montant entier et date.');
    if(weddingId&&!state.weddings.some((w:any)=>w.id===weddingId))throw Error('400:Prestation introuvable.');
    const list=state.vendorReceipts||[],old=list.find((r:any)=>r.id===id);
    let number=old?.number;
    if(!number||number.slice(6,10)!==date.slice(0,4)){
     const year=date.slice(0,4),max=list.filter((r:any)=>r.id!==id&&r.number.startsWith('TH-RV-'+year+'-')).reduce((m:number,r:any)=>Math.max(m,Number(r.number.slice(11))||0),0);
     number='TH-RV-'+year+'-'+String(max+1).padStart(4,'0');
    }
    const values={id,number,date,person:person.trim(),phone:phone.trim(),role:role.trim(),amount,paymentMethod:paymentMethod.trim(),purpose:purpose.trim(),weddingId:weddingId||null,notes:notes.trim()};
    await c.query('INSERT INTO vendor_receipts(workspace,id,number,date,person,phone,role,amount,payment_method,purpose,wedding_id,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT(workspace,id) DO UPDATE SET number=EXCLUDED.number,date=EXCLUDED.date,person=EXCLUDED.person,phone=EXCLUDED.phone,role=EXCLUDED.role,amount=EXCLUDED.amount,payment_method=EXCLUDED.payment_method,purpose=EXCLUDED.purpose,wedding_id=EXCLUDED.wedding_id,notes=EXCLUDED.notes',
     [workspace,id,number,date,values.person,values.phone,values.role,amount,values.paymentMethod,values.purpose,values.weddingId,values.notes]);
    await audit(c,workspace,old?'Reçu prestataire modifié':'Reçu prestataire créé',{before:old||null,after:{detail:number+' · '+values.person,amount},weddingId:values.weddingId});
   }else if(action==='vendor-receipt-delete'){
    const old=(state.vendorReceipts||[]).find((r:any)=>r.id===body.id);
    if(!validId(body.id))throw Error('400:Reçu invalide.');
    if(old){await c.query('DELETE FROM vendor_receipts WHERE workspace=$1 AND id=$2',[workspace,body.id]);await audit(c,workspace,'Reçu prestataire supprimé',{before:old,after:{detail:old.number+' · '+old.person,amount:old.amount},weddingId:old.weddingId||null})}
   }else if(action==='billing'){
    const fields=['companyName','address','phone','email','registration','niu','website','conditions','footer'];
    const data:any={};
    for(const k of fields){if(!text(body[k]??'',k==='conditions'?3000:300))throw Error('400:Coordonnées de facturation invalides.');data[k]=(body[k]||'').trim()}
    if(!data.companyName)throw Error('400:Indiquez le nom de l’entreprise.');
    if(!Number.isSafeInteger(body.dueDays)||body.dueDays<0||body.dueDays>365)throw Error('400:Délai de paiement invalide (0 à 365 jours).');
    data.dueDays=body.dueDays;
    await c.query('INSERT INTO billing_settings(workspace,data) VALUES($1,$2) ON CONFLICT(workspace) DO UPDATE SET data=EXCLUDED.data',[workspace,JSON.stringify(data)]);
    await audit(c,workspace,'Coordonnées de facturation modifiées',{after:{detail:data.companyName}});
   }else throw Error('400:Action inconnue.');
   return snapshot(c,workspace);
  });
  return Response.json(viewFor(result,role),{headers:{'Cache-Control':'no-store'}});
 }catch(e){return errorResponse(e)}
});
