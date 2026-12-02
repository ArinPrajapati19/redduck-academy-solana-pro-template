import { assert } from "chai";
import { Keypair, LAMPORTS_PER_SOL } from "@solana/web3.js";

import { oneToken, toBN, tokenBalance } from "../helpers";
import { RewardsFixture, setupRewards } from "./fixture";
import { accrue, buy, claim, setPrice } from "./actions";

describe("03-run-it-without-the-operator", () => {
  let env: RewardsFixture;

  beforeEach(async () => {
    env = await setupRewards();
  });

  it("stranger claims for user (getting paid the fee) and buys with a pull-oracle price", async () => {
    await accrue(env, env.user.publicKey, oneToken().muln(100));

    // Stranger (neither admin nor bot) claims for user: 1% fee (1 token) goes to stranger, 99 to user
    await claim(
      env,
      env.stranger,
      env.strangerTokens,
      env.user.publicKey,
      env.userTokens,
    );
    assert.equal(
      (await tokenBalance(env.context, env.userTokens)).toString(),
      oneToken().muln(99).toString(),
    );
    assert.equal(
      (await tokenBalance(env.context, env.strangerTokens)).toString(),
      oneToken().muln(1).toString(),
    );

    // Stranger brings a signed oracle price update (no bot) and buys 10 tokens
    await setPrice(env, toBN(LAMPORTS_PER_SOL / 100));
    await buy(
      env,
      env.stranger,
      env.strangerTokens,
      toBN(LAMPORTS_PER_SOL / 10),
    );
    assert.equal(
      (await tokenBalance(env.context, env.strangerTokens)).toString(),
      oneToken().muln(11).toString(),
    );
  });

  it("rejects claiming twice", async () => {
    await accrue(env, env.user.publicKey, oneToken().muln(100));
    await claim(
      env,
      env.stranger,
      env.strangerTokens,
      env.user.publicKey,
      env.userTokens,
    );

    let failed = false;
    try {
      await claim(
        env,
        env.stranger,
        env.strangerTokens,
        env.user.publicKey,
        env.userTokens,
      );
    } catch (_err) {
      failed = true;
    }
    assert.isTrue(failed, "expected second claim to fail");
  });

  it("rejects a stale price update", async () => {
    const clock = await env.context.banksClient.getClock();
    const staleTime = Number(clock.unixTimestamp) - 10_000;

    let failed = false;
    try {
      await setPrice(env, toBN(LAMPORTS_PER_SOL / 100), staleTime);
    } catch (_err) {
      failed = true;
    }
    assert.isTrue(failed, "expected stale price update to be rejected");
  });

  it("rejects a price update signed by a non-oracle key", async () => {
    const fakeOracle = Keypair.generate();
    let failed = false;
    try {
      await setPrice(env, toBN(LAMPORTS_PER_SOL / 100), undefined, fakeOracle);
    } catch (_err) {
      failed = true;
    }
    assert.isTrue(failed, "expected non-oracle signature to be rejected");
  });
});
