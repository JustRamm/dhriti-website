import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Button } from "@/components/ui/button";
import { Camera, CameraOff, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { CheckInResult } from "@/types/profile";

interface QrScannerPanelProps {
  onCheckInSuccess: () => void;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function QrScannerPanel({ onCheckInSuccess }: QrScannerPanelProps) {
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckInResult | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const processingRef = useRef(false);
  const lastTokenRef = useRef<string | null>(null);

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  const processToken = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!UUID_REGEX.test(trimmed)) {
      setResult({
        status: "not_found",
        message: "Unrecognized QR format. Please scan a valid Dhriti pass.",
      });
      return;
    }

    if (processingRef.current || lastTokenRef.current === trimmed) return;
    processingRef.current = true;
    lastTokenRef.current = trimmed;

    const { data, error } = await supabase.rpc("mark_attendance_by_qr", {
      token_input: trimmed,
    });

    if (error) {
      setResult({
        status: "unauthorized",
        message: error.message,
      });
    } else if (data) {
      const checkInRes = data as CheckInResult;
      setResult(checkInRes);
      if (checkInRes.status === "checked_in") {
        onCheckInSuccess();
      }
    }

    setTimeout(() => {
      processingRef.current = false;
      lastTokenRef.current = null;
    }, 2500);
  };

  const startScanner = async () => {
    setCameraError(null);
    setResult(null);

    try {
      const html5Qr = new Html5Qrcode("dhriti-qr-reader");
      scannerRef.current = html5Qr;
      setScanning(true);

      await html5Qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          processToken(decodedText);
        },
        () => {
          // Ignore per-frame scan misses
        }
      );
    } catch (err) {
      setScanning(false);
      setCameraError(
        err instanceof Error
          ? err.message
          : "Unable to access camera. Please allow camera permission or use manual search below."
      );
    }
  };

  return (
    <div className="bg-white rounded-xl border border-[#D4AF37]/30 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-bold text-[#800020] text-base">
            Live Gate QR Scanner
          </h4>
          <p className="text-xs text-gray-600">
            Point the camera at an attendee or volunteer&apos;s QR pass to mark attendance instantly.
          </p>
        </div>
        {!scanning ? (
          <Button
            type="button"
            onClick={startScanner}
            className="bg-[#800020] hover:bg-[#A0153E] text-white rounded-full px-5"
          >
            <Camera className="w-4 h-4 mr-2" />
            Start Camera
          </Button>
        ) : (
          <Button
            type="button"
            onClick={stopScanner}
            variant="outline"
            className="border-[#800020] text-[#800020] rounded-full px-5"
          >
            <CameraOff className="w-4 h-4 mr-2" />
            Stop Camera
          </Button>
        )}
      </div>

      <div
        id="dhriti-qr-reader"
        className={`w-full max-w-sm mx-auto rounded-lg overflow-hidden bg-black/5 ${
          scanning ? "min-h-[260px]" : "hidden"
        }`}
      />

      {cameraError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{cameraError}</span>
        </div>
      )}

      {result && (
        <div
          className={`p-3.5 rounded-lg border text-sm flex items-start gap-3 ${
            result.status === "checked_in"
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : result.status === "already_checked_in"
              ? "bg-amber-50 border-amber-300 text-amber-900"
              : "bg-red-50 border-red-300 text-red-900"
          }`}
        >
          {result.status === "checked_in" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
          ) : result.status === "already_checked_in" ? (
            <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
          ) : (
            <XCircle className="w-5 h-5 shrink-0 text-red-600 mt-0.5" />
          )}
          <div className="flex items-start gap-3 flex-1">
            {result.profile?.photo_url && (
              <img
                src={result.profile.photo_url}
                alt={result.profile.full_name}
                className="w-11 h-11 rounded-full object-cover border border-[#D4AF37] shrink-0"
              />
            )}
            <div className="space-y-0.5">
              <p className="font-bold">{result.message}</p>
              {result.profile && (
                <p className="text-xs opacity-90">
                  Role: <span className="uppercase font-semibold">{result.profile.role}</span>
                  {" • "}Blood Group: <span className="font-semibold">{result.profile.blood_group}</span>
                  {result.profile.medical_condition &&
                    result.profile.medical_condition !== "None" && (
                      <> • Medical: <span className="font-semibold">{result.profile.medical_condition}</span></>
                    )}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
