use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::{errors::NovateError, math::split_payment, state::*};

#[derive(Accounts)]
pub struct Pay<'info> {
    pub payer: Signer<'info>,
    #[account(mut, constraint = deal.status == DealStatus::Active @ NovateError::DealNotActive)]
    pub deal: Account<'info, Deal>,
    #[account(address = deal.mint @ NovateError::WrongMint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, constraint = payer_token.mint == deal.mint @ NovateError::WrongMint)]
    pub payer_token: Account<'info, TokenAccount>,
    #[account(
        mut,
        constraint = treasury_token.mint == deal.mint @ NovateError::WrongMint,
        constraint = treasury_token.owner == deal.treasury @ NovateError::WrongDestination,
    )]
    pub treasury_token: Account<'info, TokenAccount>,
    #[account(
        mut,
        constraint = dev_token.mint == deal.mint @ NovateError::WrongMint,
        constraint = dev_token.owner == deal.dev @ NovateError::WrongDestination,
    )]
    pub dev_token: Account<'info, TokenAccount>,
    #[account(
        mut,
        constraint = operator_token.mint == deal.mint @ NovateError::WrongMint,
        constraint = operator_token.owner == deal.operator @ NovateError::WrongDestination,
    )]
    pub operator_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

impl<'info> Pay<'info> {
    fn transfer_to(&self, to: &Account<'info, TokenAccount>, amount: u64) -> Result<()> {
        if amount == 0 {
            return Ok(());
        }
        let cpi = CpiContext::new(
            self.token_program.key(),
            TransferChecked {
                from: self.payer_token.to_account_info(),
                mint: self.mint.to_account_info(),
                to: to.to_account_info(),
                authority: self.payer.to_account_info(),
            },
        );
        token::transfer_checked(cpi, amount, self.mint.decimals)
    }
}

pub fn handle_pay(ctx: Context<Pay>, amount: u64) -> Result<()> {
    require!(amount > 0, NovateError::ZeroAmount);
    let now = Clock::get()?.unix_timestamp;
    ctx.accounts.deal.close_periods(now)?;

    let (fee, mut dev, mut operator) = split_payment(
        amount,
        ctx.accounts.deal.fee_bps,
        ctx.accounts.deal.split_dev_bps,
    )?;
    // Compra forzosa: con la compra habilitada, la parte del operador va al dev hasta completar el precio.
    let mut redirected = 0;
    if ctx.accounts.deal.buyout_unlocked {
        redirected = operator.min(ctx.accounts.deal.buyout_remaining());
        operator -= redirected;
        dev = dev.checked_add(redirected).ok_or(NovateError::MathOverflow)?;
    }
    ctx.accounts.transfer_to(&ctx.accounts.treasury_token, fee)?;
    ctx.accounts.transfer_to(&ctx.accounts.dev_token, dev)?;
    ctx.accounts.transfer_to(&ctx.accounts.operator_token, operator)?;

    let deal = &mut ctx.accounts.deal;
    deal.last_payment_at = now;
    deal.current_period_revenue = deal
        .current_period_revenue
        .checked_add(amount)
        .ok_or(NovateError::MathOverflow)?;
    deal.total_paid = deal.total_paid.checked_add(amount).ok_or(NovateError::MathOverflow)?;
    deal.total_platform = deal.total_platform.checked_add(fee).ok_or(NovateError::MathOverflow)?;
    deal.total_dev = deal.total_dev.checked_add(dev).ok_or(NovateError::MathOverflow)?;
    deal.total_operator = deal
        .total_operator
        .checked_add(operator)
        .ok_or(NovateError::MathOverflow)?;
    if redirected > 0 {
        deal.buyout_paid = deal.buyout_paid.checked_add(redirected).ok_or(NovateError::MathOverflow)?;
        if deal.buyout_remaining() == 0 {
            // Precio completo: el operador queda como dueño y termina la intervención de Novate.
            deal.status = DealStatus::Bought;
        }
    }
    Ok(())
}
