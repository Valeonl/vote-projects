// Настройки голосования. После развёртывания Google Apps Script
// вставьте его URL (…/exec) в SCRIPT_URL и сделайте commit.
window.VOTE_CONFIG = {
  SCRIPT_URL: "https://script.google.com/macros/s/AKfycbxtB7PQl2Xw6fy7CMqIa-LncDFy_p1FzfUL8ZhnVVlbPz-kmWllUz6iQk2Xy0nJbdM4/exec",

  // SHA-256 ключей — сами ключи в публичном репозитории не хранятся.
  ADMIN_KEY_SHA256: "83416ae140fadcb26d53d439975bfe21b41e6da93a021a07532151815512f6ad",
  RESULT_KEY_SHA256: "77ea1a2a8f0893ead9d507b1c1c6df9234944ea988673a02ac692d153c5013ec",

  DURATION_DEFAULT: 120,          // длительность голосования, сек
  POLL_IDLE_MS: 10000,            // как часто страница голосующего проверяет статус до старта
  POLL_RESULTS_MS: 3000,          // как часто обновляется карточка результатов

  CANDIDATES: [
    { id: 1, title: "Новогодний АПГРЕЙД",                  emoji: "🎄", short: "Новогодний АПГРЕЙД" },
    { id: 2, title: "Игра «Фаига Караева»",                emoji: "🎮", short: "Игра «Фаига Караева»" },
    { id: 3, title: "Альбом-брошюра про ЦАД",              emoji: "📖", short: "Альбом-брошюра про ЦАД" },
    { id: 4, title: "Клуб-кофе «Без неловких пауз»",       emoji: "☕", short: "Клуб-кофе «Без неловких пауз»" }
  ]
};
