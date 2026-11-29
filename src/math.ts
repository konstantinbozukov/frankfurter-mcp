/** Round half-even (bankers rounding) to `decimals` places. */
export function roundHalfEven(value: number, decimals = 4): number {
  if (!Number.isFinite(value)) {
    return value;
  }
  const factor = 10 ** decimals;
  const scaled = value * factor;
  const sign = scaled < 0 ? -1 : 1;
  const abs = Math.abs(scaled);
  const floor = Math.floor(abs);
  const remainder = abs - floor;
  const epsilon = 1e-12;
  let roundedInt: number;
  if (Math.abs(remainder - 0.5) < epsilon) {
    roundedInt = floor % 2 === 0 ? floor : floor + 1;
  } else {
    roundedInt = Math.round(abs);
  }
  return (sign * roundedInt) / factor;
}

export function convertWithRate(amount: number, rate: number): number {
  return roundHalfEven(amount * rate, 4);
}