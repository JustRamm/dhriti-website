import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

interface ProfileRecord {
  id: string;
  email: string;
  role: string;
  full_name: string;
  blood_group: string;
  emergency_contact: string | null;
  photo_url: string | null;
}

interface WebhookPayload {
  type: "INSERT" | "UPDATE" | "DELETE";
  table: string;
  record: ProfileRecord | null;
  old_record: ProfileRecord | null;
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) {
    return { firstName: parts[0] || "Volunteer", lastName: "-" };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

Deno.serve(async (req) => {
  try {
    const payload = (await req.json()) as WebhookPayload;
    const record = payload.record;

    // Only sync volunteers on INSERT or UPDATE
    if (!record || record.role !== "volunteer" || payload.type === "DELETE") {
      return new Response(JSON.stringify({ skipped: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const meUrl =
      Deno.env.get("ME_BACKEND_URL") || "https://znymbscieqgfwnchrgyr.supabase.co";
    const meServiceKey = Deno.env.get("ME_BACKEND_SERVICE_ROLE_KEY");

    if (!meServiceKey) {
      throw new Error("Missing ME_BACKEND_SERVICE_ROLE_KEY secret");
    }

    // Admin client for auth.users + me_dataspace.users
    const meAdmin = createClient(meUrl, meServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const meDataspace = createClient(meUrl, meServiceKey, {
      db: { schema: "me_dataspace" },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const email = record.email.trim().toLowerCase();
    const { firstName, lastName } = splitName(record.full_name);

    // 1. Check if user already exists in me_dataspace.users
    const { data: existingUser, error: lookupError } = await meDataspace
      .from("users")
      .select('"userID"')
      .eq("emailID", email)
      .maybeSingle();

    if (lookupError) {
      throw lookupError;
    }

    let userId: string | undefined = existingUser?.userID;

    // 2. If not in me_dataspace.users, find or create in ME_Backend auth.users
    if (!userId) {
      const { data: created, error: createErr } =
        await meAdmin.auth.admin.createUser({
          email,
          email_confirm: true,
          user_metadata: {
            firstName,
            lastName,
            source: "dhriti-2027",
          },
        });

      if (createErr) {
        // Fallback: user may already exist in auth.users without a me_dataspace.users row
        const { data: listData, error: listErr } =
          await meAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        if (listErr) throw listErr;
        const matched = listData.users.find(
          (u) => u.email?.toLowerCase() === email
        );
        if (!matched) throw createErr;
        userId = matched.id;
      } else {
        userId = created.user.id;
      }
    }

    // 3. Upsert into me_dataspace.users (includes photo_url sync)
    const upsertPayload = {
      userID: userId,
      emailID: email,
      firstName,
      lastName,
      role: "VOLUNTEER",
      photo: record.photo_url,
      bloodGroup: record.blood_group,
      emergencyInfo: {
        bloodGroup: record.blood_group || "",
        tShirtSize: "",
        contactName: record.emergency_contact || "",
        contactPhone: "",
      },
    };

    const { error: upsertError } = await meDataspace
      .from("users")
      .upsert(upsertPayload, { onConflict: "emailID" });

    if (upsertError) {
      throw upsertError;
    }

    return new Response(
      JSON.stringify({ synced: true, email, photoSynced: Boolean(record.photo_url) }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("sync-volunteer error:", err);
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Unknown sync error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
});
