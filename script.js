(function bootstrapGame(global) {
  "use strict";

  // constants
  const GameStatus = {
    IDLE: "idle",
    PLAYING: "playing",
    FINISHED: "finished",
  };
  const GAME_STATUS = GameStatus;

  const Phase = {
    PREPARE: "prepare",
    DRAW: "draw",
    PLAY: "play",
    DISCARD: "discard",
    END: "end",
  };
  const PHASES = Phase;

  const PhaseLabel = {
    [Phase.PREPARE]: "准备阶段",
    [Phase.DRAW]: "摸牌阶段",
    [Phase.PLAY]: "出牌阶段",
    [Phase.DISCARD]: "弃牌阶段",
    [Phase.END]: "结束阶段",
  };

  const Role = {
    LORD: "主公",
    LOYALIST: "忠臣",
    REBEL: "反贼",
    TRAITOR: "内奸",
  };

  const CardKey = {
    SHA: "sha",
    SHAN: "shan",
    TAO: "tao",
    HARVEST: "harvest",
    DISMANTLE: "dismantle",
    STEAL: "steal",
    DUEL: "duel",
  };

  const BUILD_VERSION = "state-playable-v5";
  const BUILD_TIME = "2026-06-05T00:00:00-04:00";
  const COMMIT_HASH = "unknown";

  const HEROES = [
    { name: "关羽", faction: "蜀", maxHp: 5, glyph: "義" },
    { name: "张飞", faction: "蜀", maxHp: 4, glyph: "勇" },
    { name: "赵云", faction: "蜀", maxHp: 4, glyph: "龍" },
    { name: "曹操", faction: "魏", maxHp: 4, glyph: "魏" },
  ];

  const ROLE_ORDER = [Role.LORD, Role.LOYALIST, Role.REBEL, Role.TRAITOR];
  const POSITIONS = ["player", "top", "left", "right"];
  const SUITS = ["♠", "♥", "♣", "♦"];
  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  const OBJECTIVES = {
    [Role.LORD]: "消灭反贼和内奸，守住主公。",
    [Role.LOYALIST]: "保护主公，消灭反贼和内奸。",
    [Role.REBEL]: "击杀主公。",
    [Role.TRAITOR]: "先清场，再单挑并击败主公。",
  };

  const CARD_LIBRARY = {
    [CardKey.SHA]: { name: "杀", typeLabel: "基本牌", desc: "对一名目标造成 1 点伤害", glyph: "杀", needsTarget: true },
    [CardKey.SHAN]: { name: "闪", typeLabel: "基本牌", desc: "响应【杀】，不能主动使用", glyph: "闪", passive: true },
    [CardKey.TAO]: { name: "桃", typeLabel: "基本牌", desc: "回复 1 点体力", glyph: "桃" },
    [CardKey.HARVEST]: { name: "无中生有", typeLabel: "锦囊牌", desc: "摸 2 张牌", glyph: "生" },
    [CardKey.DISMANTLE]: { name: "过河拆桥", typeLabel: "锦囊牌", desc: "弃置目标一张随机手牌", glyph: "拆", needsTarget: true },
    [CardKey.STEAL]: { name: "顺手牵羊", typeLabel: "锦囊牌", desc: "获得目标一张随机手牌", glyph: "牵", needsTarget: true },
    [CardKey.DUEL]: { name: "决斗", typeLabel: "锦囊牌", desc: "双方自动消耗【杀】，无杀者受伤", glyph: "斗", needsTarget: true },
  };

  // state
  function createInitialState() {
    return {
      status: GameStatus.IDLE,
      round: 0,
      phase: null,
      currentPlayerId: null,
      players: [],
      deck: [],
      discardPile: [],
      selectedCardId: null,
      pendingTargetCardId: null,
      lastCard: null,
      actionPoints: 0,
      winner: null,
      logs: [],
      error: null,
      version: BUILD_VERSION,
      seed: null,
      debug: false,
      debugPanelOpen: false,
      demo: false,
      rng: Math.random,
      aiSteps: 0,
    };
  }

  let gameState = createInitialState();

  function validateState(state) {
    const errors = [];
    if (state.status === GameStatus.IDLE) {
      if (state.phase !== null) errors.push("idle 状态 phase 必须为 null");
      if (state.currentPlayerId !== null) errors.push("idle 状态 currentPlayerId 必须为 null");
      if (state.players.length !== 0) errors.push("idle 状态 players 必须为空");
      if (state.deck.length !== 0) errors.push("idle 状态 deck 必须为空");
      if (state.discardPile.length !== 0) errors.push("idle 状态 discardPile 必须为空");
      if (state.actionPoints !== 0) errors.push("idle 状态 actionPoints 必须为 0");
    } else if (state.status === GameStatus.PLAYING) {
      const current = getCurrentPlayer(state);
      if (state.players.length !== 4) errors.push("playing 状态 players.length 必须为 4");
      if (!Object.values(Phase).includes(state.phase)) errors.push("playing 状态 phase 必须合法");
      if (!state.currentPlayerId) errors.push("playing 状态 currentPlayerId 不能为空");
      if (!current || !current.alive) errors.push("playing 状态当前玩家必须存在且存活");
      if (!Array.isArray(state.deck)) errors.push("playing 状态 deck 必须是数组");
      if (!Array.isArray(state.discardPile)) errors.push("playing 状态 discardPile 必须是数组");
      state.players.forEach((player) => {
        if (!Array.isArray(player.hand)) errors.push(`${player.name} hand 必须是数组`);
        if (!Array.isArray(player.skills)) errors.push(`${player.name} skills 必须是数组`);
        if (!player.equipment || typeof player.equipment !== "object") errors.push(`${player.name} equipment 必须是对象`);
        if (player.hp > player.maxHp) errors.push(`${player.name} hp 不能大于 maxHp`);
      });
    } else if (state.status === GameStatus.FINISHED) {
      if (!state.winner) errors.push("finished 状态 winner 不能为空");
      if (state.players.length !== 4) errors.push("finished 状态 players.length 必须为 4");
      if (state.players.some((player) => !player.revealedRole)) errors.push("finished 状态所有身份必须可见");
    } else {
      errors.push(`未知 status: ${state.status}`);
    }
    return { ok: errors.length === 0, errors };
  }

  function setState(nextState) {
    const validation = validateState(nextState);
    nextState.error = validation.ok ? null : validation.errors.join("；");
    if (!validation.ok) console.error("[ThreeKingdomsGame] invalid state", validation.errors, nextState);
    gameState = nextState;
    return gameState;
  }

  // randomness
  function hashSeed(seed) {
    let hash = 2166136261;
    for (const char of String(seed || "default")) {
      hash ^= char.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function seededRandom(seed) {
    let value = hashSeed(seed);
    return function random() {
      value += 0x6d2b79f5;
      let mixed = value;
      mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
      mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleDeck(items, rng = Math.random) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function runtimeOptions() {
    if (typeof window === "undefined") return { debug: false, demo: false, seed: null };
    const params = new URLSearchParams(window.location.search);
    return {
      debug: params.get("debug") === "1",
      demo: params.get("demo") === "1",
      seed: params.get("seed") || null,
    };
  }

  // cards and setup
  function makeCard(key, index) {
    return {
      id: `card-${index}`,
      key,
      suit: SUITS[(index - 1) % SUITS.length],
      rank: RANKS[(index - 1) % RANKS.length],
      ...CARD_LIBRARY[key],
    };
  }

  function createDeck(rng = Math.random) {
    const recipe = [
      [CardKey.SHA, 14],
      [CardKey.SHAN, 10],
      [CardKey.TAO, 8],
      [CardKey.HARVEST, 5],
      [CardKey.DISMANTLE, 5],
      [CardKey.STEAL, 4],
      [CardKey.DUEL, 4],
    ];
    let id = 1;
    const deck = [];
    recipe.forEach(([key, count]) => {
      for (let i = 0; i < count; i += 1) {
        deck.push(makeCard(key, id));
        id += 1;
      }
    });
    return shuffleDeck(deck, rng);
  }

  function createPlayers() {
    return HEROES.map((hero, index) => ({
      id: `player-${index}`,
      name: hero.name,
      faction: hero.faction,
      role: ROLE_ORDER[index],
      hp: hero.maxHp,
      maxHp: hero.maxHp,
      hand: [],
      alive: true,
      isHuman: index === 0,
      revealedRole: index === 0 || ROLE_ORDER[index] === Role.LORD,
      skills: [],
      equipment: {},
      glyph: hero.glyph,
      position: POSITIONS[index],
      attackedLord: false,
    }));
  }

  function applyDemoHand(state) {
    const human = getHuman(state);
    const demoKeys = [CardKey.SHA, CardKey.TAO, CardKey.HARVEST, CardKey.DISMANTLE, CardKey.STEAL];
    const demoCards = demoKeys.map((key, index) => ({ ...makeCard(key, 900 + index), id: `demo-${key}` }));
    human.hand = demoCards;
  }

  function startGame(options = {}) {
    const runtime = runtimeOptions();
    const seed = options.seed ?? runtime.seed ?? String(Date.now() % 100000000);
    const rng = seed ? seededRandom(seed) : Math.random;
    const newState = createInitialState();
    newState.status = GameStatus.PLAYING;
    newState.round = 1;
    newState.phase = Phase.PREPARE;
    newState.actionPoints = 1;
    newState.players = createPlayers();
    newState.deck = createDeck(rng);
    newState.currentPlayerId = newState.players.find((player) => player.role === Role.LORD).id;
    newState.seed = seed;
    newState.rng = rng;
    newState.debug = Boolean(options.debug ?? runtime.debug);
    newState.demo = Boolean(options.demo ?? runtime.demo);
    newState.players.forEach((player) => drawCardsInState(newState, player.id, 4));
    if (newState.demo) applyDemoHand(newState);
    logEvent(newState, "系统", "开局", null, "游戏开始，每名玩家获得 4 张手牌。");
    setState(newState);
    console.info("[ThreeKingdomsGame] startup", {
      version: BUILD_VERSION,
      status: gameState.status,
      players: gameState.players.length,
      deck: gameState.deck.length,
      phase: gameState.phase,
      currentPlayerId: gameState.currentPlayerId,
      seed: gameState.seed,
    });
    renderApp(gameState);
    if (!getCurrentPlayer().isHuman) scheduleAiTurn();
    return result(true, "游戏开始。", [], { status: gameState.status, deck: gameState.deck.length });
  }

  // queries
  function getCurrentPlayer(state = gameState) {
    return state.players.find((player) => player.id === state.currentPlayerId) || null;
  }

  function getHuman(state = gameState) {
    return state.players.find((player) => player.isHuman) || null;
  }

  function getPlayer(playerId, state = gameState) {
    return state.players.find((player) => player.id === playerId) || null;
  }

  function getCard(player, cardId) {
    return player?.hand.find((card) => card.id === cardId) || null;
  }

  function getLord(state = gameState) {
    return state.players.find((player) => player.role === Role.LORD) || null;
  }

  function livingPlayers(state = gameState) {
    return state.players.filter((player) => player.alive);
  }

  function isState(value) {
    return Boolean(value && Array.isArray(value.players) && Array.isArray(value.deck) && "status" in value);
  }

  // rules
  function result(ok, message, events = [], statePatch = {}) {
    return { ok, message, events, statePatch };
  }

  function logEvent(state, actor, action, target, outcome, cardName = null) {
    const phase = PhaseLabel[state.phase] || "流程";
    const actorPlayer = state.players.find((player) => player.id === actor || player.name === actor);
    const targetPlayer = state.players.find((player) => player.id === target || player.name === target);
    const event = {
      id: `log-${Date.now()}-${state.logs.length}-${Math.floor((state.rng || Math.random)() * 100000)}`,
      round: state.round,
      phase: state.phase,
      actorId: actorPlayer?.id || null,
      actorName: actorPlayer?.name || actor,
      action,
      targetId: targetPlayer?.id || null,
      targetName: targetPlayer?.name || target || null,
      cardName,
      result: outcome,
      timestamp: new Date().toISOString(),
    };
    event.text = formatLog(event);
    state.logs.unshift(event);
    state.logs = state.logs.slice(0, 100);
    return event;
  }

  function drawCardsInState(state, playerId, count) {
    const player = getPlayer(playerId, state);
    if (!player || !player.alive) return result(false, "摸牌失败：玩家不存在或已死亡。");
    const drawn = [];
    for (let i = 0; i < count; i += 1) {
      if (!state.deck.length && state.discardPile.length) {
        state.deck = shuffleDeck(state.discardPile, state.rng);
        state.discardPile = [];
        logEvent(state, "系统", "洗牌", null, "弃牌堆洗回牌堆。");
      }
      if (!state.deck.length) {
        const event = logEvent(state, "系统", "摸牌失败", null, "牌堆和弃牌堆都为空。");
        return result(false, "牌堆和弃牌堆都为空。", [event], { drawn: drawn.length });
      }
      const card = state.deck.pop();
      player.hand.push(card);
      drawn.push(card);
    }
    return result(true, `${player.name} 摸了 ${drawn.length} 张牌。`, [], { drawn: drawn.length });
  }

  function drawCards(stateOrPlayerId, playerIdOrCount, maybeCount) {
    const state = isState(stateOrPlayerId) ? stateOrPlayerId : gameState;
    const playerId = isState(stateOrPlayerId) ? playerIdOrCount : stateOrPlayerId;
    const count = isState(stateOrPlayerId) ? maybeCount : playerIdOrCount;
    const before = state.logs.length;
    const drawResult = drawCardsInState(state, playerId, count);
    const player = getPlayer(playerId, state);
    if (drawResult.ok) logEvent(state, player.name, "摸牌", null, `摸了 ${drawResult.statePatch.drawn} 张牌。`);
    if (state === gameState) renderApp(gameState);
    return { ...drawResult, events: state.logs.slice(0, state.logs.length - before) };
  }

  function advancePhase(state = gameState) {
    if (state.status !== GameStatus.PLAYING) return result(false, "游戏未开始。");
    const current = getCurrentPlayer(state);
    if (!current) return result(false, "当前玩家不存在。");
    if (state.phase === Phase.PREPARE) {
      state.phase = Phase.DRAW;
      state.actionPoints = 0;
      drawCardsInState(state, current.id, 2);
      logEvent(state, current.name, "进入摸牌阶段", null, "摸了 2 张牌。");
    } else if (state.phase === Phase.DRAW) {
      state.phase = Phase.PLAY;
      state.actionPoints = 1;
    } else if (state.phase === Phase.PLAY) {
      state.phase = Phase.DISCARD;
      state.actionPoints = 0;
    } else if (state.phase === Phase.DISCARD) {
      discardDownToHp(state, current.id);
      state.phase = Phase.END;
      state.actionPoints = 0;
    } else if (state.phase === Phase.END) {
      moveToNextPlayer(state);
    }
    checkVictory(state);
    if (state === gameState) {
      renderApp(gameState);
      if (gameState.status === GameStatus.PLAYING && !getCurrentPlayer(gameState).isHuman) scheduleAiTurn();
    }
    return result(true, `阶段推进至 ${PhaseLabel[state.phase] || state.phase}。`, [], { phase: state.phase });
  }

  function moveToNextPlayer(state = gameState) {
    const alive = livingPlayers(state);
    if (!alive.length) return;
    const currentIndex = state.players.findIndex((player) => player.id === state.currentPlayerId);
    let nextIndex = currentIndex;
    for (let i = 0; i < state.players.length; i += 1) {
      nextIndex = (nextIndex + 1) % state.players.length;
      if (nextIndex === 0) state.round += 1;
      if (state.players[nextIndex].alive) {
        state.currentPlayerId = state.players[nextIndex].id;
        state.phase = Phase.PREPARE;
        state.actionPoints = 1;
        state.selectedCardId = null;
        state.pendingTargetCardId = null;
        logEvent(state, state.players[nextIndex].name, "回合开始", null, "进入准备阶段。");
        return;
      }
    }
  }

  function canUseCard(player, card, state = gameState) {
    if (state.status !== GameStatus.PLAYING) return { ok: false, reason: "游戏未开始" };
    if (!player || player.id !== state.currentPlayerId) return { ok: false, reason: "不是当前角色" };
    if (!card) return { ok: false, reason: "手牌不存在" };
    if (state.phase !== Phase.PLAY) return { ok: false, reason: "当前不是你的出牌阶段" };
    if (card.passive) return { ok: false, reason: "闪不能主动使用" };
    if (card.needsTarget && !getLegalTargets(state, player.id, card.id).length) return { ok: false, reason: "没有合法目标" };
    if (card.needsTarget && !state.pendingTargetCardId) return { ok: true, reason: "这张牌需要目标" };
    if (card.key === CardKey.TAO && player.hp >= player.maxHp) return { ok: false, reason: "桃只能在受伤时使用" };
    return { ok: true, reason: "可使用" };
  }

  function getLegalTargets(state, playerId, cardId) {
    const player = getPlayer(playerId, state);
    const card = getCard(player, cardId);
    if (!player || !card || !card.needsTarget) return [];
    return state.players.filter((target) => {
      if (!target.alive || target.id === player.id) return false;
      if ([CardKey.DISMANTLE, CardKey.STEAL].includes(card.key) && !target.hand.length) return false;
      return true;
    });
  }

  function getPlayableCards(state, playerId) {
    const player = getPlayer(playerId, state);
    if (!player) return [];
    return player.hand
      .map((card) => ({ card, ...canUseCard(player, card, state) }))
      .filter((item) => item.ok);
  }

  function useCard(stateOrPlayerId, playerIdOrCardId, cardIdOrTargetId = null, maybeTargetId = null) {
    const state = isState(stateOrPlayerId) ? stateOrPlayerId : gameState;
    const playerId = isState(stateOrPlayerId) ? playerIdOrCardId : stateOrPlayerId;
    const cardId = isState(stateOrPlayerId) ? cardIdOrTargetId : playerIdOrCardId;
    const targetId = isState(stateOrPlayerId) ? maybeTargetId : cardIdOrTargetId;
    const player = getPlayer(playerId, state);
    const card = getCard(player, cardId);
    const permission = canUseCard(player, card, state);
    if (!permission.ok) return result(false, permission.reason);
    if (card.needsTarget && !targetId) {
      state.pendingTargetCardId = card.id;
      if (state === gameState) renderApp(gameState);
      return result(false, "请选择一名目标。", [], { pendingTargetCardId: card.id });
    }
    const target = targetId ? getPlayer(targetId, state) : null;
    if (card.needsTarget && !getLegalTargets(state, player.id, card.id).some((item) => item.id === target?.id)) return result(false, "目标不合法。");
    removeCard(player, card);
    state.lastCard = card;
    let actionResult = result(true, `使用【${card.name}】。`);
    if (card.key === CardKey.SHA) actionResult = resolveSha(state, player, target, card);
    if (card.key === CardKey.TAO) actionResult = heal(state, player.id, 1, card);
    if (card.key === CardKey.HARVEST) actionResult = drawCards(state, player.id, 2);
    if (card.key === CardKey.DISMANTLE) actionResult = dismantle(state, player, target, card);
    if (card.key === CardKey.STEAL) actionResult = steal(state, player, target, card);
    if (card.key === CardKey.DUEL) actionResult = duel(state, player, target, card);
    state.discardPile.push(card);
    state.selectedCardId = null;
    state.pendingTargetCardId = null;
    if (state.phase === Phase.PLAY && state.actionPoints > 0) state.actionPoints -= 1;
    checkVictory(state);
    if (state === gameState) renderApp(gameState);
    return actionResult;
  }

  function resolveSha(state, source, target, card) {
    const shan = target.hand.find((item) => item.key === CardKey.SHAN);
    if (shan) {
      removeCard(target, shan);
      state.discardPile.push(shan);
      const event = logEvent(state, source.name, `使用【${card.name}】`, target.name, `${target.name} 打出【闪】，伤害被抵消。`, card.name);
      return result(true, "伤害被闪抵消。", [event]);
    }
    const damageResult = damage(state, source.id, target.id, 1, card);
    logEvent(state, source.name, `使用【${card.name}】`, target.name, `${target.name} 受到 1 点伤害。`, card.name);
    return damageResult;
  }

  function heal(stateOrPlayerId, playerIdOrAmount, amountOrCard, maybeCard = null) {
    const state = isState(stateOrPlayerId) ? stateOrPlayerId : gameState;
    const playerId = isState(stateOrPlayerId) ? playerIdOrAmount : stateOrPlayerId;
    const amount = isState(stateOrPlayerId) ? amountOrCard : playerIdOrAmount;
    const card = isState(stateOrPlayerId) ? maybeCard : amountOrCard || null;
    const player = getPlayer(playerId, state);
    if (!player || !player.alive) return result(false, "回复失败。");
    const before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + amount);
    const event = logEvent(state, player.name, card ? `使用【${card.name}】` : "回复", null, `体力恢复至 ${player.hp}/${player.maxHp}。`, card?.name || null);
    return result(true, `${player.name} 回复 ${player.hp - before} 点体力。`, [event], { hp: player.hp });
  }

  function dismantle(state, source, target, card) {
    if (!target.hand.length) {
      const event = logEvent(state, source.name, `使用【${card.name}】`, target.name, "目标没有手牌可弃。", card.name);
      return result(false, "目标没有手牌。", [event]);
    }
    const index = Math.floor(state.rng() * target.hand.length);
    const discarded = target.hand.splice(index, 1)[0];
    state.discardPile.push(discarded);
    const event = logEvent(state, source.name, `使用【${card.name}】`, target.name, `弃置 ${target.name} 一张手牌。`, card.name);
    return result(true, "弃置目标一张手牌。", [event]);
  }

  function steal(state, source, target, card) {
    if (!target.hand.length) {
      const event = logEvent(state, source.name, `使用【${card.name}】`, target.name, "目标没有手牌可获得。", card.name);
      return result(false, "目标没有手牌。", [event]);
    }
    const index = Math.floor(state.rng() * target.hand.length);
    const stolen = target.hand.splice(index, 1)[0];
    source.hand.push(stolen);
    const event = logEvent(state, source.name, `使用【${card.name}】`, target.name, `获得 ${target.name} 一张手牌。`, card.name);
    return result(true, "获得目标一张手牌。", [event]);
  }

  function duel(state, source, target, card) {
    let attacker = target;
    let defender = source;
    for (let i = 0; i < 12; i += 1) {
      const sha = attacker.hand.find((item) => item.key === CardKey.SHA);
      if (!sha) {
        logEvent(state, source.name, `使用【${card.name}】`, target.name, `${attacker.name} 决斗失败。`, card.name);
        return damage(state, defender.id, attacker.id, 1, card);
      }
      removeCard(attacker, sha);
      state.discardPile.push(sha);
      logEvent(state, attacker.name, "决斗响应【杀】", defender.name, `${attacker.name} 打出一张【杀】。`, "杀");
      [attacker, defender] = [defender, attacker];
    }
    const event = logEvent(state, source.name, `使用【${card.name}】`, target.name, "双方久战不下，决斗结束。", card.name);
    return result(true, "决斗平息。", [event]);
  }

  function damage(stateOrSourceId, sourceIdOrTargetId, targetIdOrAmount, amountOrCard, maybeCard = null) {
    const state = isState(stateOrSourceId) ? stateOrSourceId : gameState;
    const sourceId = isState(stateOrSourceId) ? sourceIdOrTargetId : stateOrSourceId;
    const targetId = isState(stateOrSourceId) ? targetIdOrAmount : sourceIdOrTargetId;
    const amount = isState(stateOrSourceId) ? amountOrCard : targetIdOrAmount;
    const card = isState(stateOrSourceId) ? maybeCard : amountOrCard || null;
    const source = getPlayer(sourceId, state);
    const target = getPlayer(targetId, state);
    if (!target || !target.alive) return result(false, "伤害目标不存在。");
    target.hp -= amount;
    const event = logEvent(state, source?.name || "战场", card ? `造成【${card.name}】伤害` : "造成伤害", target.name, `${target.name} 体力为 ${Math.max(target.hp, 0)}/${target.maxHp}。`, card?.name || null);
    if (target.hp <= 0) handleDying(state, target, source);
    checkVictory(state);
    return result(true, "造成伤害。", [event], { hp: target.hp });
  }

  function handleDying(state, target, source) {
    const peach = target.hand.find((card) => card.key === CardKey.TAO);
    if (peach) {
      removeCard(target, peach);
      state.discardPile.push(peach);
      target.hp = 1;
      logEvent(state, target.name, "自动使用【桃】", null, "濒死自救成功。", "桃");
      return;
    }
    killPlayer(state, target.id, source?.id || null);
  }

  function discardRandomCard(state, playerId) {
    const player = getPlayer(playerId, state);
    if (!player || !player.hand.length) return result(false, "没有可弃置的手牌。");
    const index = Math.floor(state.rng() * player.hand.length);
    const [card] = player.hand.splice(index, 1);
    state.discardPile.push(card);
    return result(true, "弃置一张随机手牌。", [], { cardId: card.id });
  }

  function discardDownToHp(stateOrPlayerId, maybePlayerId) {
    const state = isState(stateOrPlayerId) ? stateOrPlayerId : gameState;
    const playerId = isState(stateOrPlayerId) ? maybePlayerId : stateOrPlayerId;
    const player = getPlayer(playerId, state);
    if (!player) return result(false, "玩家不存在。");
    let count = 0;
    while (player.hand.length > Math.max(player.hp, 0)) {
      discardRandomCard(state, player.id);
      count += 1;
    }
    if (count) logEvent(state, player.name, "弃牌", null, `弃置 ${count} 张牌至体力上限。`);
    return result(true, `弃置 ${count} 张牌。`, [], { discarded: count });
  }

  function killPlayer(state, playerId, sourceId = null) {
    const player = getPlayer(playerId, state);
    if (!player || !player.alive) return result(false, "玩家不存在或已经死亡。");
    player.hp = 0;
    player.alive = false;
    player.revealedRole = true;
    player.killedBy = sourceId;
    state.discardPile.push(...player.hand);
    player.hand = [];
    const source = getPlayer(sourceId, state);
    const event = logEvent(state, source?.name || "战场", "击败", player.name, `${player.name} 死亡，身份公开为【${player.role}】。`);
    return result(true, "玩家死亡。", [event]);
  }

  function checkVictory(state = gameState) {
    if (state.status !== GameStatus.PLAYING) return false;
    const lord = getLord(state);
    const traitor = state.players.find((player) => player.role === Role.TRAITOR);
    const rebelsAlive = state.players.some((player) => player.role === Role.REBEL && player.alive);
    const traitorAlive = traitor?.alive;
    const alive = livingPlayers(state);
    if (traitorAlive && alive.length === 1 && alive[0].id === traitor.id) {
      finishGame(state, "内奸");
      return true;
    }
    if (!lord?.alive) {
      finishGame(state, lord?.killedBy === traitor?.id ? "内奸" : "反贼");
      return true;
    }
    if (lord.alive && !rebelsAlive && !traitorAlive) {
      finishGame(state, "主公与忠臣");
      return true;
    }
    return false;
  }

  function finishGame(state, winner) {
    state.status = GameStatus.FINISHED;
    state.winner = winner;
    state.actionPoints = 0;
    state.players.forEach((player) => {
      player.revealedRole = true;
    });
    logEvent(state, "系统", "终局", null, `${winner} 胜利。`);
    if (state === gameState) renderApp(gameState);
  }

  function removeCard(player, card) {
    const index = player.hand.findIndex((item) => item.id === card.id);
    if (index >= 0) return player.hand.splice(index, 1)[0];
    return null;
  }

  // AI
  function scheduleAiTurn() {
    if (typeof setTimeout === "undefined") return;
    setTimeout(() => runAiTurn(), 350);
  }

  function runAiTurn() {
    if (gameState.status !== GameStatus.PLAYING) return result(false, "游戏未进行。");
    const player = getCurrentPlayer();
    if (!player || player.isHuman) return result(false, "当前不是 AI。");
    let guard = 0;
    let playActions = 0;
    while (gameState.status === GameStatus.PLAYING && !getCurrentPlayer().isHuman && guard < 20) {
      guard += 1;
      const aiPlayer = getCurrentPlayer();
      if (gameState.phase === Phase.PREPARE) {
        advancePhase();
      } else if (gameState.phase === Phase.DRAW) {
        advancePhase();
      } else if (gameState.phase === Phase.PLAY) {
        if (playActions >= 2) {
          advancePhase();
          continue;
        }
        const acted = aiPlayOne(aiPlayer);
        if (acted) playActions += 1;
        else advancePhase();
      } else if (gameState.phase === Phase.DISCARD || gameState.phase === Phase.END) {
        advancePhase();
      }
    }
    if (guard >= 20) {
      gameState.error = "AI 回合超过 20 步，已强制结束。";
      logEvent(gameState, "系统", "AI 防卡死", null, "AI 回合超过 20 步，强制切换到下一名玩家。");
      console.error(gameState.error);
      moveToNextPlayer();
      renderApp(gameState);
    }
    return result(true, "AI 行动完成。");
  }

  function aiPlayOne(player) {
    const peach = player.hand.find((card) => card.key === CardKey.TAO);
    if (peach && player.hp < player.maxHp) return useCard(player.id, peach.id).ok;
    const harvest = player.hand.find((card) => card.key === CardKey.HARVEST);
    if (harvest) return useCard(player.id, harvest.id).ok;
    const card = player.hand.find((item) => [CardKey.SHA, CardKey.DUEL, CardKey.DISMANTLE, CardKey.STEAL].includes(item.key));
    if (!card) return false;
    const target = chooseAiTarget(player);
    if (!target) return false;
    return useCard(player.id, card.id, target.id).ok;
  }

  function chooseAiTarget(player) {
    const candidates = gameState.players.filter((target) => target.alive && target.id !== player.id);
    if (!candidates.length) return null;
    const lord = getLord();
    if (player.role === Role.REBEL && lord?.alive) return lord;
    if (player.role === Role.LOYALIST || player.role === Role.LORD) {
      const exposed = candidates.find((target) => target.revealedRole && [Role.REBEL, Role.TRAITOR].includes(target.role));
      if (exposed) return exposed;
    }
    if (player.role === Role.TRAITOR) {
      const nonLord = candidates.filter((target) => target.role !== Role.LORD);
      if (nonLord.length) return nonLord.sort((a, b) => a.hp - b.hp)[0];
    }
    return candidates.sort((a, b) => a.hp - b.hp)[0];
  }

  // render
  function renderApp(state = gameState) {
    const validation = validateState(state);
    state.error = validation.ok ? state.error : validation.errors.join("；");
    renderVersion(state);
    renderError(state.error);
    if (!validation.ok) return;
    if (state.status === GameStatus.IDLE) renderIdle(state);
    if (state.status === GameStatus.PLAYING) renderPlaying(state);
    if (state.status === GameStatus.FINISHED) renderFinished(state);
    renderDebug(state);
  }

  function renderIdle() {
    setText("roundNo", 0);
    setText("statusPhase", "未开始");
    setText("statusActor", "未开始");
    setText("deckCount", "未开始");
    setText("discardCount", "未开始");
    setText("deckBadge", "未开始");
    setText("discardBadge", "未开始");
    setText("lastCardName", "未开始");
    setText("phaseLabel", "未开始");
    setText("currentPlayerName", "未开始");
    setText("promptText", "点击“开始游戏”开始一局。");
    setText("statusLastCard", "未开始");
    setText("statusAction", 0);
    setText("actionCount", 0);
    setText("handTitle", "手牌区");
    setText("handCount", "未开始");
    setHtml("players", "");
    setHtml("battleLog", "");
    setHtml("hand", "点击开始游戏开始一局");
    $("#hand")?.classList.add("empty-hand");
    setHidden("newGameBtn", true);
    $(".table")?.classList.add("idle-table");
    $$(".log-panel, .board, .hand-zone").forEach((node) => {
      node.hidden = true;
    });
    hidePlayingOnly();
    setHidden("startGameBtn", false);
    setText("startGameBtn", "开始游戏");
    setHidden("helpBtn", false);
    setHidden("gameOverPanel", true);
  }

  function renderPlaying(state) {
    const current = getCurrentPlayer(state);
    const human = getHuman(state);
    if (!current || !human) return;
    setText("roundNo", state.round);
    setText("statusPhase", PhaseLabel[state.phase]);
    setText("statusActor", current.name);
    setText("deckCount", state.deck.length);
    setText("discardCount", state.discardPile.length);
    setText("deckBadge", state.deck.length);
    setText("discardBadge", state.discardPile.length);
    setText("lastCardName", state.lastCard ? `【${state.lastCard.name}】` : "无");
    setText("phaseLabel", PhaseLabel[state.phase]);
    setText("currentPlayerName", current.name);
    setText("promptText", promptForState(state, current));
    setText("objectiveText", `你的身份：【${human.role}】。目标：${OBJECTIVES[human.role]}`);
    setText("statusLastCard", state.lastCard ? `【${state.lastCard.name}】` : "无");
    setText("statusAction", state.actionPoints);
    setText("actionCount", state.actionPoints);
    setText("handTitle", "你的手牌 / 当前体力");
    setText("handCount", `${human.hand.length} / ${human.hp}`);
    renderPlayers(state);
    renderHand(human);
    renderLogs(state);
    setHidden("newGameBtn", false);
    $(".table")?.classList.remove("idle-table");
    $$(".log-panel, .board, .hand-zone").forEach((node) => {
      node.hidden = false;
    });
    showPlayingOnly(state);
    setHidden("startGameBtn", true);
    setHidden("gameOverPanel", true);
  }

  function renderFinished(state) {
    renderPlaying(state);
    hidePlayingActions();
    setText("statusPhase", "已结束");
    setText("phaseLabel", "已结束");
    setText("promptText", `${state.winner} 胜利。所有身份已公开。`);
    setText("statusAction", 0);
    setText("actionCount", 0);
    setHidden("startGameBtn", false);
    setText("startGameBtn", "再来一局");
    const panel = $("#gameOverPanel");
    if (!panel) return;
    panel.hidden = false;
    panel.innerHTML = `
      <h2>${escapeHtml(state.winner)} 胜利</h2>
      <p>${escapeHtml(state.players.map((player) => `${player.name}：${player.role}，${player.alive ? "存活" : "死亡"}`).join("；"))}</p>
      <ol>${state.logs.slice(0, 8).map((log) => `<li>${escapeHtml(formatLog(log))}</li>`).join("")}</ol>
    `;
  }

  function renderPlayers(state) {
    setHtml(
      "players",
      state.players
        .map((player) => {
          const current = player.id === state.currentPlayerId ? " current-turn" : "";
          const pending = state.pendingTargetCardId && getLegalTargets(state, getHuman(state).id, state.pendingTargetCardId).some((target) => target.id === player.id) ? " targetable" : "";
          const roleLabel = player.revealedRole ? player.role : "身份未明";
          const hearts = Array.from({ length: player.maxHp }, (_, index) => `<span class="dot ${index < player.hp ? "on" : ""}">♥</span>`).join("");
          return `
            <article class="hero ${player.position}${player.isHuman ? " player" : ""}${player.alive ? "" : " defeated"}${current}${pending}" data-id="${player.id}">
              <header class="hero-header">
                <span>${escapeHtml(player.faction)} · ${escapeHtml(player.name)}</span>
                <strong class="hero-hp">${player.hp}</strong>
              </header>
              <div class="portrait" data-glyph="${escapeHtml(player.glyph)}">
                <span class="role-badge">${escapeHtml(roleLabel)}</span>
                <span class="turn-badge">${player.id === state.currentPlayerId ? "当前回合" : player.alive ? "存活" : "死亡"}</span>
              </div>
              <footer class="hero-meta">
                <span>手牌 ${player.hand.length}</span>
                <span class="hp-dots">${hearts}</span>
              </footer>
            </article>
          `;
        })
        .join(""),
    );
    $$(".hero").forEach((node) => node.addEventListener("click", () => selectTarget(node.dataset.id)));
  }

  function promptForState(state, current) {
    if (!current.isHuman) return `${current.name} 正在行动。`;
    if (state.pendingTargetCardId) return "请选择一名目标。";
    if (state.phase === Phase.PREPARE) return "准备阶段：点击“推进阶段”进入摸牌阶段。";
    if (state.phase === Phase.DRAW) return "摸牌阶段：已摸 2 张牌，点击“推进阶段”进入出牌阶段。";
    if (state.phase === Phase.PLAY) return "出牌阶段：选择可用手牌；需要目标的牌会提示选择角色。";
    if (state.phase === Phase.DISCARD) return "弃牌阶段：系统会把手牌弃到当前体力值。";
    if (state.phase === Phase.END) return "结束阶段：点击“推进阶段”切换到下一名存活角色。";
    return "当前局面已初始化。";
  }

  function renderHand(player) {
    const root = $("#hand");
    if (!root) return;
    root.classList.remove("empty-hand");
    root.innerHTML = player.hand
      .map((card) => {
        const permission = canUseCard(player, card, gameState);
        const selected = gameState.selectedCardId === card.id || gameState.pendingTargetCardId === card.id;
        return `
          <button class="card${permission.ok ? "" : " unplayable"}${selected ? " selected" : ""}" data-id="${card.id}" type="button" title="${escapeHtml(permission.reason)}">
            <span class="card-rank"><span>${escapeHtml(card.rank)}</span><span>${escapeHtml(card.suit)}</span></span>
            <span class="card-type">${escapeHtml(card.typeLabel)}</span>
            <span class="card-art">${escapeHtml(card.glyph)}</span>
            <span class="card-name">${escapeHtml(card.name)}</span>
            <span class="card-desc">${escapeHtml(card.desc)}</span>
            <span class="card-hint">${escapeHtml(permission.reason)}</span>
          </button>
        `;
      })
      .join("");
    $$(".card").forEach((node) => node.addEventListener("click", () => selectCard(node.dataset.id)));
  }

  function renderLogs(state) {
    setHtml("battleLog", state.logs.map((log) => `<li>${escapeHtml(formatLog(log))}</li>`).join(""));
  }

  function renderVersion(state) {
    setText("buildVersion", BUILD_VERSION);
    setText("buildTime", BUILD_TIME);
    setText("commitHash", COMMIT_HASH);
    setText("runtimeMode", locationMode());
    setText("seedValue", state.seed || "-");
    setText("debugValue", state.debug ? "on" : "off");
    setText("demoValue", state.demo ? "on" : "off");
  }

  function renderError(error) {
    const banner = $("#diagnosticBanner");
    if (!banner) return;
    banner.hidden = !error;
    banner.textContent = error || "";
  }

  function renderDebug(state) {
    const toggle = $("#debugToggleBtn");
    if (toggle) toggle.hidden = !state.debug;
    const panel = $("#debugPanel");
    const content = $("#debugContent");
    if (panel) panel.hidden = !state.debugPanelOpen;
    if (!panel || !content || !state.debugPanelOpen) return;
    content.innerHTML = `
      <div class="debug-box"><strong>state</strong><br>status: ${state.status}<br>round: ${state.round}<br>phase: ${state.phase || "null"}<br>currentPlayerId: ${state.currentPlayerId || "null"}<br>deck.length: ${state.deck.length}<br>discardPile.length: ${state.discardPile.length}<br>selectedCardId: ${state.selectedCardId || "null"}<br>pendingTargetCardId: ${state.pendingTargetCardId || "null"}<br>winner: ${state.winner || "null"}</div>
      <div class="debug-box"><strong>players</strong><pre>${escapeHtml(JSON.stringify(state.players.map((player) => ({ id: player.id, name: player.name, role: player.role, hp: player.hp, hand: player.hand.length, alive: player.alive })), null, 2))}</pre></div>
      <div class="debug-box"><strong>logs</strong><ol>${state.logs.slice(0, 10).map((log) => `<li>${escapeHtml(formatLog(log))}</li>`).join("")}</ol></div>
    `;
  }

  function hidePlayingOnly() {
    [".objective-card", ".status-card", "#playBtn", "#endTurnBtn", "#copySeedBtn", ".timer"].forEach((selector) => {
      $$(selector).forEach((node) => {
        node.hidden = true;
      });
    });
  }

  function showPlayingOnly(state) {
    [".objective-card", ".status-card", "#copySeedBtn", ".timer"].forEach((selector) => {
      $$(selector).forEach((node) => {
        node.hidden = false;
      });
    });
    const current = getCurrentPlayer(state);
    const humanTurn = current?.isHuman && state.status === GameStatus.PLAYING;
    const selectingTarget = Boolean(state.pendingTargetCardId);
    setHidden("playBtn", !(humanTurn && state.phase === Phase.PLAY && selectingTarget));
    setText("playBtn", selectingTarget ? "取消选择" : "出牌");
    setHidden("endTurnBtn", !humanTurn);
    const labelByPhase = {
      [Phase.PREPARE]: "继续",
      [Phase.DRAW]: "继续",
      [Phase.PLAY]: "结束出牌",
      [Phase.DISCARD]: "自动弃牌",
      [Phase.END]: "结束回合",
    };
    setText("endTurnBtn", labelByPhase[state.phase] || "继续");
  }

  function hidePlayingActions() {
    ["#playBtn", "#endTurnBtn"].forEach((selector) => {
      const node = $(selector);
      if (node) node.hidden = true;
    });
  }

  // events
  function selectCard(cardId) {
    if (gameState.status !== GameStatus.PLAYING) return;
    const human = getHuman();
    const card = getCard(human, cardId);
    const permission = canUseCard(human, card);
    if (!permission.ok) {
      gameState.error = permission.reason;
      renderApp(gameState);
      return;
    }
    gameState.error = null;
    if (card.needsTarget) {
      gameState.selectedCardId = card.id;
      gameState.pendingTargetCardId = card.id;
      renderApp(gameState);
      return;
    }
    useCard(human.id, card.id);
  }

  function selectTarget(targetId) {
    if (!gameState.pendingTargetCardId) return;
    const human = getHuman();
    useCard(human.id, gameState.pendingTargetCardId, targetId);
  }

  function bindEvents() {
    $("#startGameBtn")?.addEventListener("click", () => startGame());
    $("#newGameBtn")?.addEventListener("click", () => startGame());
    $("#helpBtn")?.addEventListener("click", () => $("#helpDialog")?.showModal());
    $("#clearLogBtn")?.addEventListener("click", () => {
      gameState.logs = [];
      renderApp(gameState);
    });
    $("#playBtn")?.addEventListener("click", () => {
      const human = getHuman();
      if (gameState.pendingTargetCardId) {
        gameState.error = null;
        gameState.selectedCardId = null;
        gameState.pendingTargetCardId = null;
        renderApp(gameState);
      } else if (gameState.selectedCardId) {
        useCard(human.id, gameState.selectedCardId);
      }
    });
    $("#endTurnBtn")?.addEventListener("click", () => {
      advancePhase();
    });
    $("#copySeedBtn")?.addEventListener("click", () => {
      const url = reproducibleUrl();
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url);
      gameState.error = `复现链接：${url}`;
      renderApp(gameState);
    });
    $("#debugToggleBtn")?.addEventListener("click", () => {
      gameState.debugPanelOpen = !gameState.debugPanelOpen;
      renderApp(gameState);
    });
    $("#closeDebugBtn")?.addEventListener("click", () => {
      gameState.debugPanelOpen = false;
      renderApp(gameState);
    });
    $("#debugRestartBtn")?.addEventListener("click", () => startGame({ seed: gameState.seed, debug: true, demo: gameState.demo }));
    $("#debugDrawBtn")?.addEventListener("click", () => drawCards(gameState.currentPlayerId, 2));
    $("#debugAdvancePhaseBtn")?.addEventListener("click", () => advancePhase());
    $("#debugNextPlayerBtn")?.addEventListener("click", () => {
      if (gameState.status === GameStatus.PLAYING) {
        moveToNextPlayer();
        renderApp(gameState);
      }
    });
    $("#debugAiStepBtn")?.addEventListener("click", () => runAiTurn());
    $("#debugExportBtn")?.addEventListener("click", () => {
      const field = $("#debugStateJson");
      if (field) field.value = exportState();
    });
    $("#debugImportBtn")?.addEventListener("click", () => {
      const field = $("#debugStateJson");
      importState(field?.value || "");
    });
  }

  // debug
  function exportState() {
    return JSON.stringify({ ...gameState, rng: undefined }, null, 2);
  }

  function importState(text) {
    try {
      const parsed = JSON.parse(text);
      parsed.rng = parsed.seed ? seededRandom(parsed.seed) : Math.random;
      setState(parsed);
      renderApp(gameState);
      return result(true, "导入成功。");
    } catch (error) {
      gameState.error = `导入失败：${error.message}`;
      renderApp(gameState);
      return result(false, gameState.error);
    }
  }

  function reproducibleUrl() {
    if (typeof window === "undefined") return `?seed=${gameState.seed || ""}&debug=1`;
    const url = new URL(window.location.href);
    if (gameState.seed) url.searchParams.set("seed", gameState.seed);
    url.searchParams.set("debug", "1");
    return url.toString();
  }

  function locationMode() {
    if (typeof window === "undefined") return "test";
    return window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1" ? "dev" : "production";
  }

  function resetToIdle() {
    setState(createInitialState());
    renderApp(gameState);
    return gameState;
  }

  function formatLog(log) {
    if (typeof log === "string") return log;
    const phase = PhaseLabel[log.phase] || "流程";
    const target = log.targetName ? ` 对 ${log.targetName}` : "";
    const card = log.cardName ? ` 使用【${log.cardName}】` : "";
    return `第 ${log.round} 轮｜${phase}｜${log.actorName || "系统"}${target}${card ? card : log.action ? ` ${log.action}` : ""}，${log.result}`;
  }

  // DOM helpers
  const $ = (selector) => (typeof document === "undefined" ? null : document.querySelector(selector));
  const $$ = (selector) => (typeof document === "undefined" ? [] : Array.from(document.querySelectorAll(selector)));
  function setText(id, value) {
    const node = $(`#${id}`);
    if (node) node.textContent = value;
  }
  function setHtml(id, value) {
    const node = $(`#${id}`);
    if (node) node.innerHTML = value;
  }
  function setHidden(id, value) {
    const node = $(`#${id}`);
    if (node) node.hidden = value;
  }
  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const api = {
    GameStatus,
    GAME_STATUS,
    Phase,
    PHASES,
    Role,
    CardKey,
    CARD_LIBRARY,
    BUILD_VERSION,
    BUILD_TIME,
    createInitialState,
    validateState,
    createDeck,
    createPlayers,
    shuffleDeck,
    seededRandom,
    startGame,
    advancePhase,
    drawCards,
    heal,
    useCard,
    discardDownToHp,
    damage,
    checkVictory,
    getLegalTargets,
    getPlayableCards,
    discardRandomCard,
    killPlayer,
    runAiTurn,
    renderApp,
    renderIdle,
    renderPlaying,
    renderFinished,
    resetToIdle,
    bindEvents,
    exportState,
    importState,
    get gameState() {
      return gameState;
    },
    helpers: { getCurrentPlayer, getHuman, getPlayer, getCard, logEvent },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
    return;
  }

  global.ThreeKingdomsGame = api;
  document.addEventListener("DOMContentLoaded", () => {
    const options = runtimeOptions();
    const initialState = createInitialState();
    initialState.debug = options.debug;
    initialState.demo = options.demo;
    initialState.seed = options.seed;
    setState(initialState);
    bindEvents();
    if (options.demo) startGame(options);
    else renderApp(gameState);
    console.info("[ThreeKingdomsGame] startup", {
      version: BUILD_VERSION,
      status: gameState.status,
      players: gameState.players.length,
      deck: gameState.deck.length,
      phase: gameState.phase,
      currentPlayerId: gameState.currentPlayerId,
    });
  });
})(typeof window !== "undefined" ? window : globalThis);
