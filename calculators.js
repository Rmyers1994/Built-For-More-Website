'use strict';
(() => {

  const $ = selector => document.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const area = $('#calculator-page'), fields = $('#fields'), main = $('#home-page');
  const scores = $('.score'), chart = $('#visual'), metrics = $('#metrics'), more = $('#more');
  const homeTitle = document.title;
  const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
  const cent = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2});
  const digits = new Intl.NumberFormat('en-US',{maximumFractionDigits:3});
  const money = n=>usd.format(Math.abs(n)<.0001?0:n);
  const exact = n=>cent.format(n);
  const num = n=>digits.format(n);
  const pc = (n,places=1)=>Number(n).toFixed(places)+'%';
  const years = n=>num(n)+(n===1?' year':' years');
  const smallDollar = n=> n>=1000000000?'$'+num(Math.round(n/10000000)/100)+'B':n>=1000000?'$'+num(Math.round(n/10000)/100)+'M':n>=1000?'$'+num(Math.round(n/100)/10)+'k':money(n);
  const clock = new Date();
  const when = (n,full=true)=>n===null?'Over 50 years':n===0?'Already there':new Date(clock.getFullYear(),clock.getMonth()+n,1).toLocaleString('en-US',{month:full?'long':'short',year:'numeric'});
  const duration = n=>[Math.floor(n/12)?Math.floor(n/12)+' yr':'',n%12?n%12+' mo':''].filter(Boolean).join(' ')||'Now';
  const chartColor = '#bd8000';
  const icon = name=>`<svg class="i" aria-hidden="true"><use href="#${name}"/></svg>`;
  const specs = {
    pension:{name:'Pension calculator',guide:'pension',lead:'Estimate your monthly check and see how it compares with today’s take-home pay.'},
    drop:{name:'DROP simulator',guide:'drop',lead:'Compare entering DROP now with waiting. See both exit dates, lump sums, and monthly checks.'},
    growth:{name:'457(b) growth',guide:'compound',lead:'Project your balance or work backward from a goal to find your contribution per paycheck.'},
    overtime:{name:'457(b) vs. overtime',guide:'crossover',lead:'Find when a month of estimated investment growth could match the pay from one OT shift.'}
  };
  const state = Object.fromEntries(Object.entries(BFMCalc.defaults).map(([id,values])=>[id,{...values}]));
  const models={pension:BFMCalc.pension,drop:BFMCalc.drop,growth:BFMCalc.growth,overtime:BFMCalc.overtime};
  let active='',v,cardData,plotInfo,invalid=new Set(),definition={},lastUrl='';
  const source = (url,title)=>`<a href="${url}" target="_blank" rel="noreferrer noopener">${title}</a>`;
  const irs=source('https://www.irs.gov/retirement-plans/irc-457b-deferred-compensation-plans','IRS 457(b) rules');
  const frs=source('https://www.myfrs.com/FRSPro_ComparePlan_BenificCal.htm','FRS benefit formula');
  const compoundRef=source('https://www.investor.gov/financial-tools-calculators/calculators/compound-interest-calculator','Investor.gov compound interest calculator');

  function numberField(id,label,lo,hi,step,opt={}) {
    const {prefix='',suffix='',hint='',slider=true,lock=false,rangeHigh=hi,rangeLow=lo,decimal=false,control=''}=opt;
    definition[id]={label,lo,hi,step,rangeLow,rangeHigh,decimal:decimal||step%1!==0,prefix,suffix};
    const shown=num(v[id]);
    return `<div class="field${lock?' fixed':''}">
      <div class="value-line"><label for="n-${id}">${label}</label>${control}
      <span class="input-shell">${prefix?`<span>${prefix}</span>`:''}<input id="n-${id}" type="text" inputmode="${definition[id].decimal?'decimal':'numeric'}" autocomplete="off" spellcheck="false" maxlength="16" data-key="${id}" value="${shown}" aria-describedby="error-${id}${hint?' hint-'+id:''}" ${lock?'readonly':''}>${suffix?`<span>${suffix}</span>`:''}</span></div>
      ${slider&&!lock?`<input class="track" type="range" id="s-${id}" data-move="${id}" aria-label="${label} slider" min="${rangeLow}" max="${rangeHigh}" step="${step}" value="${v[id]}">`:''}
      <p class="validation" id="error-${id}" role="alert" hidden></p>
      ${hint?`<p class="hint" id="hint-${id}">${hint}</p>`:''}
    </div>`;
  }
  function choices(id,label,options,kind='') {
    return `<div role="group" aria-label="${label}" class="segments ${kind}">${options.map(([val,title,sub])=>
      `<button type="button" data-option="${id}" data-val="${val}" aria-pressed="${v[id]===val}">${title}${sub?`<span>${sub}</span>`:''}</button>`).join('')}</div>`;
  }
  const selectPay=()=>`<div class="field"><div class="value-line"><label for="pay">Pay schedule</label>
    <select id="pay" aria-label="Checks per year">${[[26,'Biweekly · 26'],[24,'Twice a month · 24'],[52,'Weekly · 52']].map(([n,s])=>`<option value="${n}" ${v.pay===n?'selected':''}>${s}</option>`).join('')}</select></div></div>`;
  const group=(text,html)=>`<div class="subset"><h3>${text}</h3>${html}</div>`;
  const fold=(title,content,id='assumptions')=>`<details class="adjust" id="${id}"><summary>${title}${icon('plus')}</summary><div>${content}</div></details>`;
  const n=numberField;
  const cash=(id,label,max,step,options={})=>n(id,label,options.min||0,max,step,{prefix:'$',decimal:true,...options});
  const percent=(id,label,lo,hi,step=.25,options={})=>n(id,label,lo,hi,step,{suffix:'%',...options});
  const yr=(id,label,min,max,options={})=>n(id,label,min,max,1,{suffix:'yrs',...options});
  const age=()=>yr('age','Your age today',16,75,{slider:false});
  const balance=()=>cash('balance','Current 457(b) balance',100000000,1000,{rangeHigh:500000});
  const contribution=()=>cash('deposit','Contribution per check',100000,25,{rangeHigh:2000});
  const returnRate=()=>percent('rate','Assumed annual return',0,15,.5);
  function controls() {
    if(active==='pension') {
      const local=v.plan==='custom', early=v.tier==='early';
      return `<div class="plan-label">Pension plan</div>`+choices('plan','Pension plan',[
        ['risk','FRS Special Risk','3% per year'],['regular','FRS Regular','1.6% per year'],['custom','Custom / Other','Your plan']
      ],'plans')+
      (local?`<p class="hint">Use your plan’s service multiplier and pensionable average salary.</p>`:`<div class="plan-label compact">First FRS enrollment</div>`+choices('tier','First FRS enrollment',[['early','Before July 2011'],['late','July 2011 or later']]))+
      yr('service','Service at retirement',1,50,{decimal:true,rangeHigh:40})+
      percent('multiplier','Multiplier per year',.01,10,.05,{lock:!local,rangeLow:.5,rangeHigh:5,hint:local?'Enter the percent of pay earned per year of service.':'Select Custom / Other to change this rate.'})+
      cash('salary','Average annual salary',10000000,1000,{min:1,rangeLow:10000,rangeHigh:250000,hint:local?'Use the years and eligible pay in your plan handbook.':`Use your highest ${early?'5':'8'} fiscal years of pensionable pay.`})+
      cash('net','Monthly take-home pay',100000,100,{rangeHigh:15000,hint:'Use what hits your account after taxes and deductions.'})+
      fold('Savings assumption',percent('draw','Annual withdrawal rate',.5,10,.25,{hint:'Used only to illustrate the savings needed to cover a gap. No withdrawal rate is guaranteed.'}));
    }
    if(active==='drop') {
      return `<div class="split-inputs">${yr('age','Current age',18,70,{slider:false})}${yr('service','Years of service',1,55,{slider:false,decimal:true})}</div>`+
        cash('salary','Average final compensation',10000000,1000,{min:1,rangeLow:10000,rangeHigh:250000,hint:'Enter the annual salary average used by your pension plan.'})+
        yr('wait','Wait before entering',1,5)+yr('term','Time in DROP',1,8,{hint:'Both paths use the same program length.'})+
        percent('multiplier','Accrual per service year',.1,6,.05)+percent('raise','Annual pay raises',0,12,.5)+percent('interest','DROP interest rate',0,12,.25)+
        fold('COLA, cap and interest method',
          percent('cola','Pension COLA',0,6,.25,{hint:'Annual cost-of-living adjustment from the first DROP anniversary.'})+
          percent('cap','Maximum accrual',1,150,1,{hint:'The highest percentage of salary your plan will replace.'})+
          '<p class="plan-label">How the interest rate is quoted</p>'+choices('rateType','Interest rate type',[['nominal','Nominal annual'],['effective','Effective annual']])+
          '<p class="hint">Nominal divides the annual rate by 12. Choose effective annual if that’s how your plan quotes it.</p>');
    }
    if(active==='growth') {
      const target=v.mode==='target', unit=target?'stepUnit':'unit';
      const add=choices(unit,'Annual increase type',[['dollar','$'],['percent','%']],'unit');
      const inc=n(target?'stepUp':'bump','Yearly increase',0,v[unit]==='dollar'?25000:100,v[unit]==='dollar'?5:.5,{
        decimal:true,slider:false,control:add,prefix:v[unit]==='dollar'?'$':'',suffix:v[unit]==='percent'?'%':'',
        hint:'Increase each check by this much each year. Enter 0 to keep it flat.'
      });
      return choices('mode','Calculation mode',[['forward','Project forward'],['target','Work backward']])+
        (target?cash('goal','Target balance',100000000,25000,{min:1,rangeLow:25000,rangeHigh:3000000})+
          `<div class="split-inputs">${yr('career','Target career year',1,50,{slider:false})}${yr('served','Years worked',0,49,{slider:false})}</div>`+
          `<p class="hint">Count both from your hire date. Year 30 with 10 years worked leaves 20 years to save.</p>`:'')+
        balance()+(target?'':contribution())+inc+selectPay()+
        (target?'':yr('years','Years until retirement',1,45))+returnRate()+age()+
        fold('Contribution limits',choices('catchup','Age-based catch-ups',[['yes','Include catch-ups'],['no','Base limit only']])+
          `<p class="hint">Uses fixed ${BFMCalc.LIMIT_YEAR} limits. Include age-based catch-ups only if your plan allows them. The special three-year catch-up isn’t included.</p>`);
    }
    return group('One overtime shift',`<div class="split-inputs">${cash('wage','Hourly rate',10000,.5,{min:.01,slider:false})}${n('hours','Shift length',.25,48,.25,{suffix:'hrs',slider:false})}</div>`+
      choices('ot','Overtime rate',[[1.5,'Time and a half'],[1,'Straight time']])+
      '<div class="shift-est"><span>Gross pay per shift</span><strong id="shift-pay"></strong></div>')+
      group('Your 457(b)',balance()+contribution()+`<p class="hint">This comparison assumes 26 checks per year.</p>`+age())+
      fold('Assumptions',returnRate()+`<p class="hint">Uses a steady monthly equivalent of this return. Actual market returns vary.</p>`);
  }
  function syncRange(id) {
    const slider=$('#s-'+id);
    if(!slider)return;
    slider.value=v[id];
    const d=definition[id];
    const val=Number(slider.value);
    slider.style.setProperty('--fill',Math.max(0,Math.min(100,(val-d.rangeLow)/(d.rangeHigh-d.rangeLow)*100))+'%');
    slider.setAttribute('aria-valuetext',d.prefix+num(val)+(d.suffix?' '+d.suffix:''));
  }
  function makeFields(restore=false){
    const expanded=restore&&$('#assumptions')?.open;
    definition={};invalid=new Set();
    fields.innerHTML=controls();
    if(expanded&&$('#assumptions'))$('#assumptions').open=true;
    Object.keys(definition).forEach(syncRange);
    render();
  }
  function invalidField(id,error) {
    const box=$('#n-'+id),message=$('#error-'+id);
    message.textContent=error||'';
    message.hidden=!error;
    box.setAttribute('aria-invalid',String(!!error));
    if(error)invalid.add(id);
    else invalid.delete(id);
  }
  fields.addEventListener('input',e=>{
    const el=e.target;
    if(el.id==='pay'){v.pay=Number(el.value);render();return}
    const id=el.dataset.key||el.dataset.move;
    if(!id)return;
    const d=definition[id], raw=el.value.trim().replace(/[$,%\s]/g,'');
    const val=Number(raw);
    if(!/^(?:\d+\.?\d*|\.\d+)$/.test(raw)||!Number.isFinite(val)||val<d.lo||val>d.hi||(!d.decimal&&!Number.isInteger(val))){
      invalidField(id,'Use '+(d.decimal?'a number':'a whole number')+' from '+num(d.lo)+' to '+num(d.hi)+'.');
      render();
      return;
    }
    invalidField(id,'');
    v[id]=val;
    if(el.dataset.move)$('#n-'+id).value=num(val);
    syncRange(id);
    render();
  });
  fields.addEventListener('focusin',e=>{
    const el=e.target;
    if(!el.dataset.key||el.readOnly)return;
    if(!invalid.has(el.dataset.key))el.value=String(v[el.dataset.key]);
    el.select();
  });
  fields.addEventListener('focusout',e=>{
    const id=e.target.dataset.key;
    if(id&&!invalid.has(id))e.target.value=num(v[id]);
  });
  fields.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.key)e.target.blur()});
  fields.addEventListener('click',e=>{
    const button=e.target.closest('button[data-option]');
    if(!button)return;
    const {option:key,val}=button.dataset;
    if(String(v[key])===val)return;
    if(key==='plan'){
      if(v.plan==='custom')v.customRate=v.multiplier;
      v.multiplier=val==='risk'?3:val==='regular'?1.6:v.customRate??v.multiplier;
    }
    if(key==='unit'||key==='stepUnit'){
      const amount=key==='unit'?'bump':'stepUp';
      v[amount+v[key]]=v[amount];
      v[amount]=v[amount+val]??(val==='dollar'?(key==='unit'?25:0):3);
    }
    v[key]=key==='ot'?Number(val):val;
    makeFields(true);
    $(`[data-option="${key}"][aria-pressed="true"]`)?.focus({preventScroll:true});
  });


  function score(label,amount,caption,stats) {
    scores.innerHTML=`<p>${label}</p><strong class="${amount.length>14?'long':''}">${amount}</strong><div>${caption}</div>`;
    metrics.innerHTML=stats.map(([k,val])=>`<div><span>${k}</span><strong class="${val.length>10?"wide":""}">${val}</strong></div>`).join('');
    cardData={label,amount,caption,stats};
  }
  const copy = (...para)=>para.filter(Boolean).map(s=>`<p>${s}</p>`).join('');
  function notes(details,method) {
    $('#explain').innerHTML=details;
    $('#method').innerHTML=method;
  }
  function lineChart(config) {
    plotInfo=config;
    chart.hidden=false;
    chart.innerHTML=`<div class="plot-heading"><h3>${config.title}</h3><span class="probe">${config.tick(config.selected,true)}</span></div>
      <div class="legend"><span>${config.names[0]} <b></b></span><span>${config.names[1]} <b></b></span></div>
      <div class="plot">
        <svg class="graph" role="img" aria-label="${config.alt}"></svg>
        <input type="range" id="probe" aria-label="${config.title}, explore values" min="0" max="${config.rows.length-1}" step="1" value="${config.selected}">
      </div>`;
    drawChart();
  }
  function drawChart(){
    const c=plotInfo;
    if(!c||area.hidden||chart.hidden)return;
    const svg=$('.graph');
    if(!svg)return;
    const width=Math.floor(svg.getBoundingClientRect().width);
    if(width<100)return;
    const height=width<430?190:211,left=width<380?58:70,right=width-17,bottom=height-32,top=12;
    const maximum=Math.max(1,...c.rows.flat());
    const order=10**Math.floor(Math.log10(maximum));
    const ceiling=Math.ceil(maximum/order*5)/5*order;
    const last=c.rows.length-1;
    const xx=i=>left+(right-left)*(c.position?c.position(i):i/last),yy=y=>bottom-(bottom-top)*y/ceiling;
    const curve=j=>c.rows.map((r,i)=>(i?'L':'M')+xx(i).toFixed(2)+' '+yy(r[j]).toFixed(2)).join(' ');
    const steps=Math.min(last,width<265?2:width<340?3:width<500?4:5);
    let drawing=`<defs><linearGradient id="area-paint" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#efb228" stop-opacity=".32"/><stop offset="1" stop-color="#efb228" stop-opacity=".035"/></linearGradient></defs>`;
    for(let i=0;i<=4;i++){
      const val=i*ceiling/4,y=yy(val);
      drawing+=`<line x1="${left}" x2="${right}" y1="${y}" y2="${y}" stroke="#e0ded6" ${i?'stroke-dasharray="3 3"':''}/><text x="${left-9}" y="${y+4.5}" text-anchor="end">${ceiling<4?exact(val):smallDollar(val)}</text>`;
    }
    let lastTick;
    for(let i=0;i<=steps;i++){
      const idx=Math.round(last*i/steps),tick=c.tick(idx,false);
      if(lastTick===tick)continue;
      lastTick=tick;
      drawing+=`<text x="${xx(idx)}" y="${height-8}" text-anchor="${i===steps?'end':i===0?'start':'middle'}">${tick}</text>`;
    }
    drawing+=`<path d="${curve(0)}L${right} ${bottom}L${left} ${bottom}Z" fill="url(#area-paint)"/>
      <path d="${curve(1)}" stroke="#33322c" stroke-dasharray="6 5" stroke-width="2.25" fill="none"/>
      <path d="${curve(0)}" stroke="#dfa010" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.5" fill="none"/>`;
    if(c.marker!=null&&c.marker>=0&&c.marker<=last){
      drawing+=`<line y1="${top}" y2="${bottom}" x1="${xx(c.marker)}" x2="${xx(c.marker)}" stroke="#b38925" stroke-dasharray="3 4"/>
          <circle cx="${xx(c.marker)}" cy="${yy(c.rows[c.marker][0])}" r="4" fill="${chartColor}"/>`;
    }
    drawing+=`<g id="cursor"><line x1="0" x2="0" y1="${top}" y2="${bottom}" stroke="#837968" stroke-width="1.2"/>
      <circle cx="0" r="4.5" fill="#25241f" stroke="white" stroke-width="1.5"/>
      <circle cx="0" r="5.6" fill="#f6b91a" stroke="#211d11" stroke-width="1.75"/></g>`;
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    svg.setAttribute('height',height);
    svg.innerHTML=drawing;
    const slider=$('#probe');
    slider.style.left=left-9+'px';
    slider.style.width=right-left+18+'px';
    function inspect(i) {
      const row=c.rows[i];
      $('#cursor').setAttribute('transform',`translate(${xx(i)},0)`);
      $$('#cursor circle').forEach((el,j)=>el.setAttribute('cy',yy(row[1-j])));
      $('.probe').textContent=c.tick(i,true);
      $$('.legend b').forEach((el,j)=>el.textContent=money(row[j]));
      slider.setAttribute('aria-valuetext',c.tick(i,true)+', '+c.names[0]+' '+money(row[0])+', '+c.names[1]+' '+money(row[1]));
    }
    slider.oninput=()=>inspect(+slider.value);
    slider.onpointermove=e=>{
      if(e.pointerType!=='mouse'||e.buttons)return;
      const rect=slider.getBoundingClientRect();
      slider.value=Math.round((e.clientX-rect.left-9)/(rect.width-18)*last);
      inspect(+slider.value);
    };
    slider.onpointerleave=()=>{
      if(slider!==document.activeElement){slider.value=c.selected;inspect(c.selected)}
    };
    inspect(+slider.value);
  }
  let sizeFrame;
  window.addEventListener('resize',()=>{cancelAnimationFrame(sizeFrame);sizeFrame=requestAnimationFrame(drawChart)});

  function pensionView(r){
    const ratio=r.ratio===null?'—':pc(r.ratio,0);
    score('Estimated monthly pension',money(r.monthly),'Before taxes and deductions',[
      ['Annual pension',money(r.annual)],['Salary replaced',pc(r.share)],['Of take-home',ratio]
    ]);
    const maxYr=Math.max(35,Math.ceil((v.service+5)/5)*5);
    const byYear=Array.from({length:maxYr+1},(_,i)=>i);
    if(!Number.isInteger(v.service))byYear.push(v.service);
    byYear.sort((a,b)=>a-b);
    const current=byYear.indexOf(v.service);
    lineChart({
      title:'Monthly income by service',names:['Pension','Take-home'],
      alt:'Gross monthly pension as service years increase, compared with current take-home pay.',
      rows:byYear.map(y=>[y*r.perYear,v.net]),selected:current,marker:current,position:i=>byYear[i]/maxYr,
      tick:(i,long)=>long?years(byYear[i]):num(byYear[i])+' yr'
    });
    const gap=r.gap>0?`At a ${num(v.draw)}% annual withdrawal rate, covering a <strong>${money(r.gap)} monthly gap</strong> would take about <strong>${money(r.capital)}</strong> in savings.`:
      `Your estimated gross pension ${r.gap===0?'matches':'exceeds'} your current take-home pay${r.gap<0?' by <strong>'+money(-r.gap)+'</strong> a month':''}.`;
    notes(copy(v.net?gap:'Enter monthly take-home pay to compare your pension with your paycheck.',
      'The pension is gross. Your take-home pay is net. Taxes, insurance, and survivor elections can change the amount you keep.',
      r.share>=100?'<strong>Check your plan cap.</strong> The formula reaches at least 100% of pay. This estimate is uncapped.':''),
      copy(`Multiply ${num(v.service)} service years by ${num(r.factor*100)}% and ${money(v.salary)} in annual average pay. Divide by 12 for a monthly estimate. A year of service adds ${money(r.perYear)} per month at this pay rate, before any plan cap.`,
      'This is a single-rate normal retirement estimate. It omits early retirement reductions, mixed service classes, age adjustments and benefit caps. Choose Custom / Other to use your own multiplier.',
      'The gap calculation divides the annual shortfall by the assumed withdrawal rate. It ignores future changes in pay, expenses and investment returns. Verify your eligibility and benefit with your administrator.',
      frs));
    more.innerHTML=`<a class="related" href="#tools/drop">Compare DROP dates</a>`;
  }

  function dropView(r) {
    const {early,late,cross,first,diff}=r;
    const title = cross===null?'No crossover':'Age '+Math.round(cross);
    const info = cross===null?'Entering now leads through age 85':'Waiting pulls ahead around this age';
    score('Pension break-even',title,info,[['Enter now',money(early.benefit)+'/mo'],['Wait '+years(v.wait),money(late.benefit)+'/mo'],['Difference',money(diff)+'/mo']]);
    lineChart({title:'Total pension dollars',names:['Enter now','Wait '+years(v.wait)],alt:'Cumulative DROP deposits and pension income for both start dates through age 85.',
      rows:early.points.map((a,i)=>[a,late.points[i]]),selected:first<0?early.points.length-1:first,marker:first<0?null:first,
      tick:(i,long)=>long?'Age '+Math.floor(v.age+i/12)+(i%12?' + '+i%12+' mo':''):String(Math.round(v.age+i/12))
    });
    const pairs=[
      ['Entry age',early.startAge,late.startAge],
      ['Starting pension',money(early.benefit),money(late.benefit)],
      ['Lump sum at exit',money(early.lump),money(late.lump)],
      ['Exit age',early.exitAge,late.exitAge]
    ];
    const msg=diff<.005?'The starting monthly pension is the same either way. Entering earlier starts deposits sooner.':
      `Waiting ${years(v.wait)} adds <strong>${money(diff)} per month</strong> to the starting benefit. You would finish at age ${late.exitAge} instead of ${early.exitAge}.`;
    notes(copy(msg,'This comparison counts pension dollars only. It excludes wages, taxes, and any investment growth after you leave DROP.'),
      copy(`The starting pension uses years of service × annual accrual × average pay, limited to ${num(v.cap)}% of pay. Waiting adds ${years(v.wait)} of service and increases the pay average by ${num(v.raise)}% annually.`,
      `The Deferred Retirement Option Program model credits each monthly benefit at month-end. The ${num(v.interest)}% rate ${v.rateType==='nominal'?'is divided by 12':'is converted to an equivalent monthly rate'}. The pension COLA applies after each year in the program and continues after exit.`,
      'The lines show the DROP balance while enrolled and the final lump sum plus subsequent checks after exit. Break-even is the first month the later path passes the earlier one. The heading rounds to the nearest age, and the chart shows the month.',
      'Both scenarios assume eligibility at entry. Confirm the program window, interest convention, pension cap and COLA with your plan.',
      source('https://www.myfrs.com/portal/server.pt/community/comparing_the_plans/235/drop/1827','How FRS DROP works')));
    more.innerHTML=`<table class="comparison"><caption class="sr">DROP timeline comparison</caption><thead><tr><th>At a glance</th><th>Now</th><th>Wait ${years(v.wait)}</th></tr></thead><tbody>${pairs.map(([label,e,l])=>`<tr><th>${label}</th><td>${e}</td><td>${l}</td></tr>`).join('')}</tbody></table>`;
    cardData.stats=[['Enter now · exit at '+early.exitAge,money(early.lump)],['Wait · exit at '+late.exitAge,money(late.lump)],['Monthly difference',money(diff)]];
  }


  function growthView(r) {
    const target=v.mode==='target', cap=r.firstCap;
    const capNote=cap?`The plan reaches the assumed contribution limit at age ${cap.age}. Capped amounts appear in the annual table.`:'';
    const caption = target?(r.condition==='short'?'Maximum plan falls short of your goal':r.condition==='funded'?'Current savings could reach your goal':`Per check to start · ${years(r.years)} to save`):
      `From ${money(v.balance)} today at ${num(v.rate)}% assumed growth`;
    score(target?(r.condition==='short'?'Maximum starting amount':'Starting contribution'):'Balance in '+years(r.years),
      target?exact(r.first):money(r.total),caption,[
        ['Principal',money(r.principal)],['Growth',money(r.earnings)],[target?'Final balance':'Last deposit',target?money(r.total):exact(r.last)]
      ]);
    let explanation=`You add <strong>${money(r.paid)}</strong> over ${years(r.years)}. Including your current balance, the model projects <strong>${money(r.total)}</strong> at the end.`;
    if(target){
      explanation=`Starting at <strong>${exact(r.first)} per check</strong> projects ${money(r.total)} by career year ${v.career}. The final contribution is ${exact(r.last)} per check.`;
      if(r.condition==='funded') explanation=`With no new deposits, your existing savings could grow to <strong>${money(r.total)}</strong>, enough to reach your target at the assumed return.`;
      if(r.condition==='short') explanation=`Even at the assumed maximum every year, you would be <strong>${money(v.goal-r.total)} short</strong> of ${money(v.goal)}. Try more years or a lower goal. The table shows the maximum contribution plan.`;
      if(r.condition==='raises') explanation=`Your yearly increases alone take this illustration past the goal. Reduce the increase to find a more gradual path.`;
    }
    const rows=[[v.balance,v.balance],...r.rows.map(s=>[s.total,v.balance+s.paid])];
    lineChart({title:'Account growth',names:['Balance','Principal'],rows,selected:r.years,alt:'Estimated balance compared with starting savings plus deposits.',
      tick:(i,long)=>i===0?'Now':(target?(long?'Career year ':'Yr ')+(v.served+i):long?years(i):'+'+i+' yr')});
    notes(copy(explanation,capNote),copy(
      `The starting balance earns ${num(v.rate)}% per year. Each year’s ${v.pay} contributions are added at year-end. Principal includes the starting balance. The table’s deposits column counts only new contributions.`,
      'Work backward solves for the starting amount that reaches your goal, including each annual increase and contribution cap. Displayed amounts are rounded. Values assume steady returns and exclude taxes, fees and inflation.',
      `The model holds ${BFMCalc.LIMIT_YEAR} governmental 457(b) limits constant. The base limit is $24,500. When permitted, age-based catch-ups raise it to $32,500 at 50 and to $35,750 at ages 60–63, then back to $32,500. Each row uses your age at the start of that modeled year. Check eligibility, compensation, employer contributions, and plan rules with payroll.`,
      irs+' · '+compoundRef));
    const open=$('#schedule')?.open;
    more.innerHTML=`${!target&&r.milestones.length?`<div class="milestones" aria-label="Savings milestones">${r.milestones.slice(0,4).map(m=>`<span><b>${smallDollar(m.amount)}</b>Year ${m.at}</span>`).join('')}</div>`:''}
      <details id="schedule" class="math-notes" ${open?'open':''}><summary>Year-by-year projection${icon('plus')}</summary>
      <p class="hint">Amounts are rounded to the nearest dollar. An asterisk marks a capped contribution.</p>
      <div class="table-box" tabindex="0" role="region" aria-label="Full annual projection">
      <table><thead><tr><th>${target?'Career year':'Year'}</th><th>Age</th><th>Per check</th><th>Annual</th><th>Deposits</th><th>Balance</th></tr></thead>
      <tbody>${r.rows.map(t=>`<tr><th>${t.year}</th><td>${t.age}</td><td>${money(t.check)}</td><td>${money(t.annual)}${t.capped?'*':''}</td><td>${money(t.paid)}</td><td>${money(t.total)}</td></tr>`).join('')}</tbody></table></div>
      <button id="csv" type="button" class="file-action">Download table (CSV)</button></details>`;
    $('#csv').onclick=()=>{
      const head=['Year','Age','Per check','Annual amount','Total new deposits','Balance','Limit reached'];
      const records=r.rows.map(x=>[x.year,x.age,x.check.toFixed(2),x.annual.toFixed(2),x.paid.toFixed(2),x.total.toFixed(2),x.capped?'Yes':'No']);
      const blob=new Blob([[head,...records].map(x=>x.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});
      const url=URL.createObjectURL(blob);
      download(url,'Built-For-More-457.csv');
      setTimeout(()=>URL.revokeObjectURL(url),8000);
    };
  }

  function overtimeView(r) {
    const m=r.current.months;
    const have=m===0;
    const target=r.rate?money(r.threshold):'No growth';
    const crossCaption = m===null?(r.rate?'No crossover within 50 years':'Zero return produces no growth'):have?'Estimated growth already covers one shift':`Around age ${v.age+Math.floor(m/12)} · ${duration(m)} from now`;
    $('#shift-pay').textContent=exact(r.pay);
    score('Estimated crossover',m===null?'Not reached':when(m),crossCaption,[
      ['One OT shift',money(r.pay)],['This month',money(r.monthly)],['Target balance',target]
    ]);
    const horizon=m===null?600:Math.min(600,Math.max(12,m+Math.ceil(m*.12)));
    const rows=[];
    let savings=v.balance;
    for(let i=0;i<=horizon;i++){
      rows.push([savings*r.rate,r.pay]);
      savings=savings*(1+r.rate)+v.deposit*26/12;
    }
    lineChart({title:'Monthly growth vs. OT',names:['Growth','One shift'],rows,selected:m??horizon,marker:m,alt:'Monthly investment growth estimate versus pay for one overtime shift.',
      tick:(i,long)=>long?(i===0?'Now':when(i,false)):i===0?'Now':horizon<60?'+'+i+' mo':(new Date(clock.getFullYear(),clock.getMonth()+i,1)).getFullYear()});
    notes(copy(r.rate?`At ${num(v.rate)}% a year, a balance of <strong>${target}</strong> would produce about <strong>${money(r.pay)}</strong> in a typical modeled month. Actual monthly growth can be negative.`:'At a 0% return, deposits increase your balance but produce no investment growth.',
      r.alternatives.length?'Select a different contribution below to test it. All scenarios use 26 paychecks a year.':'This comparison uses 26 paychecks a year.'),
      copy('Gross shift pay equals your base hourly rate times hours times the pay multiplier. The target balance equals shift pay divided by the equivalent monthly growth rate.',
      `The model converts ${num(v.rate)}% per year into ${pc(r.rate*100,3)} monthly growth. It adds one month’s growth, then deposits 26 payments divided over 12 months. The date is the first month the balance reaches the target, within 50 years.`,
      'This is a comparison of investment growth with gross pay. It omits taxes, investment fees, withdrawals and contribution limits. Some comparison amounts may exceed your plan’s limit. Confirm your plan rules before making changes.',
      irs+' · '+compoundRef));
    more.innerHTML=`<table class="comparison ot-table"><caption class="sr">Contribution comparison</caption><thead><tr><th>Per check</th><th>Crossover</th><th>Time saved</th></tr></thead><tbody>${
        [r.current,...r.alternatives].map((opt,i)=>{
          const delta=opt.months===null?'—':m===null?'In range':duration(m-opt.months);
          return `<tr ${i===0?'class="current"':''}><th>${i===0?money(opt.amount):`<button type="button" data-deposit="${opt.amount}" aria-label="Try ${money(opt.amount)} per check">${money(opt.amount)}</button>`}</th><td>${opt.months===null?'50+ years':opt.months===0?'Now':when(opt.months,false)}</td><td>${i===0?'Your input':delta==='Now'?'Same date':delta}</td></tr>`;
        }).join('')}</tbody></table>`;
    cardData.stats=[['One OT shift',money(r.pay)],['Per paycheck',exact(v.deposit)],['Target balance',target]];
  }
  const views={pension:pensionView,drop:dropView,growth:growthView,overtime:overtimeView};
  function render(){
    const result=invalid.size?{error:'Check the highlighted fields.'}:models[active](v);
    const err=!!result.error;
    $('#breakdown').hidden=err;
    $('#view').disabled=err;
    $('.summary-card').classList.toggle('alert',err);
    if(err){
      scores.innerHTML=`<p>Check your inputs</p><div>${result.error}</div>`;
      if($('#shift-pay'))$('#shift-pay').textContent='—';
      plotInfo=cardData=null;
      return;
    }
    views[active](result);
  }
  more.addEventListener('click',e=>{
    const b=e.target.closest('button[data-deposit]');
    if(!b)return;
    v.deposit=Number(b.dataset.deposit);
    $('#n-deposit').value=num(v.deposit);
    syncRange('deposit');
    render();
    $('#breakdown').focus({preventScroll:true});
    $('#breakdown').scrollIntoView({block:'start'});
  });
  $('#view').onclick=()=>{ $('#breakdown').focus({preventScroll:true});$('#breakdown').scrollIntoView({block:'start'}) };
  $('#reset').onclick=()=>{
    v=state[active]={...BFMCalc.defaults[active]};
    makeFields();
  };
  $('#print').onclick=()=>window.print();
  function download(url,name) {
    const link=document.createElement('a');
    link.download=name;link.href=url;
    document.body.appendChild(link);
    link.click();link.remove();
  }


  // Build the shareable result locally. Neither inputs nor results go into the URL or signup.
  async function cardImage(data,which) {
    const brand=$('.header .brand img'),helmet=$('.emblem img');
    await Promise.all([brand.decode(),helmet.decode(),document.fonts.ready]);
    const card=document.createElement('canvas');
    card.width=1080;card.height=1350;
    const ctx=card.getContext('2d');
    ctx.fillStyle='#121210';ctx.fillRect(0,0,1080,1350);
    ctx.globalCompositeOperation='screen';
    ctx.drawImage(brand,65,58,950,202,224,60,632,134);
    ctx.drawImage(helmet,0,195,1254,860,683,272,315,216);
    ctx.globalCompositeOperation='source-over';
    function type(text,x,y,px,max,color='#1a1915',font='DM',align='left') {
      ctx.font=`700 ${px}px ${font}, sans-serif`;
      ctx.fillStyle=color;ctx.textAlign=align;
      ctx.fillText(text,x,y,max);
    }
    ctx.fillStyle='#f5b921';ctx.fillRect(0,230,1080,8);
    type(specs[which].name.toUpperCase().replace('(B)','(b)'),72,365,60,575,'#fff6e3','Oswald');
    type(data.label.toUpperCase(),72,435,29,580,'#f6bd32');
    type(data.amount,65,623,141,945,'#f5b921','Oswald');
    type(data.caption,72,700,33,935,'#faf6ef');
    ctx.fillStyle='#f7f3e8';ctx.fillRect(0,765,1080,478);
    data.stats.forEach(([key,value],i)=>{
      const y=864+i*114;
      type(key,72,y,32,502);
      type(value,1008,y,49,438,'#191814','Oswald','right');
      ctx.fillStyle='#cec8b7';ctx.fillRect(72,y+33,936,2);
    });
    type('Illustrative estimate only. Check your plan rules.',72,1195,26,934,'#5b594e');
    type('BUILTFORMOREUSA.COM',540,1313,31,910,'#f9f6ea','DM','center');
    const png=await new Promise(resolve=>card.toBlob(resolve,'image/png'));
    if(!png)throw Error('Could not encode image');
    return URL.createObjectURL(png);
  }
  async function saveResult() {
    if(!cardData)return;
    const which=active, result=cardData;
    const markup=`<h2 id="panel-title" tabindex="-1">Your result card</h2>
      <p id="card-copy">${BFMSite.unlocked()?'Save your estimate to your device.':'Join the free weekly newsletter to download your card and both guides. Your calculator entries stay on this device.'}</p>
      <div class="card-display" id="card-display">Preparing your card…</div>
      <p class="small" id="card-status" role="status"></p>
      <a class="button gold" id="save-file" hidden download="Built-For-More-${which}.png">Download PNG</a>
      <form id="card-form" ${BFMSite.unlocked()?'hidden':''}>
        <div class="input-row"><input type="email" id="card-email" placeholder="Email address" required aria-label="Email address" autocomplete="email" maxlength="254"><button class="button gold" type="submit">Join &amp; unlock</button></div>
        <p class="form-note">Unsubscribe anytime. Your numbers stay on this device.</p>
      </form>`;
    BFMSite.showPanel('Built For More',markup);
    const form=$('#card-form'),stage=$('#card-display'),save=$('#save-file'),note=$('#card-status');
    let url;
    try {
      url=await cardImage(result,which);
    }catch {
      stage.textContent='This browser couldn’t create the image. Close this window and use Print results to keep a copy.';
      form.hidden=true;
      return;
    }
    const panel=$('#guide-panel');
    if(!stage.isConnected||!panel.open){URL.revokeObjectURL(url);return}
    panel.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),10000),{once:true});
    const image=new Image();
    image.src=url;
    image.alt=specs[which].name+' · '+result.label+' '+result.amount;
    stage.replaceChildren(image);
    save.href=url;
    save.hidden=!BFMSite.unlocked();
    form.onsubmit=async e=>{
      e.preventDefault();
      const button=form.querySelector('button');
      if(button.disabled||!form.reportValidity())return;
      button.disabled=true;
      button.textContent='Sending…';
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
      try {
        await BFMSite.subscribe(form.querySelector('input').value,controller.signal);
        note.textContent='Your card is ready. Check your inbox for a confirmation email.';
      } catch {
        BFMSite.showFiles(false);
        note.textContent='We couldn’t verify your signup. You can still save this card. Use the Newsletter link to try again.';
      } finally {
        clearTimeout(timer);
        form.reset();form.hidden=true;save.hidden=false;
        if(stage.isConnected){$('#card-copy').hidden=true;save.focus()}
      }
    };
  }
  $('#save-card').addEventListener('click',saveResult);

  // Same-document navigation also works from a private preview or a local static copy.
  function route() {
    if(lastUrl===location.href)return;
    lastUrl=location.href;
    const id=location.hash.slice(1);
    const key=id.startsWith('tools/')?id.slice(6):'';
    const old=active;
    active=Object.hasOwn(specs,key)?key:'';
    if($('#guide-panel').open)BFMSite.close();
    main.hidden=!!active;
    area.hidden=!active;
    document.body.classList.toggle('in-calc',!!active);
    $$('.navigation a').forEach(a=>a.removeAttribute('aria-current'));
    if(active){
      const spec=specs[active];
      v=state[active];
      document.title=spec.name+' | Built For More';
      $('.navigation a[href="#tools"]').setAttribute('aria-current','page');
      $$('.tool-nav a').forEach(a=>{
        if(a.hash===location.hash)a.setAttribute('aria-current','page');
        else a.removeAttribute('aria-current');
      });
      $('#calc-title').innerHTML=`<i class="slashes" aria-hidden="true"></i><span>${spec.name.replace('(b)','(<span class="lower">b</span>)')}</span>`;
      $('#calc-lead').textContent=spec.lead;
      $('#calc-help').dataset.guide=spec.guide;
      $('.breakdown > .math-notes').open=false;
      more.innerHTML='';
      makeFields();
      window.scrollTo({top:0,behavior:'instant'});
      if(old||location.hash)$('#calc-title').focus({preventScroll:true});
    }else{
      document.title=homeTitle;
      if(old&&id!=='top'&&id){
        const target=document.getElementById(id)||$('#tools');
        target.scrollIntoView({block:'start',behavior:'instant'});
        const label=target.querySelector('h2');
        if(label){label.tabIndex=-1;label.focus({preventScroll:true})}
      }else if(old)window.scrollTo({top:0,behavior:'instant'});
    }
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href^="#"]');
    if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;
    if(a.hash==='#main'&&active){e.preventDefault();$('#calc-title').focus();return}
    if(!active&&!a.hash.startsWith('#tools/'))return;
    e.preventDefault();
    if(location.hash===a.hash){
      if($('#guide-panel').open)BFMSite.close();
      window.scrollTo({top:0,behavior:'instant'});
      return;
    }
    try {
      history.pushState(null,'',a.hash);route();
    }catch{
      location.hash=a.hash;
    }
  });
  window.addEventListener('hashchange',route);
  window.addEventListener('popstate',route);
  route();

})();

