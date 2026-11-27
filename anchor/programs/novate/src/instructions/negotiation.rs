use anchor_lang::prelude::*;

use crate::{constants::NEGOTIATION_SEED, errors::NovateError, state::*};

#[derive(Accounts)]
pub struct OpenNegotiation<'info> {
    /// Abre la negociación y paga su renta.
    #[account(mut)]
    pub operator: Signer<'info>,
    #[account(constraint = deal.status == DealStatus::Open @ NovateError::DealNotOpen)]
    pub deal: Box<Account<'info, Deal>>,
    /// Una sola por operador y acuerdo: un segundo `init` falla.
    #[account(
        init,
        payer = operator,
        space = 8 + Negotiation::INIT_SPACE,
        seeds = [NEGOTIATION_SEED, deal.key().as_ref(), operator.key().as_ref()],
        bump,
    )]
    pub negotiation: Box<Account<'info, Negotiation>>,
    pub system_program: Program<'info, System>,
}

pub fn handle_open_negotiation(ctx: Context<OpenNegotiation>, terms: Terms) -> Result<()> {
    let deal = &ctx.accounts.deal;
    let operator = ctx.accounts.operator.key();
    require!(operator != deal.dev, NovateError::SelfAccept);
    terms.validate()?;
    let negotiation = &mut ctx.accounts.negotiation;
    negotiation.deal = deal.key();
    negotiation.dev = deal.dev;
    negotiation.operator = operator;
    negotiation.terms = terms;
    negotiation.last_offer_by = Party::Operator;
    negotiation.bump = ctx.bumps.negotiation;
    negotiation.deal_created_slot = deal.created_slot;
    Ok(())
}

#[derive(Accounts)]
pub struct CounterOffer<'info> {
    pub signer: Signer<'info>,
    /// Solo lectura: la contraoferta exige que el acuerdo siga Abierto y sea el mismo.
    #[account(constraint = deal.status == DealStatus::Open @ NovateError::DealNotOpen)]
    pub deal: Box<Account<'info, Deal>>,
    #[account(mut, has_one = deal)]
    pub negotiation: Account<'info, Negotiation>,
}

/// La parte a la que le toca reemplaza la oferta con la suya. No toca la publicación.
pub fn handle_counter_offer(ctx: Context<CounterOffer>, terms: Terms) -> Result<()> {
    let negotiation = &mut ctx.accounts.negotiation;
    require!(
        negotiation.deal_created_slot == ctx.accounts.deal.created_slot,
        NovateError::StaleNegotiation
    );
    let party = negotiation.require_turn(&ctx.accounts.signer.key())?;
    terms.validate()?;
    negotiation.terms = terms;
    negotiation.last_offer_by = party;
    Ok(())
}

#[derive(Accounts)]
pub struct AcceptNegotiation<'info> {
    pub signer: Signer<'info>,
    #[account(mut)]
    pub deal: Box<Account<'info, Deal>>,
    #[account(mut, has_one = deal, has_one = operator, close = operator)]
    pub negotiation: Box<Account<'info, Negotiation>>,
    /// CHECK: validado con `has_one = operator` de la negociación; solo recibe la renta.
    #[account(mut)]
    pub operator: UncheckedAccount<'info>,
}

/// La parte a la que le toca acepta la última oferta: el acuerdo pasa a Activo con esas
/// condiciones y ese operador, y la negociación se cierra (renta al operador).
pub fn handle_accept_negotiation(ctx: Context<AcceptNegotiation>) -> Result<()> {
    let negotiation = &ctx.accounts.negotiation;
    negotiation.require_turn(&ctx.accounts.signer.key())?;
    let deal = &mut ctx.accounts.deal;
    require!(deal.status == DealStatus::Open, NovateError::DealNotOpen);
    require!(
        deal.created_slot == negotiation.deal_created_slot,
        NovateError::StaleNegotiation
    );
    let now = Clock::get()?.unix_timestamp;
    deal.set_terms(negotiation.terms.clone());
    deal.terms_version = deal
        .terms_version
        .checked_add(1)
        .ok_or(NovateError::MathOverflow)?;
    deal.activate(negotiation.operator, now);
    Ok(())
}

#[derive(Accounts)]
pub struct CloseNegotiation<'info> {
    pub signer: Signer<'info>,
    /// No lee el acuerdo: se puede cerrar aunque el acuerdo se haya despublicado.
    #[account(mut, has_one = operator, close = operator)]
    pub negotiation: Account<'info, Negotiation>,
    /// CHECK: validado con `has_one = operator` de la negociación; solo recibe la renta.
    #[account(mut)]
    pub operator: UncheckedAccount<'info>,
}

/// El dev o el operador cierran la negociación en cualquier momento; la renta vuelve al operador.
pub fn handle_close_negotiation(ctx: Context<CloseNegotiation>) -> Result<()> {
    ctx.accounts
        .negotiation
        .party_of(&ctx.accounts.signer.key())?;
    Ok(())
}
