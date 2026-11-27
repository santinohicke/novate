use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod instructions;
pub mod math;
pub mod state;

use instructions::*;
use state::{CreateDealArgs, Terms, UpdateTermsArgs};

// Placeholder: `anchor keys sync` lo reemplaza por la clave de target/deploy/novate-keypair.json.
declare_id!("3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv");

#[program]
pub mod novate {
    use super::*;

    /// El dev publica un acuerdo `Abierto` con sus reglas, descripción, categoría e imagen.
    pub fn create_deal(ctx: Context<CreateDeal>, deal_id: u64, args: CreateDealArgs) -> Result<()> {
        instructions::create_deal::handle_create_deal(ctx, deal_id, args)
    }

    /// El primer operador que firma lo publicado (con la versión que vio) queda como titular
    /// y el acuerdo pasa a `Activo`. Si el dev editó en el medio, falla con `TermsChanged`.
    pub fn accept_deal(ctx: Context<AcceptDeal>, expected_version: u32) -> Result<()> {
        instructions::accept_deal::handle_accept_deal(ctx, expected_version)
    }

    /// El dev edita la publicación de un acuerdo `Abierto` y sube la versión.
    pub fn update_terms(ctx: Context<UpdateTerms>, args: UpdateTermsArgs) -> Result<()> {
        instructions::update_terms::handle_update_terms(ctx, args)
    }

    /// El dev despublica un acuerdo `Abierto`: la cuenta se cierra y la renta vuelve al dev.
    pub fn close_deal(ctx: Context<CloseDeal>) -> Result<()> {
        instructions::close_deal::handle_close_deal(ctx)
    }

    /// Un operador abre una negociación privada con el dev con su oferta.
    pub fn open_negotiation(ctx: Context<OpenNegotiation>, terms: Terms) -> Result<()> {
        instructions::negotiation::handle_open_negotiation(ctx, terms)
    }

    /// La parte a la que le toca reemplaza la última oferta con la suya.
    pub fn counter_offer(ctx: Context<CounterOffer>, terms: Terms) -> Result<()> {
        instructions::negotiation::handle_counter_offer(ctx, terms)
    }

    /// La parte a la que le toca acepta la última oferta: el acuerdo pasa a `Activo`.
    pub fn accept_negotiation(ctx: Context<AcceptNegotiation>) -> Result<()> {
        instructions::negotiation::handle_accept_negotiation(ctx)
    }

    /// El dev o el operador cierran la negociación; la renta vuelve al operador.
    pub fn close_negotiation(ctx: Context<CloseNegotiation>) -> Result<()> {
        instructions::negotiation::handle_close_negotiation(ctx)
    }

    /// Cobro: divide `amount` entre plataforma, dev y operador en la misma transacción.
    pub fn pay(ctx: Context<Pay>, amount: u64) -> Result<()> {
        instructions::pay::handle_pay(ctx, amount)
    }

    /// Solo el operador titular, con la compra habilitada: paga el precio al dev y el acuerdo queda `Comprado`.
    pub fn buyout(ctx: Context<Buyout>) -> Result<()> {
        instructions::buyout::handle_buyout(ctx)
    }

    /// Cualquiera, pasado el plazo sin ventas: el acuerdo queda `Revertido`.
    pub fn revert(ctx: Context<Revert>) -> Result<()> {
        instructions::revert::handle_revert(ctx)
    }
}
