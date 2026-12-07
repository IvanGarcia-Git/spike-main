export function isCustomerDataValid(customerData, requireEmail = false) {
  const baseValid =
    customerData?.name &&
    customerData?.surnames &&
    customerData?.nationalId &&
    customerData?.address &&
    customerData?.zipCode &&
    customerData?.province &&
    customerData?.populace &&
    customerData?.phoneNumber &&
    customerData?.iban;

  // Email solo es obligatorio si requireEmail es true (factura electrónica)
  if (requireEmail) {
    return baseValid && customerData?.email;
  }

  return baseValid;
}

export function validateIBANMath(iban) {
  const formattedIban = iban.replace(/\s+/g, "").toUpperCase();

  if (formattedIban.length < 15 || formattedIban.length > 34) {
    return false;
  }

  const rearrangedIban = formattedIban.slice(4) + formattedIban.slice(0, 4);

  const numericIban = rearrangedIban
    .split("")
    .map((char) => (/[A-Z]/.test(char) ? char.charCodeAt(0) - 55 : char))
    .join("");

  const ibanInt = BigInt(numericIban);
  return ibanInt % 97n === 1n;
}

// CUPS: código de suministro, exactamente 20 caracteres: ES + 16 dígitos + 2 letras (ej. ES0021000000000000AB)
export const CUPS_LENGTH = 20;

export function normalizeCups(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const CUPS_REGEX = /^ES[0-9]{16}[A-Z]{2}$/;

export function isValidCups(value) {
  return CUPS_REGEX.test(normalizeCups(value));
}

// Devuelve el mensaje de error o null. Un CUPS vacío no se valida aquí (lo exige quien lo requiera).
export function getCupsError(value) {
  const cups = normalizeCups(value);
  if (!cups) return null;
  if (cups.length !== CUPS_LENGTH) {
    return `El CUPS debe tener exactamente ${CUPS_LENGTH} caracteres (tiene ${cups.length})`;
  }
  if (!CUPS_REGEX.test(cups)) {
    return "El CUPS debe empezar por ES, seguido de 16 dígitos y 2 letras";
  }
  return null;
}
