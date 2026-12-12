/** An API failure in the contract's `{error: {code, message}}` shape. `status` is 0 when the server was unreachable. */
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}
