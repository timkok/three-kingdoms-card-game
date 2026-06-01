(function bootstrapGame(global) {
  "use strict";

  const PHASES = {
    READY: "ready",
    PREPARE: "prepare",
    DRAW: "draw",
    PLAY: "play",
    DISCARD: "discard",
    END: "end",
    GAME_OVER: "game-over",
  };

  const PHASE_LABELS = {
    [PHASES.READY]: "待开始",
    [PHASES.PREPARE]: "准备阶段",
    [PHASES.DRAW]: "摸牌阶段",
    [PHASES.PLAY]: "出牌阶段",
    [PHASES.DISCARD]: "弃牌阶段",
    [PHASES.END]: "结束阶段",
    [PHASES.GAME_OVER]: "终局",
  };

  const ROLES = {
    LORD: "主公",
    LOYALIST: "忠臣",
    REBEL: "反贼",
    TRAITOR: "内奸",
  };

  const FACTIONS = {
    SHU: "蜀",
    WEI: "魏",
    WU: "吴",
    QUN: "群",
  };

  const CARD_TYPES = {
    BASIC: "基本牌",
    TRICK: "锦囊牌",
  };

  const CARD_NAMES = {
    SHA: "sha",
    SHAN: "shan",
    TAO: "tao",
    DUEL: "duel",
    DISMANTLE: "dismantle",
    STEAL: "steal",
    HARVEST: "harvest",
  };

  const CARD_LIBRARY = {
    [CARD_NAMES.SHA]: {
      name: "杀",
      typeLabel: CARD_TYPES.BASIC,
      desc: "对一名目标造成 1 点伤害",
      glyph: "杀",
      needsTarget: true,
      countsAction: true,
    },
    [CARD_NAMES.SHAN]: {
      name: "闪",
      typeLabel: CARD_TYPES.BASIC,
      desc: "响应【杀】，不能主动使用",
      glyph: "闪",
      passive: true,
    },
    [CARD_NAMES.TAO]: {
      name: "桃",
      typeLabel: CARD_TYPES.BASIC,
      desc: "回复 1 点体力",
      glyph: "桃",
      needsTarget: false,
    },
    [CARD_NAMES.DUEL]: {
      name: "决斗",
      typeLabel: CARD_TYPES.TRICK,
      desc: "双方依次出【杀】，失败者受伤",
      glyph: "斗",
      needsTarget: true,
      countsAction: true,
    },
    [CARD_NAMES.DISMANTLE]: {
      name: "过河拆桥",
      typeLabel: CARD_TYPES.TRICK,
      desc: "弃置目标一张随机手牌",
      glyph: "拆",
      needsTarget: true,
      countsAction: true,
    },
    [CARD_NAMES.STEAL]: {
      name: "顺手牵羊",
      typeLabel: CARD_TYPES.TRICK,
      desc: "获得目标一张随机手牌",
      glyph: "牵",
      needsTarget: true,
      countsAction: true,
    },
    [CARD_NAMES.HARVEST]: {
      name: "无中生有",
      typeLabel: CARD_TYPES.TRICK,
      desc: "摸 2 张牌",
      glyph: "生",
      needsTarget: false,
      countsAction: false,
    },
  };

  const HERO_POOL = [
    { name: "关羽", faction: FACTIONS.SHU, skill: "武圣", maxHp: 4, glyph: "義" },
    { name: "张飞", faction: FACTIONS.SHU, skill: "咆哮", maxHp: 4, glyph: "勇" },
    { name: "赵云", faction: FACTIONS.SHU, skill: "龙胆", maxHp: 4, glyph: "龍" },
    { name: "曹操", faction: FACTIONS.WEI, skill: "奸雄", maxHp: 4, glyph: "魏" },
    { name: "刘备", faction: FACTIONS.SHU, skill: "仁德", maxHp: 4, glyph: "仁" },
    { name: "孙权", faction: FACTIONS.WU, skill: "制衡", maxHp: 4, glyph: "吴" },
    { name: "貂蝉", faction: FACTIONS.QUN, skill: "离间", maxHp: 3, glyph: "舞" },
    { name: "吕布", faction: FACTIONS.QUN, skill: "无双", maxHp: 4, glyph: "戟" },
  ];

  const OBJECTIVES = {
    [ROLES.LORD]: "消灭反贼和内奸，守住主公。",
    [ROLES.LOYALIST]: "保护主公，消灭反贼和内奸。",
    [ROLES.REBEL]: "击杀主公。",
    [ROLES.TRAITOR]: "先清场，再单挑并击败主公。",
  };

  const positions = ["player", "top", "left", "right"];
  const suits = ["♠", "♥", "♣", "♦"];
  const ranks = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  const defaultRoles = [ROLES.LORD, ROLES.REBEL, ROLES.LOYALIST, ROLES.TRAITOR];
  const maxAiSteps = 8;

  const gameState = {
    players: [],
    deck: [],
    discard: [],
    current: 0,
    round: 1,
    phase: PHASES.READY,
    selectedCardId: null,
    selectedTargetId: null,
    actionPoints: 1,
    lastCard: "未出牌",
    prompt: "点击开始游戏，进入一局简化四人身份局。",
    logs: [],
    gameOver: null,
    busy: false,
    tutorialSeen: false,
  };

  function createDeck() {
    const recipe = [
      [CARD_NAMES.SHA, 24],
      [CARD_NAMES.SHAN, 16],
      [CARD_NAMES.TAO, 10],
      [CARD_NAMES.DUEL, 6],
      [CARD_NAMES.DISMANTLE, 6],
      [CARD_NAMES.STEAL, 6],
      [CARD_NAMES.HARVEST, 6],
    ];
    const cards = [];
    let id = 1;
    recipe.forEach(([key, count]) => {
      for (let i = 0; i < count; i += 1) {
        cards.push({
          id: `card-${id}`,
          key,
          suit: suits[(id - 1) % suits.length],
          rank: ranks[(id - 1) % ranks.length],
          ...CARD_LIBRARY[key],
        });
        id += 1;
      }
    });
    return shuffle(cards);
  }

  function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function createPlayers() {
    const heroOrder = [HERO_POOL[0], ...shuffle(HERO_POOL.slice(1)).slice(0, 3)];
    return heroOrder.map((hero, index) => ({
      id: `p${index}`,
      seat: index,
      isHuman: index === 0,
      name: hero.name,
      faction: hero.faction,
      skill: hero.skill,
      glyph: hero.glyph,
      role: defaultRoles[index],
      maxHp: index === 0 ? hero.maxHp + 1 : hero.maxHp,
      hp: index === 0 ? hero.maxHp + 1 : hero.maxHp,
      hand: [],
      alive: true,
      revealed: index === 0 || defaultRoles[index] === ROLES.LORD,
      position: positions[index],
      attackedLord: false,
      killedBy: null,
    }));
  }

  function resetSelections() {
    gameState.selectedCardId = null;
    gameState.selectedTargetId = null;
  }

  function activePlayer() {
    return gameState.players[gameState.current];
  }

  function getHuman() {
    return gameState.players[0];
  }

  function getLord() {
    return gameState.players.find((player) => player.role === ROLES.LORD);
  }

  function findPlayer(playerId) {
    return gameState.players.find((player) => player.id === playerId);
  }

  function findCard(player, cardId) {
    if (!player || !cardId) return null;
    return player.hand.find((card) => card.id === cardId) || null;
  }

  const rules = {
    startGame() {
      gameState.players = createPlayers();
      gameState.deck = createDeck();
      gameState.discard = [];
      gameState.current = 0;
      gameState.round = 1;
      gameState.phase = PHASES.READY;
      gameState.actionPoints = 1;
      gameState.lastCard = "未出牌";
      gameState.logs = [];
      gameState.gameOver = null;
      gameState.busy = false;
      gameState.prompt = `你的身份是【${getHuman()?.role || ROLES.LORD}】：${OBJECTIVES[ROLES.LORD]}`;
      resetSelections();
      gameState.players.forEach((player) => rules.drawCards(player, 4));
      rules.addLog({
        actor: "系统",
        card: "开局",
        result: `四人身份局开始。你的身份是【${getHuman().role}】，目标：${OBJECTIVES[getHuman().role]}`,
      });
      rules.beginTurn(0);
    },

    beginTurn(index) {
      if (gameState.gameOver) return;
      const player = gameState.players[index];
      if (!player || !player.alive) {
        rules.advanceToNextPlayer();
        return;
      }
      gameState.current = index;
      gameState.actionPoints = 1;
      gameState.phase = PHASES.PREPARE;
      gameState.busy = !player.isHuman;
      resetSelections();
      rules.addLog({
        actor: player.name,
        result: "进入准备阶段。",
      });
      rules.enterDrawPhase();
    },

    enterDrawPhase() {
      const player = activePlayer();
      if (!player || !player.alive || gameState.gameOver) return;
      gameState.phase = PHASES.DRAW;
      rules.drawCards(player, 2);
      rules.addLog({
        actor: player.name,
        result: "摸 2 张牌。",
      });
      gameState.phase = PHASES.PLAY;
      gameState.prompt = player.isHuman ? "出牌阶段：选择一张可用手牌。" : `${player.name} 正在行动。`;
      render.update();
      if (!player.isHuman) {
        global.setTimeout(() => ai.takeTurn(player), 450);
      }
    },

    drawCards(player, count) {
      if (!player || !player.alive) return [];
      const drawn = [];
      for (let i = 0; i < count; i += 1) {
        if (!gameState.deck.length) {
          rules.reshuffleDiscard();
        }
        const card = gameState.deck.pop();
        if (!card) break;
        player.hand.push(card);
        drawn.push(card);
      }
      return drawn;
    },

    reshuffleDiscard() {
      if (!gameState.discard.length) return;
      gameState.deck = shuffle(gameState.discard);
      gameState.discard = [];
      rules.addLog({
        actor: "系统",
        card: "洗牌",
        result: "牌堆耗尽，弃牌堆已洗回牌堆。",
      });
    },

    canUseCard(player, card) {
      if (!player || !card) return { ok: false, reason: "手牌不存在" };
      if (gameState.gameOver) return { ok: false, reason: "游戏已经结束" };
      if (!player.alive) return { ok: false, reason: "角色已死亡" };
      if (activePlayer()?.id !== player.id) return { ok: false, reason: "还没轮到该角色" };
      if (gameState.phase !== PHASES.PLAY) return { ok: false, reason: "当前不是出牌阶段" };
      if (card.passive) return { ok: false, reason: "闪不能主动使用" };
      if (card.countsAction && gameState.actionPoints <= 0) return { ok: false, reason: `${card.name}本回合行动值不足` };
      if (card.key === CARD_NAMES.TAO && player.hp >= player.maxHp) return { ok: false, reason: "桃只能在未满血时使用" };
      if (card.needsTarget && !rules.legalTargets(player, card).length) return { ok: false, reason: "没有合法目标" };
      return { ok: true, reason: "" };
    },

    legalTargets(player, card) {
      if (!player || !card || !card.needsTarget) return [];
      return gameState.players.filter((target) => target.alive && target.id !== player.id);
    },

    useCard(player, card, target) {
      const permission = rules.canUseCard(player, card);
      if (!permission.ok) {
        gameState.prompt = permission.reason;
        return false;
      }
      if (card.needsTarget && (!target || !target.alive || target.id === player.id)) {
        gameState.prompt = "请选择一名目标。";
        return false;
      }
      removeCard(player, card);
      gameState.lastCard = `【${card.name}】`;
      rules.resolveCard(player, card, target || null);
      gameState.discard.push(card);
      if (card.countsAction) gameState.actionPoints = Math.max(0, gameState.actionPoints - 1);
      resetSelections();
      rules.checkVictory();
      if (!gameState.gameOver) {
        gameState.prompt = player.isHuman ? "可以继续使用非行动牌，或结束出牌阶段。" : `${player.name} 行动完成。`;
      }
      render.update();
      return true;
    },

    resolveCard(player, card, target) {
      if (target?.role === ROLES.LORD && player.role !== ROLES.LORD) {
        player.attackedLord = true;
      }
      if (card.key === CARD_NAMES.TAO) {
        const before = player.hp;
        player.hp = Math.min(player.maxHp, player.hp + 1);
        rules.addLog({
          actor: player.name,
          card: card.name,
          result: `体力从 ${before}/${player.maxHp} 恢复至 ${player.hp}/${player.maxHp}。`,
        });
        return;
      }
      if (card.key === CARD_NAMES.HARVEST) {
        const drawn = rules.drawCards(player, 2);
        rules.addLog({
          actor: player.name,
          card: card.name,
          result: `摸了 ${drawn.length} 张牌。`,
        });
        return;
      }
      if (!target || !target.alive) {
        rules.addLog({
          actor: player.name,
          card: card.name,
          result: "目标无效，卡牌没有产生效果。",
        });
        return;
      }
      if (card.key === CARD_NAMES.SHA) {
        const dodge = firstCardOf(target, CARD_NAMES.SHAN);
        if (dodge) {
          removeCard(target, dodge);
          gameState.discard.push(dodge);
          rules.addLog({
            actor: player.name,
            card: card.name,
            target: target.name,
            result: `${target.name} 打出【闪】，伤害被抵消。`,
          });
        } else {
          rules.addLog({
            actor: player.name,
            card: card.name,
            target: target.name,
            result: `${target.name} 未打出【闪】。`,
          });
          rules.damage(target, 1, player, card.name);
        }
      }
      if (card.key === CARD_NAMES.DUEL) {
        rules.resolveDuel(player, target, card);
      }
      if (card.key === CARD_NAMES.DISMANTLE) {
        const discarded = takeRandomCard(target);
        if (discarded) gameState.discard.push(discarded);
        rules.addLog({
          actor: player.name,
          card: card.name,
          target: target.name,
          result: discarded ? `弃置了 ${target.name} 一张手牌。` : `${target.name} 没有手牌可弃置。`,
        });
      }
      if (card.key === CARD_NAMES.STEAL) {
        const stolen = takeRandomCard(target);
        if (stolen) player.hand.push(stolen);
        rules.addLog({
          actor: player.name,
          card: card.name,
          target: target.name,
          result: stolen ? `获得了 ${target.name} 一张手牌。` : `${target.name} 没有手牌可获得。`,
        });
      }
    },

    resolveDuel(player, target, card) {
      let challenger = target;
      let defender = player;
      let exchanges = 0;
      while (exchanges < 12) {
        const response = firstCardOf(challenger, CARD_NAMES.SHA);
        if (!response) {
          rules.addLog({
            actor: player.name,
            card: card.name,
            target: target.name,
            result: `${challenger.name} 未能打出【杀】，决斗失败。`,
          });
          rules.damage(challenger, 1, defender, card.name);
          return;
        }
        removeCard(challenger, response);
        gameState.discard.push(response);
        [challenger, defender] = [defender, challenger];
        exchanges += 1;
      }
      rules.addLog({
        actor: player.name,
        card: card.name,
        target: target.name,
        result: "双方久战不下，决斗平息。",
      });
    },

    damage(target, amount, source, cardName) {
      if (!target || !target.alive) return;
      target.hp -= amount;
      rules.addLog({
        actor: source.name,
        card: cardName,
        target: target.name,
        result: `${target.name} 受到 ${amount} 点伤害，体力为 ${Math.max(target.hp, 0)}/${target.maxHp}。`,
      });
      if (target.hp <= 0) {
        rules.trySaveDying(target, source);
      }
      rules.checkVictory();
    },

    trySaveDying(target, source) {
      const peach = firstCardOf(target, CARD_NAMES.TAO);
      if (peach) {
        removeCard(target, peach);
        gameState.discard.push(peach);
        target.hp = 1;
        rules.addLog({
          actor: target.name,
          card: "桃",
          result: `濒死自救成功，体力恢复至 1/${target.maxHp}。`,
        });
        return true;
      }
      rules.killPlayer(target, source);
      return false;
    },

    killPlayer(target, source) {
      target.hp = 0;
      target.alive = false;
      target.revealed = true;
      target.killedBy = source?.id || null;
      gameState.discard.push(...target.hand);
      target.hand = [];
      rules.addLog({
        actor: source?.name || "战场",
        target: target.name,
        result: `${target.name} 阵亡，身份公开为【${target.role}】。`,
      });
      if (source?.alive) {
        rules.drawCards(source, 1);
        rules.addLog({
          actor: source.name,
          result: "击败角色后摸 1 张牌。",
        });
      }
    },

    enterDiscardPhase() {
      const player = activePlayer();
      if (!player || gameState.gameOver) return;
      gameState.phase = PHASES.DISCARD;
      resetSelections();
      const overflow = Math.max(0, player.hand.length - player.hp);
      if (overflow > 0) {
        gameState.prompt = `${player.name} 需要弃置 ${overflow} 张手牌。`;
      } else {
        rules.addLog({
          actor: player.name,
          result: "无需弃牌。",
        });
        rules.endTurn();
        return;
      }
      render.update();
    },

    discardFromHand(player, card) {
      if (!player || !card || activePlayer()?.id !== player.id || gameState.phase !== PHASES.DISCARD) return false;
      removeCard(player, card);
      gameState.discard.push(card);
      rules.addLog({
        actor: player.name,
        card: "弃牌",
        result: `弃置【${card.name}】。`,
      });
      if (player.hand.length <= player.hp) {
        rules.endTurn();
      } else {
        gameState.prompt = `${player.name} 还需要弃置 ${player.hand.length - player.hp} 张手牌。`;
        render.update();
      }
      return true;
    },

    endTurn() {
      if (gameState.gameOver) return;
      const player = activePlayer();
      gameState.phase = PHASES.END;
      rules.addLog({
        actor: player.name,
        result: "结束回合。",
      });
      rules.advanceToNextPlayer();
    },

    advanceToNextPlayer() {
      if (rules.checkVictory()) return;
      resetSelections();
      let next = gameState.current;
      for (let i = 0; i < gameState.players.length; i += 1) {
        next = (next + 1) % gameState.players.length;
        if (next === 0) gameState.round += 1;
        if (gameState.players[next].alive) {
          rules.beginTurn(next);
          return;
        }
      }
    },

    checkVictory() {
      const lord = getLord();
      const alive = gameState.players.filter((player) => player.alive);
      const traitor = gameState.players.find((player) => player.role === ROLES.TRAITOR);
      const rebelsAlive = alive.some((player) => player.role === ROLES.REBEL);
      const traitorAlive = traitor?.alive;
      const nonLordNonTraitorAlive = alive.some((player) => player.role !== ROLES.LORD && player.role !== ROLES.TRAITOR);
      if (gameState.gameOver) return true;
      if (!lord?.alive) {
        const traitorSolo = alive.length === 1 && alive[0].role === ROLES.TRAITOR && traitor?.killedBy !== null;
        const winner = traitorSolo ? ROLES.TRAITOR : ROLES.REBEL;
        gameState.gameOver = {
          winner,
          title: traitorSolo ? "内奸胜利" : "反贼胜利",
          summary: traitorSolo ? "内奸清场后击败主公，成为唯一存活者。" : "主公阵亡，反贼阵营获胜。",
        };
      } else if (!rebelsAlive && !traitorAlive) {
        gameState.gameOver = {
          winner: "主忠",
          title: "主公与忠臣胜利",
          summary: "反贼与内奸全部阵亡，主公仍然存活。",
        };
      } else if (lord.alive && traitorAlive && alive.length === 2 && !nonLordNonTraitorAlive) {
        gameState.prompt = "内奸已进入单挑局面：击败主公即可获胜。";
      }
      if (gameState.gameOver) {
        gameState.phase = PHASES.GAME_OVER;
        gameState.busy = true;
        resetSelections();
        gameState.players.forEach((player) => {
          player.revealed = true;
        });
        rules.addLog({
          actor: "系统",
          card: "终局",
          result: `${gameState.gameOver.title}：${gameState.gameOver.summary}`,
        });
        render.update();
        return true;
      }
      return false;
    },

    addLog(entry) {
      const round = `第 ${gameState.round} 轮`;
      const phase = PHASE_LABELS[gameState.phase] || "流程";
      const actor = entry.actor || activePlayer()?.name || "系统";
      const card = entry.card ? `｜${actor} 使用【${entry.card}】` : `｜${actor}`;
      const target = entry.target ? ` 对 ${entry.target}` : "";
      const result = entry.result ? `，${entry.result}` : "。";
      const text = `${round}｜${phase}${card}${target}${result}`;
      gameState.logs.unshift({ ...entry, text });
      gameState.logs = gameState.logs.slice(0, 80);
    },
  };

  const ai = {
    takeTurn(player) {
      if (!player || !player.alive || gameState.gameOver) return;
      let steps = 0;
      while (gameState.phase === PHASES.PLAY && activePlayer()?.id === player.id && steps < maxAiSteps) {
        const decision = ai.choosePlay(player);
        if (!decision) break;
        const used = rules.useCard(player, decision.card, decision.target);
        if (!used) break;
        steps += 1;
        if (gameState.gameOver) return;
      }
      if (!gameState.gameOver && activePlayer()?.id === player.id) {
        ai.discardDown(player);
      }
    },

    choosePlay(player) {
      const playable = player.hand
        .map((card) => ({ card, permission: rules.canUseCard(player, card) }))
        .filter((item) => item.permission.ok)
        .map((item) => item.card);
      const peach = playable.find((card) => card.key === CARD_NAMES.TAO);
      if (peach && player.hp < Math.min(2, player.maxHp)) return { card: peach, target: null };
      const harvest = playable.find((card) => card.key === CARD_NAMES.HARVEST);
      if (harvest) return { card: harvest, target: null };
      const attackCard = playable.find((card) => card.key === CARD_NAMES.SHA || card.key === CARD_NAMES.DUEL);
      if (attackCard) return { card: attackCard, target: ai.chooseTarget(player, attackCard) };
      const trickCard = playable.find((card) => card.key === CARD_NAMES.STEAL || card.key === CARD_NAMES.DISMANTLE);
      if (trickCard) return { card: trickCard, target: ai.chooseTarget(player, trickCard) };
      if (peach) return { card: peach, target: null };
      return null;
    },

    chooseTarget(player, card) {
      const targets = rules.legalTargets(player, card);
      if (!targets.length) return null;
      return targets
        .map((target) => ({ target, score: ai.threatScore(player, target) }))
        .sort((a, b) => b.score - a.score)[0].target;
    },

    threatScore(player, target) {
      let score = 10 - target.hp;
      if (player.role === ROLES.REBEL && target.role === ROLES.LORD) score += 40;
      if (player.role === ROLES.LOYALIST) {
        if (target.role === ROLES.LORD) score -= 100;
        if (target.revealed && (target.role === ROLES.REBEL || target.role === ROLES.TRAITOR)) score += 28;
        if (target.attackedLord) score += 16;
      }
      if (player.role === ROLES.TRAITOR) {
        const alive = gameState.players.filter((item) => item.alive);
        if (target.role === ROLES.LORD && alive.length > 2) score -= 18;
        if (target.role !== ROLES.LORD && target.hp <= 2) score += 18;
        if (target.attackedLord) score += 8;
      }
      if (player.role === ROLES.LORD) {
        if (target.revealed && target.role === ROLES.LOYALIST) score -= 100;
        if (target.attackedLord) score += 18;
        if (target.revealed && target.role !== ROLES.LOYALIST) score += 20;
      }
      return score;
    },

    discardDown(player) {
      rules.enterDiscardPhase();
      let guard = 0;
      while (!gameState.gameOver && gameState.phase === PHASES.DISCARD && player.hand.length > player.hp && guard < 20) {
        const candidate = ai.lowestValueCard(player);
        rules.discardFromHand(player, candidate);
        guard += 1;
      }
      if (!gameState.gameOver && activePlayer()?.id === player.id && gameState.phase !== PHASES.GAME_OVER) {
        rules.endTurn();
      }
    },

    lowestValueCard(player) {
      const values = {
        [CARD_NAMES.SHAN]: player.hp <= 2 ? 7 : 2,
        [CARD_NAMES.SHA]: 4,
        [CARD_NAMES.TAO]: player.hp < player.maxHp ? 8 : 5,
        [CARD_NAMES.HARVEST]: 6,
        [CARD_NAMES.DUEL]: 4,
        [CARD_NAMES.DISMANTLE]: 3,
        [CARD_NAMES.STEAL]: 3,
      };
      return [...player.hand].sort((a, b) => (values[a.key] || 0) - (values[b.key] || 0))[0];
    },
  };

  function firstCardOf(player, key) {
    return player?.hand.find((card) => card.key === key) || null;
  }

  function removeCard(player, card) {
    if (!player || !card) return null;
    const index = player.hand.findIndex((item) => item.id === card.id);
    if (index === -1) return null;
    return player.hand.splice(index, 1)[0];
  }

  function takeRandomCard(player) {
    if (!player?.hand.length) return null;
    const index = Math.floor(Math.random() * player.hand.length);
    return player.hand.splice(index, 1)[0];
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getRoleLabel(player) {
    if (!player) return "未知";
    if (player.revealed || player.isHuman || player.role === ROLES.LORD) return player.role;
    return "身份未明";
  }

  function cardReason(player, card) {
    const result = rules.canUseCard(player, card);
    return result.ok ? "可使用" : result.reason;
  }

  const render = {
    update() {
      if (typeof document === "undefined") return;
      const player = activePlayer() || {};
      const human = getHuman() || { hand: [], hp: 0, maxHp: 0, role: ROLES.LORD };
      render.players();
      render.hand();
      render.logs();
      render.gameOver();
      setText("roundNo", gameState.round);
      setText("deckCount", gameState.deck.length);
      setText("discardCount", gameState.discard.length);
      setText("deckBadge", gameState.deck.length);
      setText("discardBadge", gameState.discard.length);
      setText("currentPlayerName", player.name || "未开始");
      setText("phaseLabel", PHASE_LABELS[gameState.phase] || "流程");
      setText("actionCount", gameState.actionPoints);
      setText("handCount", `${human.hand.length} / ${Math.max(human.hp, 0)}`);
      setText("promptText", gameState.prompt);
      setText("lastCardName", gameState.lastCard);
      setText("objectiveText", `你的身份：【${human.role}】。目标：${OBJECTIVES[human.role] || ""}`);
      setText("statusPhase", PHASE_LABELS[gameState.phase] || "流程");
      setText("statusActor", player.name || "未开始");
      setText("statusLastCard", gameState.lastCard);
      setText("statusAction", gameState.actionPoints);
      const playButton = document.querySelector("#playBtn");
      const endButton = document.querySelector("#endTurnBtn");
      const startButton = document.querySelector("#startGameBtn");
      if (startButton) {
        startButton.textContent = gameState.phase === PHASES.READY ? "开始游戏" : "重新开局";
      }
      if (playButton) {
        const selected = findCard(human, gameState.selectedCardId);
        playButton.disabled =
          gameState.busy ||
          gameState.gameOver ||
          gameState.phase !== PHASES.PLAY ||
          activePlayer()?.id !== human.id ||
          !selected ||
          !rules.canUseCard(human, selected).ok ||
          (selected.needsTarget && !gameState.selectedTargetId);
      }
      if (endButton) {
        const needDiscard = gameState.phase === PHASES.DISCARD && human.hand.length > human.hp;
        endButton.disabled = gameState.busy || gameState.gameOver || activePlayer()?.id !== human.id || needDiscard;
        endButton.textContent = gameState.phase === PHASES.PLAY ? "结束出牌" : gameState.phase === PHASES.DISCARD ? "完成弃牌" : "结束阶段";
      }
    },

    players() {
      const root = document.querySelector("#players");
      if (!root) return;
      root.innerHTML = gameState.players
        .map((player) => {
          const dots = Array.from({ length: player.maxHp }, (_, index) => `<span class="dot ${index < player.hp ? "on" : ""}">♥</span>`).join("");
          const selected = gameState.selectedTargetId === player.id ? " selected-target" : "";
          const current = activePlayer()?.id === player.id ? " current-turn" : "";
          const targetable = render.isTargetable(player) ? " targetable" : "";
          return `
            <article class="hero ${player.position}${player.isHuman ? " player" : ""}${player.alive ? "" : " defeated"}${selected}${current}${targetable}" data-id="${player.id}">
              <header class="hero-header">
                <span>${escapeHtml(player.faction)} · ${escapeHtml(player.name)}</span>
                <strong class="hero-hp">${Math.max(player.hp, 0)}</strong>
              </header>
              <div class="portrait" data-glyph="${escapeHtml(player.glyph)}">
                <span class="role-badge">${escapeHtml(getRoleLabel(player))}</span>
                <span class="turn-badge">${activePlayer()?.id === player.id ? "当前回合" : player.alive ? "存活" : "阵亡"}</span>
              </div>
              <footer class="hero-meta">
                <span>${escapeHtml(player.skill)} · 手牌 ${player.hand.length}</span>
                <span class="hp-dots">${dots}</span>
              </footer>
            </article>
          `;
        })
        .join("");
      document.querySelectorAll(".hero").forEach((node) => {
        node.addEventListener("click", () => events.selectTarget(node.dataset.id));
      });
    },

    isTargetable(player) {
      const human = getHuman();
      const card = findCard(human, gameState.selectedCardId);
      return Boolean(card?.needsTarget && rules.legalTargets(human, card).some((target) => target.id === player.id));
    },

    hand() {
      const root = document.querySelector("#hand");
      const human = getHuman();
      if (!root || !human) return;
      root.innerHTML = human.hand
        .map((card) => {
          const selected = gameState.selectedCardId === card.id ? " selected" : "";
          const permission = rules.canUseCard(human, card);
          const discardMode = gameState.phase === PHASES.DISCARD && activePlayer()?.id === human.id;
          const usable = permission.ok || discardMode;
          return `
            <button class="card${selected}${usable ? "" : " unplayable"}" data-id="${card.id}" type="button" title="${escapeHtml(discardMode ? "点击弃置" : cardReason(human, card))}">
              <span class="card-rank"><span>${escapeHtml(card.rank)}</span><span>${escapeHtml(card.suit)}</span></span>
              <span class="card-type">${escapeHtml(card.typeLabel)}</span>
              <span class="card-art">${escapeHtml(card.glyph)}</span>
              <span class="card-name">${escapeHtml(card.name)}</span>
              <span class="card-desc">${escapeHtml(card.desc)}</span>
              <span class="card-hint">${escapeHtml(discardMode ? "弃置" : cardReason(human, card))}</span>
            </button>
          `;
        })
        .join("");
      document.querySelectorAll(".card").forEach((node) => {
        node.addEventListener("click", () => events.selectCard(node.dataset.id));
      });
    },

    logs() {
      const root = document.querySelector("#battleLog");
      if (!root) return;
      root.innerHTML = gameState.logs.map((entry) => `<li>${escapeHtml(entry.text)}</li>`).join("");
    },

    gameOver() {
      const panel = document.querySelector("#gameOverPanel");
      if (!panel) return;
      if (!gameState.gameOver) {
        panel.hidden = true;
        panel.innerHTML = "";
        return;
      }
      panel.hidden = false;
      const identities = gameState.players.map((player) => `${player.name}：${player.role}${player.alive ? "（存活）" : "（阵亡）"}`).join("；");
      const keyLogs = gameState.logs
        .filter((entry) => /阵亡|终局|伤害|胜利|濒死/.test(entry.text))
        .slice(0, 8)
        .map((entry) => `<li>${escapeHtml(entry.text)}</li>`)
        .join("");
      panel.innerHTML = `
        <h2>${escapeHtml(gameState.gameOver.title)}</h2>
        <p>${escapeHtml(gameState.gameOver.summary)}</p>
        <p>${escapeHtml(identities)}</p>
        <ol>${keyLogs}</ol>
      `;
    },
  };

  function setText(id, value) {
    const node = document.querySelector(`#${id}`);
    if (node) node.textContent = value;
  }

  const events = {
    selectCard(cardId) {
      const human = getHuman();
      const card = findCard(human, cardId);
      if (!human || !card || gameState.busy || gameState.gameOver || activePlayer()?.id !== human.id) return;
      if (gameState.phase === PHASES.DISCARD) {
        rules.discardFromHand(human, card);
        return;
      }
      const permission = rules.canUseCard(human, card);
      if (!permission.ok) {
        gameState.prompt = permission.reason;
        render.update();
        return;
      }
      gameState.selectedCardId = card.id;
      gameState.selectedTargetId = null;
      if (!card.needsTarget) {
        rules.useCard(human, card, null);
        return;
      }
      gameState.prompt = `请选择一名目标来使用【${card.name}】。`;
      render.update();
    },

    selectTarget(playerId) {
      const human = getHuman();
      const card = findCard(human, gameState.selectedCardId);
      const target = findPlayer(playerId);
      if (!human || !card || !target || gameState.busy || gameState.gameOver) return;
      if (!card.needsTarget) return;
      if (!rules.legalTargets(human, card).some((candidate) => candidate.id === target.id)) {
        gameState.prompt = "目标无效，请选择一名存活敌方角色。";
        render.update();
        return;
      }
      gameState.selectedTargetId = target.id;
      gameState.prompt = `已选择 ${target.name}，点击“出牌”结算【${card.name}】。`;
      render.update();
    },

    playSelected() {
      const human = getHuman();
      const card = findCard(human, gameState.selectedCardId);
      const target = findPlayer(gameState.selectedTargetId);
      rules.useCard(human, card, target);
    },

    endPhase() {
      const human = getHuman();
      if (!human || gameState.busy || gameState.gameOver || activePlayer()?.id !== human.id) return;
      if (gameState.phase === PHASES.PLAY) {
        rules.enterDiscardPhase();
      } else if (gameState.phase === PHASES.DISCARD) {
        if (human.hand.length <= human.hp) rules.endTurn();
        else {
          gameState.prompt = `还需要弃置 ${human.hand.length - human.hp} 张手牌。`;
          render.update();
        }
      }
    },

    bind() {
      document.querySelector("#playBtn")?.addEventListener("click", events.playSelected);
      document.querySelector("#endTurnBtn")?.addEventListener("click", events.endPhase);
      document.querySelector("#newGameBtn")?.addEventListener("click", rules.startGame);
      document.querySelector("#clearLogBtn")?.addEventListener("click", () => {
        gameState.logs = [];
        render.logs();
      });
      document.querySelector("#helpBtn")?.addEventListener("click", () => {
        document.querySelector("#helpDialog")?.showModal();
      });
      document.querySelector("#startGameBtn")?.addEventListener("click", rules.startGame);
    },
  };

  const api = {
    PHASES,
    ROLES,
    CARD_TYPES,
    CARD_NAMES,
    FACTIONS,
    CARD_LIBRARY,
    HERO_POOL,
    OBJECTIVES,
    gameState,
    rules,
    ai,
    render,
    events,
    createDeck,
    createPlayers,
    helpers: {
      activePlayer,
      findCard,
      findPlayer,
      removeCard,
      firstCardOf,
    },
    startGame: rules.startGame,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
    return;
  }

  global.ThreeKingdomsGame = api;
  document.addEventListener("DOMContentLoaded", () => {
    events.bind();
    rules.startGame();
    if (!gameState.tutorialSeen) {
      gameState.tutorialSeen = true;
      window.setTimeout(() => document.querySelector("#helpDialog")?.showModal(), 450);
    }
  });
})(typeof window !== "undefined" ? window : globalThis);
