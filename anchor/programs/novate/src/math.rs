use anchor_lang::prelude::*;

use crate::{
    constants::{BPS_DENOMINATOR, MAX_TIERS},
    errors::NovateError,
    state::{PriceFormula, Tier},
};

/// `floor(amount * bps / 10000)` con aritmética chequeada.
pub fn bps_of(amount: u64, bps: u16) -> Result<u64> {
    let v = (amount as u128)
        .checked_mul(bps as u128)
        .ok_or(NovateError::MathOverflow)?
        / BPS_DENOMINATOR as u128;
    u64::try_from(v).map_err(|_| error!(NovateError::MathOverflow))
}

/// Reparto de un cobro (P6). Devuelve `(plataforma, dev, operador)`; el resto de redondeo va al dev.
pub fn split_payment(amount: u64, fee_bps: u16, split_dev_bps: u16) -> Result<(u64, u64, u64)> {
    let fee = bps_of(amount, fee_bps)?;
    let net = amount.checked_sub(fee).ok_or(NovateError::MathOverflow)?;
    let operator_bps = (BPS_DENOMINATOR as u16)
        .checked_sub(split_dev_bps)
        .ok_or(NovateError::InvalidSplit)?;
    let operator = bps_of(net, operator_bps)?;
    let dev = net.checked_sub(operator).ok_or(NovateError::MathOverflow)?;
    Ok((fee, dev, operator))
}

/// Reparto de la compra (P6): `(plataforma, dev)`.
pub fn split_buyout(price: u64, fee_bps: u16) -> Result<(u64, u64)> {
    let fee = bps_of(price, fee_bps)?;
    let dev = price.checked_sub(fee).ok_or(NovateError::MathOverflow)?;
    Ok((fee, dev))
}

/// Tramos válidos (P10): 1 a 5, cada uno `min < max`, ordenados y sin superponerse (`max[i] <= min[i+1]`).
pub fn validate_tiers(tiers: &[Tier]) -> Result<()> {
    require!(
        !tiers.is_empty() && tiers.len() <= MAX_TIERS,
        NovateError::InvalidTiers
    );
    for t in tiers {
        require!(t.min < t.max, NovateError::InvalidTiers);
    }
    for w in tiers.windows(2) {
        require!(w[0].max <= w[1].min, NovateError::InvalidTiers);
    }
    Ok(())
}

/// Precio de compra según la fórmula pactada y el ingreso mensual (P10, P11).
pub fn buyout_price(formula: &PriceFormula, monthly_revenue: u64) -> Result<u64> {
    match formula {
        PriceFormula::Fixed { price } => Ok(*price),
        // El tramo con el mayor `min <= ingreso` (cubre huecos y lo que pasa del último tramo);
        // si el ingreso está debajo del primer tramo, el primero. Nunca falla: la compra forzosa
        // necesita un precio siempre.
        PriceFormula::Tiered { tiers } => tiers
            .iter()
            .rev()
            .find(|t| monthly_revenue >= t.min)
            .or_else(|| tiers.first())
            .map(|t| t.price)
            .ok_or_else(|| error!(NovateError::InvalidTiers)),
        PriceFormula::Multiple { multiplier } => monthly_revenue
            .checked_mul(*multiplier)
            .ok_or_else(|| error!(NovateError::MathOverflow)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tier(min: u64, max: u64, price: u64) -> Tier {
        Tier { min, max, price }
    }

    #[test]
    fn ca4b_niveles_borde_cae_en_el_tramo_superior() {
        let f = PriceFormula::Tiered { tiers: vec![tier(0, 1_000, 10), tier(1_000, 100_000, 20)] };
        assert_eq!(buyout_price(&f, 999).unwrap(), 10);
        assert_eq!(buyout_price(&f, 1_000).unwrap(), 20);
        // Por encima del último tramo: el último. Debajo del primero o en un hueco: el tramo de abajo.
        assert_eq!(buyout_price(&f, 100_000).unwrap(), 20);
        let g = PriceFormula::Tiered { tiers: vec![tier(100, 200, 10), tier(500, 900, 30)] };
        assert_eq!(buyout_price(&g, 50).unwrap(), 10);
        assert_eq!(buyout_price(&g, 300).unwrap(), 10);
    }

    #[test]
    fn ca4b_multiplo_y_fijo() {
        assert_eq!(buyout_price(&PriceFormula::Multiple { multiplier: 12 }, 20).unwrap(), 240);
        assert!(buyout_price(&PriceFormula::Multiple { multiplier: u64::MAX }, 2).is_err());
        assert_eq!(buyout_price(&PriceFormula::Fixed { price: 7 }, 0).unwrap(), 7);
    }

    #[test]
    fn ca4b_tramos_invalidos() {
        assert!(validate_tiers(&[tier(0, 10, 1), tier(10, 20, 2)]).is_ok());
        assert!(validate_tiers(&[tier(10, 20, 2), tier(0, 10, 1)]).is_err()); // desordenados
        assert!(validate_tiers(&[tier(0, 15, 1), tier(10, 20, 2)]).is_err()); // superpuestos
        assert!(validate_tiers(&[tier(5, 5, 1)]).is_err()); // min == max
        assert!(validate_tiers(&[]).is_err());
    }

    #[test]
    fn ca1_split_exacto() {
        // 100 USDC (6 decimales), 3%, 50/50.
        assert_eq!(split_payment(100_000_000, 300, 5000).unwrap(), (3_000_000, 48_500_000, 48_500_000));
    }

    #[test]
    fn resto_al_dev() {
        let (f, d, o) = split_payment(101, 300, 5000).unwrap();
        assert_eq!((f, d, o), (3, 49, 49));
        let (f, d, o) = split_payment(7, 0, 5000).unwrap();
        assert_eq!(f + d + o, 7);
        assert_eq!((d, o), (4, 3));
    }
}
