/** User-safe auth failure. Only these messages are ever shown on screen. */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}
