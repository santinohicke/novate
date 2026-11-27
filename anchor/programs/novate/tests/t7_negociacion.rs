//! Cambio `negociacion`: descripción, publicación editable con versión, despublicar y
//! negociación privada oferta contra oferta (CN1 a CN9b del intent).
mod common;

use common::*;
use novate::{
    errors::NovateError,
    state::{CreateDealArgs, Deal, DealStatus, Party, PriceFormula, Terms, UpdateTermsArgs},
};
use solana_sdk::{pubkey::Pubkey, signature::Keypair, signer::Signer};

fn terms_of(d: &Deal) -> Terms {
    Terms {
        split_dev_bps: d.split_dev_bps,
        threshold: d.threshold,
        required_streak: d.required_streak,
        period_secs: d.period_secs,
        inactivity_secs: d.inactivity_secs,
        price: d.price.clone(),
    }
}

fn published_terms() -> Terms {
    default_args().terms()
}

/// Contraoferta del dev: 45/55 y precio intermedio.
fn dev_counter_terms() -> Terms {
    Terms {
        split_dev_bps: 4_500,
        price: PriceFormula::Fixed { price: 850 * USDC },
        ..offer_terms()
    }
}

fn edit(terms: Terms) -> UpdateTermsArgs {
    UpdateTermsArgs { terms, description: None, category: None, image_url: None }
}

fn open_deal(env: &mut Env) -> Pubkey {
    let (deal, res) = env.create_deal(1, default_args());
    res.expect("create_deal");
    deal
}

/// Acuerdo abierto con una negociación del operador por defecto (oferta `offer_terms`).
fn deal_with_negotiation(env: &mut Env) -> (Pubkey, Pubkey) {
    let deal = open_deal(env);
    let op = env.operator.insecure_clone();
    let (neg, res) = env.open_negotiation(&deal, &op, offer_terms());
    res.expect("open_negotiation");
    (deal, neg)
}

fn keys(env: &Env) -> (Keypair, Keypair) {
    (env.dev.insecure_clone(), env.operator.insecure_clone())
}

// --- CN1: descripción, categoría e imagen ---

#[test]
fn cn1_crear_guarda_descripcion_categoria_e_imagen_con_version_1() {
    let mut env = Env::new();
    let args = CreateDealArgs {
        description: "d".repeat(200),
        category: 5,
        image_url: format!("https://novate.pages.dev/api/image/{}", "x".repeat(165)),
        ..default_args()
    };
    assert_eq!(args.image_url.len(), 200);
    let (deal, res) = env.create_deal(1, args.clone());
    res.expect("create_deal");
    let d = env.deal(&deal);
    assert_eq!(d.description, args.description);
    assert_eq!(d.category, 5);
    assert_eq!(d.image_url, args.image_url);
    assert_eq!(d.url, args.url);
    assert_eq!(d.terms_version, 1);
}

#[test]
fn cn1_descripcion_de_mas_de_200_bytes_falla() {
    let mut env = Env::new();
    let args = CreateDealArgs { description: "d".repeat(201), ..default_args() };
    assert_novate_err(env.create_deal(1, args).1, NovateError::DescriptionTooLong);
}

#[test]
fn cn1_imagen_de_mas_de_200_bytes_falla() {
    let mut env = Env::new();
    let args = CreateDealArgs { image_url: "i".repeat(201), ..default_args() };
    assert_novate_err(env.create_deal(1, args).1, NovateError::ImageUrlTooLong);
}

#[test]
fn cn1_categoria_fuera_de_la_lista_falla() {
    let mut env = Env::new();
    let args = CreateDealArgs { category: 6, ..default_args() };
    assert_novate_err(env.create_deal(1, args).1, NovateError::InvalidCategory);
}

// --- CN2: editar la publicación ---

#[test]
fn cn2_el_dev_edita_la_publicacion_y_sube_la_version() {
    let mut env = Env::new();
    let deal = open_deal(&mut env);
    let (dev, _) = keys(&env);
    let args = UpdateTermsArgs {
        terms: offer_terms(),
        description: Some("Nueva descripción".to_string()),
        category: Some(1),
        image_url: Some("https://novate.pages.dev/api/image/abc".to_string()),
    };
    env.update_terms(&deal, &dev, args.clone()).expect("update_terms");
    let d = env.deal(&deal);
    assert_eq!(terms_of(&d), offer_terms());
    assert_eq!(d.terms_version, 2);
    assert_eq!(d.description, "Nueva descripción");
    assert_eq!(d.category, 1);
    assert_eq!(d.image_url, "https://novate.pages.dev/api/image/abc");
    assert_eq!(d.status, DealStatus::Open);

    // Sin descripción, categoría ni imagen: esas quedan como estaban; la versión sigue subiendo.
    env.update_terms(&deal, &dev, edit(published_terms())).expect("update_terms 2");
    let d = env.deal(&deal);
    assert_eq!(terms_of(&d), published_terms());
    assert_eq!(d.terms_version, 3);
    assert_eq!(d.description, "Nueva descripción");
    assert_eq!(d.category, 1);
    // Nombre, link, token, comisión y plataforma no cambian.
    assert_eq!(d.name, default_args().name);
    assert_eq!(d.url, default_args().url);
    assert_eq!(d.mint, env.mint);
}

#[test]
fn cn2_editar_con_condiciones_invalidas_falla() {
    let mut env = Env::new();
    let deal = open_deal(&mut env);
    let (dev, _) = keys(&env);
    let cases = [
        (Terms { split_dev_bps: 10_001, ..offer_terms() }, NovateError::InvalidSplit),
        (Terms { required_streak: 0, ..offer_terms() }, NovateError::InvalidStreak),
        (Terms { period_secs: 0, ..offer_terms() }, NovateError::InvalidPeriod),
        (Terms { inactivity_secs: 0, ..offer_terms() }, NovateError::InvalidInactivity),
        (
            Terms { price: PriceFormula::Fixed { price: 0 }, ..offer_terms() },
            NovateError::ZeroPrice,
        ),
    ];
    for (terms, expected) in cases {
        assert_novate_err(env.update_terms(&deal, &dev, edit(terms)), expected);
    }
    let too_long = UpdateTermsArgs { description: Some("d".repeat(201)), ..edit(offer_terms()) };
    assert_novate_err(env.update_terms(&deal, &dev, too_long), NovateError::DescriptionTooLong);
    let bad_cat = UpdateTermsArgs { category: Some(9), ..edit(offer_terms()) };
    assert_novate_err(env.update_terms(&deal, &dev, bad_cat), NovateError::InvalidCategory);
    let bad_img = UpdateTermsArgs { image_url: Some("i".repeat(201)), ..edit(offer_terms()) };
    assert_novate_err(env.update_terms(&deal, &dev, bad_img), NovateError::ImageUrlTooLong);
    let d = env.deal(&deal);
    assert_eq!(terms_of(&d), published_terms());
    assert_eq!(d.terms_version, 1);
}

#[test]
fn cn2_quien_no_es_el_dev_no_puede_editar() {
    let mut env = Env::new();
    let deal = open_deal(&mut env);
    let (_, op) = keys(&env);
    assert_novate_err(env.update_terms(&deal, &op, edit(offer_terms())), NovateError::NotAParty);
}

#[test]
fn cn2_editar_un_acuerdo_activo_falla() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let (dev, _) = keys(&env);
    assert_novate_err(env.update_terms(&deal, &dev, edit(offer_terms())), NovateError::DealNotOpen);
}

// --- CN3: firmar con la versión vista ---

#[test]
fn cn3_firmar_con_version_vieja_falla_y_con_la_vigente_funciona() {
    let mut env = Env::new();
    let deal = open_deal(&mut env);
    let (dev, op) = keys(&env);
    env.update_terms(&deal, &dev, edit(offer_terms())).expect("update_terms");
    assert_novate_err(env.accept_version(&deal, &op, 1), NovateError::TermsChanged);
    assert_eq!(env.deal(&deal).status, DealStatus::Open);
    env.accept_version(&deal, &op, 2).expect("accept_deal v2");
    let d = env.deal(&deal);
    assert_eq!(d.status, DealStatus::Active);
    assert_eq!(d.operator, op.pubkey());
    assert_eq!(terms_of(&d), offer_terms());
}

// --- CN4: abrir una negociación ---

#[test]
fn cn4_el_operador_abre_una_negociacion_valida() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let n = env.negotiation(&neg);
    assert_eq!(n.deal, deal);
    assert_eq!(n.dev, env.dev.pubkey());
    assert_eq!(n.operator, env.operator.pubkey());
    assert_eq!(n.terms, offer_terms());
    assert_eq!(n.last_offer_by, Party::Operator);
    // La publicación no cambia al abrir una negociación.
    let d = env.deal(&deal);
    assert_eq!(terms_of(&d), published_terms());
    assert_eq!(d.terms_version, 1);
    assert_eq!(d.status, DealStatus::Open);
}

#[test]
fn cn4_negociacion_con_condiciones_invalidas_falla() {
    let mut env = Env::new();
    let deal = open_deal(&mut env);
    let (_, op) = keys(&env);
    let bad = Terms { price: PriceFormula::Multiple { multiplier: 0 }, ..offer_terms() };
    assert_novate_err(env.open_negotiation(&deal, &op, bad).1, NovateError::InvalidPriceFormula);
    let bad = Terms { split_dev_bps: 10_001, ..offer_terms() };
    assert_novate_err(env.open_negotiation(&deal, &op, bad).1, NovateError::InvalidSplit);
}

#[test]
fn cn4_el_dev_no_puede_negociar_consigo_mismo() {
    let mut env = Env::new();
    let deal = open_deal(&mut env);
    let (dev, _) = keys(&env);
    assert_novate_err(env.open_negotiation(&deal, &dev, offer_terms()).1, NovateError::SelfAccept);
}

#[test]
fn cn4_un_operador_no_puede_tener_dos_negociaciones_en_el_mismo_proyecto() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (_, op) = keys(&env);
    let (_, res) = env.open_negotiation(&deal, &op, dev_counter_terms());
    assert!(res.is_err(), "la segunda negociación del mismo operador tenía que fallar");
    assert_eq!(env.negotiation(&neg).terms, offer_terms());
    // Otro operador sí puede negociar el mismo proyecto en paralelo.
    let op2 = env.wallet();
    let (neg2, res) = env.open_negotiation(&deal, &op2, dev_counter_terms());
    res.expect("segundo operador");
    assert_ne!(neg, neg2);
}

#[test]
fn negociar_un_acuerdo_que_no_esta_abierto_falla() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let op2 = env.wallet();
    assert_novate_err(env.open_negotiation(&deal, &op2, offer_terms()).1, NovateError::DealNotOpen);
}

// --- CN5: el dev acepta la oferta del operador ---

#[test]
fn cn5_el_dev_acepta_la_oferta_y_el_acuerdo_queda_activo_con_esas_condiciones() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, op) = keys(&env);
    let rent = env.lamports(&neg);
    assert!(rent > 0);
    let op_before = env.lamports(&op.pubkey());

    env.accept_negotiation(&deal, &neg, &op.pubkey(), &dev).expect("accept_negotiation");

    let d = env.deal(&deal);
    assert_eq!(d.status, DealStatus::Active);
    assert_eq!(d.operator, op.pubkey());
    assert_eq!(terms_of(&d), offer_terms());
    assert_eq!(d.accepted_at, env.now());
    assert_eq!(d.last_payment_at, env.now());
    assert!(!env.exists(&neg), "la negociación tenía que cerrarse");
    assert_eq!(env.lamports(&op.pubkey()), op_before + rent, "la renta vuelve al operador");

    // Cobra con el reparto negociado: 40% del neto para el dev, 60% para el operador.
    env.pay(&deal, 100 * USDC).expect("pay");
    assert_eq!(env.balance(&env.dev_token), 38_800_000);
    assert_eq!(env.balance(&env.treasury_token), 3 * USDC);
}

// --- CN6: contraoferta del dev y el operador acepta ---

#[test]
fn cn6_el_dev_contraoferta_y_el_operador_acepta_con_esas_condiciones() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, op) = keys(&env);

    env.counter_offer(&deal, &neg, &dev, dev_counter_terms()).expect("counter_offer");
    let n = env.negotiation(&neg);
    assert_eq!(n.terms, dev_counter_terms());
    assert_eq!(n.last_offer_by, Party::Dev);
    // La publicación sigue igual.
    let d = env.deal(&deal);
    assert_eq!(terms_of(&d), published_terms());
    assert_eq!(d.terms_version, 1);

    // Ida y vuelta: el operador vuelve a ofertar y el dev contraoferta otra vez.
    env.counter_offer(&deal, &neg, &op, offer_terms()).expect("operador contraoferta");
    assert_eq!(env.negotiation(&neg).last_offer_by, Party::Operator);
    env.counter_offer(&deal, &neg, &dev, dev_counter_terms()).expect("dev contraoferta 2");

    let rent = env.lamports(&neg);
    let op_before = env.lamports(&op.pubkey());
    env.accept_negotiation(&deal, &neg, &op.pubkey(), &op).expect("operador acepta");
    let d = env.deal(&deal);
    assert_eq!(d.status, DealStatus::Active);
    assert_eq!(d.operator, op.pubkey());
    assert_eq!(terms_of(&d), dev_counter_terms());
    assert!(!env.exists(&neg));
    assert_eq!(env.lamports(&op.pubkey()), op_before + rent);
}

// --- CN7: turno y partes ---

#[test]
fn cn7_quien_hizo_la_ultima_oferta_no_puede_aceptarla_ni_volver_a_ofertar() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, op) = keys(&env);
    assert_novate_err(
        env.accept_negotiation(&deal, &neg, &op.pubkey(), &op),
        NovateError::NotYourTurn,
    );
    assert_novate_err(env.counter_offer(&deal, &neg, &op, dev_counter_terms()), NovateError::NotYourTurn);

    env.counter_offer(&deal, &neg, &dev, dev_counter_terms()).expect("counter_offer");
    assert_novate_err(
        env.accept_negotiation(&deal, &neg, &op.pubkey(), &dev),
        NovateError::NotYourTurn,
    );
    assert_novate_err(env.counter_offer(&deal, &neg, &dev, offer_terms()), NovateError::NotYourTurn);
    assert_eq!(env.deal(&deal).status, DealStatus::Open);
}

#[test]
fn cn7_otra_wallet_no_puede_aceptar_contraofertar_ni_cerrar() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, op) = keys(&env);
    let stranger = env.wallet();
    assert_novate_err(
        env.accept_negotiation(&deal, &neg, &op.pubkey(), &stranger),
        NovateError::NotAParty,
    );
    assert_novate_err(
        env.counter_offer(&deal, &neg, &stranger, dev_counter_terms()),
        NovateError::NotAParty,
    );
    assert_novate_err(
        env.close_negotiation(&neg, &op.pubkey(), &stranger),
        NovateError::NotAParty,
    );

    // Una contraoferta del dev a un operador no la puede aceptar otro operador.
    env.counter_offer(&deal, &neg, &dev, dev_counter_terms()).expect("counter_offer");
    let op2 = env.wallet();
    assert_novate_err(
        env.accept_negotiation(&deal, &neg, &op.pubkey(), &op2),
        NovateError::NotAParty,
    );
    // Ni desviando la renta a otra cuenta.
    assert!(env.accept_negotiation(&deal, &neg, &op2.pubkey(), &op).is_err());
    assert!(env.close_negotiation(&neg, &op2.pubkey(), &op).is_err());
    assert_eq!(env.deal(&deal).status, DealStatus::Open);
    assert!(env.exists(&neg));
}

#[test]
fn negociacion_de_otro_acuerdo_no_se_puede_aceptar_en_este() {
    let mut env = Env::new();
    let (_, neg) = deal_with_negotiation(&mut env);
    let (other, res) = env.create_deal(2, default_args());
    res.expect("create_deal 2");
    let (dev, op) = keys(&env);
    assert!(env.accept_negotiation(&other, &neg, &op.pubkey(), &dev).is_err());
    assert_eq!(env.deal(&other).status, DealStatus::Open);
}

// --- CN8: el acuerdo dejó de estar Abierto ---

#[test]
fn cn8_si_el_acuerdo_dejo_de_estar_abierto_aceptar_falla_y_cerrar_funciona() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, op) = keys(&env);
    // Otro operador firma lo publicado.
    let op2 = env.wallet();
    env.accept(&deal, &op2).expect("op2 firma lo publicado");

    assert_novate_err(
        env.accept_negotiation(&deal, &neg, &op.pubkey(), &dev),
        NovateError::DealNotOpen,
    );
    let d = env.deal(&deal);
    assert_eq!(d.operator, op2.pubkey());
    assert_eq!(terms_of(&d), published_terms());

    let rent = env.lamports(&neg);
    let op_before = env.lamports(&op.pubkey());
    env.close_negotiation(&neg, &op.pubkey(), &op).expect("el operador cierra");
    assert!(!env.exists(&neg));
    assert_eq!(env.lamports(&op.pubkey()), op_before + rent);
}

#[test]
fn cn8_al_aceptar_una_negociacion_las_otras_quedan_vencidas() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, op) = keys(&env);
    let op2 = env.wallet();
    let (neg2, res) = env.open_negotiation(&deal, &op2, dev_counter_terms());
    res.expect("op2 negocia");

    env.accept_negotiation(&deal, &neg2, &op2.pubkey(), &dev).expect("dev acepta op2");
    assert_novate_err(
        env.accept_negotiation(&deal, &neg, &op.pubkey(), &dev),
        NovateError::DealNotOpen,
    );
    // El dev la cierra y la renta vuelve al operador.
    let rent = env.lamports(&neg);
    let op_before = env.lamports(&op.pubkey());
    env.close_negotiation(&neg, &op.pubkey(), &dev).expect("el dev cierra");
    assert!(!env.exists(&neg));
    assert_eq!(env.lamports(&op.pubkey()), op_before + rent);
    assert_eq!(env.deal(&deal).operator, op2.pubkey());
}

#[test]
fn cn8_el_dev_o_el_operador_pueden_cerrar_en_cualquier_momento() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, op) = keys(&env);
    // El dev rechaza aunque sea el turno del dev.
    env.close_negotiation(&neg, &op.pubkey(), &dev).expect("el dev cierra");
    assert!(!env.exists(&neg));

    // Se puede volver a abrir y el operador se retira aunque sea el turno del dev.
    let (neg, res) = env.open_negotiation(&deal, &op, offer_terms());
    res.expect("reabrir");
    env.close_negotiation(&neg, &op.pubkey(), &op).expect("el operador se retira");
    assert!(!env.exists(&neg));
    assert_eq!(env.deal(&deal).status, DealStatus::Open);
}

// --- CN9: editar no toca las negociaciones ---

#[test]
fn cn9_editar_la_publicacion_no_modifica_las_negociaciones() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, op) = keys(&env);
    let before = env.negotiation(&neg);
    let edited = Terms { split_dev_bps: 7_000, ..published_terms() };
    env.update_terms(&deal, &dev, edit(edited.clone())).expect("update_terms");
    let after = env.negotiation(&neg);
    assert_eq!(after.terms, before.terms);
    assert_eq!(after.last_offer_by, before.last_offer_by);
    assert_eq!(after.deal, before.deal);
    assert_eq!(after.operator, before.operator);
    assert_eq!(terms_of(&env.deal(&deal)), edited);

    // Aceptar la negociación usa sus condiciones, no las de la publicación editada.
    env.accept_negotiation(&deal, &neg, &op.pubkey(), &dev).expect("accept_negotiation");
    assert_eq!(terms_of(&env.deal(&deal)), offer_terms());
}

// --- CN9b: despublicar ---

#[test]
fn cn9b_el_dev_despublica_y_la_renta_vuelve_al_dev() {
    let mut env = Env::new();
    let deal = open_deal(&mut env);
    let (dev, _) = keys(&env);
    let rent = env.lamports(&deal);
    let dev_before = env.lamports(&dev.pubkey());
    env.close_deal(&deal, &dev).expect("close_deal");
    assert!(!env.exists(&deal));
    assert_eq!(env.lamports(&dev.pubkey()), dev_before + rent);
}

#[test]
fn cn9b_despublicar_un_acuerdo_activo_falla() {
    let mut env = Env::new();
    let deal = env.active_deal(default_args());
    let (dev, _) = keys(&env);
    assert_novate_err(env.close_deal(&deal, &dev), NovateError::DealNotOpen);
    assert!(env.exists(&deal));
}

#[test]
fn cn9b_quien_no_es_el_dev_no_puede_despublicar() {
    let mut env = Env::new();
    let deal = open_deal(&mut env);
    let (_, op) = keys(&env);
    assert_novate_err(env.close_deal(&deal, &op), NovateError::NotAParty);
    assert!(env.exists(&deal));
}

#[test]
fn cn9b_aceptar_una_negociacion_de_un_acuerdo_despublicado_falla_y_cerrarla_funciona() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, op) = keys(&env);
    env.close_deal(&deal, &dev).expect("close_deal");
    assert!(env.accept_negotiation(&deal, &neg, &op.pubkey(), &dev).is_err());
    assert!(env.exists(&neg));
    // Firmar lo publicado tampoco funciona.
    let op2 = env.wallet();
    assert!(env.accept_version(&deal, &op2, 1).is_err());

    let rent = env.lamports(&neg);
    let op_before = env.lamports(&op.pubkey());
    env.close_negotiation(&neg, &op.pubkey(), &op).expect("close_negotiation sin acuerdo");
    assert!(!env.exists(&neg));
    assert_eq!(env.lamports(&op.pubkey()), op_before + rent);
}

// --- Pulido S1/S2: negociación vieja sobre un acuerdo recreado, y contraoferta con acuerdo no Abierto ---

#[test]
fn s1_negociacion_vieja_no_sirve_para_un_acuerdo_recreado_con_el_mismo_deal_id() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, op) = keys(&env);
    // El dev contraoferta: le toca al operador.
    env.counter_offer(&deal, &neg, &dev, dev_counter_terms()).expect("counter_offer");
    env.close_deal(&deal, &dev).expect("close_deal");

    // Pasa el tiempo y el dev vuelve a publicar con el mismo deal_id (misma PDA).
    let slot = env.svm.get_sysvar::<solana_sdk::clock::Clock>().slot;
    env.svm.warp_to_slot(slot + 10);
    let args = CreateDealArgs { name: "Otro producto".into(), ..default_args() };
    let (deal2, res) = env.create_deal(1, args);
    res.expect("create_deal de nuevo");
    assert_eq!(deal2, deal, "misma PDA");

    assert_novate_err(
        env.accept_negotiation(&deal, &neg, &op.pubkey(), &op),
        NovateError::StaleNegotiation,
    );
    assert_novate_err(
        env.counter_offer(&deal, &neg, &op, offer_terms()),
        NovateError::StaleNegotiation,
    );
    let d = env.deal(&deal);
    assert_eq!(d.status, DealStatus::Open);
    assert_eq!(d.operator, Pubkey::default());
    assert_eq!(terms_of(&d), published_terms());

    // La negociación vieja se puede cerrar y la renta vuelve al operador.
    let rent = env.lamports(&neg);
    let op_before = env.lamports(&op.pubkey());
    env.close_negotiation(&neg, &op.pubkey(), &op).expect("close_negotiation");
    assert!(!env.exists(&neg));
    assert_eq!(env.lamports(&op.pubkey()), op_before + rent);
}

#[test]
fn s2_contraofertar_con_el_acuerdo_ya_activo_falla() {
    let mut env = Env::new();
    let (deal, neg) = deal_with_negotiation(&mut env);
    let (dev, _) = keys(&env);
    // Otro operador firma lo publicado: el acuerdo pasa a Activo.
    let op2 = env.wallet();
    env.accept(&deal, &op2).expect("accept_deal");
    assert_novate_err(
        env.counter_offer(&deal, &neg, &dev, dev_counter_terms()),
        NovateError::DealNotOpen,
    );
    assert_eq!(env.negotiation(&neg).last_offer_by, Party::Operator);
}
