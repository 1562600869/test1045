(function () {
  var STORAGE_KEY = "flashcard_sm2_data";
  var CONTINENTS = ["亚洲", "欧洲", "非洲", "美洲", "大洋洲"];
  var CONTINENT_COLORS = {
    "亚洲": "#e74c3c",
    "欧洲": "#3498db",
    "非洲": "#f39c12",
    "美洲": "#2ecc71",
    "大洋洲": "#9b59b6"
  };
  var SESSION_SIZE = 10;

  var state = {
    mode: "name2cap",
    continent: "全部",
    currentSection: "quiz",
    queue: [],
    currentCard: null,
    sessionCorrect: 0,
    sessionWrong: 0,
    sessionTotal: 0,
    answered: false
  };

  function loadProgress() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {};
  }

  function saveProgress(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  function getCardProgress(name) {
    var all = loadProgress();
    if (all[name]) return all[name];
    return { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0 };
  }

  function updateCardProgress(name, quality) {
    var all = loadProgress();
    var card = all[name] || { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0 };

    if (quality >= 1) {
      if (card.repetitions === 0) {
        card.interval = 1;
      } else if (card.repetitions === 1) {
        card.interval = 6;
      } else {
        card.interval = Math.round(card.interval * card.easeFactor);
      }
      card.repetitions++;
      card.easeFactor = Math.max(1.3, card.easeFactor + 0.1);
    } else {
      card.repetitions = 0;
      card.interval = 1;
      card.easeFactor = Math.max(1.3, card.easeFactor - 0.2);
    }

    var now = new Date();
    now.setDate(now.getDate() + card.interval);
    card.nextReview = now.getTime();

    all[name] = card;
    saveProgress(all);
    return card;
  }

  function getFilteredCountries() {
    if (state.continent === "全部") return COUNTRIES.slice();
    return COUNTRIES.filter(function (c) { return c.continent === state.continent; });
  }

  function getDueCards() {
    var now = Date.now();
    var pool = getFilteredCountries();
    var due = [];
    var notDue = [];
    for (var i = 0; i < pool.length; i++) {
      var p = getCardProgress(pool[i].name);
      if (p.nextReview <= now) {
        due.push({ country: pool[i], progress: p });
      } else {
        notDue.push({ country: pool[i], progress: p });
      }
    }
    due.sort(function (a, b) { return a.progress.nextReview - b.progress.nextReview; });
    return { due: due, notDue: notDue };
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function buildQueue() {
    var result = getDueCards();
    var queue = result.due.slice(0, SESSION_SIZE);
    if (queue.length === 0) return [];
    return shuffle(queue);
  }

  function generateOptions(correctAnswer, pool, key) {
    var options = [correctAnswer];
    var candidates = shuffle(pool.filter(function (c) { return c[key] !== correctAnswer; }));
    for (var i = 0; i < candidates.length && options.length < 4; i++) {
      if (options.indexOf(candidates[i][key]) === -1) {
        options.push(candidates[i][key]);
      }
    }
    return shuffle(options);
  }

  function showSection(name) {
    state.currentSection = name;
    var sections = document.querySelectorAll(".section");
    for (var i = 0; i < sections.length; i++) {
      sections[i].classList.remove("visible");
    }
    var el = document.getElementById("section-" + name);
    if (el) el.classList.add("visible");

    var navBtns = document.querySelectorAll("nav button");
    for (var j = 0; j < navBtns.length; j++) {
      navBtns[j].classList.remove("active");
      if (navBtns[j].getAttribute("data-section") === name) {
        navBtns[j].classList.add("active");
      }
    }

    if (name === "stats") renderStats();
    if (name === "quiz") startSession();
  }

  function startSession() {
    state.queue = buildQueue();
    state.sessionCorrect = 0;
    state.sessionWrong = 0;
    state.sessionTotal = 0;
    state.answered = false;

    if (state.queue.length === 0) {
      renderNoDue();
      return;
    }
    showNextCard();
  }

  function renderNoDue() {
    var card = document.getElementById("quiz-card");
    card.innerHTML =
      '<div class="empty-state">' +
      '<div class="icon">🎉</div>' +
      '<p>当前没有需要复习的卡片！</p>' +
      '<p style="margin-top:8px;font-size:13px;color:#aaa;">所有卡片都在复习间隔中，稍后再来吧</p>' +
      "</div>";
    document.getElementById("quiz-progress").style.display = "none";
    document.getElementById("quiz-progress-info").style.display = "none";
  }

  function showNextCard() {
    if (state.queue.length === 0) {
      renderSessionSummary();
      return;
    }

    state.answered = false;
    state.currentCard = state.queue.shift();

    var c = state.currentCard.country;
    var pool = COUNTRIES;
    var questionLabel, questionText, correctAnswer, options, optionKey;

    if (state.mode === "name2cap") {
      questionLabel = "这个国家的首都是？";
      questionText = c.name;
      correctAnswer = c.capital;
      optionKey = "capital";
    } else {
      questionLabel = "这个首都属于哪个国家？";
      questionText = c.capital;
      correctAnswer = c.name;
      optionKey = "name";
    }

    options = generateOptions(correctAnswer, pool, optionKey);

    var card = document.getElementById("quiz-card");
    var optionsHtml = "";
    for (var i = 0; i < options.length; i++) {
      optionsHtml +=
        '<button data-answer="' + escapeAttr(options[i]) + '">' +
        escapeHtml(options[i]) +
        "</button>";
    }

    card.innerHTML =
      '<div class="question-label">' + questionLabel + "</div>" +
      '<div class="question-text">' + escapeHtml(questionText) + "</div>" +
      '<div class="options" id="options-grid">' + optionsHtml + "</div>" +
      '<div class="feedback" id="feedback"></div>' +
      '<button class="next-btn" id="next-btn">下一题</button>';

    var btns = document.querySelectorAll("#options-grid button");
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener("click", handleAnswer);
    }

    document.getElementById("next-btn").addEventListener("click", function () {
      showNextCard();
    });

    updateProgress();
  }

  function handleAnswer(e) {
    if (state.answered) return;
    state.answered = true;

    var selected = e.target.getAttribute("data-answer");
    var c = state.currentCard.country;
    var correct;

    if (state.mode === "name2cap") {
      correct = c.capital;
    } else {
      correct = c.name;
    }

    var isCorrect = selected === correct;
    state.sessionTotal++;

    var btns = document.querySelectorAll("#options-grid button");
    for (var i = 0; i < btns.length; i++) {
      btns[i].disabled = true;
      var ans = btns[i].getAttribute("data-answer");
      if (ans === correct) {
        btns[i].classList.add("correct");
      }
      if (ans === selected && !isCorrect) {
        btns[i].classList.add("wrong");
      }
    }

    var feedback = document.getElementById("feedback");
    if (isCorrect) {
      state.sessionCorrect++;
      feedback.className = "feedback correct-fb";
      feedback.textContent = "✓ 回答正确！";
      updateCardProgress(c.name, 1);
    } else {
      state.sessionWrong++;
      feedback.className = "feedback wrong-fb";
      if (state.mode === "name2cap") {
        feedback.textContent = "✗ 正确答案：" + correct;
      } else {
        feedback.textContent = "✗ 正确答案：" + correct;
      }
      updateCardProgress(c.name, 0);
    }

    document.getElementById("next-btn").classList.add("show");
    updateProgress();
  }

  function updateProgress() {
    var total = state.sessionCorrect + state.sessionWrong;
    var remaining = state.queue.length;
    var all = total + remaining;
    var pct = all > 0 ? Math.round((total / all) * 100) : 0;

    var bar = document.getElementById("quiz-progress");
    var info = document.getElementById("quiz-progress-info");
    bar.style.display = "block";
    info.style.display = "flex";
    bar.querySelector(".fill").style.width = pct + "%";
    info.innerHTML =
      '<span>已答 ' + total + " 题</span>" +
      '<span>剩余 ' + remaining + " 题</span>";
  }

  function renderSessionSummary() {
    var pct = state.sessionTotal > 0
      ? Math.round((state.sessionCorrect / state.sessionTotal) * 100)
      : 0;

    var card = document.getElementById("quiz-card");
    card.innerHTML =
      '<div class="session-summary">' +
      "<h3>本轮练习结束</h3>" +
      '<div class="score">' + pct + '%</div>' +
      '<div class="score-label">正确率</div>' +
      '<div class="detail-row">' +
      '<div class="detail"><div class="num" style="color:#22c55e">' + state.sessionCorrect + '</div><div class="lbl">正确</div></div>' +
      '<div class="detail"><div class="num" style="color:#ef4444">' + state.sessionWrong + '</div><div class="lbl">错误</div></div>' +
      '<div class="detail"><div class="num" style="color:#0f3460">' + state.sessionTotal + '</div><div class="lbl">总题数</div></div>' +
      "</div>" +
      '<button class="next-btn show" id="restart-btn">再来一轮</button>' +
      "</div>";

    document.getElementById("restart-btn").addEventListener("click", function () {
      startSession();
    });

    document.getElementById("quiz-progress").style.display = "none";
    document.getElementById("quiz-progress-info").style.display = "none";
  }

  function renderStats() {
    var all = loadProgress();
    var totalCards = getFilteredCountries().length;
    var learned = 0;
    var reviewing = 0;
    var newCards = 0;

    for (var i = 0; i < COUNTRIES.length; i++) {
      var name = COUNTRIES[i].name;
      if (state.continent !== "全部" && COUNTRIES[i].continent !== state.continent) continue;
      var p = all[name];
      if (!p || p.repetitions === 0) {
        newCards++;
      } else if (p.repetitions < 3) {
        learned++;
      } else {
        reviewing++;
      }
    }

    var statsGrid = document.getElementById("stats-grid");
    statsGrid.innerHTML =
      '<div class="stat-item"><div class="stat-value">' + totalCards + '</div><div class="stat-label">总卡片</div></div>' +
      '<div class="stat-item"><div class="stat-value">' + learned + '</div><div class="stat-label">学习中</div></div>' +
      '<div class="stat-item"><div class="stat-value">' + reviewing + '</div><div class="stat-label">已掌握</div></div>';

    drawPieChart();
    renderReviewList();
  }

  function drawPieChart() {
    var canvas = document.getElementById("pie-canvas");
    var ctx = canvas.getContext("2d");

    var dpr = window.devicePixelRatio || 1;
    var size = 280;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = size + "px";
    canvas.style.height = size + "px";
    ctx.scale(dpr, dpr);

    var cx = size / 2;
    var cy = size / 2;
    var radius = Math.max(1, size / 2 - 20);

    var filtered = getFilteredCountries();
    var counts = {};
    for (var i = 0; i < CONTINENTS.length; i++) {
      counts[CONTINENTS[i]] = 0;
    }
    for (var j = 0; j < filtered.length; j++) {
      counts[filtered[j].continent]++;
    }

    var total = filtered.length;
    if (total === 0) return;

    var startAngle = -Math.PI / 2;
    var legendEl = document.getElementById("pie-legend");
    var legendHtml = "";

    for (var k = 0; k < CONTINENTS.length; k++) {
      var cont = CONTINENTS[k];
      var count = counts[cont];
      if (count === 0) continue;

      var sliceAngle = (count / total) * 2 * Math.PI;
      var endAngle = startAngle + sliceAngle;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = CONTINENT_COLORS[cont];
      ctx.fill();

      var midAngle = startAngle + sliceAngle / 2;
      var labelR = radius * 0.65;
      var lx = cx + Math.cos(midAngle) * labelR;
      var ly = cy + Math.sin(midAngle) * labelR;

      var pct = Math.round((count / total) * 100);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pct + "%", lx, ly);

      legendHtml +=
        '<div class="legend-item">' +
        '<span class="dot" style="background:' + CONTINENT_COLORS[cont] + '"></span>' +
        cont + " (" + count + ")" +
        "</div>";

      startAngle = endAngle;
    }

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius * 0.35, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = "#fff";
    ctx.fill();

    ctx.fillStyle = "#1a1a2e";
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(total, cx, cy - 8);
    ctx.font = "12px sans-serif";
    ctx.fillStyle = "#888";
    ctx.fillText("国家", cx, cy + 10);

    legendEl.innerHTML = legendHtml;
  }

  function renderReviewList() {
    var all = loadProgress();
    var container = document.getElementById("review-list-items");
    var filtered = getFilteredCountries();
    var items = [];

    for (var i = 0; i < filtered.length; i++) {
      var name = filtered[i].name;
      var p = all[name] || { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0 };
      var status, cls;

      if (p.repetitions === 0) {
        status = "新卡片";
        cls = "new";
      } else if (p.repetitions < 3) {
        status = "间隔 " + p.interval + " 天";
        cls = "learning";
      } else {
        status = "间隔 " + p.interval + " 天";
        cls = "review";
      }

      items.push({
        name: name,
        continent: filtered[i].continent,
        status: status,
        cls: cls,
        nextReview: p.nextReview,
        repetitions: p.repetitions
      });
    }

    items.sort(function (a, b) {
      return a.nextReview - b.nextReview;
    });

    var html = "";
    for (var j = 0; j < items.length; j++) {
      html +=
        '<div class="review-item">' +
        '<span class="country-name">' + escapeHtml(items[j].name) + " · " + items[j].continent + "</span>" +
        '<span class="interval-badge ' + items[j].cls + '">' + items[j].status + "</span>" +
        "</div>";
    }

    container.innerHTML = html || '<div class="empty-state"><p>暂无数据</p></div>';
  }

  function escapeHtml(str) {
    var div = document.createElement("div");
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  function escapeAttr(str) {
    return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function resetProgress() {
    if (confirm("确定要重置所有学习进度吗？此操作不可撤销。")) {
      localStorage.removeItem(STORAGE_KEY);
      renderStats();
    }
  }

  function init() {
    var navBtns = document.querySelectorAll("nav button");
    for (var i = 0; i < navBtns.length; i++) {
      navBtns[i].addEventListener("click", function () {
        showSection(this.getAttribute("data-section"));
      });
    }

    var modeSelect = document.getElementById("mode-select");
    modeSelect.addEventListener("change", function () {
      state.mode = this.value;
      if (state.currentSection === "quiz") startSession();
    });

    var continentSelect = document.getElementById("continent-select");
    continentSelect.addEventListener("change", function () {
      state.continent = this.value;
      if (state.currentSection === "quiz") startSession();
      if (state.currentSection === "stats") renderStats();
    });

    var statsContinent = document.getElementById("stats-continent-select");
    if (statsContinent) {
      statsContinent.addEventListener("change", function () {
        state.continent = this.value;
        continentSelect.value = this.value;
        renderStats();
      });
    }

    var resetBtn = document.getElementById("reset-btn");
    resetBtn.addEventListener("click", resetProgress);

    showSection("quiz");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
