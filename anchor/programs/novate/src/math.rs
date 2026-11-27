use anchor_lang::prelude::*;

use crate::{constants::BPS_DENOMINATOR, errors::NovateError};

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

#[cfg(test)]
mod tests {
    use super::*;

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
