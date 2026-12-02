import { BN } from "@coral-xyz/anchor";
import {
  Ed25519Program,
  Keypair,
  PublicKey,
  SYSVAR_INSTRUCTIONS_PUBKEY,
} from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";

import { sendIxs } from "../helpers";
import { RewardsFixture } from "./fixture";

export const accrue = async (
  env: RewardsFixture,
  owner: PublicKey,
  amount: BN,
) => {
  const ix = await env.program.methods
    .accrue(amount)
    .accountsPartial({ admin: env.payer.publicKey, owner })
    .instruction();
  await sendIxs(env.context, [env.payer], ix);
};

export const claim = async (
  env: RewardsFixture,
  caller: Keypair,
  callerTokens: PublicKey,
  owner: PublicKey,
  ownerTokens: PublicKey,
) => {
  const ix = await env.program.methods
    .claim()
    .accountsPartial({
      caller: caller.publicKey,
      user: env.userAccount(owner),
      mint: env.mint,
      userTokens: ownerTokens,
      callerTokens,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  await sendIxs(env.context, [caller], ix);
};

export const priceMessage = (price: BN, publishTime: number): Buffer => {
  const priceBuf = price.toArrayLike(Buffer, "le", 8);
  const timeBuf = Buffer.alloc(8);
  timeBuf.writeBigInt64LE(BigInt(publishTime), 0);
  return Buffer.concat([priceBuf, timeBuf]);
};

export const setPrice = async (
  env: RewardsFixture,
  price: BN,
  publishTime?: number,
  oracle: Keypair = env.oracle,
  payer: Keypair = env.stranger,
) => {
  const clock = await env.context.banksClient.getClock();
  const ts = publishTime ?? Number(clock.unixTimestamp);
  const edIx = Ed25519Program.createInstructionWithPrivateKey({
    privateKey: oracle.secretKey,
    message: priceMessage(price, ts),
  });
  const ix = await env.program.methods
    .setPrice()
    .accountsPartial({
      instructions: SYSVAR_INSTRUCTIONS_PUBKEY,
    })
    .instruction();
  await sendIxs(env.context, [payer], edIx, ix);
};

export const buy = async (
  env: RewardsFixture,
  buyer: Keypair,
  buyerTokens: PublicKey,
  lamports: BN,
) => {
  const ix = await env.program.methods
    .buy(lamports)
    .accountsPartial({
      buyer: buyer.publicKey,
      mint: env.mint,
      buyerTokens,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  await sendIxs(env.context, [buyer], ix);
};
