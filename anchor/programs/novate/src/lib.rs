use anchor_lang::prelude::*;

declare_id!("11111111111111111111111111111111");

#[program]
pub mod novate {
    use super::*;

    /// Instrucción de humo del andamiaje (T1). T2 la reemplaza por create_deal.
    pub fn ping(_ctx: Context<Ping>) -> Result<()> {
        msg!("novate: ping");
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Ping<'info> {
    pub signer: Signer<'info>,
}
