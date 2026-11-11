/** An error that knows which HTTP status the client should get (400 bad input, 404, 409, ...). */
export class StatusError extends Error {
  readonly status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = "StatusError";
    this.status = status;
  }
}
