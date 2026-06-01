const assert = require("node:assert/strict");
const game = require("../script.js");

function freshGame() {
  game.startGame();
  return game.gameState;
}

function makeCard(key, id = `test-${key}-${Math.random()}`) {
  return {
    id,
    key,
    suit: "♠",
    rank: "A",
    ...game.CARD_LIBRARY[key],
  };
}

function testInitialization() {
  const state = freshGame();
  assert.equal(state.players.length, 4);
  assert.ok(state.deck.length > 0, "deck should not be empty after initialization");
  state.players.forEach((player) => {
    assert.ok(player.hand.length >= 4, `${player.name} should have initial cards`);
    assert.ok(player.hp > 0);
    assert.ok(player.maxHp >= player.hp);
  });
}

function testShaShanResolution() {
  const state = freshGame();
  const actor = state.players[0];
  const target = state.players[1];
  actor.hand = [makeCard(game.CARD_NAMES.SHA, "sha-1")];
  target.hand = [makeCard(game.CARD_NAMES.SHAN, "shan-1")];
  const hpBefore = target.hp;
  const used = game.rules.useCard(actor, actor.hand[0], target);
  assert.equal(used, true);
  assert.equal(target.hp, hpBefore, "shan should cancel sha damage");
  assert.equal(target.hand.length, 0, "shan should be discarded");
  assert.equal(state.discard.length, 2, "sha and shan should both enter discard");
}

function testTaoDoesNotOverheal() {
  const state = freshGame();
  const actor = state.players[0];
  actor.hp = actor.maxHp - 1;
  actor.hand = [makeCard(game.CARD_NAMES.TAO, "tao-1"), makeCard(game.CARD_NAMES.TAO, "tao-2")];
  game.rules.useCard(actor, actor.hand[0], null);
  assert.equal(actor.hp, actor.maxHp);
  const permission = game.rules.canUseCard(actor, actor.hand[0]);
  assert.equal(permission.ok, false);
  assert.match(permission.reason, /未满血/);
}

function testDeathRevealsIdentity() {
  const state = freshGame();
  const actor = state.players[0];
  const target = state.players[1];
  target.hp = 1;
  target.hand = [];
  target.revealed = false;
  game.rules.damage(target, 1, actor, "测试伤害");
  assert.equal(target.alive, false);
  assert.equal(target.revealed, true);
}

function testLordDeathEndsGame() {
  const state = freshGame();
  const lord = state.players.find((player) => player.role === game.ROLES.LORD);
  const rebel = state.players.find((player) => player.role === game.ROLES.REBEL);
  lord.hp = 1;
  lord.hand = [];
  game.rules.damage(lord, 1, rebel, "测试伤害");
  assert.equal(state.phase, game.PHASES.GAME_OVER);
  assert.ok(state.gameOver);
}

function testReshuffleWhenDeckEmpty() {
  const state = freshGame();
  const actor = state.players[0];
  state.deck = [];
  state.discard = [makeCard(game.CARD_NAMES.SHA, "reshuffle-1"), makeCard(game.CARD_NAMES.TAO, "reshuffle-2")];
  const handBefore = actor.hand.length;
  game.rules.drawCards(actor, 1);
  assert.equal(actor.hand.length, handBefore + 1);
  assert.equal(state.deck.length, 1);
  assert.equal(state.discard.length, 0);
}

const tests = [
  testInitialization,
  testShaShanResolution,
  testTaoDoesNotOverheal,
  testDeathRevealsIdentity,
  testLordDeathEndsGame,
  testReshuffleWhenDeckEmpty,
];

tests.forEach((test) => {
  test();
  console.log(`ok - ${test.name}`);
});
