use anchor_lang::prelude::*;

/// Comisión de la plataforma, en puntos básicos (300 = 3%). Ver P5 en preguntas.md.
pub const PLATFORM_FEE_BPS: u16 = 300;

/// Wallet de la plataforma (treasury) que recibe la comisión. Ver P3 y P5.
pub const TREASURY: Pubkey = pubkey!("Hb1CnZXcmijNohCdwP5QcJQaPxf5RN6Dzpcek5sYRm8S");

pub const BPS_DENOMINATOR: u64 = 10_000;
pub const DEAL_SEED: &[u8] = b"deal";
pub const MAX_NAME_LEN: usize = 32;
pub const MAX_URL_LEN: usize = 128;
pub const MAX_TIERS: usize = 5;
pub const NEGOTIATION_SEED: &[u8] = b"negotiation";
pub const MAX_DESCRIPTION_LEN: usize = 200;
pub const MAX_IMAGE_URL_LEN: usize = 200;
/// Categorías válidas: 0 Web/SaaS, 1 App móvil, 2 Extensión, 3 Bot, 4 API, 5 Otro.
pub const CATEGORY_COUNT: u8 = 6;
