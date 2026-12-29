import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2, UserCheck, Users, Sparkles, CheckCircle2, AlertCircle } from "lucide-react";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"];

interface AuthModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  defaultMode?: "signin" | "signup";
  defaultRole?: "attendee" | "volunteer";
  onSuccess?: () => void;
}

export function AuthModal({
  isOpen,
  onOpenChange,
  defaultMode = "signin",
  defaultRole = "attendee",
  onSuccess,
}: AuthModalProps) {
  const { refreshProfile } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">(defaultMode);
  const [role, setRole] = useState<"attendee" | "volunteer">(defaultRole);

  // Auth fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Common profile fields
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [medicalCondition, setMedicalCondition] = useState("None");

  // Attendee-specific
  const [college, setCollege] = useState("");
  const [whyAttend, setWhyAttend] = useState("");

  // Volunteer-specific
  const [emergencyContact, setEmergencyContact] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(defaultMode);
      setRole(defaultRole);
      setError(null);
      setInfoMessage(null);
    }
  }, [isOpen, defaultMode, defaultRole]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setInfoMessage(null);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setSubmitting(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }

    await refreshProfile();
    onOpenChange(false);
    onSuccess?.();
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setInfoMessage(null);

    const parsedAge = Number(age);
    if (!Number.isInteger(parsedAge) || parsedAge < 10 || parsedAge > 110) {
      setError("Please enter a valid age between 10 and 110.");
      setSubmitting(false);
      return;
    }

    if (role === "attendee" && (!college.trim() || !whyAttend.trim())) {
      setError("Please fill in your college and why you want to attend.");
      setSubmitting(false);
      return;
    }

    if (role === "volunteer" && !emergencyContact.trim()) {
      setError("Please provide an immediate emergency contact.");
      setSubmitting(false);
      return;
    }

    const metadata = {
      role,
      full_name: fullName.trim(),
      age: parsedAge,
      blood_group: bloodGroup,
      medical_condition: medicalCondition.trim() || "None",
      college: role === "attendee" ? college.trim() : null,
      why_attend: role === "attendee" ? whyAttend.trim() : null,
      emergency_contact: role === "volunteer" ? emergencyContact.trim() : null,
    };

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: metadata,
      },
    });

    if (signUpError) {
      setError(signUpError.message);
      setSubmitting(false);
      return;
    }

    if (data.session) {
      // Ensure profile row exists if trigger hasn't fired yet
      await refreshProfile();
      setSubmitting(false);
      onOpenChange(false);
      onSuccess?.();
      return;
    }

    // Email confirmation is enabled in Supabase
    setSubmitting(false);
    setInfoMessage(
      "Account created! Please check your email to confirm your address, then sign in to view your QR pass."
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto bg-[#FFF8DC] border-2 border-[#D4AF37]/40 text-[#3E2723] p-6">
        <DialogTitle className="text-2xl font-bold text-[#800020] flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#D4AF37]" />
          {mode === "signin" ? "Sign In to Dhriti 2027" : "Create Your Dhriti Pass"}
        </DialogTitle>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-[#800020]/10 rounded-lg mt-2">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
              setInfoMessage(null);
            }}
            className={`py-2 rounded-md text-sm font-semibold transition-all ${
              mode === "signin"
                ? "bg-[#800020] text-white shadow"
                : "text-[#800020] hover:bg-[#800020]/5"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
              setInfoMessage(null);
            }}
            className={`py-2 rounded-md text-sm font-semibold transition-all ${
              mode === "signup"
                ? "bg-[#800020] text-white shadow"
                : "text-[#800020] hover:bg-[#800020]/5"
            }`}
          >
            Sign Up
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {infoMessage && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{infoMessage}</span>
          </div>
        )}

        {mode === "signin" ? (
          <form onSubmit={handleSignIn} className="space-y-4 mt-2">
            <div>
              <label className="block text-sm font-semibold text-[#800020] mb-1">
                Email
              </label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="bg-white border-[#D4AF37]/40"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#800020] mb-1">
                Password
              </label>
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="bg-white border-[#D4AF37]/40"
              />
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#800020] hover:bg-[#A0153E] text-white font-bold py-5 rounded-full"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Signing In...
                </>
              ) : (
                "Sign In & View QR Pass"
              )}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleSignUp} className="space-y-3.5 mt-2">
            {/* Role Selector */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#800020]/80 mb-1.5">
                I am signing up as
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRole("attendee")}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border-2 text-sm font-bold transition-all ${
                    role === "attendee"
                      ? "border-[#800020] bg-[#800020]/10 text-[#800020]"
                      : "border-[#D4AF37]/30 bg-white text-[#3E2723]/70 hover:border-[#800020]/40"
                  }`}
                >
                  <Users className="w-4 h-4" />
                  Attendee
                </button>
                <button
                  type="button"
                  onClick={() => setRole("volunteer")}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border-2 text-sm font-bold transition-all ${
                    role === "volunteer"
                      ? "border-[#800020] bg-[#800020]/10 text-[#800020]"
                      : "border-[#D4AF37]/30 bg-white text-[#3E2723]/70 hover:border-[#800020]/40"
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  Volunteer
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#800020] mb-1">
                  Full Name *
                </label>
                <Input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="bg-white border-[#D4AF37]/40"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#800020] mb-1">
                  Age *
                </label>
                <Input
                  type="number"
                  required
                  min={10}
                  max={110}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="20"
                  className="bg-white border-[#D4AF37]/40"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#800020] mb-1">
                  Blood Group *
                </label>
                <select
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="w-full h-9 rounded-md border border-[#D4AF37]/40 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#800020]"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#800020] mb-1">
                  Special Medical Condition *
                </label>
                <Input
                  type="text"
                  required
                  value={medicalCondition}
                  onChange={(e) => setMedicalCondition(e.target.value)}
                  placeholder="None (or specify)"
                  className="bg-white border-[#D4AF37]/40"
                />
              </div>
            </div>

            {role === "volunteer" ? (
              <div>
                <label className="block text-xs font-semibold text-[#800020] mb-1">
                  Immediate Emergency Contact (Name & Phone) *
                </label>
                <Input
                  type="text"
                  required
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="e.g., Priya Nair - +91 98765 43210"
                  className="bg-white border-[#D4AF37]/40"
                />
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#800020] mb-1">
                    College / Institution *
                  </label>
                  <Input
                    type="text"
                    required
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="Your college or organization"
                    className="bg-white border-[#D4AF37]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#800020] mb-1">
                    Why do you want to attend Dhriti? *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={whyAttend}
                    onChange={(e) => setWhyAttend(e.target.value)}
                    placeholder="Share what excites you about Dhriti..."
                    className="w-full rounded-md border border-[#D4AF37]/40 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#800020]"
                  />
                </div>
              </>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[#800020] mb-1">
                  Email *
                </label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="bg-white border-[#D4AF37]/40"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#800020] mb-1">
                  Password (min 6 chars) *
                </label>
                <Input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="bg-white border-[#D4AF37]/40"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#D4AF37] hover:bg-[#C4A137] text-[#5C0120] font-bold py-5 rounded-full shadow-md mt-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Creating Pass...
                </>
              ) : (
                `Sign Up as ${role === "volunteer" ? "Volunteer" : "Attendee"} & Get QR`
              )}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
