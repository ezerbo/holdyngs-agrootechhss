package com.holdyngs.agrootechhss.config;

import com.google.i18n.phonenumbers.NumberParseException;
import com.google.i18n.phonenumbers.PhoneNumberUtil;
import com.google.i18n.phonenumbers.Phonenumber;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Set;

/** Phone numbers are required at signup and must be a valid African mobile/fixed line in E.164. */
public final class PhoneUtil {

    private static final PhoneNumberUtil UTIL = PhoneNumberUtil.getInstance();

    /** ISO-3166 alpha-2 codes of the 54 African states (plus EH/YT/RE/SH territories). */
    private static final Set<String> AFRICAN_REGIONS = Set.of(
            "DZ", "AO", "BJ", "BW", "BF", "BI", "CM", "CV", "CF", "TD", "KM", "CD", "CG", "CI",
            "DJ", "EG", "GQ", "ER", "SZ", "ET", "GA", "GM", "GH", "GN", "GW", "KE", "LS", "LR",
            "LY", "MG", "MW", "ML", "MR", "MU", "MA", "MZ", "NA", "NE", "NG", "RW", "ST", "SN",
            "SC", "SL", "SO", "ZA", "SS", "SD", "TZ", "TG", "TN", "UG", "ZM", "ZW",
            "EH", "YT", "RE", "SH");

    /**
     * Validates and normalises to E.164.
     *
     * @throws ResponseStatusException 400 if the number is unparseable, invalid, or not African.
     */
    public static String normalizeAfrican(String raw) {
        if (raw == null || raw.isBlank())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Phone number is required");
        String input = raw.trim();
        if (!input.startsWith("+"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Phone number must include the country code, e.g. +226…");
        Phonenumber.PhoneNumber parsed;
        try {
            parsed = UTIL.parse(input, null);       // null region: the + prefix carries it
        } catch (NumberParseException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid phone number");
        }
        if (!UTIL.isValidNumber(parsed))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid phone number");

        String region = UTIL.getRegionCodeForNumber(parsed);
        if (region == null || !AFRICAN_REGIONS.contains(region))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Phone number must be from an African country");

        return UTIL.format(parsed, PhoneNumberUtil.PhoneNumberFormat.E164);
    }

    private PhoneUtil() {}
}
