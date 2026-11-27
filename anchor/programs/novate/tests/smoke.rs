//! Test de humo del andamiaje (T1): carga el program compilado en LiteSVM
//! y ejecuta la instrucción `ping`. Requiere `anchor build` antes.
use anchor_lang::InstructionData;
use litesvm::LiteSVM;
use solana_sdk::{
    instruction::{AccountMeta, Instruction},
    signature::Keypair,
    signer::Signer,
    transaction::Transaction,
};

#[test]
fn ping_runs() {
    let program_id = novate::ID;
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!("../../../target/deploy/novate.so");
    svm.add_program(program_id, bytes).unwrap();

    let user = Keypair::new();
    svm.airdrop(&user.pubkey(), 1_000_000_000).unwrap();

    let ix = Instruction {
        program_id,
        accounts: vec![AccountMeta::new_readonly(user.pubkey(), true)],
        data: novate::instruction::Ping {}.data(),
    };
    let tx = Transaction::new_signed_with_payer(
        &[ix],
        Some(&user.pubkey()),
        &[&user],
        svm.latest_blockhash(),
    );
    svm.send_transaction(tx).expect("ping debería pasar");
}
