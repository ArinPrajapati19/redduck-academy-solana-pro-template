use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub mint: Pubkey,
    pub bump: u8,
    #[max_len(8)]
    pub allowed_keys: Vec<Pubkey>,
}

impl Config {
    pub const MAX_KEYS: usize = 8;
}
