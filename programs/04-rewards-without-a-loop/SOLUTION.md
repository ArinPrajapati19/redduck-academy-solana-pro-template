# Solution

## The two numbers

- **`Pool.reward_per_token` (`u128`, scaled by `1e12`)**: The cumulative reward earned per staked token since the pool started. Every `add_rewards(amount)` raises it by `(amount * 1e12) / total_staked` in $O(1)$ time without touching any staker account.
- **`Staker.reward_per_token_paid` (`u128`)**: The value of `Pool.reward_per_token` at the staker's last settlement.
- **Formula**:

$$\text{earned} = \frac{\text{staker.stake} \times (\text{pool.reward\_per\_token} - \text{staker.reward\_per\_token\_paid})}{10^{12}}$$

## Settle first

`stake` and `unstake` must call `settle_staker` **before** changing `staker.stake` so that past rewards are computed against the stake that actually earned them.

For example, suppose `A` stakes `100` tokens (`total_staked = 100`), and `20` tokens of rewards arrive (`reward_per_token` rises by `0.2`). `A` is owed `100 * 0.2 = 20`. If `A` now deposits `300` more tokens:
- **Settle first**: `A` settles `100 * 0.2 = 20` into `pending`, sets `reward_per_token_paid = 0.2`, and then `stake` becomes `400`. `A` is owed `20`.
- **Change stake first**: `stake` becomes `400` while `reward_per_token_paid` is still `0`, so settling afterwards would pay `400 * 0.2 = 80` — stealing `60` tokens from the vault.

## The staker nobody touches

A staker who never claims while rewards keep arriving is never touched by `add_rewards` or by other stakers' `stake`/`unstake`/`claim` calls. Their `reward_per_token_paid` stays frozen at their last settlement while `pool.reward_per_token` keeps rising. Whenever they finally show up, `pool.reward_per_token - staker.reward_per_token_paid` equals the exact sum of all per-token rewards distributed since they last settled, so multiplying by their `stake` yields their exact share.

## What lazy loading does not cover

**Auto-compounding** (automatically restaking a user's earned rewards into the pool) or **epoch-end / timed liquidations** cannot wait for the owner to show up, because `pool.total_staked` only changes when a transaction actually runs. To support auto-compounding without waiting for the user, the design would need a permissionless crank/executor instruction (with a small bounded fee) that settles and restakes on the user's behalf.
