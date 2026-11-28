export class AccountError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "AccountError";
    this.status = status;
  }
}

export function asAccountError(error, fallback, status = 500) {
  if (error instanceof AccountError) return error;
  const message = error?.message || "";
  if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return new AccountError(message, 500);
  return new AccountError(fallback, status);
}
