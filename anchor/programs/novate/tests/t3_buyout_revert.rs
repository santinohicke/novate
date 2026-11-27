//! T3: períodos, racha, compra y reversión (CA3, CA4, CA4b, CA5).
//! Los tests avanzan el reloj con el sysvar Clock; el período dura `PERIOD` segundos.
mod common;

use common::*;
use novate::{
    errors::NovateError,
    state::{CreateDealArgs, DealStatus, PriceFormula, Tier},
};
use solana_sdk::{signature::Keypair, signer::Signer};

fn args_with_price(price: PriceFormula) -> CreateDealArgs {
    CreateDealArgs {
        price,
        ..default_args()
    }
}

// ---------- CA3: racha ----------

#[test]
fn ca3_tres_periodos_cumplidos_habilitan_la_compra() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    for _ in 0..3 {
        env.period_with(&deal, 10 * USDC); // justo la meta
    }
    env.buyout(&deal).expect("buyout con racha 3");
    let d = env.deal(&deal);
    assert_eq!(d.status, DealStatus::Bought);
    assert!(d.buyout_unlocked);
    assert_eq!(d.streak, 3);
}

#[test]
fn ca3_dos_periodos_cumplidos_no_alcanzan() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    env.period_with(&deal, 10 * USDC);
    env.period_with(&deal, 10 * USDC);
    // Período 2 en curso, todavía sin cerrar.
    env.pay(&deal, 10 * USDC).expect("pay");
    assert_novate_err(env.buyout(&deal), NovateError::BuyoutLocked);
    assert_eq!(env.deal(&deal).streak, 2);
}

#[test]
fn ca3_periodo_bajo_la_meta_corta_la_racha() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    env.period_with(&deal, 10 * USDC);
    env.period_with(&deal, 9 * USDC); // bajo la meta: racha a 0
    env.period_with(&deal, 10 * USDC);
    env.period_with(&deal, 10 * USDC);
    // Un buyout fallido revierte también el cierre perezoso de períodos:
    // un cobro chico cierra los períodos vencidos para poder leer la racha.
    env.pay(&deal, 1).expect("pay cierra períodos");
    assert_novate_err(env.buyout(&deal), NovateError::BuyoutLocked);
    assert_eq!(env.deal(&deal).streak, 2);

    // Un tercer período cumplido seguido sí la habilita.
    env.period_with(&deal, 10 * USDC);
    env.buyout(&deal).expect("buyout con racha 3");
}

#[test]
fn ca3_periodo_sin_cobros_corta_la_racha() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    env.period_with(&deal, 10 * USDC);
    env.period_with(&deal, 10 * USDC);
    env.period_with(&deal, 0); // sin ningún cobro: no cumplido
    env.period_with(&deal, 10 * USDC);
    // Un buyout fallido revierte también el cierre perezoso de períodos:
    // un cobro chico cierra los períodos vencidos para poder leer la racha.
    env.pay(&deal, 1).expect("pay cierra períodos");
    assert_novate_err(env.buyout(&deal), NovateError::BuyoutLocked);
    assert_eq!(env.deal(&deal).streak, 1);
}

#[test]
fn ca3_varios_periodos_vacios_seguidos_cortan_la_racha() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    env.period_with(&deal, 10 * USDC);
    env.period_with(&deal, 10 * USDC);
    env.advance(3 * PERIOD); // tres períodos sin cobros (dentro del plazo de inactividad)
    env.period_with(&deal, 10 * USDC);
    // Un buyout fallido revierte también el cierre perezoso de períodos:
    // un cobro chico cierra los períodos vencidos para poder leer la racha.
    env.pay(&deal, 1).expect("pay cierra períodos");
    assert_novate_err(env.buyout(&deal), NovateError::BuyoutLocked);
    assert_eq!(env.deal(&deal).streak, 1);
}

#[test]
fn ca3_la_compra_habilitada_no_se_vuelve_a_bloquear() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    for _ in 0..3 {
        env.period_with(&deal, 10 * USDC);
    }
    env.period_with(&deal, USDC); // cierra el 3.º (habilita) y el 4.º queda bajo la meta
    env.advance(PERIOD);
    env.pay(&deal, USDC).expect("pay"); // cierra el período bajo la meta
    let d = env.deal(&deal);
    assert!(d.buyout_unlocked);
    assert_eq!(d.streak, 0);
    env.buyout(&deal).expect("buyout sigue habilitado");
}

// ---------- CA4: compra ----------

#[test]
fn ca4_solo_el_operador_titular_puede_comprar() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    for _ in 0..3 {
        env.period_with(&deal, 10 * USDC);
    }
    let intruder = Keypair::new();
    env.svm.airdrop(&intruder.pubkey(), 1_000_000_000).unwrap();
    let intruder_token =
        create_token_account(&mut env.svm, &intruder.pubkey(), &env.mint, 10_000 * USDC);
    assert_novate_err(
        env.buyout_by(&deal, &intruder, intruder_token),
        NovateError::NotOperator,
    );
    assert_eq!(env.deal(&deal).status, DealStatus::Active);
}

#[test]
fn ca4_compra_paga_al_dev_cierra_el_acuerdo_y_bloquea_cobros() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args()); // precio fijo: 1000 USDC
    for _ in 0..3 {
        env.period_with(&deal, 10 * USDC);
    }
    let dev_before = env.balance(&env.dev_token);
    let treasury_before = env.balance(&env.treasury_token);
    let operator_before = env.balance(&env.operator_token);

    env.buyout(&deal).expect("buyout");

    assert_eq!(env.balance(&env.dev_token) - dev_before, 970 * USDC);
    assert_eq!(env.balance(&env.treasury_token) - treasury_before, 30 * USDC);
    assert_eq!(operator_before - env.balance(&env.operator_token), 1_000 * USDC);
    assert_eq!(env.deal(&deal).status, DealStatus::Bought);

    assert_novate_err(env.pay(&deal, 10 * USDC), NovateError::DealNotActive);
    assert_novate_err(env.buyout(&deal), NovateError::DealNotActive);
    let anyone = env.client.insecure_clone();
    env.advance(INACTIVITY);
    assert_novate_err(env.revert(&deal, &anyone), NovateError::DealNotActive);
}

#[test]
fn ca4_compra_con_destino_del_dev_ajeno_falla() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    for _ in 0..3 {
        env.period_with(&deal, 10 * USDC);
    }
    env.dev_token = create_token_account(&mut env.svm, &env.operator.pubkey(), &env.mint, 0);
    assert_novate_err(env.buyout(&deal), NovateError::WrongDestination);
}

// ---------- CA4b: fórmulas de precio ----------

fn tiers_args(tiers: Vec<Tier>) -> CreateDealArgs {
    args_with_price(PriceFormula::Tiered { tiers })
}

#[test]
fn ca4b_niveles_borde_cae_en_el_tramo_superior() {
    let mut env = Env::new();
    let deal = env.active_deal(tiers_args(vec![
        Tier { min: 0, max: 20 * USDC, price: 500 * USDC },
        Tier { min: 20 * USDC, max: 100 * USDC, price: 900 * USDC },
    ]));
    for _ in 0..3 {
        env.period_with(&deal, 20 * USDC); // ingreso mensual = 20, justo en el borde
    }
    let dev_before = env.balance(&env.dev_token);
    env.buyout(&deal).expect("buyout");
    assert_eq!(env.deal(&deal).monthly_revenue, 20 * USDC);
    // 900 - 3% = 873.
    assert_eq!(env.balance(&env.dev_token) - dev_before, 873 * USDC);
}

#[test]
fn ca4b_niveles_ingreso_por_encima_de_la_tabla_usa_el_ultimo_tramo() {
    // La compra forzosa necesita un precio siempre: fuera de la tabla se usa el tramo más cercano de abajo.
    let mut env = Env::new();
    let deal = env.active_deal(tiers_args(vec![Tier {
        min: 0,
        max: 20 * USDC,
        price: 500 * USDC,
    }]));
    for _ in 0..3 {
        env.period_with(&deal, 20 * USDC);
    }
    env.buyout(&deal).expect("buyout");
    let d = env.deal(&deal);
    assert_eq!(d.buyout_price, 500 * USDC);
    assert_eq!(d.status, DealStatus::Bought);
}

#[test]
fn ca4b_multiplo_usa_el_promedio_de_la_racha() {
    let mut env = Env::new();
    let deal = env.active_deal(args_with_price(PriceFormula::Multiple { multiplier: 12 }));
    env.period_with(&deal, 10 * USDC);
    env.period_with(&deal, 20 * USDC);
    env.period_with(&deal, 30 * USDC);
    let dev_before = env.balance(&env.dev_token);
    let treasury_before = env.balance(&env.treasury_token);
    env.buyout(&deal).expect("buyout");
    // Promedio 20 x 12 = 240; comisión 7,2; dev 232,8.
    assert_eq!(env.deal(&deal).monthly_revenue, 20 * USDC);
    assert_eq!(env.balance(&env.treasury_token) - treasury_before, 7_200_000);
    assert_eq!(env.balance(&env.dev_token) - dev_before, 232_800_000);
}

#[test]
fn ca4b_crear_con_tramos_desordenados_falla() {
    let mut env = Env::new();
    let (_, res) = env.create_deal(
        1,
        tiers_args(vec![
            Tier { min: 20, max: 100, price: 2 },
            Tier { min: 0, max: 20, price: 1 },
        ]),
    );
    assert_novate_err(res, NovateError::InvalidTiers);
}

#[test]
fn ca4b_crear_con_tramos_superpuestos_falla() {
    let mut env = Env::new();
    let (_, res) = env.create_deal(
        1,
        tiers_args(vec![
            Tier { min: 0, max: 30, price: 1 },
            Tier { min: 20, max: 100, price: 2 },
        ]),
    );
    assert_novate_err(res, NovateError::InvalidTiers);
}

// ---------- CA5: reversión ----------

#[test]
fn ca5_reversion_antes_del_plazo_falla_y_despues_cualquiera_revierte() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let anyone = Keypair::new();
    env.svm.airdrop(&anyone.pubkey(), 1_000_000_000).unwrap();

    env.advance(INACTIVITY - 1);
    assert_novate_err(env.revert(&deal, &anyone), NovateError::InactivityNotReached);

    env.advance(1);
    env.revert(&deal, &anyone).expect("revert");
    assert_eq!(env.deal(&deal).status, DealStatus::Reverted);

    assert_novate_err(env.pay(&deal, 10 * USDC), NovateError::DealNotActive);
    assert_novate_err(env.buyout(&deal), NovateError::DealNotActive);
}

#[test]
fn ca5_el_plazo_se_cuenta_desde_el_ultimo_cobro() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let anyone = Keypair::new();
    env.svm.airdrop(&anyone.pubkey(), 1_000_000_000).unwrap();

    env.advance(INACTIVITY - 10);
    env.pay(&deal, USDC).expect("pay");
    env.advance(INACTIVITY - 1);
    assert_novate_err(env.revert(&deal, &anyone), NovateError::InactivityNotReached);
    env.advance(1);
    env.revert(&deal, &anyone).expect("revert");
    assert_eq!(env.deal(&deal).status, DealStatus::Reverted);
}
