use anchor_lang::prelude::*;

#[error_code]
pub enum NovateError {
    #[msg("El acuerdo no está Abierto")]
    DealNotOpen,
    #[msg("El acuerdo no está Activo")]
    DealNotActive,
    #[msg("El nombre supera el máximo")]
    NameTooLong,
    #[msg("La URL supera el máximo")]
    UrlTooLong,
    #[msg("Reparto inválido: split_dev_bps debe ser <= 10000")]
    InvalidSplit,
    #[msg("La racha requerida debe ser al menos 1")]
    InvalidStreak,
    #[msg("La duración del período debe ser mayor a 0")]
    InvalidPeriod,
    #[msg("El plazo sin ventas debe ser mayor a 0")]
    InvalidInactivity,
    #[msg("Fórmula de precio inválida")]
    InvalidPriceFormula,
    #[msg("El monto debe ser mayor a 0")]
    ZeroAmount,
    #[msg("Desborde aritmético")]
    MathOverflow,
    #[msg("El token no coincide con el del acuerdo")]
    WrongMint,
    #[msg("La cuenta de destino no pertenece a la parte del acuerdo")]
    WrongDestination,
    #[msg("Tramos desordenados, superpuestos o vacíos")]
    InvalidTiers,
    #[msg("Solo el operador titular puede comprar")]
    NotOperator,
    #[msg("La compra no está habilitada")]
    BuyoutLocked,
    #[msg("El ingreso mensual no cae en ningún tramo")]
    NoMatchingTier,
    #[msg("Todavía no pasó el plazo sin ventas")]
    InactivityNotReached,
    #[msg("El operador tiene que ser una wallet distinta del dev")]
    SelfAccept,
    #[msg("La compra ya está habilitada: el acuerdo no se puede revertir")]
    BuyoutUnlockedNoRevert,
    #[msg("El precio de compra debe ser mayor a 0")]
    ZeroPrice,
    #[msg("Las condiciones publicadas cambiaron: revisá la versión vigente")]
    TermsChanged,
    #[msg("La descripción supera el máximo")]
    DescriptionTooLong,
    #[msg("La wallet no es parte de este acuerdo o negociación")]
    NotAParty,
    #[msg("No es tu turno: la última oferta es tuya")]
    NotYourTurn,
    #[msg("Categoría inválida")]
    InvalidCategory,
    #[msg("El link de la imagen supera el máximo")]
    ImageUrlTooLong,
    #[msg("La negociación es de una publicación anterior de este acuerdo")]
    StaleNegotiation,
}
