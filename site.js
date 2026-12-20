'use strict';
const BFMSite = (() => {
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const menu = $('.menu');
  const nav = $('#navigation');
  const closeMenu = () => {
    nav.classList.remove('open');
    menu.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-label', 'Open menu');
  };
  menu.addEventListener('click', () => {
    if (nav.classList.contains('open')) return closeMenu();
    nav.classList.add('open');
    menu.setAttribute('aria-expanded','true');
    menu.setAttribute('aria-label','Close menu');
  });
  document.addEventListener('click', e => {
    if (!menu.contains(e.target) && (e.target.closest('a') || !nav.contains(e.target))) closeMenu();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      closeMenu();
      menu.focus();
    }
  });
  document.addEventListener('focusin',e => {
    if (!e.target.closest('.nav-row')) closeMenu();
  });
  window.matchMedia('(max-width:53rem)').addEventListener('change', closeMenu);
  const navLinks = $$('a', nav);
  if ('IntersectionObserver' in window) {
    const navWatcher = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!document.getElementById("calculator-page").hidden) return;
        const link = navLinks.find(a => a.hash === '#' + entry.target.id);
        if (!link) continue;
        if (entry.isIntersecting) {
          navLinks.forEach(item => item.removeAttribute('aria-current'));
          link.setAttribute('aria-current', 'location');
        } else link.removeAttribute('aria-current');
      }
    }, {rootMargin: '-20% 0px -69% 0px'});
    $$('#home-page > section[id]').forEach(el => navWatcher.observe(el));
  }
  function showResource() {
    const id = location.hash.slice(1);
    const section = document.getElementById(id);
    if (section && section.matches('.directory details')) section.open = true;
  }
  showResource();
  window.addEventListener('hashchange', showResource);

  const money = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',maximumFractionDigits:0});
  const dollars = number => money.format(number);

  // Use the same starting assumptions and formulas in the quick lessons and the full tools.
  const guides = {
    pension: {
      goal: 'I want to estimate my monthly pension.',
      intro: 'Start with your pension statement and a recent pay stub.',
      steps: [
        'Choose the matching retirement system. For a local plan, select <strong>Custom / Other</strong> and enter the percentage your plan credits for each year worked.',
        'Enter service years at retirement, your plan’s average eligible salary, and your current monthly take-home pay.',
        'Check the monthly projection. It’s before taxes, so allow for taxes and deductions before comparing it with take-home pay.'
      ],
      input:'Years of service', min:10, max:30, value:25, step:1,
      label:n => n + ' years',
      output:n => dollars(BFMCalc.pension({...BFMCalc.defaults.pension,service:n}).monthly) + ' per month before taxes',
      note:'Example using an $85,000 average salary and a 3% multiplier. Move the slider to see what another year adds. Your plan may have a cap.',
      cta:'Open pension calculator'
    },
    drop: {
      goal: 'I’m deciding when to enter DROP.',
      intro: 'A Deferred Retirement Option Program (DROP) can let you keep working while pension payments build up in an account. Check eligibility and timing with your plan.',
      steps:[
        'Enter your age, service years, and average pensionable pay. Set how many years you might wait to enter.',
        'Match the accrual rate, expected raises, DROP interest, program length, and cost-of-living adjustment to your plan.',
        'Compare the lump sums, monthly benefits, and exit ages. The break-even chart compares pension dollars and excludes salary.'
      ],
      input:'Time in DROP', min:1, max:8, value:8, step:1,
      label:n => n + (n === 1 ? ' year' : ' years'),
      output:n => dollars(BFMCalc.drop({...BFMCalc.defaults.drop,term:n}).early.lump) + ' at exit if you enter now',
      note:'Example with 25 years of service, an $85,000 salary average, a 3% multiplier and 4% interest. Your plan sets the maximum length.',
      cta:'Open DROP simulator'
    },
    compound: {
      goal: 'I want to see what I could save in my 457(b).',
      intro:'Grab your latest deferred compensation statement and the amount your employer deducts each payday.',
      steps:[
        'Pick <strong>Project forward</strong> to estimate your balance, or <strong>Work backward</strong> to start with a savings goal.',
        'Enter your current balance, age, pay frequency, assumed annual return, and timeline. For a goal, include years already worked.',
        'Try a different per-check amount or annual increase. Compare how much you contribute with potential investment growth.'
      ],
      input:'Amount per check', min:0, max:750, step:25, value:200,
      label:dollars,
      output:n => dollars(BFMCalc.growth({...BFMCalc.defaults.growth,deposit:n}).total) + ' after 30 years',
      note:'Example starting at $0 with 26 checks a year. Each year the amount per check goes up by $25. Assumes 7% growth and year-end deposits, subject to contribution limits.',
      cta:'Open growth calculator'
    },
    crossover: {
      goal: 'I want to compare my 457(b) growth with OT pay.',
      intro:'The crossover is when one month’s estimated investment growth matches the gross pay from one overtime shift.',
      steps:[
        'Enter your hourly rate and the number of hours in a shift. Select straight time or time and a half.',
        'Enter your age, 457(b) balance, and contribution per paycheck. The calculator assumes 26 checks a year. Review the return under <strong>Assumptions</strong>.',
        'Compare the estimated crossover dates for different contributions. A month’s growth can be negative, so this is a benchmark for comparing scenarios.'
      ],
      input:'Shift length', min:4, max:24, step:1, value:24,
      label:n => n + ' hours',
      output:n => dollars(BFMCalc.overtime({...BFMCalc.defaults.overtime,hours:n}).pay) + ' for one OT shift',
      note:'Example at $24 per hour and time and a half, before taxes. The calculator compares this amount with estimated monthly growth.',
      cta:'Open OT calculator'
    }
  };

  const panel = $('#guide-panel');
  const panelBody = $('#panel-body');
  const panelLabel = $('#panel-label');
  function showPanel(label, html) {
    panelLabel.textContent = label;
    panelBody.innerHTML = html;
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    $('#panel-title').focus({preventScroll:true});
  }
  function chooseTool() {
    const buttons = Object.entries(guides).map(([key,g]) =>
      '<button data-guide="' + key + '" type="button"><span class="spot ' + key + '" aria-hidden="true"></span><span>' + g.goal + '</span></button>'
    ).join('');
    showPanel('Tool finder',
      '<h2 id="panel-title" tabindex="-1">What’s your goal?</h2>' +
      '<p>Pick a question to see which calculator to use and what to have handy.</p>' +
      '<div class="panel-choices">' + buttons + '</div>');
  }
  function showGuide(key) {
    const guide = guides[key];
    if (!guide) return;
    const card = document.getElementById(key);
    const button = $('.launch',card).cloneNode(false);
    button.className = 'button gold';
    button.removeAttribute('aria-label');
    const here = location.hash === button.hash;
    button.textContent = here ? 'Back to calculator' : guide.cta;
    const list = guide.steps.map(step => '<li><span>' + step + '</span></li>').join('');
    showPanel('How to use it',
      '<h2 id="panel-title" tabindex="-1">' + $('h3',card).innerHTML + '</h2>' +
      '<p>' + guide.intro + '</p><ol class="steps">' + list + '</ol>' +
      '<div class="example"><label for="example-input">' + guide.input + '<span id="example-value"></span></label>' +
      '<input type="range" class="track" id="example-input" min="' + guide.min + '" max="' + guide.max + '" value="' + guide.value + '" step="' + guide.step + '" aria-describedby="example-note">' +
      '<output for="example-input"></output><p id="example-note" class="small">' + guide.note + '</p></div>' +
      '<div class="panel-end">' + button.outerHTML + '<button class="how" type="button" data-choose>Choose another tool</button></div>');
    const input = $('#example-input');
    const update = () => {
      const value = input.valueAsNumber;
      input.style.setProperty('--fill',100*(value-input.min)/(input.max-input.min)+'%');
      $('#example-value').textContent = guide.label(value);
      input.setAttribute('aria-valuetext', guide.label(value));
      $('output', panel).textContent = guide.output(value);
    };
    input.addEventListener('input',update);
    update();
  }
  document.addEventListener('click', e => {
    const destination = e.target.closest('#guide-panel a[href^="#tools/"]');
    if (destination) {
      if (destination.hash === location.hash) e.preventDefault();
      panel.close();
    }
    if (e.target.closest('[data-choose]')) chooseTool();
    const btn = e.target.closest('[data-guide]');
    if (btn) showGuide(btn.dataset.guide);
  });
  $('#close-panel').addEventListener('click', () => panel.close());
  panel.addEventListener('click', e => {
    if (e.target === panel) panel.close();
  });

  // The purchase link works even if scripts are disabled. Some in-app
  // browsers restrict clipboard access, so also offer a selectable link.
  const copyCheckout = $('#copy-checkout');
  const manual = $('#manual-checkout');
  const address = $('#checkout-address');
  const copyLabel = $('span',copyCheckout);
  let restoreLabel;
  copyCheckout.hidden = false;
  copyCheckout.addEventListener('click', async () => {
    const destination = $('.purchase').href;
    clearTimeout(restoreLabel);
    try {
      await navigator.clipboard.writeText(destination);
      manual.hidden = true;
      copyLabel.textContent = 'Link copied';
      restoreLabel = setTimeout(() => { copyLabel.textContent = 'Copy checkout link'; }, 3000);
    } catch {
      copyLabel.textContent = 'Copy checkout link';
      manual.hidden = false;
      address.value = destination;
      address.focus();
      address.select();
    }
  });
  address.addEventListener('click', () => address.select());

  // Keep the original form and remember a successful unlock, never the address.
  const key = 'bfm_downloads_unlocked';
  let unlocked = false;
  const form = $('#signup');
  const email = $('#email');
  const status = $('#signup-status');
  const submit = $('button[type="submit"]',form);
  const again = $('.rejoin');
  const downloadLinks = $$('[data-file]');
  const title = $('#downloads-title');
  const description = $('.signup-copy');
  const originalTitle = title.textContent;
  function showFiles(success) {
    unlocked = true;
    for (const link of downloadLinks) {
      link.href = link.dataset.file;
      link.setAttribute('download', link.dataset.file);
      link.setAttribute('aria-label', 'Download ' + $('h3', link.closest('article')).textContent + ' PDF');
      link.closest('article').classList.add('unlocked');
      $('span',link).textContent = 'Download PDF';
      $('use',link).setAttribute('href','#file');
    }
    if (success) {
      form.hidden = true;
      again.hidden = false;
      title.textContent = 'Your free guides';
      description.textContent = 'Download both PDFs here anytime on this device. Save a copy before you fill out the family pre-plan.';
    }
  }
  downloadLinks.forEach(link => link.addEventListener('click',e => {
    if (link.hasAttribute('download')) return;
    e.preventDefault();
    email.focus({preventScroll:true});
    $('#newsletter').scrollIntoView({block:'center'});
  }));
  again.addEventListener('click', () => {
    form.hidden = false;
    title.textContent = originalTitle;
    description.textContent = 'Join the free Built For More newsletter for one practical benefits question each week. Your PDFs are already unlocked.';
    status.textContent = '';
    again.hidden = true;
    submit.textContent = 'Join newsletter';
    email.focus();
  });
  try { if (localStorage.getItem(key) === '1') showFiles(true); } catch {}
  async function subscribe(address, signal) {
    const data = new FormData();
    data.append('email_address', address.trim());
    const response = await fetch(form.action, {
      method:'POST', body:data, headers:{Accept:'application/json'}, signal
    });
    if (!response.ok) throw new Error('Kit request failed');
    const result = await response.json();
    if (!result || !(result.status === 'success' || result.subscription)) throw new Error('Signup unconfirmed');
    try { localStorage.setItem(key,'1'); } catch {}
    showFiles(true);
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (submit.disabled || !form.reportValidity()) return;
    submit.disabled = true;
    const label = submit.textContent;
    submit.textContent = 'Sending…';
    status.textContent = '';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      await subscribe(email.value, controller.signal);
      form.reset();
      status.textContent = 'Your guides are ready. Check your inbox for a confirmation email.';
    } catch {
      // As on the original site, a provider outage should not block either PDF.
      showFiles(false);
      status.textContent = 'We couldn’t confirm your newsletter signup. Both PDFs are available now. Try again to join the weekly email.';
    } finally {
      clearTimeout(timeout);
      submit.disabled = false;
      submit.textContent = label;
      status.focus({preventScroll:true});
      $('#downloads').scrollIntoView({block:'start'});
    }
  });
  return { showPanel, subscribe, unlocked:()=>unlocked, close:()=>panel.close(), showFiles };
})();
