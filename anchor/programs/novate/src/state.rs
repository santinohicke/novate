use anchor_lang::prelude::*;

use crate::constants::{MAX_NAME_LEN, MAX_TIERS, MAX_URL_LEN};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum DealStatus {
    /// Publicado por el dev, sin operador.
    Open,
    /// Aceptado por un operador: admite cobros.
    Active,
    /// El operador compró: final.
    Bought,
    /// Revertido por falta de ventas: final.
    Reverted,
}

/// Tramo de la fórmula por niveles: ingreso mensual en `[min, max)` -> `price`.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub struct Tier {
    pub min: u64,
    pub max: u64,
    pub price: u64,
}

/// Fórmula del precio de compra, pactada al crear el acuerdo.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug, InitSpace)]
pub enum PriceFormula {
    Fixed {
        price: u64,
    },
    Tiered {
        #[max_len(MAX_TIERS)]
        tiers: Vec<Tier>,
    },
    Multiple {
        multiplier: u64,
    },
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug)]
pub struct CreateDealArgs {
    pub name: String,
    pub url: String,
    /// Porcentaje del neto para el dev, en puntos básicos (5000 = 50%).
    pub split_dev_bps: u16,
    /// Meta por período, en unidades mínimas del token.
    pub threshold: u64,
    /// Períodos cumplidos seguidos para habilitar la compra.
    pub required_streak: u16,
    pub period_secs: i64,
    /// Plazo máximo sin ventas antes de poder revertir.
    pub inactivity_secs: i64,
    pub price: PriceFormula,
}

#[account]
#[derive(InitSpace)]
pub struct Deal {
    pub dev: Pubkey,
    /// `Pubkey::default()` hasta que un operador acepta.
    pub operator: Pubkey,
    pub mint: Pubkey,
    pub treasury: Pubkey,
    pub deal_id: u64,
    pub bump: u8,
    pub status: DealStatus,
    #[max_len(MAX_NAME_LEN)]
    pub name: String,
    #[max_len(MAX_URL_LEN)]
    pub url: String,

    // Reglas (fijas desde la creación).
    pub fee_bps: u16,
    pub split_dev_bps: u16,
    pub threshold: u64,
    pub required_streak: u16,
    pub period_secs: i64,
    pub inactivity_secs: i64,
    pub price: PriceFormula,

    // Tiempos.
    pub accepted_at: i64,
    /// Último cobro; al aceptar se inicializa con `accepted_at`.
    pub last_payment_at: i64,

    // Totales para el panel (P14).
    pub total_paid: u64,
    pub total_platform: u64,
    pub total_dev: u64,
    pub total_operator: u64,
}
