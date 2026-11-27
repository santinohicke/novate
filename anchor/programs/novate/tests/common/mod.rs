//! Helpers de los tests con LiteSVM. Cargan `target/deploy/novate.so`: correr `anchor build` antes.
#![allow(dead_code, clippy::result_large_err)]

use anchor_lang::{
    error::ERROR_CODE_OFFSET,
    prelude::Clock,
    solana_program::{program_option::COption, program_pack::Pack},
    AccountDeserialize, InstructionData, ToAccountMetas,
};
use anchor_spl::token::spl_token;
use litesvm::{types::FailedTransactionMetadata, LiteSVM};
use novate::{
    constants::{DEAL_SEED, NEGOTIATION_SEED, TREASURY},
    errors::NovateError,
    state::{CreateDealArgs, Deal, Negotiation, PriceFormula, Terms, UpdateTermsArgs},
};
use solana_sdk::{
    account::Account,
    instruction::{Instruction, InstructionError},
    pubkey::Pubkey,
    signature::Keypair,
    signer::Signer,
    transaction::{Transaction, TransactionError},
};

pub const USDC: u64 = 1_000_000; // 6 decimales
pub const PERIOD: i64 = 60;
pub const INACTIVITY: i64 = 300;

pub type TxResult = Result<(), FailedTransactionMetadata>;

pub struct Env {
    pub svm: LiteSVM,
    pub mint: Pubkey,
    pub dev: Keypair,
    pub operator: Keypair,
    pub client: Keypair,
    pub dev_token: Pubkey,
    pub operator_token: Pubkey,
    pub client_token: Pubkey,
    pub treasury_token: Pubkey,
}

pub fn program_bytes() -> Vec<u8> {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/deploy/novate.so");
    std::fs::read(path).expect("falta target/deploy/novate.so: correr `anchor build` antes")
}

pub fn default_args() -> CreateDealArgs {
    CreateDealArgs {
        name: "Bot de alertas".to_string(),
        url: "https://example.com".to_string(),
        split_dev_bps: 5_000,
        threshold: 10 * USDC,
        required_streak: 3,
        period_secs: PERIOD,
        inactivity_secs: INACTIVITY,
        price: PriceFormula::Fixed { price: 1_000 * USDC },
        description: "Alertas de precios por Telegram".to_string(),
        category: 3,
        image_url: String::new(),
    }
}

/// Términos de una oferta: 40/60 y precio de compra más bajo que lo publicado.
pub fn offer_terms() -> Terms {
    Terms {
        split_dev_bps: 4_000,
        threshold: 5 * USDC,
        required_streak: 2,
        period_secs: PERIOD,
        inactivity_secs: INACTIVITY,
        price: PriceFormula::Fixed { price: 700 * USDC },
    }
}

impl Env {
    pub fn new() -> Self {
        let mut svm = LiteSVM::new();
        svm.add_program(novate::ID, &program_bytes()).unwrap();
        // Arrancar el reloj en un valor positivo y conocido.
        let mut clock: Clock = svm.get_sysvar();
        clock.unix_timestamp = 1_000_000;
        svm.set_sysvar(&clock);

        let dev = Keypair::new();
        let operator = Keypair::new();
        let client = Keypair::new();
        for kp in [&dev, &operator, &client] {
            svm.airdrop(&kp.pubkey(), 10_000_000_000).unwrap();
        }
        let mint = create_mint(&mut svm, 6);
        let dev_token = create_token_account(&mut svm, &dev.pubkey(), &mint, 0);
        let operator_token =
            create_token_account(&mut svm, &operator.pubkey(), &mint, 100_000 * USDC);
        let client_token = create_token_account(&mut svm, &client.pubkey(), &mint, 100_000 * USDC);
        let treasury_token = create_token_account(&mut svm, &TREASURY, &mint, 0);
        Env {
            svm,
            mint,
            dev,
            operator,
            client,
            dev_token,
            operator_token,
            client_token,
            treasury_token,
        }
    }

    pub fn now(&self) -> i64 {
        self.svm.get_sysvar::<Clock>().unix_timestamp
    }

    pub fn advance(&mut self, secs: i64) {
        let mut clock: Clock = self.svm.get_sysvar();
        clock.unix_timestamp += secs;
        self.svm.set_sysvar(&clock);
    }

    pub fn send(&mut self, ix: Instruction, signers: &[&Keypair]) -> TxResult {
        self.svm.expire_blockhash();
        let tx = Transaction::new_signed_with_payer(
            &[ix],
            Some(&signers[0].pubkey()),
            signers,
            self.svm.latest_blockhash(),
        );
        self.svm.send_transaction(tx).map(|_| ())
    }

    pub fn balance(&self, token_account: &Pubkey) -> u64 {
        let acc = self.svm.get_account(token_account).expect("token account");
        spl_token::state::Account::unpack(&acc.data).unwrap().amount
    }

    pub fn deal(&self, deal: &Pubkey) -> Deal {
        let acc = self.svm.get_account(deal).expect("deal");
        Deal::try_deserialize(&mut acc.data.as_slice()).unwrap()
    }

    // --- Instrucciones ---

    pub fn create_deal(&mut self, deal_id: u64, args: CreateDealArgs) -> (Pubkey, TxResult) {
        let deal = deal_pda(&self.dev.pubkey(), deal_id);
        let ix = Instruction {
            program_id: novate::ID,
            accounts: novate::accounts::CreateDeal {
                dev: self.dev.pubkey(),
                deal,
                mint: self.mint,
                system_program: anchor_lang::system_program::ID,
            }
            .to_account_metas(None),
            data: novate::instruction::CreateDeal { deal_id, args }.data(),
        };
        let dev = self.dev.insecure_clone();
        (deal, self.send(ix, &[&dev]))
    }

    /// Crea un acuerdo con `args` y lo acepta el operador. Falla el test si algo no pasa.
    pub fn active_deal(&mut self, args: CreateDealArgs) -> Pubkey {
        let (deal, res) = self.create_deal(1, args);
        res.expect("create_deal");
        let op = self.operator.insecure_clone();
        self.accept(&deal, &op).expect("accept_deal");
        deal
    }

    /// Firma lo publicado con la versión vigente.
    pub fn accept(&mut self, deal: &Pubkey, operator: &Keypair) -> TxResult {
        let version = self.deal(deal).terms_version;
        self.accept_version(deal, operator, version)
    }

    pub fn accept_version(&mut self, deal: &Pubkey, operator: &Keypair, version: u32) -> TxResult {
        let ix = Instruction {
            program_id: novate::ID,
            accounts: novate::accounts::AcceptDeal {
                operator: operator.pubkey(),
                deal: *deal,
            }
            .to_account_metas(None),
            data: novate::instruction::AcceptDeal { expected_version: version }.data(),
        };
        self.send(ix, &[operator])
    }

    /// Wallet nueva con SOL para pagar comisiones y renta.
    pub fn wallet(&mut self) -> Keypair {
        let kp = Keypair::new();
        self.svm.airdrop(&kp.pubkey(), 10_000_000_000).unwrap();
        kp
    }

    pub fn lamports(&self, key: &Pubkey) -> u64 {
        self.svm.get_account(key).map(|a| a.lamports).unwrap_or(0)
    }

    pub fn exists(&self, key: &Pubkey) -> bool {
        self.svm.get_account(key).is_some_and(|a| a.lamports > 0)
    }

    pub fn negotiation(&self, negotiation: &Pubkey) -> Negotiation {
        let acc = self.svm.get_account(negotiation).expect("negotiation");
        Negotiation::try_deserialize(&mut acc.data.as_slice()).unwrap()
    }

    /// `client` paga la comisión de red para que los saldos de las partes midan solo la renta.
    fn send_fee_by_client(&mut self, ix: Instruction, signer: &Keypair) -> TxResult {
        let client = self.client.insecure_clone();
        self.send(ix, &[&client, signer])
    }

    pub fn update_terms(&mut self, deal: &Pubkey, signer: &Keypair, args: UpdateTermsArgs) -> TxResult {
        let ix = Instruction {
            program_id: novate::ID,
            accounts: novate::accounts::UpdateTerms { dev: signer.pubkey(), deal: *deal }
                .to_account_metas(None),
            data: novate::instruction::UpdateTerms { args }.data(),
        };
        self.send(ix, &[signer])
    }

    pub fn close_deal(&mut self, deal: &Pubkey, signer: &Keypair) -> TxResult {
        let ix = Instruction {
            program_id: novate::ID,
            accounts: novate::accounts::CloseDeal { dev: signer.pubkey(), deal: *deal }
                .to_account_metas(None),
            data: novate::instruction::CloseDeal {}.data(),
        };
        self.send_fee_by_client(ix, signer)
    }

    pub fn open_negotiation(
        &mut self,
        deal: &Pubkey,
        operator: &Keypair,
        terms: Terms,
    ) -> (Pubkey, TxResult) {
        let negotiation = negotiation_pda(deal, &operator.pubkey());
        let ix = Instruction {
            program_id: novate::ID,
            accounts: novate::accounts::OpenNegotiation {
                operator: operator.pubkey(),
                deal: *deal,
                negotiation,
                system_program: anchor_lang::system_program::ID,
            }
            .to_account_metas(None),
            data: novate::instruction::OpenNegotiation { terms }.data(),
        };
        (negotiation, self.send(ix, &[operator]))
    }

    pub fn counter_offer(
        &mut self,
        deal: &Pubkey,
        negotiation: &Pubkey,
        signer: &Keypair,
        terms: Terms,
    ) -> TxResult {
        let ix = Instruction {
            program_id: novate::ID,
            accounts: novate::accounts::CounterOffer {
                signer: signer.pubkey(),
                deal: *deal,
                negotiation: *negotiation,
            }
            .to_account_metas(None),
            data: novate::instruction::CounterOffer { terms }.data(),
        };
        self.send(ix, &[signer])
    }

    /// `operator` es la cuenta que recibe la renta (tiene que ser el de la negociación).
    pub fn accept_negotiation(
        &mut self,
        deal: &Pubkey,
        negotiation: &Pubkey,
        operator: &Pubkey,
        signer: &Keypair,
    ) -> TxResult {
        let ix = Instruction {
            program_id: novate::ID,
            accounts: novate::accounts::AcceptNegotiation {
                signer: signer.pubkey(),
                deal: *deal,
                negotiation: *negotiation,
                operator: *operator,
            }
            .to_account_metas(None),
            data: novate::instruction::AcceptNegotiation {}.data(),
        };
        self.send_fee_by_client(ix, signer)
    }

    pub fn close_negotiation(
        &mut self,
        negotiation: &Pubkey,
        operator: &Pubkey,
        signer: &Keypair,
    ) -> TxResult {
        let ix = Instruction {
            program_id: novate::ID,
            accounts: novate::accounts::CloseNegotiation {
                signer: signer.pubkey(),
                negotiation: *negotiation,
                operator: *operator,
            }
            .to_account_metas(None),
            data: novate::instruction::CloseNegotiation {}.data(),
        };
        self.send_fee_by_client(ix, signer)
    }

    pub fn pay_accounts(&self, deal: &Pubkey) -> novate::accounts::Pay {
        novate::accounts::Pay {
            payer: self.client.pubkey(),
            deal: *deal,
            mint: self.mint,
            payer_token: self.client_token,
            treasury_token: self.treasury_token,
            dev_token: self.dev_token,
            operator_token: self.operator_token,
            token_program: spl_token::ID,
        }
    }

    pub fn pay_with(&mut self, accounts: novate::accounts::Pay, amount: u64) -> TxResult {
        let ix = Instruction {
            program_id: novate::ID,
            accounts: accounts.to_account_metas(None),
            data: novate::instruction::Pay { amount }.data(),
        };
        let client = self.client.insecure_clone();
        self.send(ix, &[&client])
    }

    pub fn pay(&mut self, deal: &Pubkey, amount: u64) -> TxResult {
        let accounts = self.pay_accounts(deal);
        self.pay_with(accounts, amount)
    }

    /// Compra firmada por `signer`, pagando desde `signer_token`.
    pub fn buyout_by(&mut self, deal: &Pubkey, signer: &Keypair, signer_token: Pubkey) -> TxResult {
        let ix = Instruction {
            program_id: novate::ID,
            accounts: novate::accounts::Buyout {
                operator: signer.pubkey(),
                deal: *deal,
                mint: self.mint,
                operator_token: signer_token,
                treasury_token: self.treasury_token,
                dev_token: self.dev_token,
                token_program: spl_token::ID,
            }
            .to_account_metas(None),
            data: novate::instruction::Buyout {}.data(),
        };
        self.send(ix, &[signer])
    }

    pub fn buyout(&mut self, deal: &Pubkey) -> TxResult {
        let op = self.operator.insecure_clone();
        let token = self.operator_token;
        self.buyout_by(deal, &op, token)
    }

    pub fn revert(&mut self, deal: &Pubkey, caller: &Keypair) -> TxResult {
        let ix = Instruction {
            program_id: novate::ID,
            accounts: novate::accounts::Revert {
                caller: caller.pubkey(),
                deal: *deal,
            }
            .to_account_metas(None),
            data: novate::instruction::Revert {}.data(),
        };
        self.send(ix, &[caller])
    }

    /// Un período completo: cobra `amount` (si es > 0) al principio y avanza el reloj un período.
    pub fn period_with(&mut self, deal: &Pubkey, amount: u64) {
        if amount > 0 {
            self.pay(deal, amount).expect("pay");
        }
        self.advance(PERIOD);
    }
}

pub fn deal_pda(dev: &Pubkey, deal_id: u64) -> Pubkey {
    Pubkey::find_program_address(&[DEAL_SEED, dev.as_ref(), &deal_id.to_le_bytes()], &novate::ID)
        .0
}

pub fn negotiation_pda(deal: &Pubkey, operator: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[NEGOTIATION_SEED, deal.as_ref(), operator.as_ref()],
        &novate::ID,
    )
    .0
}

pub fn create_mint(svm: &mut LiteSVM, decimals: u8) -> Pubkey {
    let mint = Pubkey::new_unique();
    let mut data = vec![0u8; spl_token::state::Mint::LEN];
    spl_token::state::Mint {
        mint_authority: COption::Some(Pubkey::new_unique()),
        supply: u64::MAX / 2,
        decimals,
        is_initialized: true,
        freeze_authority: COption::None,
    }
    .pack_into_slice(&mut data);
    set_token_program_account(svm, mint, data);
    mint
}

pub fn create_token_account(
    svm: &mut LiteSVM,
    owner: &Pubkey,
    mint: &Pubkey,
    amount: u64,
) -> Pubkey {
    let address = Pubkey::new_unique();
    let mut data = vec![0u8; spl_token::state::Account::LEN];
    spl_token::state::Account {
        mint: *mint,
        owner: *owner,
        amount,
        delegate: COption::None,
        state: spl_token::state::AccountState::Initialized,
        is_native: COption::None,
        delegated_amount: 0,
        close_authority: COption::None,
    }
    .pack_into_slice(&mut data);
    set_token_program_account(svm, address, data);
    address
}

fn set_token_program_account(svm: &mut LiteSVM, address: Pubkey, data: Vec<u8>) {
    let lamports = svm.minimum_balance_for_rent_exemption(data.len());
    svm.set_account(
        address,
        Account {
            lamports,
            data,
            owner: spl_token::ID,
            executable: false,
            rent_epoch: 0,
        },
    )
    .unwrap();
}

/// Afirma que la transacción falló con un error propio del program.
pub fn assert_novate_err(res: TxResult, expected: NovateError) {
    let code = ERROR_CODE_OFFSET + expected as u32;
    match res {
        Err(meta) => match meta.err {
            TransactionError::InstructionError(_, InstructionError::Custom(c)) if c == code => {}
            other => panic!(
                "se esperaba {expected:?} ({code}), vino {other:?}\nlogs: {:#?}",
                meta.meta.logs
            ),
        },
        Ok(()) => panic!("se esperaba {expected:?} y la transacción pasó"),
    }
}
