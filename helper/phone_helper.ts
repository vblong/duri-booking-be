import { CountryCode, parsePhoneNumberWithError } from "libphonenumber-js";

export function normalizePhone(
    phone: string,
    defaultCountry: CountryCode = "DE",
) {
    if (!phone) return null;

    try {
        const phoneNumber = parsePhoneNumberWithError(phone, defaultCountry);

        if (!phoneNumber.isValid()) {
            return null;
        }

        return phoneNumber.number.toString();
    } catch {
        return null;
    }
}
