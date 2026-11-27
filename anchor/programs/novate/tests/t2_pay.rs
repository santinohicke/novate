//! T2: crear, aceptar y cobrar con división (CA1, CA2, CA6).
mod common;

use common::*;
use novate::{errors::NovateError, state::DealStatus};
use solana_sdk::{signature::Keypair, signer::Signer};

#[test]
fn ca1_cobro_de_100_se_divide_3_48_5_48_5_sin_saldo_en_el_program() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let client_before = env.balance(&env.client_token);
    let operator_before = env.balance(&env.operator_token);

    env.pay(&deal, 100 * USDC).expect("pay");

    let half = 48 * USDC + USDC / 2;
    assert_eq!(env.balance(&env.treasury_token), 3 * USDC);
    assert_eq!(env.balance(&env.dev_token), half);
    assert_eq!(env.balance(&env.operator_token) - operator_before, half);
    // Todo lo que salió del cliente llegó a las tres partes: el program no retiene nada.
    assert_eq!(client_before - env.balance(&env.client_token), 100 * USDC);
    // El acuerdo es una cuenta del program, no una cuenta de token: no puede guardar tokens.
    assert_eq!(env.svm.get_account(&deal).unwrap().owner, novate::ID);

    let d = env.deal(&deal);
    assert_eq!(d.total_paid, 100 * USDC);
    assert_eq!(d.total_platform, 3 * USDC);
    assert_eq!(d.total_dev, half);
    assert_eq!(d.total_operator, half);
}

#[test]
fn ca2_abierto_no_cobra_y_activo_si() {
    let mut env = Env::new();
    let (deal, res) = env.create_deal(1, default_args());
    res.expect("create_deal");
    assert_novate_err(env.pay(&deal, 10 * USDC), NovateError::DealNotActive);

    let op = env.operator.insecure_clone();
    env.accept(&deal, &op).expect("accept");
    assert_eq!(env.deal(&deal).status, DealStatus::Active);
    env.pay(&deal, 10 * USDC).expect("pay en Activo");
}

#[test]
fn ca2_segundo_operador_no_puede_aceptar() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let other = Keypair::new();
    env.svm.airdrop(&other.pubkey(), 1_000_000_000).unwrap();
    assert_novate_err(env.accept(&deal, &other), NovateError::DealNotOpen);
    assert_eq!(env.deal(&deal).operator, env.operator.pubkey());
}

#[test]
fn ca6_destino_del_dev_con_otro_dueno_falla() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let mut accounts = env.pay_accounts(&deal);
    accounts.dev_token = create_token_account(&mut env.svm, &env.client.pubkey(), &env.mint, 0);
    assert_novate_err(env.pay_with(accounts, 10 * USDC), NovateError::WrongDestination);
}

#[test]
fn ca6_destino_del_operador_con_otro_dueno_falla() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let mut accounts = env.pay_accounts(&deal);
    accounts.operator_token = create_token_account(&mut env.svm, &env.dev.pubkey(), &env.mint, 0);
    assert_novate_err(env.pay_with(accounts, 10 * USDC), NovateError::WrongDestination);
}

#[test]
fn ca6_destino_de_la_plataforma_con_otro_dueno_falla() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let mut accounts = env.pay_accounts(&deal);
    accounts.treasury_token =
        create_token_account(&mut env.svm, &env.client.pubkey(), &env.mint, 0);
    assert_novate_err(env.pay_with(accounts, 10 * USDC), NovateError::WrongDestination);
}

#[test]
fn ca6_destino_con_otro_token_falla() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let other_mint = create_mint(&mut env.svm, 6);
    let mut accounts = env.pay_accounts(&deal);
    accounts.dev_token = create_token_account(&mut env.svm, &env.dev.pubkey(), &other_mint, 0);
    assert_novate_err(env.pay_with(accounts, 10 * USDC), NovateError::WrongMint);
}

#[test]
fn ca6_mint_distinto_al_del_acuerdo_falla() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let other_mint = create_mint(&mut env.svm, 6);
    let mut accounts = env.pay_accounts(&deal);
    accounts.mint = other_mint;
    accounts.payer_token =
        create_token_account(&mut env.svm, &env.client.pubkey(), &other_mint, 1_000 * USDC);
    assert_novate_err(env.pay_with(accounts, 10 * USDC), NovateError::WrongMint);
}

#[test]
fn cobro_de_cero_falla() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    assert_novate_err(env.pay(&deal, 0), NovateError::ZeroAmount);
}
