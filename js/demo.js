// Демо-бэкенд для локальной проверки страниц: открой ?demo=1
// Хранит состояние в localStorage этого браузера (ничего никуда не отправляет).
(function () {
  if (!window.VOTE || !window.VOTE.isDemo) return;

  const CFG = window.VOTE_CONFIG;
  const STORE = "vp_demo_store";

  function load() {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { round: 0, phase: "idle", endsAt: 0, duration: CFG.DURATION_DEFAULT, votes: [] };
  }
  function save(s) { localStorage.setItem(STORE, JSON.stringify(s)); }
  function tick(s) {
    if (s.phase === "open" && Date.now() > s.endsAt) { s.phase = "closed"; save(s); }
    return s;
  }
  function tally(s, round) {
    const t = {};
    CFG.CANDIDATES.forEach(function (c) { t[c.id] = 0; });
    s.votes.forEach(function (v) { if (v.round === round) t[v.choice] = (t[v.choice] || 0) + 1; });
    return t;
  }

  window.__DEMO_API__ = function (action, params) {
    return new Promise(function (resolve) {
      setTimeout(function () {
        const s = tick(load());
        if (action === "ip") {
          let ip = sessionStorage.getItem("vp_demo_ip");
          if (!ip) { ip = "10.0." + (1 + Math.floor(Math.random() * 250)) + "." + (1 + Math.floor(Math.random() * 250)); sessionStorage.setItem("vp_demo_ip", ip); }
          return resolve(ip);
        }
        if (action === "state") {
          return resolve({ ok: true, phase: s.phase, round: s.round, endsAt: s.endsAt, duration: s.duration, serverNow: Date.now() });
        }
        if (action === "vote") {
          const now = Date.now();
          if (s.phase !== "open" || now > s.endsAt) return resolve({ ok: false, code: "closed" });
          if (Number(params.round) !== s.round) return resolve({ ok: false, code: "closed" });
          const choice = Number(params.choice);
          if (!CFG.CANDIDATES.some(function (c) { return c.id === choice; })) return resolve({ ok: false, code: "bad_request" });
          const dup = s.votes.some(function (v) {
            return v.round === s.round && (v.vid === params.vid || (params.ip && v.ip === params.ip));
          });
          if (dup) return resolve({ ok: false, code: "already" });
          s.votes.push({ round: s.round, choice: choice, ip: params.ip || "", vid: params.vid || "", ts: now });
          save(s);
          return resolve({ ok: true });
        }
        if (action === "admin") {
          const sub = params.sub;
          if (sub === "start") {
            const dur = Math.max(10, Number(params.duration) || CFG.DURATION_DEFAULT);
            s.round = s.round + 1; s.phase = "open"; s.endsAt = Date.now() + dur * 1000; s.duration = dur;
            save(s);
            return resolve({ ok: true, phase: s.phase, round: s.round, endsAt: s.endsAt, duration: s.duration, serverNow: Date.now() });
          }
          if (sub === "stop") { s.phase = "closed"; save(s); return resolve({ ok: true, phase: s.phase, round: s.round, endsAt: s.endsAt, serverNow: Date.now() }); }
          if (sub === "reset") { const fresh = { round: 0, phase: "idle", endsAt: 0, duration: CFG.DURATION_DEFAULT, votes: [] }; save(fresh); return resolve({ ok: true, phase: "idle", round: 0, endsAt: 0, serverNow: Date.now() }); }
          if (sub === "results") {
            const round = params.round ? Number(params.round) : s.round;
            return resolve({ ok: true, phase: s.phase, round: round, endsAt: s.endsAt, tally: tally(s, round), total: s.votes.filter(function (v) { return v.round === round; }).length, serverNow: Date.now() });
          }
        }
        resolve({ ok: false, error: "unknown action" });
      }, 120);
    });
  };
})();
