import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { ArrowLeft, Camera, CheckCircle2, Keyboard, XCircle } from 'lucide-react';
import { apiRequest, ApiClientError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

interface CheckInResponse {
  status: 'CHECKED_IN';
  ticket: {
    id: string;
    ticketCode: string;
    checkedInAt: string | null;
    bookingReference: string;
    event: {
      name: string;
      eventCode: string;
      venue: string;
    };
  };
}

export function ScannerPage() {
  const { notify } = useToast();
  const [manualInput, setManualInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<{
    ok: boolean;
    message: string;
    details?: CheckInResponse['ticket'];
  } | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);

  const verifyPayload = async (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    setVerifying(true);
    setResult(null);
    try {
      const body = trimmed.startsWith('v1.')
        ? { token: trimmed }
        : { ticketCode: trimmed.toUpperCase() };

      const res = await apiRequest<CheckInResponse>('/tickets/verify', {
        method: 'POST',
        body: JSON.stringify(body),
      });

      setResult({
        ok: true,
        message: `Checked in ${res.ticket.ticketCode}`,
        details: res.ticket,
      });
      notify('success', 'Entry Verified', `Ticket ${res.ticket.ticketCode} checked in.`);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Verification failed.';
      setResult({ ok: false, message: msg });
      notify('error', 'Verification Rejected', msg);
    } finally {
      setVerifying(false);
    }
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // Ignore stop errors on unmount
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      const instance = new Html5Qrcode('vyora-qr-reader');
      scannerRef.current = instance;
      await instance.start(
        { facingMode: 'environment' },
        { fps: 8, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void stopCamera();
          void verifyPayload(decodedText);
        },
        () => {},
      );
      setCameraActive(true);
    } catch {
      setCameraError(
        'Camera permission was denied or no camera device is available. Use manual ticket code or QR token verification below.',
      );
      setCameraActive(false);
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/admin"
        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-forest-muted hover:text-forest"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Admin Studio
      </Link>

      <div className="mt-5 border-b border-forest/15 pb-5">
        <Badge tone="terracotta">Gate Control</Badge>
        <h1 className="mt-3 font-display text-4xl font-semibold text-forest">
          QR Ticket Verification
        </h1>
        <p className="mt-1.5 text-sm text-forest-muted">
          Scan attendee QR passes via camera or enter a ticket code / signed token manually.
          Verification is enforced atomically on the server to prevent replay or cancelled entry.
        </p>
      </div>

      <div className="mt-8 grid gap-6">
        <section className="rounded-2xl border border-forest/15 bg-ivory-50 p-6 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-forest">
              <Camera className="h-5 w-5 text-terracotta-dark" /> Camera Scanner
            </h2>
            {cameraActive ? (
              <Button variant="outline" size="sm" onClick={() => void stopCamera()}>
                Stop Camera
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => void startCamera()}>
                Enable Camera
              </Button>
            )}
          </div>
          <div id="vyora-qr-reader" className="mt-4 overflow-hidden rounded-xl" />
          {cameraError ? (
            <p className="mt-3 text-xs leading-relaxed text-forest-muted">{cameraError}</p>
          ) : null}
        </section>

        <section className="rounded-2xl border border-forest/15 bg-ivory-50 p-6 shadow-card">
          <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-forest">
            <Keyboard className="h-5 w-5 text-terracotta-dark" /> Manual Verification Fallback
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verifyPayload(manualInput);
            }}
            className="mt-4 flex flex-col gap-3 sm:flex-row"
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              aria-label="Ticket code or QR token"
              placeholder="Enter VYR-XXXX-XXXX or v1.<signed-token>"
              className="flex-1 rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 font-mono text-sm"
            />
            <Button type="submit" variant="primary" loading={verifying}>
              Verify &amp; Check In
            </Button>
          </form>

          {result ? (
            <div
              role="status"
              className={`mt-5 flex items-start gap-3 rounded-xl border p-4 text-sm ${
                result.ok
                  ? 'border-forest/25 bg-sage-light text-forest'
                  : 'border-terracotta bg-terracotta/10 text-forest'
              }`}
            >
              {result.ok ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-forest" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-terracotta-dark" />
              )}
              <div>
                <p className="font-semibold">{result.message}</p>
                {result.details ? (
                  <p className="mt-1 text-xs text-forest-muted">
                    {result.details.event.name} ({result.details.event.eventCode}) · Booking{' '}
                    {result.details.bookingReference}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
