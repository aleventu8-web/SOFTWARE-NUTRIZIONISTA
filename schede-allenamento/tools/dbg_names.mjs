import fs from 'node:fs';
const P = JSON.parse(fs.readFileSync('data/plans_source.json'));
const W = ['1','2','3','4','5','6','DELOAD'];
let tally = {};
for (const short of Object.keys(P)) for (const sex of Object.keys(P[short])) {
  const wk = P[short][sex];
  wk['1'].sessions.forEach((s,si)=>s.ex.forEach((e,ei)=>{
    const n = W.map(w=>wk[w].sessions[si].ex[ei].name);
    const pat = n.map((x,i)=> x===n[0]?'A': x===n[3]?'B':'?').join('');
    tally[pat]=(tally[pat]||0)+1;
    if (pat.includes('?') && Math.random()<0.02) console.log(short,sex,s.title,ei+1,n);
  }));
}
console.log(tally);
