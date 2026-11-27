use anchor_lang::prelude::*;

use crate::{errors::NovateError, state::*};

#[derive(Accounts)]
pub struct CloseDeal<'info> {
    #[account(mut)]
    pub dev: Signer<'info>,
    #[account(
        mut,
        has_one = dev @ NovateError::NotAParty,
        constraint = deal.status == DealStatus::Open @ NovateError::DealNotOpen,
        close = dev,
    )]
    pub deal: Account<'info, Deal>,
}

/// Despublicar: cierra la cuenta de un acuerdo Abierto y la renta vuelve al dev.
/// Las negociaciones abiertas quedan vencidas; sus partes las cierran con `close_negotiation`.
pub fn handle_close_deal(_ctx: Context<CloseDeal>) -> Result<()> {
    Ok(())
}
