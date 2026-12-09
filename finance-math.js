(function(root){
  const amount=n=>Math.max(0,Number(n)||0);
  const sum=(rows,key)=>rows.reduce((s,r)=>s+amount(r[key]),0);
  // Réserve prévue sur le contrat (affichage dans la fiche du mariage).
  const reserve=w=>Math.round(amount(w.price)*.2);
  // Réserve mise de côté automatiquement : 20 % de l'argent réellement encaissé.
  const reserveSetAside=w=>Math.round(amount(w.deposit)*.2);
  const specific=w=>Object.values(w.specificCosts||{}).reduce((s,n)=>s+amount(n),0);
  const eventCosts=w=>sum(w.expenses||[],'actual')+specific(w);
  const weddingSpent=w=>sum(w.vendors||[],'paid')+eventCosts(w);
  const weddingCosts=w=>sum(w.vendors||[],'price')+eventCosts(w);
  const balance=(movements,account)=>movements.filter(m=>m.account===account).reduce((s,m)=>s+(m.kind==='deposit'?1:-1)*m.amount,0);
  // Les anciennes « utilisations de la réserve » ont créé une dépense liée : elle est déjà comptée dans la réserve.
  const isReserveExpense=e=>String(e.id||'').startsWith('reserve_');
  // Le fonds de réserve ne peut être retiré que le 1er mai de chaque année.
  const reserveUnlocked=date=>String(date||'').slice(5,10)==='05-01';
  const nextReserveDate=date=>{const y=Number(String(date).slice(0,4));return (String(date).slice(5,10)<='05-01'?y:y+1)+'-05-01'};
  function totals(weddings,expenses,movements){
    const contracts=sum(weddings,'price'),received=sum(weddings,'deposit');
    const vendors=weddings.reduce((s,w)=>s+sum(w.vendors||[],'price'),0),vendorsPaid=weddings.reduce((s,w)=>s+sum(w.vendors||[],'paid'),0);
    const events=weddings.reduce((s,w)=>s+eventCosts(w),0);
    const generated=weddings.reduce((s,w)=>s+reserveSetAside(w),0);
    const withdrawn=sum(movements.filter(m=>m.account==='reserve'&&m.kind==='withdraw'),'amount');
    const companyExpenses=sum(expenses.filter(e=>!isReserveExpense(e)),'amount');
    const savings=['security','investment','general'].reduce((s,a)=>s+balance(movements,a),0);
    const budget=received-vendors-events-generated;
    return {contracts,received,receivables:weddings.reduce((s,w)=>s+Math.max(0,amount(w.price)-amount(w.deposit)),0),
      vendors,vendorsPaid,vendorsDue:vendors-vendorsPaid,events,generated,withdrawn,reserved:generated-withdrawn,
      budget,companyExpenses,savings,cash:budget-companyExpenses-savings,spent:companyExpenses+vendorsPaid+events,
      result:contracts-companyExpenses-weddings.reduce((s,w)=>s+weddingCosts(w),0)};
  }
  const api={reserve,reserveSetAside,eventCosts,weddingSpent,weddingCosts,balance,isReserveExpense,reserveUnlocked,nextReserveDate,totals};
  if(typeof module!=='undefined')module.exports=api;else root.FinanceMath=api;
})(typeof globalThis!=='undefined'?globalThis:this);
