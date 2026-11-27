use anchor_lang::prelude::*;

use crate::{errors::NovateError, state::*};

#[derive(Accounts)]
pub struct UpdateTerms<'info> {
    pub dev: Signer<'info>,
    #[account(mut, has_one = dev @ NovateError::NotAParty)]
    pub deal: Account<'info, Deal>,
}

/// El dev edita la publicación de un acuerdo Abierto y sube la versión. No toca negociaciones.
pub fn handle_update_terms(ctx: Context<UpdateTerms>, args: UpdateTermsArgs) -> Result<()> {
    let deal = &mut ctx.accounts.deal;
    require!(deal.status == DealStatus::Open, NovateError::DealNotOpen);
    args.terms.validate()?;
    if let Some(description) = &args.description {
        validate_description(description)?;
    }
    if let Some(category) = args.category {
        validate_category(category)?;
    }
    if let Some(image_url) = &args.image_url {
        validate_image_url(image_url)?;
    }

    deal.set_terms(args.terms);
    if let Some(description) = args.description {
        deal.description = description;
    }
    if let Some(category) = args.category {
        deal.category = category;
    }
    if let Some(image_url) = args.image_url {
        deal.image_url = image_url;
    }
    deal.terms_version = deal
        .terms_version
        .checked_add(1)
        .ok_or(NovateError::MathOverflow)?;
    Ok(())
}
