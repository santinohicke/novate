use anchor_lang::prelude::*;

use crate::{
    constants::{MAX_NAME_LEN, MAX_TIERS, MAX_URL_LEN},
    errors::NovateError,
    math::buyout_price,
};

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

    // Períodos y racha (P9). El período i va de accepted_at + i*period_secs a accepted_at + (i+1)*period_secs.
    /// Índice del período en curso.
    pub current_period: u64,
    /// Facturado en el período en curso.
    pub current_period_revenue: u64,
    /// Períodos cumplidos seguidos.
    pub streak: u16,
    /// Suma de lo facturado en los períodos de la racha actual (hasta habilitar la compra).
    pub streak_revenue: u64,
    /// Compra habilitada: no se vuelve a bloquear.
    pub buyout_unlocked: bool,
    /// Promedio de la racha que habilitó la compra; lo usan las fórmulas de precio.
    pub monthly_revenue: u64,
    /// Precio de compra, fijado al habilitarse la compra.
    pub buyout_price: u64,
    /// Parte del precio ya pagada al dev con la parte del operador de cada cobro (compra forzosa).
    pub buyout_paid: u64,

    // Totales para el panel (P14).
    pub total_paid: u64,
    pub total_platform: u64,
    pub total_dev: u64,
    pub total_operator: u64,
}

impl Deal {
    /// Cierra perezosamente los períodos vencidos hasta `now` (P9): el primero con lo facturado
    /// acumulado; si hubo más, están vacíos y cuentan como no cumplidos.
    pub fn close_periods(&mut self, now: i64) -> Result<()> {
        let elapsed = now
            .checked_sub(self.accepted_at)
            .ok_or(NovateError::MathOverflow)?
            .max(0);
        let target = (elapsed / self.period_secs) as u64;
        if target <= self.current_period {
            return Ok(());
        }
        self.close_one(self.current_period_revenue)?;
        if target - self.current_period > 1 {
            self.close_one(0)?;
        }
        self.current_period = target;
        self.current_period_revenue = 0;
        Ok(())
    }

    fn close_one(&mut self, revenue: u64) -> Result<()> {
        // Un período sin cobros nunca cuenta como cumplido, aunque la meta sea 0.
        let met = revenue > 0 && revenue >= self.threshold;
        if !met {
            self.streak = 0;
            self.streak_revenue = 0;
            return Ok(());
        }
        self.streak = self.streak.saturating_add(1);
        if !self.buyout_unlocked {
            self.streak_revenue = self
                .streak_revenue
                .checked_add(revenue)
                .ok_or(NovateError::MathOverflow)?;
            if self.streak >= self.required_streak {
                self.buyout_unlocked = true;
                self.monthly_revenue = self.streak_revenue / self.required_streak as u64;
                self.buyout_price = buyout_price(&self.price, self.monthly_revenue)?;
            }
        }
        Ok(())
    }

    /// Lo que falta pagar del precio de compra.
    pub fn buyout_remaining(&self) -> u64 {
        self.buyout_price.saturating_sub(self.buyout_paid)
    }
}
