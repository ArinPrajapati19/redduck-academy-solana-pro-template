# Solution: Find the Root of Trust

## 1. Chain of Checks in the Unfixed Program

In `withdraw`, every check depended on an account supplied by the caller:

1. **`instructions` (`UncheckedAccount`)**: `withdraw` read the preceding instruction from `instructions` using `load_instruction_unchecked` without checking `instructions.key() == sysvar::instructions::ID`. An attacker could pass any account whose data matched the instructions sysvar layout, containing a fabricated `Ed25519Program` instruction, without ever running an Ed25519 signature verification.
2. **`allowlist` (`Account<'info, Allowlist>`)**: `withdraw` checked `allowlist.keys.contains(&signed.pubkey)`, where `allowlist` was an arbitrary `Allowlist` account passed by the caller. Anyone could call `create_allowlist` with their own keypair and pass that `allowlist` to `withdraw`.
3. **`config` (`Account<'info, Config>`)**: `config` was a PDA (`seeds = [b"config"]`), but it only stored `admin`, `mint`, and `bump` — not the authorized oracle keys.

Because neither `instructions` nor `allowlist` was anchored to a program-controlled PDA or a fixed runtime sysvar address, the chain of checks ended in **caller-supplied accounts** rather than something the caller could not forge.

## 2. Where the Root of Trust Now Lives

The root of trust now rests on two unforgeable anchors:

1. **`Config` PDA (`[b"config"]`)**: Initialized by `admin` in `initialize(allowed_keys)` and verified by Anchor's `seeds = [b"config"], bump = config.bump` constraint. `Config` stores `allowed_keys: Vec<Pubkey>` directly, so the set of authorized oracle keys cannot be substituted by the caller.
2. **`sysvar::instructions::ID`**: `withdraw` constrains `instructions` with `#[account(address = sysvar::instructions::ID)]` before reading from it, ensuring the instruction data comes from the Solana runtime's real instructions sysvar rather than a caller-created account.

## 3. How Every Instruction Checks It

- **`initialize`**: Derives `config` at `[b"config"]`, validates `allowed_keys.len() <= Config::MAX_KEYS`, and stores `admin`, `mint`, `bump`, and `allowed_keys` in `Config`.
- **`deposit`**: Derives `config` at `[b"config"]` and `vault` at `[b"vault"]`, and verifies `mint == config.mint`.
- **`withdraw`**: Derives `config` at `[b"config"]`, verifies `instructions == sysvar::instructions::ID`, parses the preceding `Ed25519Program` instruction, checks `config.allowed_keys.contains(&signed.pubkey)`, and verifies `signed.message == withdrawal_message(vault, recipient_tokens, amount)`.
