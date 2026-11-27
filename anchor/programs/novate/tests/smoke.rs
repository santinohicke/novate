//! Humo: el program carga en LiteSVM y crea un acuerdo `Abierto` con las reglas pedidas.
mod common;

use common::*;
use novate::{
    constants::{PLATFORM_FEE_BPS, TREASURY},
    state::DealStatus,
};
use solana_sdk::signer::Signer;

#[test]
fn create_deal_guarda_las_reglas() {
    let mut env = Env::new();
    let args = default_args();
    let (deal, res) = env.create_deal(7, args.clone());
    res.expect("create_deal");
    let d = env.deal(&deal);
    assert_eq!(d.status, DealStatus::Open);
    assert_eq!(d.dev, env.dev.pubkey());
    assert_eq!(d.mint, env.mint);
    assert_eq!(d.treasury, TREASURY);
    assert_eq!(d.fee_bps, PLATFORM_FEE_BPS);
    assert_eq!(d.deal_id, 7);
    assert_eq!(d.split_dev_bps, args.split_dev_bps);
    assert_eq!(d.threshold, args.threshold);
    assert_eq!(d.required_streak, args.required_streak);
    assert_eq!(d.price, args.price);
}
