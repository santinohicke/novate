use anchor_lang::prelude::*;

use crate::{errors::NovateError, state::*};

#[derive(Accounts)]
pub struct AcceptDeal<'info> {
    pub operator: Signer<'info>,
    #[account(mut)]
    pub deal: Account<'info, Deal>,
}

/// Firma lo publicado: `expected_version` es la versión que vio el operador.
pub fn handle_accept_deal(ctx: Context<AcceptDeal>, expected_version: u32) -> Result<()> {
    let deal = &mut ctx.accounts.deal;
    require!(deal.status == DealStatus::Open, NovateError::DealNotOpen);
    require!(ctx.accounts.operator.key() != deal.dev, NovateError::SelfAccept);
    require!(
        deal.terms_version == expected_version,
        NovateError::TermsChanged
    );
    let now = Clock::get()?.unix_timestamp;
    deal.activate(ctx.accounts.operator.key(), now);
    Ok(())
}
