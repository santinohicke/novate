use anchor_lang::prelude::*;

use crate::{errors::NovateError, state::*};

#[derive(Accounts)]
pub struct Revert<'info> {
    /// Cualquier wallet puede ejecutar la reversión.
    pub caller: Signer<'info>,
    #[account(
        mut,
        constraint = deal.status == DealStatus::Active @ NovateError::DealNotActive,
    )]
    pub deal: Account<'info, Deal>,
}

pub fn handle_revert(ctx: Context<Revert>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let deal = &mut ctx.accounts.deal;
    deal.close_periods(now)?;
    let deadline = deal
        .last_payment_at
        .checked_add(deal.inactivity_secs)
        .ok_or(NovateError::MathOverflow)?;
    require!(now >= deadline, NovateError::InactivityNotReached);
    // El operador pierde la licencia: el acuerdo queda `Revertido` (final).
    deal.status = DealStatus::Reverted;
    Ok(())
}
