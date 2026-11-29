/** One error type for every rule the data layer enforces. `code` is stable (the UI maps it to a message); `details` carries numbers for the message. */
export class DomainError extends Error {
  readonly code: string;
  readonly details: Record<string, unknown>;
  constructor(code: string, message?: string, details: Record<string, unknown> = {}) {
    super(message ?? code);
    this.name = "DomainError";
    this.code = code;
    this.details = details;
  }
}

export function assertInt(value: unknown, name: string, opts: { min?: number; max?: number } = {}): asserts value is number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) throw new DomainError("not_integer", `${name} must be a whole number`, { name });
  if (opts.min !== undefined && value < opts.min) throw new DomainError("out_of_range", `${name} must be >= ${opts.min}`, { name, min: opts.min });
  if (opts.max !== undefined && value > opts.max) throw new DomainError("out_of_range", `${name} must be <= ${opts.max}`, { name, max: opts.max });
}
