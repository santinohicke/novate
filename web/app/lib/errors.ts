export function parseTransactionError(err: unknown): string {
  // Rechazo desde Wallet Standard
  if (err instanceof Error && err.message.includes("User rejected")) {
    return "La transacción fue rechazada en la wallet.";
  }

  // TODO(T5): mapear errores del program con el cliente Codama de novate.

  const message = getDeepestMessage(err);
  return message.length > 200 ? `${message.slice(0, 200)}...` : message;
}

function getDeepestMessage(err: unknown): string {
  let deepest = err instanceof Error ? err.message : String(err);
  let current: unknown = err;

  while (current instanceof Error && current.cause) {
    current = current.cause;
    if (current instanceof Error) {
      deepest = current.message;
    }
  }

  return deepest;
}
