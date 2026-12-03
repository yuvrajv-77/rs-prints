/**
 * Normalizes an Indian mobile number input to its 10-digit national form.
 * Strips optional "+91" / leading "91" country code and any non-digit characters.
 */
export function sanitizeIndianPhone(raw?: string | null): string {
  if (!raw) return "";
  let trimmed = raw.trim();
  if (trimmed.startsWith("+91")) {
    trimmed = trimmed.slice(3).trim();
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  return digits.slice(0, 10);
}

/**
 * Validates an Indian mobile number: must be 10 digits starting with 7, 8, or 9.
 * Returns an error message string if invalid, or undefined when valid.
 */
export function validateIndianPhone(
  raw?: string | null,
  required = true,
): string | undefined {
  const digits = sanitizeIndianPhone(raw);
  if (!digits) {
    return required ? "Phone number is required." : undefined;
  }
  if (digits.length !== 10) {
    return "Please enter a valid 10-digit mobile number.";
  }
  if (!/^[789]\d{9}$/.test(digits)) {
    return "Indian mobile number must start with 7, 8, or 9.";
  }
  return undefined;
}

/**
 * Formats a 10-digit Indian mobile number with the "+91 " prefix for storage/display.
 */
export function formatIndianPhone(raw?: string | null): string {
  const digits = sanitizeIndianPhone(raw);
  return digits ? `+91 ${digits}` : "";
}
