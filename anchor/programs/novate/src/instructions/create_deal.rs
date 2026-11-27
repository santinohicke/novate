use anchor_lang::prelude::*;
use anchor_spl::token::Mint;

use crate::{constants::*, errors::NovateError, math::validate_tiers, state::*};

#[derive(Accounts)]
#[instruction(deal_id: u64)]
pub struct CreateDeal<'info> {
    #[account(mut)]
    pub dev: Signer<'info>,
    #[account(
        init,
        payer = dev,
        space = 8 + Deal::INIT_SPACE,
        seeds = [DEAL_SEED, dev.key().as_ref(), &deal_id.to_le_bytes()],
        bump,
    )]
    pub deal: Account<'info, Deal>,
    /// Token de cobro (SPL Token clásico; `Account<Mint>` exige ese owner).
    pub mint: Account<'info, Mint>,
    pub system_program: Program<'info, System>,
}

pub fn validate_price(price: &PriceFormula) -> Result<()> {
    match price {
        PriceFormula::Fixed { price } => require!(*price > 0, NovateError::ZeroPrice),
        PriceFormula::Multiple { multiplier } => {
            require!(*multiplier >= 1, NovateError::InvalidPriceFormula);
        }
        PriceFormula::Tiered { tiers } => {
            validate_tiers(tiers)?;
            require!(tiers.iter().all(|t| t.price > 0), NovateError::ZeroPrice);
        }
    }
    Ok(())
}

pub fn handle_create_deal(ctx: Context<CreateDeal>, deal_id: u64, args: CreateDealArgs) -> Result<()> {
    require!(args.name.len() <= MAX_NAME_LEN, NovateError::NameTooLong);
    require!(args.url.len() <= MAX_URL_LEN, NovateError::UrlTooLong);
    require!(
        args.split_dev_bps as u64 <= BPS_DENOMINATOR,
        NovateError::InvalidSplit
    );
    require!(args.required_streak >= 1, NovateError::InvalidStreak);
    require!(args.period_secs > 0, NovateError::InvalidPeriod);
    require!(args.inactivity_secs > 0, NovateError::InvalidInactivity);
    validate_price(&args.price)?;

    let deal = &mut ctx.accounts.deal;
    deal.dev = ctx.accounts.dev.key();
    deal.operator = Pubkey::default();
    deal.mint = ctx.accounts.mint.key();
    deal.treasury = TREASURY;
    deal.deal_id = deal_id;
    deal.bump = ctx.bumps.deal;
    deal.status = DealStatus::Open;
    deal.name = args.name;
    deal.url = args.url;
    deal.fee_bps = PLATFORM_FEE_BPS;
    deal.split_dev_bps = args.split_dev_bps;
    deal.threshold = args.threshold;
    deal.required_streak = args.required_streak;
    deal.period_secs = args.period_secs;
    deal.inactivity_secs = args.inactivity_secs;
    deal.price = args.price;
    deal.accepted_at = 0;
    deal.last_payment_at = 0;
    deal.current_period = 0;
    deal.current_period_revenue = 0;
    deal.streak = 0;
    deal.streak_revenue = 0;
    deal.buyout_unlocked = false;
    deal.monthly_revenue = 0;
    deal.total_paid = 0;
    deal.total_platform = 0;
    deal.total_dev = 0;
    deal.total_operator = 0;
    Ok(())
}
