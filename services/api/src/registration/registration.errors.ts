export class EmailInUseError extends Error {
  constructor() {
    super('email address already in use');
  }
}

export class IdentityUnavailableError extends Error {
  constructor(message = 'identity provider unavailable') {
    super(message);
  }
}
