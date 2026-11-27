use anchor_lang::prelude::*;
use anchor_spl::token::Mint;

use crate::{constants::*, errors::NovateError, state::*};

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

pub fn handle_create_deal(ctx: Context<CreateDeal>, deal_id: u64, args: CreateDealArgs) -> Result<()> {
    require!(args.name.len() <= MAX_NAME_LEN, NovateError::NameTooLong);
    require!(args.url.len() <= MAX_URL_LEN, NovateError::UrlTooLong);
    validate_description(&args.description)?;
    validate_category(args.category)?;
    validate_image_url(&args.image_url)?;
    let terms = args.terms();
    terms.validate()?;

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
    deal.description = args.description;
    deal.category = args.category;
    deal.image_url = args.image_url;
    deal.terms_version = 1;
    deal.fee_bps = PLATFORM_FEE_BPS;
    deal.set_terms(terms);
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
    deal.created_slot = Clock::get()?.slot;
    Ok(())
}
