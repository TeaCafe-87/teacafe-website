
  const el=id=>document.getElementById(id), fmt=n=>new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(Number(n)||0);
  const time=t=>new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(t));
  let refresh=5000,lastData=null,selectedFrame='5m';
  const frameNames={'5m':'5 分鐘','15m':'15 分鐘','1h':'1 小時'};
  function selectedCandles(data){return data?.['candles'+selectedFrame]||data?.candles||[]}
  let refreshTimer = 0;
  let loading = false;
  const marketError = document.querySelector('[data-market-error]');
  const marketErrorMessage = document.querySelector('[data-market-error-message]');
  document.querySelector('[data-market-retry]')?.addEventListener('click', () => { clearTimeout(refreshTimer); update(); });
  async function update() {
    if (loading) return;
    loading = true;
    clearTimeout(refreshTimer);
    try {
      const response = await fetch('/api/market', { cache: 'no-store' });
      if (!response.ok) throw new Error('market_unavailable');
      const data = await response.json();
      if (!data || !Number.isFinite(Number(data.price))) throw new Error('invalid_market_data');
      lastData = data;
      refresh = Math.max(5000, Number(data.refreshSeconds || 5) * 1000);
      el('name').textContent = data.serverName || '月映茶行';
      document.title = `${el('name').textContent} · 即時行情`;
      el('price').textContent = fmt(data.price);
      el('buys').textContent = fmt(data.buyShares24h);
      el('sells').textContent = fmt(data.sellShares24h);
      el('count').textContent = fmt(data.tradeCount24h);
      el('reserveStatus').textContent = data.reserveStatus || '—';
      el('reserveStatus').className = data.reserveStatus === '充足' ? 'buy' : data.reserveStatus === '偏低' ? 'sell' : '';
      el('reserve').textContent = fmt(data.reserve);
      el('reserveRatio').textContent = fmt(data.reserveRatio);
      el('status').textContent = `行情更新 ${time(data.generatedAt)}`;
      marketError.hidden = true;
      renderPressure(data);
      renderTrades(Array.isArray(data.trades) ? data.trades : []);
      renderRecent(Array.isArray(data.trades) ? data.trades.slice(0, 5) : []);
      el('event').textContent = data.event ? `${data.event.title}｜${data.event.description}` : '目前沒有掌櫃事件';
      el('kdText').textContent = `K ${fmt(data.k)}／D ${fmt(data.d)}`;
      draw(data);
    } catch {
      el('status').textContent = '行情暫時離線';
      marketErrorMessage.textContent = lastData ? '暫時無法取得即時行情，已顯示最後一次成功讀取的資料；你可以稍後重試。' : '暫時無法取得即時行情，請稍後重試。';
      marketError.hidden = false;
      if (!lastData) { el('trades').innerHTML = '<tr><td class="empty" colspan="6">行情暫時無法讀取</td></tr>'; el('recent').innerHTML = '<li class="shop-none">行情暫時無法讀取</li>'; }
    } finally {
      loading = false;
      refreshTimer = setTimeout(update, refresh);
    }
  }
  function renderPressure(d){const b=Number(d.buyShares24h),s=Number(d.sellShares24h),total=b+s,p=total?Math.round(b/total*100):0;el('bar').style.width=p+'%';el('buyPct').textContent=total?p+'%':'—';el('sellPct').textContent=total?(100-p)+'%':'—';const dir=el('direction');dir.className='';if(!total)dir.textContent='等待成交';else if(b>s){dir.textContent='買盤較強';dir.className='buy'}else if(s>b){dir.textContent='賣盤較強';dir.className='sell'}else dir.textContent='買賣平衡'}
  const clock = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  function renderRecent(rows) { // the shop wall: day and time (the last trade can be days old), side, price
    const list = el('recent');
    if (!rows.length) { list.innerHTML = '<li class="shop-none">目前還沒有成交紀錄</li>'; return; }
    list.replaceChildren(...rows.map((x) => {
      const li = document.createElement('li'), buy = x.side === 'BUY';
      for (const text of [clock.format(new Date(x.time)), buy ? '買入' : '賣出', fmt(x.price)]) { const span = document.createElement('span'); span.textContent = text; li.append(span); }
      li.children[1].className = buy ? 'buy' : 'sell';
      return li;
    }));
  }
  function renderTrades(rows){const body=el('trades');body.textContent='';if(!rows.length){body.innerHTML='<tr><td class="empty" colspan="6">目前還沒有成交紀錄</td></tr>';return}for(const x of rows){const tr=document.createElement('tr');const cells=[time(x.time),x.player,x.side==='BUY'?'買入':'賣出',fmt(x.shares)+' 股',fmt(x.price)+' 咖豆',fmt(x.settledAmount)+' 咖豆'];cells.forEach((v,i)=>{const td=document.createElement('td');if(i===2){const span=document.createElement('span');span.className='badge '+(x.side==='BUY'?'buy':'sell');span.textContent=v;td.append(span)}else if(i===0){const seconds=document.createElement('span');seconds.className='seconds';seconds.textContent=v.slice(-3);td.append(v.slice(0,-3),seconds)}else td.textContent=v;tr.append(td)});body.append(tr)}}
  const draw = (data) => TeaChart.set(selectedCandles(data), frameNames[selectedFrame]);
  document.querySelectorAll('.range-btn').forEach((btn) => btn.addEventListener('click', () => {
    selectedFrame = btn.dataset.frame;
    document.querySelectorAll('.range-btn').forEach((x) => { x.classList.toggle('active', x === btn); x.setAttribute('aria-pressed', x === btn); });
    if (lastData) draw(lastData);
  }));
  update();
