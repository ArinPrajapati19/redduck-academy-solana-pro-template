use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Staker {
    pub owner: Pubkey,
    pub stake: u64,
    /// Rewards settled for `owner` and not yet claimed.
    pub pending: u64,
    pub reward_per_token_paid: u128,
    pub bump: u8,
}

pub fn settle_staker(staker: &mut Staker, pool: &crate::Pool) -> Result<()> {
    let delta = pool
        .reward_per_token
        .checked_sub(staker.reward_per_token_paid)
        .ok_or(crate::PoolError::MathOverflow)?;
    let earned = (staker.stake as u128)
        .checked_mul(delta)
        .ok_or(crate::PoolError::MathOverflow)?
        / crate::Pool::PRECISION;
    staker.pending = staker
        .pending
        .checked_add(u64::try_from(earned).map_err(|_| crate::PoolError::MathOverflow)?)
        .ok_or(crate::PoolError::MathOverflow)?;
    staker.reward_per_token_paid = pool.reward_per_token;
    Ok(())
}
