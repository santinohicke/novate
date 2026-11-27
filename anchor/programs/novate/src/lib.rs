use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod instructions;
pub mod math;
pub mod state;

use instructions::*;
use state::CreateDealArgs;

// Placeholder: `anchor keys sync` lo reemplaza por la clave de target/deploy/novate-keypair.json.
declare_id!("EXYT94DUUNccQ3epvjUori6ih1ysKJW5EN86EdBsWYCR");

#[program]
pub mod novate {
    use super::*;

    /// El dev publica un acuerdo `Abierto` con sus reglas (fijas desde acá).
    pub fn create_deal(ctx: Context<CreateDeal>, deal_id: u64, args: CreateDealArgs) -> Result<()> {
        instructions::create_deal::handle_create_deal(ctx, deal_id, args)
    }

    /// El primer operador que acepta queda como titular y el acuerdo pasa a `Activo`.
    pub fn accept_deal(ctx: Context<AcceptDeal>) -> Result<()> {
        instructions::accept_deal::handle_accept_deal(ctx)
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
