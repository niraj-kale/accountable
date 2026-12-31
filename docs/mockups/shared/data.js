// Invented sample records shared by the three mockups. Every figure on screen is worked out from these.
const M = (() => {
  const TODAY = '2026-12-31';

  const STAGES = [
    { key: 'New', p: 10, fill: '#06D6A0', deep: '#06D6A0', ink: '#073B4C', tint: '#C6F4E8' },
    { key: 'Qualified', p: 25, fill: '#FFC145', deep: '#FFC145', ink: '#073B4C', tint: '#FFEBC2' },
    { key: 'Proposal', p: 50, fill: '#F78C6B', deep: '#F78C6B', ink: '#073B4C', tint: '#FDDDD3' },
    { key: 'Negotiation', p: 75, fill: '#118AB2', deep: '#0E7497', ink: '#FFFFFF', tint: '#C3E1EB' },
    { key: 'Won', p: 100, fill: '#073B4C', deep: '#073B4C', ink: '#FFFFFF', tint: '#CDD8DB' },
    { key: 'Lost', p: 0, fill: '#CDD8DB', deep: '#CDD8DB', ink: '#073B4C', tint: '#E6ECEE' },
  ];
  const stage = Object.fromEntries(STAGES.map((s, i) => [s.key, { ...s, i }]));
  const OPEN = STAGES.slice(0, 4);

  // stage, name, organization, value, close date, then probability set by hand or the stage it was lost from
  const rows = [
    ['New', 'Guest Wi-Fi', 'Quayside Events', 9800, '2027-01-29'],
    ['New', 'New branch setup', 'Redwood Credit Union', 42000, '2027-03-31'],
    ['New', 'Laptop rollout', 'Oakfield School', 27500, '2027-03-19'],
    ['New', 'Support contract', 'Orchard Street Bakery', 4800, '2027-01-22'],
    ['New', 'Server move', 'Hollis Packaging', 21000, '2027-03-12'],
    ['New', 'Office network refresh', 'Kestrel Outdoor', 18000, '2027-02-26'],
    ['New', 'Backup and recovery', 'Linden Pharmacy', 7200, '2027-02-05'],
    ['New', 'Phone system', 'Vale Veterinary', 6500, '2027-02-12'],
    ['Qualified', 'Warehouse Wi-Fi', 'Northgate Logistics', 36000, '2027-02-19', 40],
    ['Qualified', 'Till system upgrade', 'Larkspur Interiors', 16000, '2026-12-18'],
    ['Qualified', 'Support contract', 'Beacon Housing', 19200, '2027-01-15'],
    ['Qualified', 'Security review', 'Pemberton Legal', 14500, '2027-01-28'],
    ['Qualified', 'Meeting room screens', 'Alder & Finch', 11400, '2027-02-03'],
    ['Qualified', 'Email move', 'Stonebridge Motors', 8900, '2027-01-21'],
    ['Proposal', 'Booking system', 'Coastline Hotels', 48000, '2027-01-29'],
    ['Proposal', 'Support contract', 'Summit Physio', 12600, '2026-12-29'],
    ['Proposal', 'Network refresh', 'Tidewater Marine', 31000, '2027-02-09'],
    ['Proposal', 'Site office setup', 'Granite Peak Builders', 23500, '2027-01-13'],
    ['Proposal', 'Tablet rollout', 'Bluebird Nurseries', 13900, '2027-01-20'],
    ['Negotiation', '2027 renewal', 'Harbor Foods', 54000, '2027-01-08'],
    ['Negotiation', 'Practice system', 'Juniper Dental', 38500, '2027-01-14'],
    ['Negotiation', 'Fleet tracking', 'Northgate Logistics', 29000, '2026-12-22'],
    ['Negotiation', 'Support contract', 'Fairway Insurance', 22400, '2027-01-12', 90],
    ['Negotiation', 'Backup and recovery', 'Wren & Co', 9600, '2027-01-06'],
    ['Won', 'Support contract', 'Cedar Mill Brewing', 18000, '2026-12-31'],
    ['Won', 'Office move', 'Pemberton Legal', 36500, '2026-12-16'],
    ['Won', 'Card payments', 'Orchard Street Bakery', 11500, '2026-12-04'],
    ['Won', 'Network refresh', 'Redwood Credit Union', 34000, '2026-11-19'],
    ['Won', 'Phone system', 'Beacon Housing', 19000, '2026-11-06'],
    ['Won', 'Server move', 'Harbor Foods', 28000, '2026-10-21'],
    ['Won', 'Support contract', 'Marlow Print Co.', 15000, '2026-10-08'],
    ['Won', 'Classroom screens', 'Oakfield School', 31000, '2026-09-24'],
    ['Won', 'Email move', 'Alder & Finch', 17500, '2026-09-03'],
    ['Won', 'Security review', 'Fairway Insurance', 22500, '2026-08-13'],
    ['Won', 'Site cameras', 'Granite Peak Builders', 24000, '2026-07-28'],
    ['Won', 'Laptop rollout', 'Wren & Co', 18000, '2026-07-09'],
    ['Won', 'Guest Wi-Fi', 'Coastline Hotels', 26000, '2026-06-17'],
    ['Won', 'Stock system', 'Kestrel Outdoor', 21000, '2026-05-26'],
    ['Won', 'Support contract', 'Tidewater Marine', 14500, '2026-05-07'],
    ['Won', 'Phone system', 'Northgate Logistics', 17000, '2026-04-15'],
    ['Won', 'Backup and recovery', 'Juniper Dental', 16500, '2026-03-25'],
    ['Won', 'Email move', 'Hollis Packaging', 12000, '2026-03-04'],
    ['Won', 'Laptop rollout', 'Harbor Foods', 19500, '2026-02-18'],
    ['Won', 'Support contract', 'Stonebridge Motors', 14000, '2026-01-22'],
    ['Lost', 'Workshop network', 'Stonebridge Motors', 26000, '2026-12-10', 'Proposal'],
    ['Lost', 'Till system', 'Linden Pharmacy', 13500, '2026-11-24', 'Qualified'],
    ['Lost', 'Event app', 'Quayside Events', 32000, '2026-10-29', 'New'],
    ['Lost', 'Server move', 'Marlow Print Co.', 21500, '2026-10-02', 'Negotiation'],
    ['Lost', 'Phone system', 'Larkspur Interiors', 9000, '2026-09-11', 'New'],
    ['Lost', 'Booking system', 'Summit Physio', 16500, '2026-08-20', 'Proposal'],
    ['Lost', 'Security review', 'Coastline Hotels', 24000, '2026-07-16', 'Qualified'],
    ['Lost', 'Tablet rollout', 'Vale Veterinary', 11000, '2026-06-11', 'Qualified'],
    ['Lost', 'Network refresh', 'Bluebird Nurseries', 15500, '2026-05-14', 'New'],
    ['Lost', 'Fleet tracking', 'Tidewater Marine', 28000, '2026-04-23', 'Negotiation'],
    ['Lost', 'Office move', 'Beacon Housing', 19000, '2026-03-12', 'Qualified'],
    ['Lost', 'Stock system', 'Cedar Mill Brewing', 17000, '2026-02-05', 'Proposal'],
  ];
  const deals = rows.map(([st, name, org, value, close, extra]) => ({
    stage: st, name, org, value, close,
    p: typeof extra === 'number' ? extra : stage[st].p,
    lostFrom: st === 'Lost' ? extra : null,
    late: stage[st].i < 4 && close < TODAY,
  }));

  // date due, type, what to do next, person, deal or organization
  const followUps = [
    ['2026-12-22', 'call', 'Agree a new signing date', 'Tom Okafor', 'Northgate Logistics'],
    ['2026-12-28', 'email', 'Send the revised quote', 'Chloe Martin', 'Larkspur Interiors'],
    ['2026-12-29', 'call', 'Ask if the proposal went to the partners', 'Luca Romano', 'Summit Physio'],
    ['2026-12-30', 'note', 'Check stock for 24 tablets', 'Amira Hassan', 'Bluebird Nurseries'],
    ['2026-12-31', 'call', 'Confirm the renewal price', 'Maria Lopez', 'Harbor Foods'],
    ['2027-01-04', 'email', 'Send the support contract to sign', 'Alice Wren', 'Wren & Co'],
    ['2027-01-05', 'call', 'Walk through the booking system', 'Ben Carver', 'Coastline Hotels'],
    ['2027-01-07', 'email', 'Share two customer references', 'Priya Nair', 'Juniper Dental'],
    ['2027-01-11', 'call', 'Arrange the site visit', 'Joe Delgado', 'Granite Peak Builders'],
    ['2027-01-14', 'note', 'Price the extra access points', 'Tom Okafor', 'Northgate Logistics'],
    ['2027-01-19', 'email', 'Follow up on the security review', 'Ruth Adeyemi', 'Pemberton Legal'],
  ].map(([due, type, what, who, org]) => ({ due, type, what, who, org, overdue: due < TODAY }));

  const recent = [
    ['2026-12-31', 'move', 'Moved from Negotiation to Won', 'Support contract', 'Cedar Mill Brewing'],
    ['2026-12-31', 'call', 'Agreed the final price', 'Theo Marsh', 'Cedar Mill Brewing'],
    ['2026-12-31', 'email', 'Sent the renewal terms for 2027', 'Maria Lopez', 'Harbor Foods'],
    ['2026-12-30', 'move', 'Moved from Proposal to Negotiation', 'Practice system', 'Juniper Dental'],
    ['2026-12-30', 'call', 'Wants the new branch open by April', 'Grace Kim', 'Redwood Credit Union'],
    ['2026-12-30', 'note', 'Two other suppliers are quoting', 'Ben Carver', 'Coastline Hotels'],
    ['2026-12-29', 'move', 'Moved from New to Qualified', 'Email move', 'Stonebridge Motors'],
    ['2026-12-29', 'email', 'Asked for the floor plans', 'Ingrid Solberg', 'Tidewater Marine'],
    ['2026-12-28', 'call', 'Budget approved for January', 'Marcus Reid', 'Beacon Housing'],
    ['2026-12-28', 'move', 'Moved from Qualified to Proposal', 'Tablet rollout', 'Bluebird Nurseries'],
  ].map(([date, type, what, who, org]) => ({ date, type, what, who, org }));

  // Figures, following the definitions in docs/spec.md
  const sum = (list, f = d => d.value) => list.reduce((t, d) => t + f(d), 0);
  const expected = list => Math.floor((sum(list, d => d.value * d.p) + 50) / 100);
  const inStage = key => deals.filter(d => d.stage === key);
  const open = deals.filter(d => stage[d.stage].i < 4);
  const won = inStage('Won'), lost = inStage('Lost');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const months = names.map((label, i) => {
    const list = won.filter(d => +d.close.slice(5, 7) === i + 1 && d.close.startsWith('2026')).reverse();
    return { label, deals: list, count: list.length, value: sum(list) };
  });
  const reach = d => d.lostFrom ? stage[d.lostFrom].i : stage[d.stage].i;
  const funnel = STAGES.slice(0, 5).map((s, i) => ({ ...s, value: sum(deals.filter(d => reach(d) >= i)) }));
  funnel.forEach((f, i) => { f.carried = i ? Math.round(100 * f.value / funnel[i - 1].value) : null; });
  const byStage = STAGES.map(s => {
    const list = inStage(s.key);
    return { ...s, deals: list, count: list.length, value: sum(list), expected: expected(list) };
  });
  const fig = {
    month: months[11].value, lastMonth: months[10].value, monthCount: months[11].count,
    open: sum(open), openCount: open.length, late: open.filter(d => d.late).length,
    expected: expected(open), winRate: Math.round(100 * won.length / (won.length + lost.length)),
    wonCount: won.length, closedCount: won.length + lost.length,
    overdue: followUps.filter(f => f.overdue).length,
  };
  const sentence = `${fig.overdue} follow-ups are overdue and ${fig.late} deals are running late.`;

  // Formatting
  const usd = n => '$' + n.toLocaleString('en-US');
  const short = iso => `${names[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
  const day = iso => iso === TODAY ? 'Today' : iso === '2026-12-30' ? 'Yesterday' : short(iso);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const daysLate = iso => Math.round((new Date(TODAY) - new Date(iso)) / 864e5);

  const paths = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    organizations: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
    contacts: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    deals: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect x="2" y="6" width="20" height="14" rx="2"/>',
    pipeline: '<path d="M6 5v11M12 5v6M18 5v14"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    call: '<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>',
    email: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    note: '<path d="M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z"/><path d="M15 3v5a1 1 0 0 0 1 1h5"/>',
    move: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  };
  const icon = (n, size = 16) => `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[n]}</svg>`;

  const sections = ['Dashboard', 'Organizations', 'Contacts', 'Deals', 'Pipeline'];
  const nav = (size = 18) => sections.map(s => {
    const k = s.toLowerCase(), live = k === 'dashboard' || k === 'pipeline';
    return `<a href="${live ? '#' + k : '#'}" data-nav="${k}"${live ? '' : ' data-off title="Not part of this mockup"'}>${icon(k, size)}<span>${s}</span></a>`;
  }).join('');

  // Line chart of revenue won and column chart of deals won. Each mockup passes its own sizes.
  const niceTop = max => { const step = max > 60000 ? 20000 : 10000; return { step, top: Math.ceil(max / step) * step }; };
  function line(el, { h = 260, area = '#073B4C', areaOpacity = .08, axis = true } = {}) {
    const w = el.clientWidth, L = axis ? 52 : 6, R = 16, T = 26, B = 28;
    const { step, top } = niceTop(Math.max(...months.map(m => m.value)));
    const x = i => L + 8 + i * (w - L - R - 16) / 11, y = v => T + (h - T - B) * (1 - v / top);
    const pts = months.map((m, i) => `${x(i)},${y(m.value)}`);
    let s = '';
    for (let v = 0; v <= top; v += step) s += `<line x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/>` + (axis ? `<text x="${L - 10}" y="${y(v) + 4}" text-anchor="end" class="tick">${v ? '$' + v / 1000 + 'K' : '$0'}</text>` : '');
    s += `<polygon points="${x(0)},${y(0)} ${pts.join(' ')} ${x(11)},${y(0)}" fill="${area}" opacity="${areaOpacity}"/>`;
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="#073B4C" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    const bw = (w - L - R - 16) / 11;
    months.forEach((m, i) => {
      const last = i === 11;
      s += `<g class="hit" tabindex="0" data-tip="${m.label} 2026|${usd(m.value)}|${m.count} ${m.count === 1 ? 'deal' : 'deals'} won"><rect x="${x(i) - bw / 2}" y="${T}" width="${bw}" height="${h - T - B}" fill="transparent"/><circle cx="${x(i)}" cy="${y(m.value)}" r="${last ? 6 : 4}" fill="${last ? '#06D6A0' : '#073B4C'}" stroke="${last ? '#073B4C' : '#fff'}" stroke-width="2" class="${last ? 'end' : 'dot'}"/></g>`;
      s += `<text x="${x(i)}" y="${h - 6}" text-anchor="middle" class="tick">${m.label}</text>`;
    });
    s += `<text x="${x(11) + 8}" y="${y(months[11].value) - 14}" text-anchor="end" class="val">${usd(months[11].value)}</text>`;
    el.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="Revenue won by month: ${months.map(m => m.label + ' ' + usd(m.value)).join(', ')}">${s}</svg>`;
  }
  function columns(el, { h = 260, bar = 22, blocks = false, r = 4 } = {}) {
    const w = el.clientWidth, L = blocks ? 0 : 24, R = 4, T = 22, B = 28, top = 4;
    const slot = (w - L - R) / 12, y = v => T + (h - T - B) * (1 - v / top), bw = Math.min(bar, slot - 6);
    let s = '';
    if (!blocks) for (let v = 0; v <= top; v++) s += `<line x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end" class="tick">${v}</text>`;
    months.forEach((m, i) => {
      const x = L + slot * i + (slot - bw) / 2;
      if (blocks) {
        const bh = (h - T - B) / 3;
        m.deals.forEach((d, k) => { s += `<rect tabindex="0" class="block" x="${x}" y="${h - B - bh * (k + 1) + 3}" width="${bw}" height="${bh - 3}" rx="${r}" fill="#073B4C" data-tip="${esc(d.org)}|${usd(d.value)}|${esc(d.name)}, won ${short(d.close)}"/>`; });
      } else {
        const yy = y(m.count), hh = y(0) - yy;
        s += `<g class="hit" tabindex="0" data-tip="${m.label} 2026|${m.count} won|${usd(m.value)}"><rect x="${L + slot * i}" y="${T}" width="${slot}" height="${h - T - B}" fill="transparent"/><path d="M${x},${y(0)}v${-(hh - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${hh - r}z" fill="#073B4C"/></g>`;
      }
      s += `<text x="${x + bw / 2}" y="${h - 6}" text-anchor="middle" class="tick">${m.label}</text>`;
    });
    el.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="Deals won by month: ${months.map(m => m.label + ' ' + m.count).join(', ')}">${s}</svg>`;
  }

  // Switches between the two screens, and shows exact figures on hover or focus
  function start(render) {
    const show = () => {
      const v = location.hash === '#pipeline' ? 'pipeline' : 'dashboard';
      document.querySelectorAll('[data-view]').forEach(e => { e.hidden = e.dataset.view !== v; });
      document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
      document.body.dataset.screen = v;
      render(v);
      scrollTo(0, 0);
    };
    document.querySelectorAll('[data-off]').forEach(a => a.addEventListener('click', e => e.preventDefault()));
    const tip = Object.assign(document.createElement('div'), { className: 'tip', hidden: true });
    document.body.append(tip);
    const on = e => {
      const t = e.target.closest?.('[data-tip]');
      if (!t) { tip.hidden = true; return; }
      const [a, b, c] = t.dataset.tip.split('|');
      tip.innerHTML = `<span>${esc(a)}</span><b>${esc(b)}</b>${c ? `<span>${esc(c)}</span>` : ''}`;
      tip.hidden = false;
      const r = (t.querySelector?.('.dot,.end,path') || t).getBoundingClientRect();
      tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left + r.width / 2 - tip.offsetWidth / 2)) + 'px';
      tip.style.top = Math.max(8, r.top - tip.offsetHeight - 10) + 'px';
    };
    document.addEventListener('pointerover', on);
    document.addEventListener('focusin', on);
    addEventListener('hashchange', show);
    addEventListener('resize', show);
    document.fonts.ready.then(show);
  }

  return { STAGES, OPEN, stage, deals, followUps, recent, months, funnel, byStage, fig, sentence, usd, short, day, esc, daysLate, icon, nav, line, columns, start };
})();
