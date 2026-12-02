use anchor_lang::prelude::*;
use anchor_lang::solana_program::sysvar;
use anchor_lang::solana_program::sysvar::instructions::{
    load_current_index_checked, load_instruction_at_checked,
};

use crate::{parse_ed25519, Config, RewardsError};

/// Anyone can update the price by including an Ed25519 instruction signed by `config.oracle`
/// immediately before this instruction.
#[derive(Accounts)]
pub struct SetPrice<'info> {
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    /// CHECK: verified against the instructions sysvar address.
    #[account(address = sysvar::instructions::ID)]
    pub instructions: UncheckedAccount<'info>,
}

pub fn set_price(ctx: Context<SetPrice>) -> Result<()> {
    let instructions_info = ctx.accounts.instructions.to_account_info();
    let current_index = load_current_index_checked(&instructions_info)? as usize;
    require!(current_index > 0, RewardsError::NotEd25519);

    let ix = load_instruction_at_checked(current_index - 1, &instructions_info)?;
    let signed = parse_ed25519(&ix)?;

    let config = &mut ctx.accounts.config;
    require!(signed.pubkey == config.oracle, RewardsError::InvalidOracle);
    require!(signed.message.len() == 16, RewardsError::MalformedEd25519);

    let price = u64::from_le_bytes(signed.message[0..8].try_into().unwrap());
    let publish_time = i64::from_le_bytes(signed.message[8..16].try_into().unwrap());

    let now = Clock::get()?.unix_timestamp;
    require!(
        publish_time <= now && now - publish_time <= config.max_price_age,
        RewardsError::StalePrice
    );

    config.price = price;
    config.price_time = publish_time;
    Ok(())
}
