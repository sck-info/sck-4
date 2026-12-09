import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { deleteSetting, listSettings, settingExists, upsertSetting } from "@/lib/settings";
import {
  KNOWN_SETTINGS,
  KNOWN_SETTING_BY_KEY,
  validateSettingKey,
  validateSettingValue,
} from "@/lib/settings-registry";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") return null;
  return session;
}

const unauthorized = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

// All settings: stored rows plus any known setting that hasn't been set yet.
export async function GET() {
  try {
    if (!(await requireAdmin())) return unauthorized();

    const rows = await listSettings();
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const data = [
      ...KNOWN_SETTINGS.filter((k) => !byKey.has(k.key)).map((k) => ({
        key: k.key,
        value: "",
        updatedAt: null as Date | null,
      })),
      ...rows,
    ]
      .map((r) => {
        const known = KNOWN_SETTING_BY_KEY[r.key];
        return {
          key: r.key,
          value: r.value,
          updatedAt: r.updatedAt,
          system: !!known,
          placeholder: known?.placeholder ?? null,
        };
      })
      .sort((a, b) => Number(b.system) - Number(a.system) || a.key.localeCompare(b.key));

    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("GET settings error:", err);
    return bad("Failed to fetch settings", 500);
  }
}

// Create a new custom setting. Body: { key, value }
export async function POST(req: Request) {
  try {
    const session = await requireAdmin();
    if (!session) return unauthorized();

    const body = await req.json();
    const key = String(body?.key ?? "").trim();
    const value = String(body?.value ?? "").trim();

    const keyError = validateSettingKey(key);
    if (keyError) return bad(keyError);
    const valueError = validateSettingValue(key, value);
    if (valueError) return bad(valueError);
    if (await settingExists(key)) return bad("A setting with this key already exists", 409);

    await upsertSetting(key, value, session.user.id ?? null);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("POST settings error:", err);
    return bad("Failed to create setting", 500);
  }
}

// Update a setting's value. Body: { key, value }. Known settings are created on first save.
export async function PUT(req: Request) {
  try {
    const session = await requireAdmin();
    if (!session) return unauthorized();

    const body = await req.json();
    const key = String(body?.key ?? "").trim();
    const value = String(body?.value ?? "").trim();

    if (!KNOWN_SETTING_BY_KEY[key] && !(await settingExists(key))) {
      return bad("Setting not found", 404);
    }
    const valueError = validateSettingValue(key, value);
    if (valueError) return bad(valueError);

    await upsertSetting(key, value, session.user.id ?? null);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("PUT settings error:", err);
    return bad("Failed to save setting", 500);
  }
}

// Delete a custom setting. Body: { key }. Settings the app relies on can't be deleted.
export async function DELETE(req: Request) {
  try {
    if (!(await requireAdmin())) return unauthorized();

    const body = await req.json();
    const key = String(body?.key ?? "").trim();

    if (KNOWN_SETTING_BY_KEY[key]) {
      return bad("This setting is used by the app and can't be deleted");
    }
    if (!(await settingExists(key))) return bad("Setting not found", 404);

    await deleteSetting(key);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE settings error:", err);
    return bad("Failed to delete setting", 500);
  }
}
