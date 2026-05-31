const suits = ["♠", "♥", "♣", "♦"];
const cardTypes = {
  sha: { name: "杀", desc: "造成 1 点伤害", glyph: "戟", target: true },
  shan: { name: "闪", desc: "响应杀", glyph: "盾", target: false, passive: true },
  tao: { name: "桃", desc: "回复 1 点体力", glyph: "桃", target: false },
  duel: { name: "决斗", desc: "气势对拼", glyph: "斗", target: true },
  dismantle: { name: "过河拆桥", desc: "弃置目标手牌", glyph: "拆", target: true },
};

const heroes = [
  { id: "p0", name: "关羽", faction: "蜀", role: "主公", maxHp: 4, hp: 4, position: "player", glyph: "義" },
  { id: "p1", name: "曹操", faction: "魏", role: "奸雄", maxHp: 4, hp: 4, position: "top", glyph: "魏" },
  { id: "p2", name: "刘备", faction: "蜀", role: "仁德", maxHp: 4, hp: 4, position: "left", glyph: "仁" },
  { id: "p3", name: "孙权", faction: "吴", role: "制衡", maxHp: 4, hp: 4, position: "right", glyph: "吴" },
];

const state = {
  players: [],
  deck: [],
  discard: [],
  current: 0,
  round: 1,
  selectedCard: null,
  selectedTarget: null,
  actions: 1,
  phase: "play",
  busy: false,
};

const $ = (selector) => document.querySelector(selector);

function buildDeck() {
  const recipe = [
    ["sha", 20],
    ["shan", 14],
    ["tao", 9],
    ["duel", 7],
    ["dismantle", 8],
  ];
  let id = 0;
  const deck = [];
  recipe.forEach(([type, count]) => {
    for (let i = 0; i < count; i += 1) {
      deck.push({
        id: `${type}-${id}`,
        type,
        rank: ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"][id % 13],
        suit: suits[id % suits.length],
        ...cardTypes[type],
      });
      id += 1;
    }
  });
  return shuffle(deck);
}

function shuffle(items) {
  const clone = [...items];
  for (let i = clone.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [clone[i], clone[j]] = [clone[j], clone[i]];
  }
  return clone;
}

function startGame() {
  state.players = heroes.map((hero) => ({ ...hero, hand: [], alive: true }));
  state.deck = buildDeck();
  state.discard = [];
  state.current = 0;
  state.round = 1;
  state.selectedCard = null;
  state.selectedTarget = null;
  state.actions = 1;
  state.phase = "play";
  state.busy = false;
  $("#battleLog").innerHTML = "";
  state.players.forEach((player) => draw(player, 4));
  log("<b>关羽</b> 握刀入局，三方诸侯已落座。");
  beginTurn();
}

function draw(player, count) {
  for (let i = 0; i < count; i += 1) {
    if (!state.deck.length) {
      state.deck = shuffle(state.discard);
      state.discard = [];
      log("弃牌堆洗回牌堆。");
    }
    const card = state.deck.pop();
    if (card) player.hand.push(card);
  }
}

function beginTurn() {
  const player = activePlayer();
  if (!player.alive) return nextTurn();
  state.actions = 1;
  state.phase = "draw";
  draw(player, 2);
  log(`<b>${player.name}</b> 摸了 2 张牌。`);
  state.phase = "play";
  state.selectedCard = null;
  state.selectedTarget = null;
  render();
  if (state.current !== 0) {
    state.busy = true;
    setTimeout(aiTurn, 720);
  }
}

function activePlayer() {
  return state.players[state.current];
}

function livingEnemies(player) {
  return state.players.filter((candidate) => candidate.alive && candidate.id !== player.id);
}

function canPlay(card, player) {
  if (!card || card.passive || !player.alive) return false;
  if (card.type === "tao") return player.hp < player.maxHp;
  return livingEnemies(player).length > 0;
}

function playSelected() {
  const player = activePlayer();
  const card = state.selectedCard;
  if (state.current !== 0 || state.busy || !canPlay(card, player)) return;
  const needsTarget = cardTypes[card.type].target;
  if (needsTarget && !state.selectedTarget) {
    setPrompt("请选择一名目标。");
    return;
  }
  resolveCard(player, card, state.selectedTarget);
  removeCard(player, card);
  state.discard.push(card);
  state.selectedCard = null;
  state.selectedTarget = null;
  state.actions -= 1;
  checkGameOver();
  render();
}

function resolveCard(player, card, target) {
  $("#lastCard strong").textContent = card.name;
  if (card.type === "tao") {
    player.hp = Math.min(player.maxHp, player.hp + 1);
    log(`<b>${player.name}</b> 使用 <i>桃</i>，回复 1 点体力。`);
    return;
  }
  if (!target || !target.alive) return;
  if (card.type === "sha") {
    const dodge = target.hand.find((item) => item.type === "shan");
    log(`<b>${player.name}</b> 对 <b>${target.name}</b> 打出 <i>杀</i>。`);
    if (dodge) {
      removeCard(target, dodge);
      state.discard.push(dodge);
      log(`<b>${target.name}</b> 以 <i>闪</i> 响应，避开一击。`);
    } else {
      damage(target, 1, player);
    }
  }
  if (card.type === "duel") {
    log(`<b>${player.name}</b> 向 <b>${target.name}</b> 发起 <i>决斗</i>。`);
    const playerPower = countCards(player, "sha") + Math.random();
    const targetPower = countCards(target, "sha") + Math.random();
    if (targetPower >= playerPower) {
      discardOneOfType(target, "sha");
      damage(player, 1, target);
    } else {
      discardOneOfType(player, "sha");
      damage(target, 1, player);
    }
  }
  if (card.type === "dismantle") {
    const stolen = target.hand.splice(Math.floor(Math.random() * target.hand.length), 1)[0];
    if (stolen) state.discard.push(stolen);
    log(`<b>${player.name}</b> 使用 <i>过河拆桥</i>，弃置 <b>${target.name}</b> 一张手牌。`);
  }
}

function damage(target, amount, source) {
  target.hp -= amount;
  log(`<b>${target.name}</b> 受到 ${amount} 点伤害。`);
  if (target.hp <= 0) {
    const peach = target.hand.find((card) => card.type === "tao");
    if (peach) {
      removeCard(target, peach);
      state.discard.push(peach);
      target.hp = 1;
      log(`<b>${target.name}</b> 濒危，使用 <i>桃</i> 挽回一命。`);
    } else {
      target.hp = 0;
      target.alive = false;
      state.discard.push(...target.hand);
      target.hand = [];
      log(`<b>${target.name}</b> 败退，<b>${source.name}</b> 声势大振。`);
      draw(source, 1);
    }
  }
}

function countCards(player, type) {
  return player.hand.filter((card) => card.type === type).length;
}

function discardOneOfType(player, type) {
  const card = player.hand.find((item) => item.type === type);
  if (card) {
    removeCard(player, card);
    state.discard.push(card);
  }
}

function removeCard(player, card) {
  const index = player.hand.findIndex((item) => item.id === card.id);
  if (index >= 0) player.hand.splice(index, 1);
}

function aiTurn() {
  const player = activePlayer();
  if (!player.alive) return nextTurn();
  const playable = player.hand.filter((card) => canPlay(card, player));
  let card = null;
  if (player.hp < player.maxHp) card = playable.find((item) => item.type === "tao");
  if (!card) card = playable.find((item) => item.type === "sha" || item.type === "duel" || item.type === "dismantle");
  if (card) {
    const targets = livingEnemies(player).sort((a, b) => a.hp - b.hp);
    const target = card.type === "tao" ? null : targets[0];
    resolveCard(player, card, target);
    removeCard(player, card);
    state.discard.push(card);
  } else {
    log(`<b>${player.name}</b> 按兵不动。`);
  }
  checkGameOver();
  render();
  setTimeout(nextTurn, 850);
}

function nextTurn() {
  state.busy = false;
  state.selectedCard = null;
  state.selectedTarget = null;
  if (checkGameOver()) return;
  do {
    state.current = (state.current + 1) % state.players.length;
    if (state.current === 0) state.round += 1;
  } while (!activePlayer().alive);
  beginTurn();
}

function checkGameOver() {
  const player = state.players[0];
  const enemiesAlive = state.players.slice(1).some((candidate) => candidate.alive);
  if (!player.alive) {
    state.phase = "over";
    state.busy = true;
    setPrompt("败局已定。点击重新开局再战。");
    log("<i>群雄合围，关羽败退。</i>");
    render();
    return true;
  }
  if (!enemiesAlive) {
    state.phase = "over";
    state.busy = true;
    setPrompt("大获全胜！点击重新开局。");
    log("<i>天下归心，你赢下了这局对决。</i>");
    render();
    return true;
  }
  return false;
}

function render() {
  renderPlayers();
  renderHand();
  $("#roundNo").textContent = state.round;
  $("#deckCount").textContent = state.deck.length;
  $("#discardCount").textContent = state.discard.length;
  $("#deckBadge").textContent = state.deck.length;
  $("#discardBadge").textContent = state.discard.length;
  $("#currentPlayerName").textContent = activePlayer().name;
  $("#phaseLabel").textContent = state.phase === "over" ? "终局" : state.current === 0 ? "出牌阶段" : "AI 行动";
  $("#actionCount").textContent = state.phase === "over" ? 0 : state.actions;
  $("#handCount").textContent = `${state.players[0].hand.length} / 6`;
  $("#playBtn").disabled = state.current !== 0 || state.busy || state.actions <= 0 || !canPlay(state.selectedCard, state.players[0]);
  $("#endTurnBtn").disabled = state.current !== 0 || state.busy || state.phase === "over";
  if (state.phase !== "over") {
    setPrompt(state.current === 0 ? "选择手牌和目标后出牌，也可以直接结束阶段。" : "对手正在思考。");
  }
}

function renderPlayers() {
  $("#players").innerHTML = state.players
    .map((player) => {
      const dots = Array.from({ length: player.maxHp }, (_, index) => `<span class="dot ${index < player.hp ? "on" : ""}"></span>`).join("");
      const selected = state.selectedTarget?.id === player.id ? " selected-target" : "";
      return `
        <article class="hero ${player.position}${player.id === "p0" ? " player" : ""}${player.alive ? "" : " defeated"}${selected}" data-id="${player.id}">
          <header class="hero-header">
            <span>${player.faction} · ${player.name}</span>
            <strong class="hero-hp">${player.hp}</strong>
          </header>
          <div class="portrait" data-glyph="${player.glyph}"></div>
          <footer class="hero-meta">
            <span>${player.role} · 手牌 ${player.hand.length}</span>
            <span class="hp-dots">${dots}</span>
          </footer>
        </article>
      `;
    })
    .join("");
  document.querySelectorAll(".hero").forEach((node) => {
    node.addEventListener("click", () => {
      const target = state.players.find((player) => player.id === node.dataset.id);
      if (state.current !== 0 || !state.selectedCard?.target || target.id === "p0" || !target.alive) return;
      state.selectedTarget = target;
      render();
    });
  });
}

function renderHand() {
  const player = state.players[0];
  $("#hand").innerHTML = player.hand
    .map((card) => {
      const selected = state.selectedCard?.id === card.id ? " selected" : "";
      const playable = canPlay(card, player) && state.actions > 0 && state.current === 0;
      return `
        <button class="card${selected}${playable ? "" : " unplayable"}" data-id="${card.id}" type="button">
          <span class="card-rank"><span>${card.rank}</span><span>${card.suit}</span></span>
          <span class="card-art">${card.glyph}</span>
          <span class="card-name">${card.name}</span>
          <span class="card-desc">${card.desc}</span>
        </button>
      `;
    })
    .join("");
  document.querySelectorAll(".card").forEach((node) => {
    node.addEventListener("click", () => {
      if (state.current !== 0 || state.busy || state.actions <= 0) return;
      const card = player.hand.find((item) => item.id === node.dataset.id);
      if (!canPlay(card, player)) return;
      state.selectedCard = card;
      state.selectedTarget = null;
      render();
    });
  });
}

function setPrompt(message) {
  $("#promptText").textContent = message;
}

function log(message) {
  const item = document.createElement("li");
  item.innerHTML = message;
  $("#battleLog").prepend(item);
}

$("#playBtn").addEventListener("click", playSelected);
$("#endTurnBtn").addEventListener("click", nextTurn);
$("#newGameBtn").addEventListener("click", startGame);
$("#clearLogBtn").addEventListener("click", () => {
  $("#battleLog").innerHTML = "";
});
$("#helpBtn").addEventListener("click", () => {
  $("#helpDialog").showModal();
});

startGame();
