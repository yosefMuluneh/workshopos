export function retryDelaySeconds(attempt: number): number {
  if (!Number.isInteger(attempt) || attempt < 1) {
    throw new RangeError('Retry attempt must be a positive integer.');
  }
  return Math.min(3_600, 15 * 2 ** (attempt - 1));
}
