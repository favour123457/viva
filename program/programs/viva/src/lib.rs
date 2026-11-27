//! Viva on-chain program.
//!
//! What lives on Solana (so nobody, not even us, can quietly change it later):
//!   - Config:  who the trusted "grader" key is (our Supabase server).
//!   - School / Teacher: which wallets may create vivas for a school.
//!   - Viva:    one exam: pass mark, reward per pass, and (optionally) a USDC reward pool.
//!   - Result:  one graded attempt: score, passed, SHA-256 of the transcript. Written ONLY by the grader.
//!   - Claim:   a receipt that a student already took their reward (so it can only happen once).
//!
//! Ids from Supabase (uuid) are passed as 16 raw bytes.
use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked},
};

declare_id!("7baq7Y54bkuqWadj5JixfAoPx4oN9ToSR2UiDGKwBQYz");

pub const CONFIG_SEED: &[u8] = b"config";
pub const SCHOOL_SEED: &[u8] = b"school";
pub const TEACHER_SEED: &[u8] = b"teacher";
pub const VIVA_SEED: &[u8] = b"viva";
pub const RESULT_SEED: &[u8] = b"result";
pub const CLAIM_SEED: &[u8] = b"claim";

#[program]
pub mod viva {
    use super::*;

    /// One-time setup: the signer becomes admin and names the grader key (the server).
    pub fn initialize(ctx: Context<Initialize>, grader: Pubkey) -> Result<()> {
        let c = &mut ctx.accounts.config;
        c.admin = ctx.accounts.admin.key();
        c.grader = grader;
        c.bump = ctx.bumps.config;
        Ok(())
    }

    /// Admin can rotate the grader key (e.g. if the server key leaks).
    pub fn set_grader(ctx: Context<SetGrader>, grader: Pubkey) -> Result<()> {
        ctx.accounts.config.grader = grader;
        Ok(())
    }

    /// Any wallet can register a school; it becomes that school's authority.
    pub fn register_school(ctx: Context<RegisterSchool>, name: String) -> Result<()> {
        require!(!name.is_empty() && name.len() <= School::MAX_NAME, VivaError::BadName);
        let s = &mut ctx.accounts.school;
        s.authority = ctx.accounts.authority.key();
        s.name = name;
        s.bump = ctx.bumps.school;
        emit!(SchoolRegistered { school: s.key(), authority: s.authority });
        Ok(())
    }

    /// The school authority approves a teacher wallet.
    pub fn add_teacher(ctx: Context<AddTeacher>, wallet: Pubkey) -> Result<()> {
        let t = &mut ctx.accounts.teacher;
        t.school = ctx.accounts.school.key();
        t.wallet = wallet;
        t.bump = ctx.bumps.teacher;
        emit!(TeacherAdded { school: t.school, wallet });
        Ok(())
    }

    /// A teacher of the school creates a viva. Rewards are optional: reward_per_pass = 0 means no pool.
    pub fn create_viva(ctx: Context<CreateViva>, viva_id: [u8; 16], pass_mark: u8, reward_per_pass: u64) -> Result<()> {
        require!(pass_mark <= 100, VivaError::BadScore);
        let v = &mut ctx.accounts.viva;
        v.school = ctx.accounts.school.key();
        v.teacher = ctx.accounts.teacher_wallet.key();
        v.id = viva_id;
        v.pass_mark = pass_mark;
        v.reward_per_pass = reward_per_pass;
        v.reward_mint = Pubkey::default();
        v.passed_count = 0;
        v.claimed_count = 0;
        v.bump = ctx.bumps.viva;
        emit!(VivaCreated { viva: v.key(), school: v.school, teacher: v.teacher, pass_mark, reward_per_pass });
        Ok(())
    }

    /// The teacher puts tokens (USDC) into the viva's escrow pool. The pool is a token account owned
    /// by the Viva PDA, so only this program can pay out of it, and only to students who passed.
    pub fn fund_viva(ctx: Context<FundViva>, amount: u64) -> Result<()> {
        require!(amount > 0, VivaError::ZeroAmount);
        let mint_key = ctx.accounts.mint.key();
        let v = &mut ctx.accounts.viva;
        if v.reward_mint == Pubkey::default() {
            v.reward_mint = mint_key;
        }
        require_keys_eq!(v.reward_mint, mint_key, VivaError::WrongMint);

        token_interface::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                TransferChecked {
                    from: ctx.accounts.teacher_tokens.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.teacher.to_account_info(),
                },
            ),
            amount,
            ctx.accounts.mint.decimals,
        )?;
        emit!(VivaFunded { viva: v.key(), mint: mint_key, amount });
        Ok(())
    }

    /// Only the grader (our server) can record a result. "passed" is decided here, on-chain,
    /// from the viva's pass mark, so the server can't mark a 40 as a pass.
    pub fn record_result(
        ctx: Context<RecordResult>,
        attempt_id: [u8; 16],
        student: Pubkey,
        score: u8,
        transcript_hash: [u8; 32],
    ) -> Result<()> {
        require!(score <= 100, VivaError::BadScore);
        let viva = &mut ctx.accounts.viva;
        let passed = score >= viva.pass_mark;
        if passed {
            viva.passed_count = viva.passed_count.saturating_add(1);
        }
        let r = &mut ctx.accounts.result;
        r.viva = viva.key();
        r.student = student;
        r.attempt_id = attempt_id;
        r.score = score;
        r.passed = passed;
        r.transcript_hash = transcript_hash;
        r.recorded_at = Clock::get()?.unix_timestamp;
        r.claimed = false;
        r.bump = ctx.bumps.result;
        emit!(ResultRecorded { result: r.key(), viva: r.viva, student, score, passed, transcript_hash });
        Ok(())
    }

    /// A student who passed takes their reward from the pool. The Claim receipt PDA is unique per
    /// (viva, student), so a second claim, even from a retake, fails.
    pub fn claim_reward(ctx: Context<ClaimReward>) -> Result<()> {
        let viva = &ctx.accounts.viva;
        require!(viva.reward_per_pass > 0, VivaError::NoReward);
        require!(ctx.accounts.vault.amount >= viva.reward_per_pass, VivaError::PoolEmpty);

        let amount = viva.reward_per_pass;
        let seeds: &[&[u8]] = &[VIVA_SEED, viva.school.as_ref(), viva.id.as_ref(), &[viva.bump]];
        token_interface::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.student_tokens.to_account_info(),
                    authority: ctx.accounts.viva.to_account_info(),
                },
            )
            .with_signer(&[seeds]),
            amount,
            ctx.accounts.mint.decimals,
        )?;

        ctx.accounts.result.claimed = true;
        let viva = &mut ctx.accounts.viva;
        viva.claimed_count = viva.claimed_count.saturating_add(1);
        let c = &mut ctx.accounts.claim;
        c.viva = viva.key();
        c.student = ctx.accounts.student.key();
        c.result = ctx.accounts.result.key();
        c.amount = amount;
        c.claimed_at = Clock::get()?.unix_timestamp;
        c.bump = ctx.bumps.claim;
        emit!(RewardClaimed { viva: c.viva, student: c.student, amount });
        Ok(())
    }
}

// ---------------------------------------------------------------- accounts (instruction inputs)

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [CONFIG_SEED], bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SetGrader<'info> {
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
    pub admin: Signer<'info>,
}

#[derive(Accounts)]
pub struct RegisterSchool<'info> {
    #[account(init, payer = authority, space = 8 + School::INIT_SPACE, seeds = [SCHOOL_SEED, authority.key().as_ref()], bump)]
    pub school: Account<'info, School>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(wallet: Pubkey)]
pub struct AddTeacher<'info> {
    #[account(has_one = authority)]
    pub school: Account<'info, School>,
    #[account(init, payer = authority, space = 8 + Teacher::INIT_SPACE,
        seeds = [TEACHER_SEED, school.key().as_ref(), wallet.as_ref()], bump)]
    pub teacher: Account<'info, Teacher>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(viva_id: [u8; 16])]
pub struct CreateViva<'info> {
    pub school: Account<'info, School>,
    #[account(seeds = [TEACHER_SEED, school.key().as_ref(), teacher_wallet.key().as_ref()], bump = teacher.bump,
        constraint = teacher.school == school.key() @ VivaError::NotTeacher)]
    pub teacher: Account<'info, Teacher>,
    #[account(init, payer = teacher_wallet, space = 8 + Viva::INIT_SPACE,
        seeds = [VIVA_SEED, school.key().as_ref(), viva_id.as_ref()], bump)]
    pub viva: Account<'info, Viva>,
    #[account(mut)]
    pub teacher_wallet: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct FundViva<'info> {
    #[account(mut, has_one = teacher @ VivaError::NotTeacher)]
    pub viva: Account<'info, Viva>,
    #[account(mut)]
    pub teacher: Signer<'info>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(mut, token::mint = mint, token::authority = teacher, token::token_program = token_program)]
    pub teacher_tokens: InterfaceAccount<'info, TokenAccount>,
    /// The escrow pool: the Viva PDA's associated token account.
    #[account(init_if_needed, payer = teacher,
        associated_token::mint = mint, associated_token::authority = viva, associated_token::token_program = token_program)]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(attempt_id: [u8; 16])]
pub struct RecordResult<'info> {
    #[account(seeds = [CONFIG_SEED], bump = config.bump, has_one = grader @ VivaError::NotGrader)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub viva: Account<'info, Viva>,
    #[account(init, payer = grader, space = 8 + VivaResult::INIT_SPACE,
        seeds = [RESULT_SEED, viva.key().as_ref(), attempt_id.as_ref()], bump)]
    pub result: Account<'info, VivaResult>,
    #[account(mut)]
    pub grader: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimReward<'info> {
    #[account(mut)]
    pub viva: Account<'info, Viva>,
    #[account(mut, has_one = viva, has_one = student @ VivaError::NotYourResult,
        constraint = result.passed @ VivaError::NotPassed)]
    pub result: Account<'info, VivaResult>,
    #[account(init, payer = student, space = 8 + Claim::INIT_SPACE,
        seeds = [CLAIM_SEED, viva.key().as_ref(), student.key().as_ref()], bump)]
    pub claim: Account<'info, Claim>,
    #[account(mut)]
    pub student: Signer<'info>,
    #[account(address = viva.reward_mint @ VivaError::WrongMint)]
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = viva, associated_token::token_program = token_program)]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    #[account(init_if_needed, payer = student,
        associated_token::mint = mint, associated_token::authority = student, associated_token::token_program = token_program)]
    pub student_tokens: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

// ---------------------------------------------------------------- stored data

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub grader: Pubkey,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct School {
    pub authority: Pubkey,
    #[max_len(64)]
    pub name: String,
    pub bump: u8,
}
impl School {
    pub const MAX_NAME: usize = 64;
}

#[account]
#[derive(InitSpace)]
pub struct Teacher {
    pub school: Pubkey,
    pub wallet: Pubkey,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Viva {
    pub school: Pubkey,
    pub teacher: Pubkey,
    pub id: [u8; 16],
    pub pass_mark: u8,
    pub reward_mint: Pubkey,
    pub reward_per_pass: u64,
    pub passed_count: u32,
    pub claimed_count: u32,
    pub bump: u8,
}

/// Called VivaResult in Rust (Result is taken); it's the "Result" account on-chain.
#[account]
#[derive(InitSpace)]
pub struct VivaResult {
    pub viva: Pubkey,
    pub student: Pubkey,
    pub attempt_id: [u8; 16],
    pub score: u8,
    pub passed: bool,
    pub transcript_hash: [u8; 32],
    pub recorded_at: i64,
    pub claimed: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Claim {
    pub viva: Pubkey,
    pub student: Pubkey,
    pub result: Pubkey,
    pub amount: u64,
    pub claimed_at: i64,
    pub bump: u8,
}

// ---------------------------------------------------------------- events (for the leaderboard / indexers)

#[event]
pub struct SchoolRegistered { pub school: Pubkey, pub authority: Pubkey }
#[event]
pub struct TeacherAdded { pub school: Pubkey, pub wallet: Pubkey }
#[event]
pub struct VivaCreated { pub viva: Pubkey, pub school: Pubkey, pub teacher: Pubkey, pub pass_mark: u8, pub reward_per_pass: u64 }
#[event]
pub struct VivaFunded { pub viva: Pubkey, pub mint: Pubkey, pub amount: u64 }
#[event]
pub struct ResultRecorded { pub result: Pubkey, pub viva: Pubkey, pub student: Pubkey, pub score: u8, pub passed: bool, pub transcript_hash: [u8; 32] }
#[event]
pub struct RewardClaimed { pub viva: Pubkey, pub student: Pubkey, pub amount: u64 }

#[error_code]
pub enum VivaError {
    #[msg("School name must be 1-64 characters")]
    BadName,
    #[msg("Score / pass mark must be 0-100")]
    BadScore,
    #[msg("Only an approved teacher of this school can do that")]
    NotTeacher,
    #[msg("Only the grader key can record results")]
    NotGrader,
    #[msg("This viva has no reward")]
    NoReward,
    #[msg("The reward pool is empty")]
    PoolEmpty,
    #[msg("Wrong token for this viva's pool")]
    WrongMint,
    #[msg("Amount must be more than zero")]
    ZeroAmount,
    #[msg("This result belongs to another student")]
    NotYourResult,
    #[msg("Only passing results can claim a reward")]
    NotPassed,
}
