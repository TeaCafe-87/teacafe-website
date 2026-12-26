// Season card and support (/plans). Prices and words are in the page; the season comes from /api/plans.
// Nothing can be bought yet. Officials alone get a button that makes a test order; the server checks who they are.
(() => {
  'use strict';
  const root = document.querySelector('[data-plans]');
  const { el, button, say, getJson, openDialog } = window.TeaUI; // ui.js
  const now = root.querySelector('[data-season]');
  const day = value => new Date(value).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }).replaceAll('-', '.');
  const ERRORS = {
    authentication_required: '登入已過期，請重新登入', season_not_ready: '本季的結束日還沒有公布', already_ordered: '你已經有本季的測試訂單，取消後才能再試一次',
    invalid_amount: '請填 1 到 20000 的整數', migration_required: '資料庫還沒有更新'
  };

  async function load() {
    now.setAttribute('aria-busy', 'true');
    try { fill(await getJson('/api/plans')); }
    catch { now.replaceChildren(el('p', '', '讀取失敗'), button('mc-button secondary', '重試', load)); }
    now.setAttribute('aria-busy', 'false');
  }
  function fill({ season, price, tester }) {
    root.querySelector('[data-card-season]').textContent = season ? season.title : '';
    if (!season) now.replaceChildren(el('p', '', '目前沒有進行中的季節'));
    else {
      const facts = el('dl');
      const fact = (name, value) => facts.append(el('div', '', el('dt', '', name), el('dd', '', value)));
      fact('本季', season.title);
      if (season.starts_at) fact('開始', day(season.starts_at));
      fact('結束', season.ends_at ? day(season.ends_at) : '結束日尚未公布');
      if (season.ends_at) fact('剩餘', `${Math.ceil((Date.parse(season.ends_at) - Date.now()) / 86400000)} 天`);
      now.replaceChildren(facts);
    }
    root.querySelectorAll('[data-test]').forEach(node => node.remove());
    if (!tester) return;
    for (const place of root.querySelectorAll('[data-buy]')) {
      const plan = place.dataset.buy;
      if (plan === 'season' && !season?.ends_at) continue;
      const open = button('mc-button secondary', '測試結帳', () => checkout(plan, season, price, tester.player));
      place.after(el('p', 'pl-test', open, el('span', '', '只有管理員看得到')));
      open.parentElement.dataset.test = '';
    }
  }

  // The three boxes are the wording kept for the real checkout: none is ticked beforehand, and all are needed.
  const AGREE = {
    order: ['我已確認玩家名稱、方案與金額正確。我了解本方案為數位內容，付款後立即提供，不適用七日解除權，且因個人因素或資料填寫錯誤不予退款。'],
    age: ['我已年滿 18 歲，或已取得父母（法定代理人）同意進行本次付款。'],
    terms: ['我已閱讀並同意《支持方案條款》、', ['/legal#terms', '《服務條款》'], '與', ['/legal#privacy', '《隱私權政策》'], '。']
  };
  const choice = (type, name, value, ...words) => {
    const input = Object.assign(el('input'), { type, name, value, required: true });
    return el('label', 'pl-choice', input, el('span', '', ...words));
  };
  function checkout(plan, season, price, player) {
    const facts = el('dl');
    const fact = (name, ...value) => facts.append(el('div', '', el('dt', '', name), el('dd', '', ...value)));
    if (player) {
      const head = Object.assign(el('img'), { alt: '', width: 32, height: 32, src: `https://mc-heads.net/avatar/${encodeURIComponent(player.uuid)}/64` });
      fact('玩家', head, player.name || '');
    } else fact('玩家', '還沒有綁定 Minecraft 帳號');
    fact('方案', plan === 'season' ? `季卡：${season.title}` : '贊助');
    if (plan === 'season') fact('金額', `NT$${price}`);
    const amount = plan === 'support' ? Object.assign(el('input'), { type: 'number', name: 'amount', min: 1, max: 20000, step: 1, required: true, inputMode: 'numeric' }) : null;
    const note = el('p', 'cm-note cm-problem');
    note.setAttribute('role', 'alert');
    const submit = el('button', 'mc-button', '建立測試訂單');
    submit.disabled = true;
    const form = el('form', 'pl-checkout', facts,
      amount && el('label', '', '金額（NT$）', amount),
      el('fieldset', '', el('legend', '', '付款方式'), choice('radio', 'pay_method', 'card', '信用卡'), choice('radio', 'pay_method', 'store', '超商付款')),
      ...Object.entries(AGREE).map(([name, words]) => choice('checkbox', name, 'yes', ...words.map(part => typeof part === 'string' ? part
        : Object.assign(el('a', 'text-link', part[1]), { href: part[0], target: '_blank', rel: 'noopener' })))),
      el('div', 'cm-actions-end', note, submit));
    const dialog = openDialog('測試結帳', el('p', '', '測試，不會收款，也不會發放。'), form);
    form.addEventListener('input', () => { submit.disabled = !form.checkValidity(); });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      submit.disabled = true;
      note.textContent = '';
      const body = { plan, pay_method: form.elements.pay_method.value, agreed: Object.fromEntries(Object.keys(AGREE).map(name => [name, form.elements[name].checked])) };
      if (amount) body.amount = Number(amount.value);
      try {
        const response = await fetch('/api/resident/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(ERRORS[result.error] || '沒有成功，請再試一次');
        dialog.close();
        say(`已建立測試訂單 ${result.id}，可以到後台查看`);
      } catch (error) {
        note.textContent = error instanceof TypeError ? '連線中斷，請再試一次' : error.message;
        submit.disabled = false;
      }
    });
  }
  load();
})();
