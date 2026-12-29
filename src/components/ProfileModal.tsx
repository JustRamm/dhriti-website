import { useState, useRef } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { AdminDashboard } from "@/components/AdminDashboard";
import { QRCodeSVG } from "qrcode.react";
import {
  ShieldCheck,
  UserCheck,
  Users,
  LogOut,
  CheckCircle2,
  Clock,
  HeartPulse,
  Phone,
  GraduationCap,
  Camera,
  Upload,
  Loader2,
  AlertCircle,
} from "lucide-react";

interface ProfileModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileModal({ isOpen, onOpenChange }: ProfileModalProps) {
  const { profile, user, signOut, loading, refreshProfile } = useAuth();
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSignOut = async () => {
    await signOut();
    onOpenChange(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;

    if (!file.type.startsWith("image/")) {
      setPhotoError("Please select an image file (JPG, PNG, or WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Photo must be smaller than 5 MB.");
      return;
    }

    setUploadingPhoto(true);
    setPhotoError(null);

    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const filePath = `${profile.id}/avatar.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("volunteer-photos")
      .upload(filePath, file, { upsert: true, contentType: file.type });

    if (uploadError) {
      setPhotoError(uploadError.message);
      setUploadingPhoto(false);
      return;
    }

    const { data: urlData } = supabase.storage
      .from("volunteer-photos")
      .getPublicUrl(filePath);

    const cacheBustedUrl = `${urlData.publicUrl}?t=${Date.now()}`;

    const { error: rpcError } = await supabase.rpc("update_my_photo", {
      photo_url_input: cacheBustedUrl,
    });

    if (rpcError) {
      setPhotoError(rpcError.message);
      setUploadingPhoto(false);
      return;
    }

    await refreshProfile();
    setUploadingPhoto(false);
  };

  const isAdmin = profile?.role === "admin";

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        className={`${
          isAdmin ? "max-w-4xl" : "max-w-md"
        } max-h-[92vh] overflow-y-auto bg-[#FFF8DC] border-2 border-[#D4AF37]/40 text-[#3E2723] p-6`}
      >
        <div className="flex items-center justify-between gap-3 pr-6">
          <DialogTitle className="text-2xl font-bold text-[#800020] flex items-center gap-2">
            {isAdmin ? (
              <>
                <ShieldCheck className="w-6 h-6 text-[#D4AF37]" />
                Admin Check-In Portal
              </>
            ) : profile?.role === "volunteer" ? (
              <>
                <UserCheck className="w-6 h-6 text-[#D4AF37]" />
                Volunteer Profile
              </>
            ) : (
              <>
                <Users className="w-6 h-6 text-[#D4AF37]" />
                Attendee Profile
              </>
            )}
          </DialogTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSignOut}
            className="border-[#800020]/30 text-[#800020] hover:bg-[#800020]/10 rounded-full"
          >
            <LogOut className="w-3.5 h-3.5 mr-1.5" />
            Sign Out
          </Button>
        </div>

        {loading || !profile ? (
          <div className="py-10 text-center text-sm text-gray-600">
            {user
              ? "Loading your profile..."
              : "Please sign in to view your profile."}
          </div>
        ) : isAdmin ? (
          <AdminDashboard />
        ) : (
          <div className="space-y-5 mt-2">
            {/* Volunteer Photo Upload Section */}
            {profile.role === "volunteer" && (
              <div
                className={`rounded-2xl p-4 border ${
                  profile.photo_url
                    ? "bg-white border-[#D4AF37]/40"
                    : "bg-amber-50 border-amber-300"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <div className="flex items-center gap-4">
                  {profile.photo_url ? (
                    <img
                      src={profile.photo_url}
                      alt={profile.full_name}
                      className="w-16 h-16 rounded-full object-cover border-2 border-[#D4AF37] shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-[#800020]/10 border-2 border-dashed border-[#800020]/40 flex items-center justify-center shrink-0">
                      <Camera className="w-6 h-6 text-[#800020]" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#800020]">
                      {profile.photo_url
                        ? "Volunteer Photo Uploaded"
                        : "Photo Required for Volunteer Pass"}
                    </p>
                    <p className="text-xs text-gray-600">
                      {profile.photo_url
                        ? "Your photo is visible on your ID pass and to admins."
                        : "Please upload a clear photo of yourself for event verification."}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-[#800020] hover:bg-[#A0153E] text-white rounded-full shrink-0"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 mr-1.5" />
                        {profile.photo_url ? "Change" : "Upload"}
                      </>
                    )}
                  </Button>
                </div>
                {photoError && (
                  <p className="mt-2 text-xs text-red-700 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {photoError}
                  </p>
                )}
              </div>
            )}

            {/* QR Code Card */}
            <div className="bg-white rounded-2xl p-6 border border-[#D4AF37]/40 shadow-sm flex flex-col items-center text-center">
              <div className="p-3 bg-white rounded-xl border-2 border-[#800020]/15">
                <QRCodeSVG
                  value={profile.qr_token}
                  size={190}
                  level="H"
                  fgColor="#800020"
                  bgColor="#FFFFFF"
                />
              </div>
              <p className="mt-3 text-sm font-bold text-[#800020]">
                {profile.full_name}
              </p>
              <p className="text-xs uppercase tracking-wider font-semibold text-[#D4AF37]">
                {profile.role} Pass • Dhriti 2027
              </p>

              <div className="mt-3">
                {profile.checked_in ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Checked In{" "}
                    {profile.checked_in_at
                      ? `at ${new Date(profile.checked_in_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}`
                      : ""}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                    <Clock className="w-3.5 h-3.5" />
                    Show this QR at the Dhriti check-in desk
                  </span>
                )}
              </div>
            </div>

            {/* Profile Details */}
            <div className="bg-white rounded-xl p-4 border border-[#D4AF37]/30 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Email</span>
                <span className="font-medium">{profile.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Age</span>
                <span className="font-medium">{profile.age}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500 flex items-center gap-1">
                  <HeartPulse className="w-3.5 h-3.5 text-[#800020]" />
                  Blood Group
                </span>
                <span className="font-bold text-[#800020]">{profile.blood_group}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Medical Condition</span>
                <span className="font-medium text-right">{profile.medical_condition}</span>
              </div>

              {profile.role === "volunteer" && profile.emergency_contact && (
                <div className="pt-2 border-t border-gray-100 flex justify-between items-center">
                  <span className="text-gray-500 flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-[#800020]" />
                    Emergency Contact
                  </span>
                  <span className="font-medium text-right">
                    {profile.emergency_contact}
                  </span>
                </div>
              )}

              {profile.role === "attendee" && (
                <>
                  {profile.college && (
                    <div className="pt-2 border-t border-gray-100 flex justify-between items-center">
                      <span className="text-gray-500 flex items-center gap-1">
                        <GraduationCap className="w-3.5 h-3.5 text-[#800020]" />
                        College
                      </span>
                      <span className="font-medium text-right">{profile.college}</span>
                    </div>
                  )}
                  {profile.why_attend && (
                    <div className="pt-2 border-t border-gray-100">
                      <span className="text-gray-500 block text-xs mb-1">
                        Why attending Dhriti
                      </span>
                      <p className="text-xs text-[#3E2723] bg-[#FFF8DC]/60 p-2.5 rounded-lg">
                        {profile.why_attend}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
