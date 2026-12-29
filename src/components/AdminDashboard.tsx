import { useEffect, useState, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import type { UserProfile, CheckInResult } from "@/types/profile";
import { QrScannerPanel } from "@/components/QrScannerPanel";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Users,
  UserCheck,
  CheckCircle2,
  Clock,
  RefreshCw,
  Download,
  Search,
  Loader2,
} from "lucide-react";

type FilterTab = "all" | "attendee" | "volunteer" | "checked_in" | "pending";

export function AdminDashboard() {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [checkingInId, setCheckingInId] = useState<string | null>(null);

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: fetchError } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    setProfiles((data as UserProfile[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const participants = useMemo(
    () => profiles.filter((p) => p.role !== "admin"),
    [profiles]
  );

  const stats = useMemo(() => {
    const attendees = participants.filter((p) => p.role === "attendee");
    const volunteers = participants.filter((p) => p.role === "volunteer");
    const checkedInTotal = participants.filter((p) => p.checked_in).length;
    const attendeesCheckedIn = attendees.filter((p) => p.checked_in).length;
    const volunteersCheckedIn = volunteers.filter((p) => p.checked_in).length;

    return {
      totalRegistered: participants.length,
      checkedInTotal,
      attendeesTotal: attendees.length,
      attendeesCheckedIn,
      volunteersTotal: volunteers.length,
      volunteersCheckedIn,
    };
  }, [participants]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants.filter((p) => {
      if (filter === "attendee" && p.role !== "attendee") return false;
      if (filter === "volunteer" && p.role !== "volunteer") return false;
      if (filter === "checked_in" && !p.checked_in) return false;
      if (filter === "pending" && p.checked_in) return false;

      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.college && p.college.toLowerCase().includes(q))
      );
    });
  }, [participants, filter, search]);

  const handleManualCheckIn = async (person: UserProfile) => {
    setCheckingInId(person.id);
    const { data, error: rpcError } = await supabase.rpc(
      "mark_attendance_by_qr",
      { token_input: person.qr_token }
    );
    setCheckingInId(null);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    const res = data as CheckInResult;
    if (res.status === "checked_in" || res.status === "already_checked_in") {
      await loadProfiles();
    }
  };

  const exportCsv = () => {
    const headers = [
      "Full Name",
      "Email",
      "Role",
      "Age",
      "Blood Group",
      "Medical Condition",
      "College",
      "Why Attend",
      "Emergency Contact",
      "Photo URL",
      "Checked In",
      "Checked In At",
    ];
    const rows = filteredList.map((p) => [
      p.full_name,
      p.email,
      p.role,
      String(p.age),
      p.blood_group,
      p.medical_condition,
      p.college || "",
      p.why_attend || "",
      p.emergency_contact || "",
      p.photo_url || "",
      p.checked_in ? "Yes" : "No",
      p.checked_in_at ? new Date(p.checked_in_at).toLocaleString() : "",
    ]);

    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dhriti-2027-attendance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Real-time Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl p-3.5 border border-[#D4AF37]/30">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
            <span>Total Checked In</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-[#800020] mt-1">
            {stats.checkedInTotal}{" "}
            <span className="text-sm font-normal text-gray-500">
              / {stats.totalRegistered}
            </span>
          </p>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-[#D4AF37]/30">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
            <span>Attendees</span>
            <Users className="w-4 h-4 text-[#800020]" />
          </div>
          <p className="text-2xl font-bold text-[#800020] mt-1">
            {stats.attendeesCheckedIn}{" "}
            <span className="text-sm font-normal text-gray-500">
              / {stats.attendeesTotal}
            </span>
          </p>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-[#D4AF37]/30">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
            <span>Volunteers</span>
            <UserCheck className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <p className="text-2xl font-bold text-[#800020] mt-1">
            {stats.volunteersCheckedIn}{" "}
            <span className="text-sm font-normal text-gray-500">
              / {stats.volunteersTotal}
            </span>
          </p>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-[#D4AF37]/30">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
            <span>Pending Arrival</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-[#800020] mt-1">
            {stats.totalRegistered - stats.checkedInTotal}
          </p>
        </div>
      </div>

      {/* Live QR Scanner */}
      <QrScannerPanel onCheckInSuccess={loadProfiles} />

      {/* Directory Controls */}
      <div className="bg-white rounded-xl border border-[#D4AF37]/30 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "All"],
                ["attendee", "Attendees"],
                ["volunteer", "Volunteers"],
                ["checked_in", "Checked In"],
                ["pending", "Pending"],
              ] as [FilterTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  filter === key
                    ? "bg-[#800020] text-white"
                    : "bg-[#800020]/10 text-[#800020] hover:bg-[#800020]/20"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadProfiles}
              disabled={loading}
              className="border-[#D4AF37]/50 text-[#800020]"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={exportCsv}
              disabled={filteredList.length === 0}
              className="border-[#D4AF37]/50 text-[#800020]"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              CSV
            </Button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or college..."
            className="pl-9 bg-[#FAF9F6] border-[#D4AF37]/30"
          />
        </div>

        {error && (
          <p className="text-xs text-red-600 font-medium">{error}</p>
        )}

        {loading ? (
          <div className="py-8 flex items-center justify-center text-sm text-gray-500">
            <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#800020]" />
            Loading real attendance data...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-500">
            No matching participants found.
          </div>
        ) : (
          <div className="divide-y divide-gray-100 max-h-[340px] overflow-y-auto pr-1">
            {filteredList.map((person) => (
              <div
                key={person.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-3">
                  {person.photo_url && (
                    <img
                      src={person.photo_url}
                      alt={person.full_name}
                      className="w-10 h-10 rounded-full object-cover border border-[#D4AF37] shrink-0 mt-0.5"
                    />
                  )}
                  <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-[#800020]">
                      {person.full_name}
                    </span>
                    <span
                      className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                        person.role === "volunteer"
                          ? "bg-[#D4AF37]/25 text-[#8B4513]"
                          : "bg-[#800020]/10 text-[#800020]"
                      }`}
                    >
                      {person.role}
                    </span>
                    {person.checked_in ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Checked In{" "}
                        {person.checked_in_at
                          ? `• ${new Date(person.checked_in_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}`
                          : ""}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                        Not Checked In
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-600">
                    {person.email} • Age {person.age} • Blood: {person.blood_group}
                    {person.medical_condition && person.medical_condition !== "None"
                      ? ` • Medical: ${person.medical_condition}`
                      : ""}
                  </p>
                  {person.role === "attendee" && person.college && (
                    <p className="text-xs text-gray-500">
                      College: {person.college}
                      {person.why_attend ? ` — "${person.why_attend}"` : ""}
                    </p>
                  )}
                  {person.role === "volunteer" && person.emergency_contact && (
                    <p className="text-xs text-gray-500">
                      Emergency Contact: {person.emergency_contact}
                    </p>
                  )}
                  </div>
                </div>

                {!person.checked_in && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={checkingInId === person.id}
                    onClick={() => handleManualCheckIn(person)}
                    className="bg-[#800020] hover:bg-[#A0153E] text-white text-xs rounded-full shrink-0"
                  >
                    {checkingInId === person.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      "Mark Attended"
                    )}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
