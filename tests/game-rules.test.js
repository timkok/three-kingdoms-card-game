const assert = require("node:assert/strict");
const game = require("../script.js");

function createFakeElement(id, className = "") {
  const element = {
    id,
    className,
    textContent: "",
    innerHTML: "",
    hidden: false,
    disabled: false,
    value: "",
    listeners: {},
    dataset: {},
    classList: {
      add(name) {
        const names = new Set(this.owner.className.split(/\s+/).filter(Boolean));
        names.add(name);
        this.owner.className = [...names].join(" ");
      },
      remove(name) {
        this.owner.className = this.owner.className
          .split(/\s+/)
          .filter((item) => item && item !== name)
          .join(" ");
      },
    },
    addEventListener(type, callback) {
      this.listeners[type] = callback;
    },
    click() {
      if (this.listeners.click) this.listeners.click({ type: "click", target: this });
    },
    showModal() {
      this.open = true;
    },
  };
  element.classList.owner = element;
  return element;
}

function createFakeDocument() {
  const ids = [
    "roundNo",
    "statusPhase",
    "statusActor",
    "deckCount",
    "discardCount",
    "newGameBtn",
    "diagnosticBanner",
    "battleLog",
    "players",
    "deckBadge",
    "lastCardName",
    "discardBadge",
    "phaseLabel",
    "currentPlayerName",
    "promptText",
    "objectiveText",
    "statusLastCard",
    "statusAction",
    "startGameBtn",
    "playBtn",
    "endTurnBtn",
    "helpBtn",
    "clearLogBtn",
    "copySeedBtn",
    "debugToggleBtn",
    "closeDebugBtn",
    "debugRestartBtn",
    "debugDrawBtn",
    "debugAdvancePhaseBtn",
    "debugNextPlayerBtn",
    "debugAiStepBtn",
    "debugExportBtn",
    "debugImportBtn",
    "debugStateJson",
    "actionCount",
    "gameOverPanel",
    "handCount",
    "handTitle",
    "hand",
    "buildVersion",
    "buildTime",
    "commitHash",
    "runtimeMode",
    "seedValue",
    "debugValue",
    "demoValue",
    "helpDialog",
    "debugPanel",
    "debugContent",
  ];
  const classSpecs = [
    ["objectiveCard", "objective-card"],
    ["statusCard", "status-card"],
    ["timerBox", "timer"],
  ];
  const elements = new Map();
  ids.forEach((id) => elements.set(id, createFakeElement(id)));
  classSpecs.forEach(([id, className]) => elements.set(id, createFakeElement(id, className)));

  return {
    elements,
    addEventListener(type, callback) {
      if (type === "DOMContentLoaded") callback();
    },
    querySelector(selector) {
      if (selector.startsWith("#")) return elements.get(selector.slice(1)) || null;
      if (selector.startsWith(".")) {
        return [...elements.values()].find((element) => element.className.split(/\s+/).includes(selector.slice(1))) || null;
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector.startsWith("#")) {
        const element = elements.get(selector.slice(1));
        return element ? [element] : [];
      }
      if (selector.startsWith(".")) {
        return [...elements.values()].filter((element) => element.className.split(/\s+/).includes(selector.slice(1)));
      }
      return [];
    },
  };
}

function documentText(fakeDocument) {
  return [...fakeDocument.elements.values()]
    .map((element) => `${element.textContent} ${element.innerHTML}`)
    .join("\n");
}

function visibleDocumentText(fakeDocument) {
  return [...fakeDocument.elements.values()]
    .filter((element) => !element.hidden)
    .map((element) => `${element.textContent} ${element.innerHTML}`)
    .join("\n");
}

function withFakeDocument(run, search = "") {
  const previousDocument = global.document;
  const previousWindow = global.window;
  const previousNavigator = global.navigator;
  const fakeDocument = createFakeDocument();
  global.document = fakeDocument;
  global.window = {
    location: {
      hostname: "localhost",
      href: `http://localhost:4173/${search}`,
      search,
    },
  };
  global.navigator = { clipboard: { writeText() {} } };
  try {
    return run(fakeDocument);
  } finally {
    global.document = previousDocument;
    global.window = previousWindow;
    global.navigator = previousNavigator;
  }
}

function card(key, id = `${key}-${Math.random()}`) {
  return { id, key, ...game.CARD_LIBRARY[key], suit: "♠", rank: "A" };
}

function setHumanTurn(phase = game.Phase.PLAY) {
  const state = game.gameState;
  state.currentPlayerId = state.players[0].id;
  state.phase = phase;
  state.status = game.GameStatus.PLAYING;
  return state.players[0];
}

function withoutAsyncAi(run) {
  const previousSetTimeout = global.setTimeout;
  global.setTimeout = undefined;
  try {
    return run();
  } finally {
    global.setTimeout = previousSetTimeout;
  }
}

function testInitialState() {
  const state = game.createInitialState();
  assert.equal(state.status, "idle");
  assert.equal(state.phase, null);
  assert.equal(state.currentPlayerId, null);
  assert.equal(state.players.length, 0);
  assert.equal(state.deck.length, 0);
  assert.equal(state.discardPile.length, 0);
  assert.equal(state.actionPoints, 0);
  assert.equal(state.error, null);
  assert.equal(state.version, game.BUILD_VERSION);
  assert.equal(game.validateState(state).ok, true);
}

function testStartGameState() {
  const result = game.startGame({ seed: "start-test" });
  assert.equal(result.ok, true);
  const state = game.gameState;
  assert.equal(state.status, "playing");
  assert.equal(state.players.length, 4);
  assert.ok(state.deck.length > 0);
  state.players.forEach((player) => assert.equal(player.hand.length, 4));
  state.players.forEach((player) => assert.deepEqual(Object.keys(player).filter((key) => ["skills", "equipment"].includes(key)).sort(), ["equipment", "skills"]));
  assert.equal(state.phase, "prepare");
  assert.equal(state.actionPoints, 1);
  assert.ok(state.currentPlayerId);
  assert.equal(state.players.find((player) => player.role === "主公").revealedRole, true);
  assert.equal(state.players[0].revealedRole, true);
  assert.equal(game.createDeck(game.seededRandom("deck-size")).length, 50);
  assert.equal(game.validateState(state).ok, true);
}

function testIdleRenderHasNoPlayingResidue() {
  withFakeDocument((fakeDocument) => {
    game.resetToIdle();
    const text = visibleDocumentText(fakeDocument);
    assert.match(text, /未开始/);
    assert.match(text, /点击开始游戏开始一局/);
    assert.doesNotMatch(text, /准备阶段/);
    assert.doesNotMatch(text, /关羽/);
    assert.doesNotMatch(text, /你的身份/);
    assert.doesNotMatch(text, /你的目标/);
    assert.doesNotMatch(text, /主公/);
    assert.doesNotMatch(text, /手牌 0 \/ 6/);
    assert.doesNotMatch(text, /抽两张牌/);
    assert.doesNotMatch(text, /行动值 1/);
    assert.doesNotMatch(text, /出牌/);
    assert.doesNotMatch(text, /结束阶段/);
    assert.doesNotMatch(text, /最近出牌\s*未出牌/);
  });
}

function testIdleStateShouldNotExposePlayerRoleOrHand() {
  withFakeDocument((fakeDocument) => {
    game.resetToIdle();
    const text = visibleDocumentText(fakeDocument);
    assert.doesNotMatch(text, /关羽|张飞|赵云|曹操/);
    assert.doesNotMatch(text, /主公|忠臣|反贼|内奸/);
    assert.doesNotMatch(text, /\d+\s*\/\s*\d+/);
  });
}

function testIdleStateShouldNotShowPhaseSpecificInstruction() {
  withFakeDocument((fakeDocument) => {
    game.resetToIdle();
    const text = visibleDocumentText(fakeDocument);
    assert.doesNotMatch(text, /摸牌阶段|出牌阶段|弃牌阶段|结束阶段/);
    assert.doesNotMatch(text, /抽两张牌|选择手牌|选择目标|行动值/);
  });
}

function testPlayingRenderAfterClickStart() {
  withFakeDocument((fakeDocument) => {
    game.resetToIdle();
    game.bindEvents();
    fakeDocument.elements.get("startGameBtn").click();
    const state = game.gameState;
    const current = state.players.find((player) => player.id === state.currentPlayerId);
    const text = documentText(fakeDocument);
    assert.equal(state.status, "playing");
    assert.match(text, /准备阶段/);
    assert.match(text, new RegExp(current.name));
    assert.match(text, new RegExp(`${state.players[0].hand.length} / ${state.players[0].hp}`));
    assert.match(text, /游戏开始/);
    assert.notEqual(fakeDocument.elements.get("statusPhase").textContent, "待开始");
    assert.notEqual(fakeDocument.elements.get("deckCount").textContent, "未开始");
  });
}

function testPhaseFlow() {
  withoutAsyncAi(() => {
    game.startGame({ seed: "phase-test" });
    const human = setHumanTurn(game.Phase.PREPARE);
    const beforeDraw = human.hand.length;
    game.advancePhase();
    assert.equal(game.gameState.phase, game.Phase.DRAW);
    assert.equal(human.hand.length, beforeDraw + 2);
    game.advancePhase();
    assert.equal(game.gameState.phase, game.Phase.PLAY);
    human.hand = [card(game.CardKey.HARVEST, "phase-harvest")];
    const useResult = game.useCard(human.id, "phase-harvest");
    assert.equal(useResult.ok, true);
    human.hp = 2;
    while (human.hand.length < 5) human.hand.push(card(game.CardKey.SHA, `extra-${human.hand.length}`));
    game.advancePhase();
    assert.equal(game.gameState.phase, game.Phase.DISCARD);
    game.advancePhase();
    assert.equal(human.hand.length, human.hp);
    assert.equal(game.gameState.phase, game.Phase.END);
    game.advancePhase();
    assert.equal(game.gameState.currentPlayerId, game.gameState.players[1].id);
    assert.equal(game.gameState.phase, game.Phase.PREPARE);
  });
}

function testCardEffects() {
  game.startGame({ seed: "cards-test" });
  const human = setHumanTurn();
  const target = game.gameState.players[1];

  human.hand = [card(game.CardKey.SHA, "sha-1")];
  target.hand = [];
  target.hp = target.maxHp;
  assert.equal(game.useCard(human.id, "sha-1", target.id).ok, true);
  assert.equal(target.hp, target.maxHp - 1);

  human.hand = [card(game.CardKey.SHA, "sha-2")];
  target.hand = [card(game.CardKey.SHAN, "shan-1")];
  const hpBefore = target.hp;
  assert.equal(game.useCard(human.id, "sha-2", target.id).ok, true);
  assert.equal(target.hp, hpBefore);
  assert.equal(target.hand.some((item) => item.key === game.CardKey.SHAN), false);

  human.hand = [card(game.CardKey.SHAN, "shan-active")];
  assert.equal(game.useCard(human.id, "shan-active").ok, false);

  human.hp = human.maxHp - 1;
  human.hand = [card(game.CardKey.TAO, "tao-1"), card(game.CardKey.TAO, "tao-2")];
  assert.equal(game.useCard(human.id, "tao-1").ok, true);
  assert.equal(human.hp, human.maxHp);
  assert.equal(game.useCard(human.id, "tao-2").ok, false);
  assert.equal(human.hp, human.maxHp);

  human.hand = [card(game.CardKey.HARVEST, "harvest-1")];
  const handBeforeHarvest = human.hand.length;
  assert.equal(game.useCard(human.id, "harvest-1").ok, true);
  assert.equal(human.hand.length, handBeforeHarvest + 1);

  human.hand = [card(game.CardKey.DISMANTLE, "dismantle-1")];
  target.hand = [card(game.CardKey.SHA, "target-sha")];
  assert.equal(game.useCard(human.id, "dismantle-1", target.id).ok, true);
  assert.equal(target.hand.length, 0);

  human.hand = [card(game.CardKey.STEAL, "steal-1")];
  target.hand = [card(game.CardKey.TAO, "target-tao")];
  const handBeforeSteal = human.hand.length;
  assert.equal(game.useCard(human.id, "steal-1", target.id).ok, true);
  assert.equal(target.hand.length, 0);
  assert.equal(human.hand.length, handBeforeSteal);

  human.hand = [card(game.CardKey.DUEL, "duel-1")];
  target.hand = [];
  target.hp = target.maxHp;
  assert.equal(game.useCard(human.id, "duel-1", target.id).ok, true);
  assert.equal(target.hp, target.maxHp - 1);
}

function testDeathAndVictory() {
  game.startGame({ seed: "death-test" });
  const human = setHumanTurn();
  const target = game.gameState.players[2];
  target.hand = [];
  target.hp = 1;
  assert.equal(game.damage(human.id, target.id, 1).ok, true);
  assert.equal(target.alive, false);
  assert.equal(target.revealedRole, true);

  game.startGame({ seed: "lord-death-test" });
  const attacker = setHumanTurn();
  const lord = game.gameState.players.find((player) => player.role === game.Role.LORD);
  lord.hand = [];
  lord.hp = 1;
  assert.equal(game.damage(attacker.id, lord.id, 1).ok, true);
  assert.equal(game.gameState.status, game.GameStatus.FINISHED);
  assert.ok(game.gameState.winner);

  game.startGame({ seed: "lord-win-test" });
  const rebel = game.gameState.players.find((player) => player.role === game.Role.REBEL);
  const traitor = game.gameState.players.find((player) => player.role === game.Role.TRAITOR);
  rebel.alive = false;
  rebel.revealedRole = true;
  traitor.alive = false;
  traitor.revealedRole = true;
  assert.equal(game.checkVictory(), true);
  assert.equal(game.gameState.winner, "主公与忠臣");

  game.startGame({ seed: "traitor-win-test" });
  game.gameState.players.forEach((player) => {
    player.alive = player.role === game.Role.TRAITOR;
    player.revealedRole = true;
  });
  assert.equal(game.checkVictory(), true);
  assert.equal(game.gameState.winner, "内奸");
}

function testDeckReshuffleAndSeed() {
  game.startGame({ seed: "same-seed" });
  const firstDeck = game.gameState.deck.map((item) => item.id).join(",");
  const firstRoles = game.gameState.players.map((player) => `${player.name}:${player.role}`).join(",");
  game.startGame({ seed: "same-seed" });
  assert.equal(game.gameState.deck.map((item) => item.id).join(","), firstDeck);
  assert.equal(game.gameState.players.map((player) => `${player.name}:${player.role}`).join(","), firstRoles);
  game.startGame({ seed: "other-seed" });
  assert.notEqual(game.gameState.deck.map((item) => item.id).join(","), firstDeck);

  game.startGame({ seed: "reshuffle-test" });
  const human = setHumanTurn();
  game.gameState.deck = [];
  game.gameState.discardPile = [card(game.CardKey.SHA, "reshuffle-card")];
  assert.equal(game.drawCards(human.id, 1).ok, true);
  assert.equal(human.hand.some((item) => item.id === "reshuffle-card"), true);
}

function testDemoMode() {
  game.startGame({ seed: "demo-test", demo: true });
  const keys = game.gameState.players[0].hand.map((item) => item.key);
  assert.ok(keys.includes(game.CardKey.SHA));
  assert.ok(keys.includes(game.CardKey.TAO));
  assert.ok(keys.includes(game.CardKey.HARVEST));
  assert.ok(keys.includes(game.CardKey.DISMANTLE));
}

function testDebugPanelToggle() {
  withFakeDocument((fakeDocument) => {
    game.resetToIdle();
    game.bindEvents();
    game.startGame({ seed: "debug-test", debug: true });
    assert.equal(fakeDocument.elements.get("debugToggleBtn").hidden, false);
    fakeDocument.elements.get("debugToggleBtn").click();
    assert.equal(fakeDocument.elements.get("debugPanel").hidden, false);
    assert.match(fakeDocument.elements.get("debugContent").innerHTML, /round/);
    assert.match(fakeDocument.elements.get("debugContent").innerHTML, /player-0/);
  }, "?debug=1");
}

function testDebugUrlAndHelpers() {
  withFakeDocument((fakeDocument) => {
    game.resetToIdle();
    assert.equal(game.GAME_STATUS.IDLE, "idle");
    assert.equal(game.PHASES.PLAY, "play");
    const state = game.startGame({ seed: "helper-test", debug: true }).statePatch ? game.gameState : game.gameState;
    const human = state.players[0];
    state.phase = game.Phase.PLAY;
    state.currentPlayerId = human.id;
    human.hand = [card(game.CardKey.SHA, "helper-sha")];
    assert.ok(game.getPlayableCards(state, human.id).some((item) => item.card.id === "helper-sha"));
    assert.ok(game.getLegalTargets(state, human.id, "helper-sha").length > 0);
    game.renderApp(state);
    assert.equal(fakeDocument.elements.get("debugToggleBtn").hidden, false);
    assert.equal(fakeDocument.elements.get("debugValue").textContent, "on");
  }, "?debug=1");
}

[
  testInitialState,
  testStartGameState,
  testIdleRenderHasNoPlayingResidue,
  testIdleStateShouldNotExposePlayerRoleOrHand,
  testIdleStateShouldNotShowPhaseSpecificInstruction,
  testPlayingRenderAfterClickStart,
  testPhaseFlow,
  testCardEffects,
  testDeathAndVictory,
  testDeckReshuffleAndSeed,
  testDemoMode,
  testDebugPanelToggle,
  testDebugUrlAndHelpers,
].forEach((test) => {
  test();
  console.log(`ok - ${test.name}`);
});
