import { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import api, { getApiErrorMessage } from '../../services/api';
import { toast } from 'react-toastify';
import {
  FaQrcode,
  FaCamera,
  FaStopCircle,
  FaUpload,
  FaCheckCircle,
  FaLock,
  FaIdCard,
} from 'react-icons/fa';

const SCANNER_ELEMENT_ID = 'medivault-doctor-qr-reader';

function DoctorQrScanner({ onPatientScanned }) {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  const html5QrRef = useRef(null);
  const fileInputRef = useRef(null);

  const stopCamera = async () => {
    if (html5QrRef.current) {
      try {
        if (html5QrRef.current.isScanning) {
          await html5QrRef.current.stop();
        }
        await html5QrRef.current.clear();
      } catch {
        // ignore cleanup errors if scanner already stopped
      }
      html5QrRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const verifyScannedPayload = async (qrData) => {
    if (!qrData?.trim()) return;
    try {
      setVerifying(true);
      const res = await api.post('/patients/qr-scan', { qrData: qrData.trim() });
      const data = res.data?.data;
      setScanResult(data);
      toast.success(
        `Identified ${data.patient.user.firstName} ${data.patient.user.lastName} (${data.patient.healthId})`
      );
      if (onPatientScanned) {
        onPatientScanned(data.patient, data);
      }
    } catch (err) {
      setScanResult(null);
      toast.error(getApiErrorMessage(err, 'Failed to verify MediVault QR code.'));
    } finally {
      setVerifying(false);
    }
  };

  const handleStartCamera = async () => {
    setScannerOpen(true);
    // Allow container div to mount before attaching Html5Qrcode
    setTimeout(async () => {
      try {
        await stopCamera();
        const qr = new Html5Qrcode(SCANNER_ELEMENT_ID);
        html5QrRef.current = qr;
        setCameraActive(true);

        await qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          async (decodedText) => {
            await stopCamera();
            await verifyScannedPayload(decodedText);
          },
          () => {
            // ignore frame decode misses
          }
        );
      } catch (err) {
        setCameraActive(false);
        toast.warn(
          'Camera unavailable or permission denied. You can upload a QR image or paste the QR payload instead.'
        );
      }
    }, 100);
  };

  const handleFileScan = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setScannerOpen(true);
      await stopCamera();
      const qr = new Html5Qrcode(SCANNER_ELEMENT_ID);
      const decodedText = await qr.scanFile(file, true);
      await qr.clear();
      await verifyScannedPayload(decodedText);
    } catch {
      toast.error('Could not read a valid QR code from that image.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    await verifyScannedPayload(manualInput);
  };

  return (
    <div className="card" style={{ marginTop: '16px', borderLeft: '4px solid var(--secondary)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)' }}>
            <FaQrcode /> Secure Patient QR Code Scanner
          </h4>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
            Scan the patient&apos;s MediVault QR code via mobile/desktop camera to identify their Health ID and send a consent request.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {!cameraActive ? (
            <button type="button" className="btn btn-sm btn-primary" onClick={handleStartCamera}>
              <FaCamera /> {scannerOpen ? 'Restart Camera' : 'Open Camera Scanner'}
            </button>
          ) : (
            <button type="button" className="btn btn-sm btn-danger" onClick={stopCamera}>
              <FaStopCircle /> Stop Camera
            </button>
          )}

          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => fileInputRef.current?.click()}
          >
            <FaUpload /> Scan QR Image
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFileScan}
          />

          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setScannerOpen((prev) => !prev)}
          >
            {scannerOpen ? 'Hide Scanner' : 'Paste QR Token'}
          </button>
        </div>
      </div>

      {scannerOpen && (
        <div style={{ marginTop: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          <div>
            <div
              id={SCANNER_ELEMENT_ID}
              style={{
                width: '100%',
                minHeight: cameraActive ? '260px' : '10px',
                borderRadius: 'var(--radius-sm)',
                overflow: 'hidden',
                background: cameraActive ? '#0f172a' : 'transparent',
              }}
            />
            {cameraActive && (
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '6px' }}>
                Point your camera at the patient&apos;s MediVault QR card.
              </p>
            )}
          </div>

          <form onSubmit={handleManualSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: '600' }}>
              Or Paste QR Payload / Security Token
            </label>
            <input
              type="text"
              className="form-control"
              placeholder='Paste QR token or JSON {"qrToken":"..."}'
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
            />
            <button type="submit" className="btn btn-sm btn-secondary" disabled={verifying || !manualInput.trim()}>
              {verifying ? 'Verifying QR Token...' : 'Verify QR Identity'}
            </button>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Note: QR codes contain only an encrypted/random identity token — zero medical data.
            </span>
          </form>
        </div>
      )}

      {scanResult && (
        <div
          style={{
            marginTop: '16px',
            padding: '14px',
            borderRadius: 'var(--radius-sm)',
            background: '#f0fdf4',
            border: '1.5px solid var(--secondary)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <strong style={{ color: '#166534', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <FaCheckCircle /> QR Token Verified — {scanResult.patient.user.firstName} {scanResult.patient.user.lastName}
            </strong>
            <span className="badge badge-info" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <FaIdCard /> {scanResult.patient.healthId}
            </span>
          </div>
          <p style={{ fontSize: '0.84rem', color: '#14532d', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <FaLock /> {scanResult.message}
          </p>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '6px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <span><strong>Gender:</strong> {scanResult.patient.gender}</span>
            <span><strong>Blood Group:</strong> {scanResult.patient.bloodGroup || 'N/A'}</span>
            <span><strong>City:</strong> {scanResult.patient.city || 'Registered'}</span>
            <span>
              <strong>Consent Status:</strong>{' '}
              {scanResult.hasCrossHospitalConsent ? 'Active Consent Available' : 'Consent Request Required'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export default DoctorQrScanner;
