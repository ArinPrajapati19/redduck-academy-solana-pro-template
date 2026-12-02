import { assert } from "chai";
import {
  Ed25519Program,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
} from "@solana/web3.js";
import * as anchor from "@coral-xyz/anchor";

import { oneToken, tokenBalance } from "../helpers";
import { VaultFixture, setupVault } from "./fixture";
import { withdraw, withdrawalMessage } from "./actions";

function serializeFakeInstructionsSysvar(ix: anchor.web3.TransactionInstruction): Buffer {
  const count = Buffer.alloc(2);
  count.writeUInt16LE(1, 0);
  const offset = Buffer.alloc(2);
  offset.writeUInt16LE(4, 0);
  const accountsLen = Buffer.alloc(2);
  accountsLen.writeUInt16LE(0, 0);
  const programId = ix.programId.toBuffer();
  const dataLen = Buffer.alloc(2);
  dataLen.writeUInt16LE(ix.data.length, 0);
  return Buffer.concat([count, offset, accountsLen, programId, dataLen, ix.data]);
}

describe("02-find-the-root-of-trust", () => {
  let env: VaultFixture;

  beforeEach(async () => {
    env = await setupVault();
  });

  it("pays out a withdrawal the oracle signed", async () => {
    const before = await tokenBalance(env.context, env.payerTokens);
    await withdraw(env, oneToken().muln(100), env.payerTokens);
    const after = await tokenBalance(env.context, env.payerTokens);

    assert.equal((after - before).toString(), oneToken().muln(100).toString());
    assert.equal(
      (await tokenBalance(env.context, env.vault)).toString(),
      oneToken().muln(900).toString(),
    );
  });

  it("rejects exploit with fake instructions sysvar", async () => {
    const attacker = Keypair.generate();
    const amount = oneToken().muln(1000);
    const msg = withdrawalMessage(env.vault, env.payerTokens, amount);
    const edIx = Ed25519Program.createInstructionWithPrivateKey({
      privateKey: attacker.secretKey,
      message: msg,
    });

    const fakeSysvar = Keypair.generate();
    const sysvarData = serializeFakeInstructionsSysvar(edIx);
    env.context.setAccount(fakeSysvar.publicKey, {
      lamports: LAMPORTS_PER_SOL,
      data: sysvarData,
      owner: SystemProgram.programId,
      executable: false,
    });

    let failed = false;
    try {
      await env.program.methods
        .withdraw(amount)
        .accounts({
          caller: env.payer.publicKey,
          config: env.config,
          vault: env.vault,
          recipientTokens: env.payerTokens,
          mint: env.mint,
          instructions: fakeSysvar.publicKey,
        } as any)
        .rpc();
    } catch (_err) {
      failed = true;
    }
    assert.isTrue(failed, "expected fake instructions sysvar to be rejected");
  });

  it("rejects withdrawal signed by a key not in config", async () => {
    const unauthorizedOracle = Keypair.generate();
    let failed = false;
    try {
      await withdraw(env, oneToken().muln(100), env.payerTokens, unauthorizedOracle);
    } catch (_err) {
      failed = true;
    }
    assert.isTrue(failed, "expected unauthorized oracle key to be rejected");
  });

  it("rejects withdrawal when signed message does not match", async () => {
    const amount = oneToken().muln(100);
    const wrongMessage = withdrawalMessage(env.vault, env.payerTokens, oneToken().muln(50));
    const edIx = Ed25519Program.createInstructionWithPrivateKey({
      privateKey: env.oracle.secretKey,
      message: wrongMessage,
    });
    const withdrawIx = await env.program.methods
      .withdraw(amount)
      .accountsPartial({
        caller: env.payer.publicKey,
        mint: env.mint,
        recipientTokens: env.payerTokens,
      })
      .instruction();

    let failed = false;
    try {
      const tx = new anchor.web3.Transaction().add(edIx, withdrawIx);
      tx.recentBlockhash = env.context.lastBlockhash;
      tx.feePayer = env.payer.publicKey;
      tx.sign(env.payer);
      await env.context.banksClient.processTransaction(tx);
    } catch (_err) {
      failed = true;
    }
    assert.isTrue(failed, "expected message mismatch to be rejected");
  });
});
