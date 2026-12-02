import { assert } from "chai";

import { oneToken, tokenBalance } from "../helpers";
import { PoolFixture, setupPool } from "./fixture";
import { addRewards, claim, stake, unstake } from "./actions";

describe("04-rewards-without-a-loop", () => {
  let env: PoolFixture;

  beforeEach(async () => {
    env = await setupPool();
  });

  it("splits a reward between three stakers in proportion to their stake", async () => {
    const [a, b, c] = env.stakers;
    await stake(env, a, oneToken().muln(100));
    await stake(env, b, oneToken().muln(300));
    await stake(env, c, oneToken().muln(600));
    const before = await Promise.all(
      env.stakers.map((s) => tokenBalance(env.context, s.tokens)),
    );

    await addRewards(env, oneToken().muln(100));
    await claim(env, a);
    await claim(env, b);
    await claim(env, c);

    const after = await Promise.all(
      env.stakers.map((s) => tokenBalance(env.context, s.tokens)),
    );
    assert.equal(
      (after[0] - before[0]).toString(),
      oneToken().muln(10).toString(),
    );
    assert.equal(
      (after[1] - before[1]).toString(),
      oneToken().muln(30).toString(),
    );
    assert.equal(
      (after[2] - before[2]).toString(),
      oneToken().muln(60).toString(),
    );
  });

  it("pays three stakers in any claim order with rewards arriving between actions", async () => {
    const [a, b, c] = env.stakers;
    await stake(env, a, oneToken().muln(100));
    await stake(env, b, oneToken().muln(300));
    await addRewards(env, oneToken().muln(40)); // a: 10, b: 30

    // c joins after first reward
    await stake(env, c, oneToken().muln(400));
    await addRewards(env, oneToken().muln(80)); // total=800 -> a: +10 (20), b: +30 (60), c: +40 (40)

    // b unstakes 200 before third reward
    await unstake(env, b, oneToken().muln(200)); // total=600 (a=100, b=100, c=400)
    await addRewards(env, oneToken().muln(60)); // a: +10 (30), b: +10 (70), c: +40 (80)

    const beforeA = await tokenBalance(env.context, a.tokens);
    const beforeB = await tokenBalance(env.context, b.tokens);
    const beforeC = await tokenBalance(env.context, c.tokens);

    // Claim in reverse order: c, b, then a last
    await claim(env, c);
    await claim(env, b);
    await claim(env, a);

    const afterA = await tokenBalance(env.context, a.tokens);
    const afterB = await tokenBalance(env.context, b.tokens);
    const afterC = await tokenBalance(env.context, c.tokens);

    assert.equal((afterA - beforeA).toString(), oneToken().muln(30).toString());
    assert.equal((afterB - beforeB).toString(), oneToken().muln(70).toString());
    assert.equal((afterC - beforeC).toString(), oneToken().muln(80).toString());
  });

  it("does not change what was owed before a new deposit", async () => {
    const [a, b] = env.stakers;
    await stake(env, a, oneToken().muln(100));
    await stake(env, b, oneToken().muln(100));

    // Reward 1: 20 tokens -> a owed 10, b owed 10
    await addRewards(env, oneToken().muln(20));

    // a deposits 300 more without claiming first
    await stake(env, a, oneToken().muln(300));

    const beforeA = await tokenBalance(env.context, a.tokens);
    const beforeB = await tokenBalance(env.context, b.tokens);
    await claim(env, a);
    await claim(env, b);
    const afterA = await tokenBalance(env.context, a.tokens);
    const afterB = await tokenBalance(env.context, b.tokens);

    assert.equal((afterA - beforeA).toString(), oneToken().muln(10).toString());
    assert.equal((afterB - beforeB).toString(), oneToken().muln(10).toString());
  });
});
