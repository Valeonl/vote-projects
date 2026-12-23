(function () {
  const C = window.VOTE_CONFIG;

  function sha256hex(str) {
    if (!(window.crypto && window.crypto.subtle)) return Promise.reject(new Error("no crypto"));
    const data = new TextEncoder().encode(str);
    return window.crypto.subtle.digest("SHA-256", data).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) {
        return b.toString(16).padStart(2, "0");
      }).join("");
    });
  }

  // Запрос к Google Apps Script через JSONP (не зависит от CORS).
  function jsonp(action, params, timeoutMs) {
    if (window.__DEMO_API__) return window.__DEMO_API__(action, params || {});
    const base = C.SCRIPT_URL;
    if (!base) return Promise.reject(new Error("NOSCRIPTURL"));
    return new Promise(function (resolve, reject) {
      const cbName = "vp_cb_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      const q = new URLSearchParams();
      q.set("action", action);
      Object.keys(params || {}).forEach(function (k) {
        if (params[k] !== undefined && params[k] !== null) q.set(k, String(params[k]));
      });
      q.set("callback", cbName);
      q.set("_", String(Date.now()));

      const s = document.createElement("script");
      let finished = false;
      const timer = setTimeout(function () {
        if (!finished) { finished = true; cleanup(); reject(new Error("timeout")); }
      }, timeoutMs || 10000);

      function cleanup() {
        clearTimeout(timer);
        try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
        if (s.parentNode) s.parentNode.removeChild(s);
      }

      window[cbName] = function (data) {
        if (finished) return;
        finished = true;
        cleanup();
        resolve(data);
      };
      s.onerror = function () {
        if (finished) return;
        finished = true;
        cleanup();
        reject(new Error("network"));
      };
      s.src = base + (base.indexOf("?") === -1 ? "?" : "&") + q.toString();
      document.head.appendChild(s);
    });
  }

  // Определяем IP голосующего (нужен, чтобы один человек = один голос).
  function getIp() {
    if (window.__DEMO_API__) return window.__DEMO_API__("ip", {});
    const cached = sessionStorage.getItem("vp_ip");
    if (cached) return Promise.resolve(cached);

    function fetchText(url, mode) {
      return fetch(url, { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
        return mode === "json" ? r.json() : r.text();
      });
    }
    return fetchText("https://ident.me", "text")
      .then(function (t) { return t.trim(); })
      .catch(function () {
        return fetchText("https://api.ipify.org?format=json", "json").then(function (j) { return j.ip; });
      })
      .catch(function () {
        return fetchText("https://ipwho.is/", "json").then(function (j) { return j.ip; });
      })
      .then(function (ip) {
        if (ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip)) {
          try { sessionStorage.setItem("vp_ip", ip); } catch (e) {}
          return ip;
        }
        return "";
      })
      .catch(function () { return ""; });
  }

  function voterId() {
    let id = null;
    try { id = localStorage.getItem("vp_vid"); } catch (e) {}
    if (!id) {
      id = "v" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      try { localStorage.setItem("vp_vid", id); } catch (e) {}
    }
    return id;
  }

  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }
  function votesWord(n) { return plural(n, "голос", "голоса", "голосов"); }

  function fmtClock(ms) {
    if (ms < 0) ms = 0;
    const s = Math.ceil(ms / 1000);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c];
    });
  }

  function candidateById(id) {
    return C.CANDIDATES.filter(function (c) { return c.id === Number(id); })[0] || null;
  }

  window.VOTE = {
    cfg: C,
    config: C,
    sha256hex: sha256hex,
    api: jsonp,
    getIp: getIp,
    voterId: voterId,
    votesWord: votesWord,
    fmtClock: fmtClock,
    escapeHtml: escapeHtml,
    candidateById: candidateById
  };

  window.VOTE.isDemo = (function () {
    try {
      return new URLSearchParams(location.search).get("demo") === "1" || location.protocol === "file:";
    } catch (e) { return false; }
  })();
})();
