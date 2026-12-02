# Solution

## Why the caller does not matter

`claim` derives the `User` PDA (`seeds = [b"user", user.owner.as_ref()]`) and constrains `user_tokens` with `token::authority = user.owner`. The payout (`user_amount = amount - fee`) is always transferred to `user_tokens`, while `caller_tokens` (`token::authority = caller`) only receives the bounded fee. Because `user.pending` is zeroed before the transfers, a claim cannot be replayed, and any caller produces the exact same state transition for the user.

If the reward went to the caller instead of `user_tokens`, any third party could front-run or monitor pending rewards and steal them for themselves.

## The caller's fee

The fee is `1%` (`amount / 100`) of the pending reward, capped at `10` whole tokens (`10 * 10^decimals`).

- **What it covers**: The transaction fee (gas) and infrastructure cost of running a permissionless keeper/cranker bot that watches for pending rewards and submits `claim` transactions on behalf of users.
- **Why it is capped**: A percentage fee scales with reward size so small claims still pay enough to be worth cranking, while the `10`-token cap prevents a whale's large reward from overpaying a keeper for the exact same single-transaction cost.

## The price

Whoever needs a fresh price (e.g., a buyer) brings an Ed25519-signed price update (`price: u64` + `publish_time: i64`, 16 bytes LE) in the same transaction immediately before `set_price`.

`set_price` checks:
1. `instructions` is the real `sysvar::instructions::ID` account.
2. The preceding instruction is an `Ed25519Program` signature verification.
3. The signing public key matches `config.oracle`.
4. `publish_time <= now` and `now - publish_time <= config.max_price_age`; otherwise it rejects the update with `RewardsError::StalePrice`.

## What stays with the admin

Only `accrue` (crediting rewards to users) and `initialize` / settings changes still require `admin`. That is acceptable because deciding *who earned how much* is an off-chain/governance policy decision, whereas *delivering* already-earned rewards and *bringing* oracle-signed prices are mechanical execution steps that no longer depend on an operator server being online.
