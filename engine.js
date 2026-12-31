/* Power play engine. No DOM in here, so it can be tested on its own.
   Units are feet. Offensive zone seen from above, net at the top:
   x 0..85 (centre 42.5), y 0 = end boards, 11 = goal line, 75 = blue line. */
(function (root) {
  const CX = 42.5, GL = 11, NET = { x: CX, y: GL };
  const hyp = Math.hypot, exp = Math.exp, abs = Math.abs, min = Math.min, max = Math.max;
  const dist = (a, b) => hyp(a.x - b.x, a.y - b.y);
  const sig = z => 1 / (1 + exp(-z));

  const FORMS = {
    '131': { name: '1-3-1', carrier: 0, roles: ['Point', 'Left flank', 'Right flank', 'Bumper', 'Net front'],
      pos: [[42.5, 65], [17, 36], [68, 36], [42.5, 37], [42.5, 18]] },
    umbrella: { name: 'Umbrella', carrier: 0, roles: ['Point', 'Left high', 'Right high', 'Low left', 'Low right'],
      pos: [[42.5, 65], [17, 49], [68, 49], [35, 19], [50, 21]] },
    dice: { name: 'Five on the dice (2-1-2)', carrier: 0, roles: ['Left point', 'Low left', 'Low right', 'Middle', 'Right point'],
      pos: [[22, 62], [24, 18], [61, 18], [42.5, 38], [63, 62]] },
    overR: { name: 'Overload, right side', carrier: 2, roles: ['Point', 'Weak side', 'Half wall', 'Slot', 'Goal line'],
      pos: [[49, 65], [19, 40], [74, 38], [46, 32], [66, 14]] },
    overL: { name: 'Overload, left side', carrier: 1, roles: ['Point', 'Half wall', 'Weak side', 'Slot', 'Goal line'],
      pos: [[36, 65], [11, 38], [66, 40], [39, 32], [19, 14]] },
    behind: { name: 'Behind the net', carrier: 4, roles: ['Point', 'Left circle', 'Right circle', 'High slot', 'Behind net'],
      pos: [[42.5, 63], [21, 30], [64, 30], [42.5, 38], [50, 4.5]] }
  };
  const DROLE = ['F1', 'F2', 'D1', 'D2'];

  /* Slot 0 is always the killer on the puck. l = feet toward the puck side. */
  function slots(sys, p) {
    const s = p.x >= CX ? 1 : -1, a = abs(p.x - CX), y = p.y;
    const zone = y <= 22 && a > 7 || y < GL ? 'low' : y > 50 ? 'high' : a > 12 ? 'flank' : 'mid';
    let r;
    if (zone === 'mid') r = [[a * .6, max(17, y - 6)], [9, 27], [-9, 27], [0, 18]];
    else if (sys === 'diamond') r =
      zone === 'high' ? [[a * .7, min(y - 10, 53)], [13, 35], [-13, 35], [0, 20]] :
      zone === 'flank' ? [[a - 9, y - 3], [6, 45], [-5, 33], [3, 19]] :
      [[max(6, a - 8), 19], [6, 34], [-9, 25], [1, 17]];
    else if (sys === 'box') r =
      zone === 'high' ? [[a * .4 + 8, 45], [a * .4 - 10, 45], [9, 23], [-9, 23]] :
      zone === 'flank' ? [[a - 10, y + 1], [-1, 41], [10, 23], [-7, 21]] :
      [[max(6, a - 9), 18], [11, 32], [-7, 32], [-1, 17]];
    else if (sys === 'wedge') r =
      zone === 'high' ? [[a * .85, y - 9], [0, 36], [9, 21], [-9, 21]] :
      zone === 'flank' ? [[a - 7, y + 2], [0, 36], [9, 23], [-7, 21]] :
      [[max(6, a - 7), 17], [8, 34], [0, 28], [-5, 17]];
    else r = /* 1-1-2 */
      zone === 'high' ? [[a * .95, y - 6.5], [0, 39], [8, 21], [-8, 21]] :
      zone === 'flank' ? [[a - 5, y + 4], [2, 37], [11, 25], [-5, 20]] :
      [[max(6, a - 6), 16], [a * .6, 31], [-3, 29], [0, 17]];
    return r.map(q => ({ x: CX + s * q[0], y: q[1] }));
  }

  function clampPos(p) {
    let x = min(82, max(3, p.x)), y = min(73, max(3, p.y));
    if (y < 28 && (x < 28 || x > 57)) {
      const cx = x < 28 ? 28 : 57, d = hyp(x - cx, y - 28);
      if (d > 25) { x = cx + (x - cx) * 25 / d; y = 28 + (y - 28) * 25 / d; }
    }
    if (abs(x - CX) < 6 && y > 4.5 && y < 15.5) y = y < 9 ? 4.5 : 15.5;
    return { x, y };
  }
  function step(a, b, m) {
    const d = dist(a, b);
    return d <= m ? { x: b.x, y: b.y } : { x: a.x + (b.x - a.x) * m / d, y: a.y + (b.y - a.y) * m / d };
  }
  function apart(p, others, r) {
    let q = p;
    for (let k = 0; k < 3; k++) for (const o of others) {
      const d = dist(q, o);
      if (d < r) {
        const ux = d > .01 ? (q.x - o.x) / d : 0, uy = d > .01 ? (q.y - o.y) / d : -1;
        q = clampPos({ x: o.x + ux * r, y: o.y + uy * r });
      }
    }
    return q;
  }
  function seg(p, a, b) {
    const vx = b.x - a.x, vy = b.y - a.y, L = vx * vx + vy * vy || 1;
    const raw = ((p.x - a.x) * vx + (p.y - a.y) * vy) / L, t = min(1, max(0, raw));
    return { t, raw, d: hyp(p.x - a.x - vx * t, p.y - a.y - vy * t) };
  }
  const ang = p => p.y < GL ? (p.x >= CX ? 1.57 : -1.57) : Math.atan2(p.x - CX, p.y - GL);
  function goalie(p) {
    if (p.y < GL + 1) return { x: CX + (p.x >= CX ? 2.4 : -2.4), y: GL + 1.4 };
    const t = ang(p); return { x: CX + Math.sin(t) * 3.6, y: GL + .8 + Math.cos(t) * 2.6 };
  }
  const crossesNet = (a, b) => {
    for (let i = 1; i < 12; i++) {
      const x = a.x + (b.x - a.x) * i / 12, y = a.y + (b.y - a.y) * i / 12;
      if (x > 39 && x < 46 && y > 7 && y < GL + .5) return true;
    }
    return false;
  };
  /* What the puck did on its way a -> b. phi: how far the goalie turns.
     cross (0..1): how fully it crossed the royal road, the middle line from the net to the circle tops. */
  function travel(a, b) {
    const phi = a.y < GL ? 1.15 : abs(ang(a) - ang(b)), ax = a.x - CX, bx = b.x - CX;
    const cross = ax * bx < 0 && max(a.y, b.y) < 54 && min(a.y, b.y) >= GL ? min(1, min(abs(ax), abs(bx)) / 8) : 0;
    return { phi, cross, seam: cross > .6, behind: a.y < GL, lowHigh: a.y >= GL && a.y < 36 && b.y > 47 };
  }

  function passProb(from, to, D) {
    const L = dist(from, to);
    let p = .985 - .0014 * max(0, L - 22), worst = -1, wv = 0, press = 99;
    for (let i = 0; i < 4; i++) {
      const q = seg(D[i], from, to), reach = 2.5 + 1.7 * q.t, v = .66 * exp(-(q.d * q.d) / (reach * reach));
      p *= 1 - v; if (v > wv) { wv = v; worst = i; }
      press = min(press, dist(D[i], from));
    }
    if (press < 7) p *= 1 - .16 * (1 - press / 7);
    if (crossesNet(from, to)) p *= .12;
    else {
      const c = seg({ x: CX, y: GL + 2 }, from, to);
      if (c.d < 3.5) p *= .5;
    }
    return { p, worst: wv > .12 ? worst : -1 };
  }

  /* Can this player one-time a pass from here? Off wing or the middle, in range. */
  const offWing = (p, hand) => abs(p.x - CX) < 9 || (p.x > CX ? hand === 'L' : hand === 'R');
  const canOne = p => p.y > GL + .5;
  const ready = (p, hand) => canOne(p) && dist(p, NET) < 42 && offWing(p, hand);

  /* Probability that a shot from p scores, blocks included. Weights are log-odds, set from
     tracked NHL shots (see the sources on the page). Pass an array as F to get the reasons. */
  function shot(p, A, D, me, hand, fresh, close, F) {
    if (p.y < GL + .5) return { p: .003, block: 0, screen: false, press: 99, blocker: -1 };
    const L = dist(p, NET), t = ang(p);
    let z = -1.5 - .056 * L - 1.0 * t * t, screen = false;
    const add = (k, d) => { z += d; if (F) F.push({ k, d }); };
    for (let i = 0; i < 5; i++) if (i !== me && dist(A[i], NET) < 13 && L > 16 && A[i].y > GL && seg(A[i], NET, p).d < 3.8) screen = true;
    if (screen) add('screen', L > 38 ? .85 : .5);
    const kind = fresh ? fresh.kind : 'set';
    if (kind === 'rebound') add('rebound', .95);
    else if (kind === 'set') { if (!screen) add('clear', -.35); }
    else {
      const k = travel(fresh.from, p), one = kind === 'pass';
      if (one) { // quick release helps in close and costs accuracy from far out
        add('one', .3 - .55 * min(1, max(0, (L - 28) / 20)));
        if (!offWing(p, hand)) add('hand', -.4);
      }
      if (k.cross) add('cross', (one ? 1.75 : kind === 'catch' ? 1.05 : 1.15) * k.cross);
      if (k.behind) add('behind', one ? .45 : .3);
      else if (k.cross < 1) { const v = (one ? .55 : .3) * min(1, k.phi / 1.2) * (1 - k.cross); if (v > .02) add('turn', v); }
      if (k.lowHigh) add('lowHigh', .05);
      if (fresh.chain) add('chain', .2);
      if (!one && !screen && k.cross < .3 && !k.behind) add(kind === 'catch' ? 'settle' : 'clear', kind === 'catch' ? -.15 : -.25);
    }
    let open = 1, press = 99, blocker = -1, bv = 0;
    for (let i = 0; i < 4; i++) {
      press = min(press, dist(D[i], p));
      const q = seg(D[i], p, NET);
      if (q.raw > 0) { const v = .5 * exp(-(q.d * q.d) / 7.5); open *= 1 - v; if (v > bv) { bv = v; blocker = i; } }
    }
    const pd = press - (close || 0);
    if (pd < 7) add('press', -.75 * (1 - max(0, pd) / 7));
    if (F) { // turn log-odds into "times as likely"
      for (const f of F) f.x = sig(z) / sig(z - f.d);
      if (open < .9) F.push({ k: 'block', x: open, by: blocker });
    }
    return { p: open * sig(z), block: 1 - open, screen, press, blocker };
  }
  /* Why the puck carrier's shot is worth what it is. */
  function explain(s) {
    const F = [], q = shot(s.A[s.c], s.A, s.D, s.c, s.hands[s.c], s.fresh, 0, F), has = k => F.some(f => f.k === k && (f.x > 1.35 || k === 'lowHigh'));
    const kind = s.fresh ? s.fresh.kind : 'set', base = { pass: 'one-timer', catch: 'catch and shoot', carry: 'shot in stride', rebound: 'rebound', set: 'set shot' }[kind];
    const pre = has('cross') ? 'royal road ' : has('behind') ? 'behind-the-net ' : has('lowHigh') ? 'low-to-high ' : '';
    return { p: q.p, F: F.filter(f => abs(f.x - 1) > .045 || f.k === 'lowHigh').sort((a, b) => abs(Math.log(b.x)) - abs(Math.log(a.x))), name: (q.screen ? 'screened ' : '') + pre + base };
  }

  const CONT = s => .11 * min(1, .15 + s.clock / 70);
  /* Every shot and one-pass look available right now. */
  function looks(s, D) {
    D = D || s.D; const c = s.c, me = s.A[c], out = [];
    for (let i = 0; i < 5; i++) {
      if (i === c) { const q = shot(me, s.A, D, c, s.hands[c], s.fresh); out.push({ i, pc: 1, xg: q.p, v: q.p, shot: q }); }
      else {
        const pp = passProb(me, s.A[i], D), q = shot(s.A[i], s.A, D, i, s.hands[i], { kind: 'pass', from: me }, 2.5);
        out.push({ i, pc: pp.p, xg: q.p, v: pp.p * q.p, worst: pp.worst, shot: q });
      }
    }
    return out;
  }
  function danger(s, D) {
    const o = looks(s, D); let b = 0, sum = 0;
    for (const k of o) { const v = k.v * (1 + (s.mem[k.i] || 0)); b = max(b, v); sum += v; }
    return b + .3 * (sum - b);
  }
  function val(s) {
    const C = CONT(s), o = looks(s); let b = .8 * C, sum = 0;
    for (const k of o) { b = max(b, k.pc * (k.xg + (1 - k.xg) * .4 * C)); sum += k.v; }
    return b + .12 * sum;
  }

  const PERMS = []; (function g(a, r) { r.length ? r.forEach((v, i) => g(a.concat(v), r.filter((_, j) => j !== i))) : PERMS.push(a); })([], [0, 1, 2, 3]);
  const OFF = [[0, 0]]; for (let i = 0; i < 8; i++) OFF.push([Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);

  /* The kill reacts: structure first, then sticks into the most dangerous lanes. */
  function respond(s, budget, noise) {
    const p = s.A[s.c], T = slots(s.sys, p), why = [];
    let heat = { diamond: .1, box: 0, wedge: .22, '112': .32 }[s.sys] + [-.15, .08, .3][s.agg];
    if (p.x < 13 || p.x > 72) { heat += .2; why.push('on the wall'); }
    if (p.y < 20 && abs(p.x - CX) > 12) { heat += .12; why.push('down in the corner'); }
    if (s.still > 1) { heat += .16 * (s.still - 1); why.push('holding it too long'); }
    if (s.bobble) { heat += .5; why.unshift('fighting a bobbled puck'); }
    const press = heat + (noise || 0) > .5 && p.y > 6;
    if (press) T[0] = step(p, NET, 3.8);
    let best = null, bc = 1e9;
    for (const m of PERMS) {
      let c = 0;
      for (let i = 0; i < 4; i++) {
        c += dist(s.D[i], T[m[i]]) ** 1.5;
        if (i > 1 && T[m[i]].y > 40) c += 45; // defencemen stay home when they can
      }
      if (c < bc) { bc = c; best = m; }
    }
    const spd = budget * [.92, 1, 1.08][s.agg], R = [6, 5, 4][s.agg];
    const tgt = best.map(k => T[k]), D = s.D.map((d, i) => step(d, tgt[i], spd));
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 4; i++) {
      if (best[i] === 0 && press) continue;
      let bd = 1e9, bp = D[i];
      for (const o of OFF) {
        const q = clampPos(step(s.D[i], { x: tgt[i].x + o[0] * R, y: tgt[i].y + o[1] * R }, spd)), keep = D[i];
        D[i] = q; const v = danger(s, D) + .00035 * dist(q, tgt[i]) ** 2; D[i] = keep;
        if (v < bd) { bd = v; bp = q; }
      }
      D[i] = bp;
    }
    for (let i = 0; i < 4; i++) D[i] = apart(clampPos(D[i]), s.A.concat(D.filter((_, j) => j !== i)), 4.6);
    return { D, press: press ? best.indexOf(0) : -1, on: best.indexOf(0), why };
  }

  const LIM = { carry: 13, move: 16 };
  const clone = s => JSON.parse(JSON.stringify(s));
  const nearD = s => min(...s.D.map(d => dist(d, s.A[s.c])));
  const strip = (s, a) => { const d = nearD(s); return d > 8 ? 0 : (a === 'carry' ? .3 : .2) * (1 - d / 8); };

  /* Success chance plus the state if the action works, before the kill moves. */
  function apply(s, a) {
    const n = Object.assign({}, s, { A: s.A.slice(), bobble: false });
    const me = s.A[s.c]; let ok = 1, budget;
    if (a.type === 'pass' || a.type === 'onetime') {
      const L = dist(me, s.A[a.to]);
      ok = passProb(me, s.A[a.to], s.D).p; n.c = a.to; n.still = 0; budget = min(9, 3 + .11 * L);
      n.fresh = { kind: a.type === 'pass' ? 'catch' : 'pass', from: me, chain: !!(s.fresh && s.fresh.kind === 'catch') };
      if (a.type === 'onetime') budget *= .55; // the shot is gone before they settle
    } else {
      const w = a.type === 'carry' ? s.c : a.who, lim = LIM[a.type];
      let q = clampPos(step(s.A[w], a, lim));
      q = apart(q, s.A.filter((_, i) => i !== w).concat(s.D), 4.4);
      n.A[w] = q; ok = 1 - strip(s, a.type);
      const f = min(1, dist(s.A[w], q) / lim);
      if (a.type === 'carry') { n.fresh = { kind: 'carry', from: me }; n.still = 0; budget = 3.5 + 5.5 * f; }
      else { n.fresh = null; n.still = s.still + 1; budget = 3.5 + 3 * f; }
    }
    return { n, ok, budget };
  }
  const shootQ = s => { const q = shot(s.A[s.c], s.A, s.D, s.c, s.hands[s.c], s.fresh); return { q: q.p + (1 - q.p) * .4 * CONT(s), shot: q }; };
  function rate(s, a) {
    if (a.type === 'shoot') { const r = shootQ(s); return { a, ok: 1, q: r.q, xg: r.shot.p, shot: r.shot }; }
    const { n, ok, budget } = apply(s, a), r = respond(n, budget, 0);
    if (a.type === 'onetime') { n.D = r.D; const k = shootQ(n); return { a, ok, q: ok * k.q, xg: k.shot.p, shot: k.shot, next: n, resp: r }; }
    n.D = r.D; n.clock = max(0, s.clock - COST[a.type]);
    const L = looks(n), after = L[n.c].xg, best = L.reduce((x, y) => y.v > x.v ? y : x);
    return { a, ok, q: ok * val(n) * (a.type === 'pass' ? 1 : .97), xg: after, best, next: n, resp: r };
  }
  const COST = { pass: 2, onetime: 3, carry: 3, move: 3, shoot: 3 };

  function analyse(s) {
    const list = [{ type: 'shoot' }];
    for (let i = 0; i < 5; i++) if (i !== s.c) {
      list.push({ type: 'pass', to: i });
      if (canOne(s.A[i])) list.push({ type: 'onetime', to: i });
    }
    for (let w = 0; w < 5; w++) for (let k = 0; k < 8; k++) for (const m of w === s.c ? [7, 13] : [10]) {
      const o = OFF[k + 1], t = { x: s.A[w].x + o[0] * m, y: s.A[w].y + o[1] * m }, q = clampPos(t);
      if (dist(q, s.A[w]) < 4) continue;
      list.push(w === s.c ? { type: 'carry', x: q.x, y: q.y } : { type: 'move', who: w, x: q.x, y: q.y });
    }
    return list.map(a => rate(s, a)).sort((x, y) => y.q - x.q);
  }

  /* The single best scoring play from here: shoot, or a one-timer with the kill reacting. */
  function bestLook(s) {
    let b = { i: s.c, pc: 1, xg: shootQ(s).shot.p }; b.v = b.xg;
    for (let i = 0; i < 5; i++) if (i !== s.c && canOne(s.A[i])) {
      const r = rate(s, { type: 'onetime', to: i }), v = r.ok * r.xg;
      if (v > b.v) b = { i, pc: r.ok, xg: r.xg, v };
    }
    return b;
  }

  function setup(s) {
    const f = FORMS[s.form], spots = s.custom || f.pos;
    s.A = spots.map(p => ({ x: p[0], y: p[1] })); s.c = f.carrier;
    s.fresh = null; s.still = 0; s.bobble = false;
    s.D = slots(s.sys, s.A[s.c]);
    if (s.D.length) for (let i = 0; i < 3; i++) s.D = respond(s, 12, -1).D;
    return s;
  }
  function start(o) {
    return setup(Object.assign({ form: '131', sys: 'diamond', agg: 1, hands: ['L', 'R', 'L', 'R', 'L'], clock: 120, mem: [0, 0, 0, 0, 0], custom: null, over: false, ga: 0 }, o));
  }
  function lose(s, r, rnd) {
    r.sh = s.A[s.c].y > 50 && rnd() < .05; if (r.sh) s.ga++;
    s.clock -= 18; r.reset = true;
  }
  const seq = (first, rnd) => () => first.length ? first.shift() : rnd();
  /* Play an action for real. safe = no turnovers and passes always connect. */
  function play(s0, a, rnd, safe) {
    const s = clone(s0), r = { a, type: 'ok', from: s0.c };
    const cost = COST[a.type];
    let fire = a.type === 'shoot';
    if (a.type === 'onetime') {
      const { n, ok, budget } = apply(s, a); r.ok = ok;
      const hit = safe || rnd() <= ok, bob = hit && !safe && rnd() < .05;
      if (!hit || bob) { const o = play(s0, { type: 'pass', to: a.to }, seq(hit ? [0, 0] : [1], rnd), false); o.r.a = a; return o; }
      Object.assign(s, n); s.D = respond(s, budget, 0).D; fire = true;
      r.at = { A: s.A, D: s.D, c: s.c, hands: s.hands };
    }
    if (fire) {
      const q = shot(s.A[s.c], s.A, s.D, s.c, s.hands[s.c], s.fresh); r.shot = q; r.shooter = s.c; r.why = explain(s);
      s.clock -= cost; s.mem[s.c] = min(.75, s.mem[s.c] + .25);
      const x = rnd();
      if (x < q.p) { r.type = 'goal'; s.over = true; s.goal = true; return { s, r }; }
      const crowd = s.A.filter((p, i) => i !== s.c && dist(p, NET) < 14).length, y = rnd();
      if (rnd() < q.block * .85) { r.type = 'block'; r.by = q.blocker; r.keep = y < .4; }
      else if (rnd() < .3) { r.type = 'miss'; r.keep = y < .5; }
      else if (rnd() < .38) { r.type = 'rebound'; r.keep = y < min(.7, .2 + .27 * crowd); }
      else { r.type = 'save'; r.keep = y < .52; }
      if (r.type === 'save') { s.clock -= 3; if (!r.keep) s.clock -= 15; r.reset = true; }
      else if (r.keep) {
        const spot = r.type === 'rebound' ? { x: CX, y: 18 } : r.type === 'block' ? s.A[s.c] : { x: s.A[s.c].x < CX ? 70 : 15, y: 14 };
        let b = 0; s.A.forEach((p, i) => { if (dist(p, spot) < dist(s.A[b], spot)) b = i; });
        s.c = b; s.fresh = r.type === 'rebound' ? { kind: 'rebound', from: s.A[b] } : null; s.still = 0; r.to = b;
        const k = respond(s, 6, 0); s.D = k.D; r.resp = k;
      } else lose(s, r, rnd);
    } else {
      const { n, ok, budget } = apply(s, a); r.ok = ok;
      if (!safe && rnd() > ok) {
        s.clock -= cost;
        if (a.type === 'pass') { r.type = 'pick'; r.by = passProb(s.A[s.c], s.A[a.to], s.D).worst; }
        else r.type = 'strip';
        if (!(r.by >= 0)) { r.by = 0; s.D.forEach((d, i) => { if (dist(d, s.A[s.c]) < dist(s.D[r.by], s.A[s.c])) r.by = i; }); if (r.type === 'pick') r.type = 'missed'; }
        lose(s, r, rnd);
      } else {
        Object.assign(s, n); s.clock = s0.clock - cost;
        if (a.type === 'pass' && !safe && rnd() < .05) { s.bobble = true; s.fresh = null; r.bobble = true; }
        const k = respond(s, budget, (rnd() - .5) * .3); s.D = k.D; r.resp = k;
      }
    }
    if (s.clock <= 0) { s.clock = 0; s.over = true; }
    else if (r.reset) setup(s);
    return { s, r };
  }

  function zone(p) {
    const a = abs(p.x - CX), side = p.x < CX ? 'the left' : 'the right';
    if (p.y < 9) return 'behind the net';
    if (p.y < 17 && a > 9) return side + ' goal line';
    if (p.y < 24 && a <= 11) return 'the net front';
    if (p.y > 55) return a < 12 ? 'the middle point' : side + ' point';
    if (a > 28) return side + ' half wall';
    if (a > 11) return p.y > 46 ? 'above ' + side + ' circle' : side + ' circle';
    return p.y > 42 ? 'the high slot' : 'the slot';
  }

  const E = { CX, GL, NET, FORMS, DROLE, LIM, COST, slots, clampPos, step, dist, seg, goalie, travel, passProb, shot, explain, ready, canOne, looks, danger, val, respond, apply, rate, bestLook, analyse, setup, start, play, zone, strip, clone };
  root.PP = E; if (typeof module !== 'undefined') module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis);
