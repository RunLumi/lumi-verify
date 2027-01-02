(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const menu = $('.menu');
  menu.hidden = false;
  function toggleMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    if (open) $('#navigation a').focus();
  }
  menu.addEventListener('click', () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) toggleMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      toggleMenu(false);
      menu.focus();
    }
  });

  const notice = $('#notice');
  let timer;
  function announce(text) {
    notice.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => { notice.textContent = ''; }, 3400);
  }
  for (const control of document.querySelectorAll('[data-copy]')) {
    control.hidden = false;
    control.addEventListener('click', async event => {
      event.preventDefault();
      const source = document.getElementById(control.dataset.copy);
      try {
        await navigator.clipboard.writeText(source.textContent);
        announce(['agent-prompt', 'guide-agent-prompt'].includes(source.id) ? 'Guardrail prompt copied' : 'Text copied');
      } catch {
        source.scrollIntoView({block: 'center'});
        const selection = window.getSelection();
        selection.selectAllChildren(source);
        announce('Text selected. Use your device’s copy command.');
      }
    });
  }

  // Evaluate only these two functions. The example never accepts source input.
  const original = total => total >= 50;
  const mutant = total => total > 50;
  const contract = new Map([[49, false], [51, true], [50, true]]);
  const stages = [...document.querySelectorAll('[data-stage]')];
  const rows = [...document.querySelectorAll('[data-total]')];
  const compare = $('#compare');
  const advance = $('#advance');
  const picked = $('#example');
  if (!stages.length || !rows.length || !compare || !advance || !picked) return;
  const stepLabels = ['Replay deleted test', 'Verify new test', 'Reset example'];
  let step = 0;
  let changed = true;

  function render() {
    const run = changed ? mutant : original;
    const replay = step === 1;
    $('#demo-name').textContent = stages[step].querySelector('.feature-title').textContent;
    $('#variant').textContent = changed ? (replay ? 'After edit' : 'Mutant') : 'Original';
    $('#comparator').textContent = changed ? '>' : '>=';
    $('#change').textContent = replay ? 'Code change' : 'Mutation';
    $('.assertion').hidden = step === 0;
    $('#assertion-label').textContent = replay ? 'Recovered test' : 'Proposed test';
    for (const row of rows) {
      const total = Number(row.dataset.total);
      row.hidden = step === 0 && total === 50;
      if (row.hidden) continue;
      const observed = run(total);
      const ok = observed === contract.get(total);
      const label = row.querySelector('span');
      label.textContent = ok ? 'Pass · ' + observed : 'Fail · got ' + observed;
      label.classList.toggle('miss', !ok);
    }
    let message;
    if (step === 0) {
      message = changed
        ? 'The fault survives. Both tests pass because neither checks exactly $50.'
        : 'Both tests pass. Try changing ≥ to > without changing the tests.';
    } else if (replay) {
      message = changed
        ? 'The deleted test expects free shipping at $50. It fails on this change.'
        : 'The same recovered test passes on the original code. The edit broke the $50 rule.';
    } else {
      const verified = [...contract].every(([n, expected]) => original(n) === expected)
        && mutant(50) !== contract.get(50);
      message = verified
        ? 'The proposed test passes on the original and fails on the mutant. Review the $50 rule before accepting it.'
        : 'This test could not distinguish the fault reliably.';
    }
    $('#diagnosis').textContent = message;
    compare.textContent = changed ? 'Show original' : replay ? 'Show edit' : 'Apply mutation';
    advance.querySelector('span').textContent = stepLabels[step];
    stages.forEach((link, i) => {
      if (step === i) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
  }
  function choose(index) {
    step = index;
    changed = true;
    render();
  }
  stages.forEach((link, i) => link.addEventListener('click', event => {
    event.preventDefault();
    choose(i);
    picked.focus({preventScroll:true});
    const compact = window.matchMedia('(max-width:730px)').matches;
    (compact ? picked : $('#loop')).scrollIntoView({block:'start'});
  }));
  compare.hidden = advance.hidden = false;
  compare.addEventListener('click', () => { changed = !changed; render(); });
  advance.addEventListener('click', () => {
    choose((step + 1) % stages.length);
    if (picked.getBoundingClientRect().bottom > innerHeight) picked.scrollIntoView({block:'end'});
  });
  render();
})();
