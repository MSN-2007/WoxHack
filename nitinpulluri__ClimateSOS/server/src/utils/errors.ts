/** An error that is safe to show to the user. Anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(message: string, details?: unknown) {
    return new AppError(400, 'BAD_REQUEST', message, details);
  }
  static unauthorized(message = 'Please sign in to continue.') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }
  static forbidden(message = 'You do not have access to this.') {
    return new AppError(403, 'FORBIDDEN', message);
  }
  static notFound(what = 'Item') {
    return new AppError(404, 'NOT_FOUND', `${what} not found.`);
  }
  static conflict(message: string) {
    return new AppError(409, 'CONFLICT', message);
  }
}
