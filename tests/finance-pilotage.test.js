'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { periode, bilan } = require('../finance-pilotage.js');
const semaine = periode('semaine',0,'2027-01-03');

test('pilotage : 7 jours glissants, année et mois bissextile',()=>{
  assert.equal(semaine.debut,'2026-12-28');
  assert.equal(semaine.fin,'2027-01-03');
  assert.equal(periode('mois',-1,'2028-03-02').fin,'2028-02-29');
  assert.equal(periode('an',-1,'2027-01-01').debut,'2026-01-01');
  assert.equal(periode('mois',0,'2027-01-03').fin,'2027-01-03');
});
test('pilotage : une vente déjà encaissée ne double pas les entrées',()=>{
  const caisse=[
    {id:1,date:'2026-12-28',type:'entree',amount:5000,cat:'Vente stock'},
    {id:'1',date:'2026-12-28',type:'entree',amount:5000},
    {id:2,type:'sortie',timestamp:'2027-01-03T23:00:00Z',montant:'3000'},
    {id:3,type:'entree',date:'2027-01-04',amount:80},
    {id:4,type:'entree',date:'2026-12-32',amount:160}
  ];
  const ventes=[{date:semaine.fin,motif:'Vente',qty:10,type:'sortie',articleId:'P',prix:500}];
  const r=bilan(semaine,caisse,[{id:'P',pa:300}],ventes);
  assert.deepEqual([r.n,r.entree,r.sortie,r.net,r.stock,r.marge,r.ecart,r.points.length],[2,5000,3000,2000,5000,2000,2,7]);
  assert.equal(bilan(semaine,caisse,[],ventes).incomplet,true);
});
test('pilotage : dates sans activité et solde négatif',()=>{
  const p=periode('an',0,'2027-03-17');
  const r=bilan(p,[{type:'sortie',date:'2027-02-01',amount:150}],[],[]);
  assert.equal(r.net,-150);
  assert.deepEqual(r.points.map(x=>x.sortie),[0,150,0]);
});

test('pilotage : les lignes affichées correspondent exactement au total de la période',()=>{
  const rows=[];
  const data=[
    {id:1,date:'2027-01-03',type:'entree',amount:'12000'},
    {id:1,date:'2027-01-03',type:'entree',amount:12000},
    {id:2,date:'2027-01-01',type:'sortie',montant:1500},
    {id:3,date:'2026-12-27',type:'sortie',amount:9000},
    {id:4,date:'2027-01-01',type:'sortie',amount:'abc'}
  ];
  const r=bilan(semaine,data,[],[],(m,d,v)=>rows.push([m.id,d,v]));
  assert.deepEqual(rows,[[1,'2027-01-03',12000],[2,'2027-01-01',1500]]);
  assert.equal(r.n,rows.length);
  assert.equal(r.net,10500);
});
