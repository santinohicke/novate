use anchor_lang::prelude::*;

use crate::{errors::NovateError, state::*};

#[derive(Accounts)]
pub struct AcceptDeal<'info> {
    pub operator: Signer<'info>,
    #[account(mut)]
    pub deal: Account<'info, Deal>,
}

pub fn handle_accept_deal(ctx: Context<AcceptDeal>) -> Result<()> {
    let deal = &mut ctx.accounts.deal;
    require!(deal.status == DealStatus::Open, NovateError::DealNotOpen);
    require!(ctx.accounts.operator.key() != deal.dev, NovateError::SelfAccept);
    let now = Clock::get()?.unix_timestamp;
    deal.operator = ctx.accounts.operator.key();
    deal.status = DealStatus::Active;
    deal.accepted_at = now;
    deal.last_payment_at = now;
    Ok(())
}
