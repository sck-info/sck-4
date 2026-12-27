// Client-safe helpers for the generic key/value `settings` table (no DB / server imports).
//
// Admins create, edit and delete settings from the Settings page. Settings listed in
// KNOWN_SETTINGS are ones the app itself relies on: they get validation,
// and can't be deleted. Everything else is a free-form custom setting.
//
// Read a setting on the server with `getSettings([...keys])` from "@/lib/settings".
// The table is readable by the realtime `anon` role, so never store secrets in it.

import { UPI_ID_REGEX } from "@/lib/settings-shared";

export type KnownSetting = {
  key: string;
  placeholder?: string;
  maxLength?: number;
  pattern?: RegExp;
  patternMessage?: string;
};

export const KNOWN_SETTINGS: KnownSetting[] = [
  {
    key: "jamming_show_socials",
    placeholder: "true or false",
    pattern: /^(true|false)$/,
    patternMessage: "Enter true or false",
  },
  {
    key: "payment_upi_id",
    placeholder: "name@bank",
    pattern: UPI_ID_REGEX,
    patternMessage: "Enter a valid UPI ID, like name@bank",
  },
  {
    key: "payment_payee_name",
    placeholder: "Name shown in the UPI app",
    maxLength: 100,
  },
];

export const KNOWN_SETTING_BY_KEY: Record<string, KnownSetting> = Object.fromEntries(
  KNOWN_SETTINGS.map((s) => [s.key, s]),
);

export const SETTING_KEY_REGEX = /^[a-z][a-z0-9_]{1,99}$/;
export const SETTING_KEY_MESSAGE =
  "Use lowercase letters, numbers and underscores, starting with a letter (2–100 characters).";
export const SETTING_VALUE_MAX = 5000;

export function validateSettingKey(key: string): string | null {
  return SETTING_KEY_REGEX.test(key) ? null : SETTING_KEY_MESSAGE;
}

/** Returns an error message, or null when the value is valid for this key. */
export function validateSettingValue(key: string, raw: string): string | null {
  const value = raw.trim();
  const known = KNOWN_SETTING_BY_KEY[key];
  if (known) {
    if (!value) return "Value is required";
    if (known.maxLength && value.length > known.maxLength) {
      return `Value can be at most ${known.maxLength} characters`;
    }
    if (known.pattern && !known.pattern.test(value)) {
      return known.patternMessage || "Value is not valid";
    }
  }
  if (value.length > SETTING_VALUE_MAX) {
    return `Value can be at most ${SETTING_VALUE_MAX} characters`;
  }
  return null;
}
