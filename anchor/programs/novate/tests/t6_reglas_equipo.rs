//! Reglas decididas por el equipo el 27/11: wallets distintas, sin reversión con la compra
//! habilitada y compra forzosa con la parte del operador.
mod common;

use common::*;
use novate::{
    errors::NovateError,
    state::{CreateDealArgs, DealStatus, PriceFormula},
};
use solana_sdk::{signature::Keypair, signer::Signer};

fn fixed(price: u64) -> CreateDealArgs {
    CreateDealArgs { price: PriceFormula::Fixed { price }, ..default_args() }
}

#[test]
fn el_dev_no_puede_aceptar_su_propio_acuerdo() {
    let mut env = Env::new();
    let (deal, res) = env.create_deal(1, default_args());
    res.expect("create_deal");
    let dev = env.dev.insecure_clone();
    assert_novate_err(env.accept(&deal, &dev), NovateError::SelfAccept);
    assert_eq!(env.deal(&deal).status, DealStatus::Open);
}

#[test]
fn con_la_compra_habilitada_no_se_puede_revertir() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    for _ in 0..3 {
        env.period_with(&deal, 10 * USDC);
    }
    env.advance(INACTIVITY * 2);
    let anyone = Keypair::new();
    env.svm.airdrop(&anyone.pubkey(), 1_000_000_000).unwrap();
    assert_novate_err(env.revert(&deal, &anyone), NovateError::BuyoutUnlockedNoRevert);
    assert_eq!(env.deal(&deal).status, DealStatus::Active);
}

#[test]
fn compra_forzosa_completa_el_precio_con_la_parte_del_operador() {
    let mut env = Env::new();
    let deal = env.active_deal(fixed(30 * USDC));
    for _ in 0..3 {
        env.period_with(&deal, 10 * USDC);
    }
    let (dev0, op0, tr0) = (
        env.balance(&env.dev_token),
        env.balance(&env.operator_token),
        env.balance(&env.treasury_token),
    );
    // Este cobro cierra el 3.er período (habilita la compra) y ya se divide con la regla forzosa.
    env.pay(&deal, 100 * USDC).expect("pay");
    assert_eq!(env.balance(&env.treasury_token) - tr0, 3 * USDC);
    assert_eq!(env.balance(&env.dev_token) - dev0, 78_500_000); // 48,5 + 30 del precio
    assert_eq!(env.balance(&env.operator_token) - op0, 18_500_000); // 48,5 - 30
    let d = env.deal(&deal);
    assert_eq!(d.buyout_paid, 30 * USDC);
    assert_eq!(d.status, DealStatus::Bought);
    assert_novate_err(env.pay(&deal, USDC), NovateError::DealNotActive);
}

#[test]
fn compra_forzosa_parcial_y_el_operador_paga_el_resto() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args()); // precio fijo 1000 USDC
    for _ in 0..3 {
        env.period_with(&deal, 10 * USDC);
    }
    env.pay(&deal, 100 * USDC).expect("pay"); // 48,5 del operador van al precio
    let d = env.deal(&deal);
    assert_eq!(d.status, DealStatus::Active);
    assert_eq!(d.buyout_paid, 48_500_000);

    let (dev0, op0, tr0) = (
        env.balance(&env.dev_token),
        env.balance(&env.operator_token),
        env.balance(&env.treasury_token),
    );
    env.buyout(&deal).expect("buyout del resto");
    // Resto 951,5: comisión 3% = 28,545; al dev 922,955.
    assert_eq!(op0 - env.balance(&env.operator_token), 951_500_000);
    assert_eq!(env.balance(&env.treasury_token) - tr0, 28_545_000);
    assert_eq!(env.balance(&env.dev_token) - dev0, 922_955_000);
    assert_eq!(env.deal(&deal).status, DealStatus::Bought);
}

#[test]
fn crear_con_precio_cero_falla() {
    let mut env = Env::new();
    let (_, res) = env.create_deal(1, fixed(0));
    assert_novate_err(res, NovateError::ZeroPrice);
}
