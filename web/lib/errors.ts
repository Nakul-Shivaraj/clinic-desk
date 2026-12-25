// Errors that are safe to show to the user. Anything else becomes a 500.
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string, // machine-readable, e.g. "slot_unavailable"
  ) {
    super(message);
  }
}

export const badRequest = (msg: string, code?: string) => new AppError(400, msg, code);
export const unauthorized = (msg = "Please log in.") => new AppError(401, msg);
export const forbidden = (msg = "You don't have access to this.") => new AppError(403, msg);
export const notFound = (msg = "Not found.") => new AppError(404, msg);
export const conflict = (msg: string, code?: string) => new AppError(409, msg, code);
