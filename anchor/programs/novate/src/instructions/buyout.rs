use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::{
    errors::NovateError,
    math::split_buyout,
    state::*,
};

#[derive(Accounts)]
pub struct Buyout<'info> {
    pub operator: Signer<'info>,
    #[account(
        mut,
        constraint = deal.status == DealStatus::Active @ NovateError::DealNotActive,
        constraint = deal.operator == operator.key() @ NovateError::NotOperator,
    )]
    pub deal: Account<'info, Deal>,
    #[account(address = deal.mint @ NovateError::WrongMint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, constraint = operator_token.mint == deal.mint @ NovateError::WrongMint)]
    pub operator_token: Account<'info, TokenAccount>,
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
    pub token_program: Program<'info, Token>,
}

impl<'info> Buyout<'info> {
    fn transfer_to(&self, to: &Account<'info, TokenAccount>, amount: u64) -> Result<()> {
        if amount == 0 {
            return Ok(());
        }
        let cpi = CpiContext::new(
            self.token_program.key(),
            TransferChecked {
                from: self.operator_token.to_account_info(),
                mint: self.mint.to_account_info(),
                to: to.to_account_info(),
                authority: self.operator.to_account_info(),
            },
        );
        token::transfer_checked(cpi, amount, self.mint.decimals)
    }
}

pub fn handle_buyout(ctx: Context<Buyout>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    ctx.accounts.deal.close_periods(now)?;
    require!(ctx.accounts.deal.buyout_unlocked, NovateError::BuyoutLocked);

    // Paga lo que falta del precio (la compra forzosa puede haber pagado una parte).
    let remaining = ctx.accounts.deal.buyout_remaining();
    let (fee, dev) = split_buyout(remaining, ctx.accounts.deal.fee_bps)?;
    ctx.accounts.transfer_to(&ctx.accounts.treasury_token, fee)?;
    ctx.accounts.transfer_to(&ctx.accounts.dev_token, dev)?;

    // Estado final: el program no acepta más instrucciones sobre este acuerdo (P12).
    let deal = &mut ctx.accounts.deal;
    deal.buyout_paid = deal.buyout_price;
    deal.status = DealStatus::Bought;
    Ok(())
}
