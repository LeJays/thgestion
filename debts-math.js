// Dettes de l'entreprise et argent dehors : calculs partagés par le navigateur et les tests.
// owed = ce que l'entreprise doit ; lent = argent prêté ou avancé, que l'on doit rendre à l'entreprise.
(function(root){
  const money=n=>new Intl.NumberFormat('fr-FR').format(Math.round(Number(n)||0)).replace(/ | /g,' ')+' FCFA';
  const shortDate=d=>String(d||'').split('-').reverse().join('/');
  const paid=d=>(d.payments||[]).reduce((s,p)=>s+(Number(p.amount)||0),0);
  const remaining=d=>Math.max(0,(Number(d.amount)||0)-paid(d));
  function status(d,today){
    if(remaining(d)===0)return d.direction==='owed'?'Remboursée':'Récupéré';
    if(d.dueDate&&d.dueDate<today)return 'En retard';
    return paid(d)?'Partiellement '+(d.direction==='owed'?'remboursée':'récupéré'):'En cours';
  }
  const overdue=(d,today)=>remaining(d)>0&&!!d.dueDate&&d.dueDate<today;
  // Soldes automatiques déjà connus dans les prestations.
  function clientBalances(weddings=[]){
    return weddings.map(w=>({w,left:Math.max(0,(Number(w.price)||0)-(Number(w.deposit)||0))})).filter(x=>x.left>0);
  }
  function vendorBalances(weddings=[]){
    return weddings.flatMap(w=>(w.vendors||[]).filter(v=>v.status!=='Annulé').map(v=>({w,v,left:Math.max(0,(Number(v.price)||0)-(Number(v.paid)||0))}))).filter(x=>x.left>0);
  }
  function totals({debts=[],weddings=[],today}){
    const sumLeft=list=>list.reduce((s,d)=>s+remaining(d),0);
    const owed=debts.filter(d=>d.direction==='owed'),lent=debts.filter(d=>d.direction==='lent');
    const clients=clientBalances(weddings).reduce((s,x)=>s+x.left,0),vendors=vendorBalances(weddings).reduce((s,x)=>s+x.left,0);
    const t={owed:sumLeft(owed),lent:sumLeft(lent),clients,vendors,
      owedLate:sumLeft(owed.filter(d=>overdue(d,today))),lentLate:sumLeft(lent.filter(d=>overdue(d,today)))};
    t.totalOwed=t.owed+vendors; // tout ce que l'entreprise doit encore payer
    t.totalOut=t.lent+clients;  // tout l'argent qui doit encore rentrer
    t.net=t.totalOut-t.totalOwed;
    return t;
  }
  // Relance amicale pour l'argent prêté ou avancé.
  function reminderMessage({debt,today,company='TH PHOTOGRAPHY'}){
    const name=String(debt.person||'').trim().split(/\s+/)[0]||'';
    const left=remaining(debt),late=overdue(debt,today);
    return 'Bonjour'+(name?' '+name:'')+' 🙂\n\n'+
      'Petit rappel amical'+(debt.reason?' concernant « '+debt.reason+' »':'')+' : il reste '+money(left)+' à rembourser'+
      (paid(debt)?' sur '+money(debt.amount)+' (déjà '+money(paid(debt))+' reçus, merci !)':'')+'.'+
      (debt.dueDate?(late?' L’échéance était prévue le '+shortDate(debt.dueDate)+'.':' L’échéance est prévue le '+shortDate(debt.dueDate)+'.'):'')+'\n\n'+
      'Merci de nous dire quand le remboursement pourra être fait. Bonne journée !\n\n'+company;
  }
  const api={paid,remaining,status,overdue,totals,clientBalances,vendorBalances,reminderMessage};
  if(typeof module!=='undefined')module.exports=api;else root.DebtMath=api;
})(typeof globalThis!=='undefined'?globalThis:this);
