'use strict';
// Pure, local models. Rates entered by the user are percentages, money is in dollars.
const BFMCalc = (() => {
  const LIMIT_YEAR = 2026;
  const defaults = {
    pension: {plan:'risk',tier:'early',service:25,multiplier:3,salary:85000,net:5800,draw:4},
    drop: {age:47,service:25,salary:85000,wait:2,multiplier:3,raise:3,interest:4,term:8,cola:0,cap:100,rateType:'nominal'},
    growth: {mode:'forward',balance:0,deposit:200,bump:25,unit:'dollar',rate:7,pay:26,years:30,age:25,goal:1000000,career:30,served:0,stepUp:0,stepUnit:'dollar',catchup:'yes'},
    overtime: {wage:24,hours:24,ot:1.5,age:34,balance:15000,deposit:200,rate:7}
  };

  function pension(v) {
    const factor = (v.plan==='risk'?3:v.plan==='regular'?1.6:v.multiplier)/100;
    const share = draftPercent(v.service,factor);
    const annual = v.salary*share/100;
    const monthly = annual/12;
    const gap = v.net-monthly;
    const ratio = v.net ? 100*monthly/v.net : null;
    const capital = Math.max(0,gap)*12/(v.draw/100);
    const perYear = v.salary*factor/12;
    return {factor,share,annual,monthly,gap,ratio,capital,perYear};
  }
  function draftPercent(years,factor) {
    return Math.round(years*factor*1e8)/1e6;
  }
  function drop(v) {
    const months = (85-v.age)*12;
    const rate = v.rateType==='effective' ? Math.expm1(Math.log1p(v.interest/100)/12) : v.interest/1200;
    const timeline = offset => {
      const start = offset*12, exit = start+12*v.term;
      const salary = v.salary*(1+v.raise/100)**offset;
      const share = Math.min(v.cap,(v.service+offset)*v.multiplier);
      const benefit = salary*share/1200;
      const points = [0];
      let sum = 0;
      for(let m=1;m<=months;m++) {
        if(m>start) {
          // Interest on prior deposits, COLA after each full year of participation.
          if(m<=exit) sum*=1+rate;
          sum+=benefit*(1+v.cola/100)**Math.floor((m-start-1)/12);
        }
        points.push(sum);
      }
      return {salary,share,benefit,points,lump:points[exit],startAge:v.age+offset,exitAge:v.age+offset+v.term};
    };
    const early=timeline(0),late=timeline(v.wait);
    const first = early.points.findIndex((p,i)=>late.points[i] > p+1e-6);
    const cross = first<0 ? null : v.age+first/12;
    return {early,late,cross,first,diff:late.benefit-early.benefit};
  }

  // Hold the original plan-year limits constant across the illustration.
  function limitFor(age,catchup='yes') {
    if (catchup!=='yes'||age<50) return 24500;
    return age>=60&&age<=63 ? 35750 : 32500;
  }
  function growth(v) {
    const targetMode = v.mode==='target';
    const years = targetMode ? v.career-v.served : v.years;
    if (years<1) return {error:'Choose a career year later than the years you’ve already worked.'};
    const increase = targetMode ? v.stepUp : v.bump;
    const unit = targetMode ? v.stepUnit : v.unit;
    function project(base,mode='normal',capture=false) {
      let total = v.balance, paid = 0;
      const rows=[];
      for(let y=0;y<years;y++) {
        const age=v.age+y;
        const limit=limitFor(age,v.catchup);
        const request=unit==='dollar'?base+increase*y:base*(1+increase/100)**y;
        const annual=mode==='max'?limit:mode==='none'?0:Math.min(limit,request*v.pay);
        total=total*(1+v.rate/100)+annual;
        paid+=annual;
        if(capture) rows.push({n:y+1,age,year:(targetMode?v.served:0)+y+1,check:annual/v.pay,annual,paid,total,net:total-v.balance-paid,capped:annual>=limit-.00001});
      }
      return {total,paid,rows};
    }
    let base=v.deposit,mode='normal',condition='';
    if(targetMode){
      const without=project(0,'none').total, maximum=project(0,'max').total;
      if(without>=v.goal-.00001) {
        base=0; mode='none';condition='funded';
      } else if(maximum<v.goal-.00001) {
        base=0;mode='max';condition='short';
      } else if(project(0).total>=v.goal) {
        base=0;condition='raises';
      } else {
        let low=0, high=35750/v.pay;
        for (let i=0;i<60;i++) {
          const mid=(high+low)/2;
          if(project(mid).total<v.goal)low=mid;
          else high=mid;
        }
        base=high;
      }
    }
    const result=project(base,mode,true);
    const principal=result.paid+v.balance;
    const firstCap=result.rows.find(r=>r.capped);
    const milestones=[100000,250000,500000,750000,1000000,1500000,2000000,3000000,5000000,10000000]
      .filter(m=>m>v.balance&&m<=result.total+.00001).map(amount=>({amount,at:result.rows.find(r=>r.total>=amount-.00001).n}));
    return {...result,principal,earnings:result.total-principal,firstCap,years,milestones,first:result.rows[0].check,last:result.rows[years-1].check,condition};
  }

  function overtime(v) {
    const pay=v.wage*v.hours*v.ot;
    const rate=Math.expm1(Math.log1p(v.rate/100)/12);
    const threshold=rate>0?pay/rate:Infinity;
    const schedule = amount => {
      let sum=v.balance, n=0;
      const points=[sum*rate];
      while(n<600&&sum<threshold){
        sum=sum*(1+rate)+amount*26/12;
        n++;
        points.push(sum*rate);
      }
      return {amount,months:sum>=threshold?n:null,points};
    };
    const current=schedule(v.deposit);
    // Show the same benchmark contributions as the original comparison.
    const samples=[250,500,750,1000,1500,2000].filter(n=>n>v.deposit).slice(0,3);
    for(let alt=Math.floor(v.deposit/250)*250+250;samples.length<3;alt+=250) {
      if(!samples.includes(alt))samples.push(alt);
    }
    samples.sort((a,b)=>a-b);
    return {pay,rate,threshold,current,monthly:v.balance*rate,alternatives:samples.filter(amount=>amount<=100000).map(schedule)};
  }
  return {defaults,limitFor,pension,drop,growth,overtime,LIMIT_YEAR};
})();
if (typeof module!=='undefined' && module.exports) module.exports=BFMCalc;
