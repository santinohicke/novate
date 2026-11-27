use anchor_lang::prelude::*;

use crate::{
    constants::{
        BPS_DENOMINATOR, CATEGORY_COUNT, MAX_DESCRIPTION_LEN, MAX_IMAGE_URL_LEN, MAX_NAME_LEN,
        MAX_TIERS, MAX_URL_LEN,
    },
    errors::NovateError,
    math::{buyout_price, validate_tiers},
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

/// Condiciones negociables: las que el dev publica y edita, y las que viajan en cada oferta.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug, InitSpace)]
pub struct Terms {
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

impl Terms {
    /// Mismas validaciones al crear, editar u ofertar.
    pub fn validate(&self) -> Result<()> {
        require!(
            self.split_dev_bps as u64 <= BPS_DENOMINATOR,
            NovateError::InvalidSplit
        );
        require!(self.required_streak >= 1, NovateError::InvalidStreak);
        require!(self.period_secs > 0, NovateError::InvalidPeriod);
        require!(self.inactivity_secs > 0, NovateError::InvalidInactivity);
        validate_price(&self.price)
    }
}

pub fn validate_price(price: &PriceFormula) -> Result<()> {
    match price {
        PriceFormula::Fixed { price } => require!(*price > 0, NovateError::ZeroPrice),
        PriceFormula::Multiple { multiplier } => {
            require!(*multiplier >= 1, NovateError::InvalidPriceFormula);
        }
        PriceFormula::Tiered { tiers } => {
            validate_tiers(tiers)?;
            require!(tiers.iter().all(|t| t.price > 0), NovateError::ZeroPrice);
        }
    }
    Ok(())
}

/// Descripción, categoría e imagen de la publicación.
pub fn validate_description(description: &str) -> Result<()> {
    require!(
        description.len() <= MAX_DESCRIPTION_LEN,
        NovateError::DescriptionTooLong
    );
    Ok(())
}

pub fn validate_category(category: u8) -> Result<()> {
    require!(category < CATEGORY_COUNT, NovateError::InvalidCategory);
    Ok(())
}

pub fn validate_image_url(image_url: &str) -> Result<()> {
    require!(
        image_url.len() <= MAX_IMAGE_URL_LEN,
        NovateError::ImageUrlTooLong
    );
    Ok(())
}

/// Edición de la publicación: los términos siempre; descripción, categoría e imagen si vienen.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug)]
pub struct UpdateTermsArgs {
    pub terms: Terms,
    pub description: Option<String>,
    pub category: Option<u8>,
    pub image_url: Option<String>,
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
    /// Descripción corta (hasta 200 bytes).
    pub description: String,
    /// 0 Web/SaaS, 1 App móvil, 2 Extensión, 3 Bot, 4 API, 5 Otro.
    pub category: u8,
    /// Link de la imagen de portada (hasta 200 bytes; vacío = sin imagen).
    pub image_url: String,
}

impl CreateDealArgs {
    pub fn terms(&self) -> Terms {
        Terms {
            split_dev_bps: self.split_dev_bps,
            threshold: self.threshold,
            required_streak: self.required_streak,
            period_secs: self.period_secs,
            inactivity_secs: self.inactivity_secs,
            price: self.price.clone(),
        }
    }
}

/// Quién hizo la última oferta de una negociación.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum Party {
    Dev,
    Operator,
}

/// Negociación privada entre un operador y el dev: PDA `["negotiation", deal, operator]`.
/// Guarda la última oferta y quién la hizo; la otra parte la acepta o contraoferta.
#[account]
#[derive(InitSpace)]
pub struct Negotiation {
    pub deal: Pubkey,
    /// Copia del dev del acuerdo: permite cerrar aunque el acuerdo ya no exista.
    pub dev: Pubkey,
    pub operator: Pubkey,
    pub terms: Terms,
    pub last_offer_by: Party,
    pub bump: u8,
    /// Copia de `deal.created_slot` al abrirse: si el acuerdo se despublica y se recrea con el
    /// mismo `deal_id` (misma PDA), esta negociación ya no sirve para el acuerdo nuevo.
    pub deal_created_slot: u64,
}

impl Negotiation {
    /// Qué parte es `key`; otra wallet -> `NotAParty`.
    pub fn party_of(&self, key: &Pubkey) -> Result<Party> {
        if *key == self.dev {
            Ok(Party::Dev)
        } else if *key == self.operator {
            Ok(Party::Operator)
        } else {
            err!(NovateError::NotAParty)
        }
    }

    /// La parte que firma tiene que ser la que NO hizo la última oferta.
    pub fn require_turn(&self, key: &Pubkey) -> Result<Party> {
        let party = self.party_of(key)?;
        require!(party != self.last_offer_by, NovateError::NotYourTurn);
        Ok(party)
    }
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
    /// Link del producto.
    #[max_len(MAX_URL_LEN)]
    pub url: String,
    #[max_len(MAX_DESCRIPTION_LEN)]
    pub description: String,
    pub category: u8,
    #[max_len(MAX_IMAGE_URL_LEN)]
    pub image_url: String,
    /// Versión de las condiciones publicadas: empieza en 1 y sube en cada edición.
    pub terms_version: u32,

    // Reglas: editables mientras está Abierto; fijas desde que se acepta.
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

    /// Slot de creación: distingue un acuerdo recreado con el mismo `deal_id` (misma PDA).
    pub created_slot: u64,
}

impl Deal {
    /// Reemplaza los términos negociables (solo mientras está Abierto).
    pub fn set_terms(&mut self, terms: Terms) {
        self.split_dev_bps = terms.split_dev_bps;
        self.threshold = terms.threshold;
        self.required_streak = terms.required_streak;
        self.period_secs = terms.period_secs;
        self.inactivity_secs = terms.inactivity_secs;
        self.price = terms.price;
    }

    /// El operador queda como titular y el acuerdo pasa a Activo.
    pub fn activate(&mut self, operator: Pubkey, now: i64) {
        self.operator = operator;
        self.status = DealStatus::Active;
        self.accepted_at = now;
        self.last_payment_at = now;
    }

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
