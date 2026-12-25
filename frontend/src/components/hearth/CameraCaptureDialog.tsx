import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { CAMERA_GUIDE, mapGuideToSource } from '../../utils/cameraCrop';

function cameraErrorMessage(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access was blocked. Allow camera access in your browser and try again, or use Upload photos instead.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No camera was found on this device. Use Upload photos instead.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'The camera is busy or unavailable. Close other apps using it and try again, or use Upload photos instead.';
  }
  return 'Could not start the camera. Use Upload photos instead.';
}

interface CameraCaptureDialogProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
  /** Keep the camera open after each shot and show a Done control for successive capture. */
  continuous?: boolean;
  captureCount?: number;
  maxPhotos?: number;
}

export function CameraCaptureDialog({
  open,
  onClose,
  onCapture,
  continuous = false,
  captureCount = 0,
  maxPhotos,
}: CameraCaptureDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onCloseRef = useRef(onClose);
  const [starting, setStarting] = useState(false);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError('');
    setReady(false);
    setCapturing(false);
    setStarting(true);

    const start = async () => {
      const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
      if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
        if (!cancelled) {
          setStarting(false);
          setError('Camera capture is not available in this browser. Use Upload photos instead.');
        }
        return;
      }
      try {
        const stream = await mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          try {
            void video.play().catch(() => {});
          } catch {
            // Autoplay may be rejected in some browsers; the muted inline video still starts on metadata.
          }
        }
        if (!cancelled) setStarting(false);
      } catch (err) {
        if (!cancelled) {
          setStarting(false);
          setError(cameraErrorMessage(err));
        }
      }
    };
    void start();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  const maxReached = Boolean(maxPhotos != null && captureCount >= maxPhotos);
  const continuousTitle = continuous ? 'Take photos' : 'Take a photo';
  const continuousHint = continuous
    ? 'Line up each recipe page inside the frame. Each shot is cropped to the guide — keep going, then tap Done.'
    : 'Line up the recipe page inside the frame. The photo is cropped to the guide.';

  const handleCapture = async () => {
    const video = videoRef.current;
    const stage = stageRef.current;
    if (
      !video ||
      !stage ||
      capturing ||
      maxReached ||
      !video.videoWidth ||
      !video.videoHeight
    ) {
      return;
    }
    setCapturing(true);
    setError('');
    try {
      const rect = stage.getBoundingClientRect();
      const crop = mapGuideToSource(rect.width, rect.height, video.videoWidth, video.videoHeight);
      const maxEdge = 1600;
      const scale = Math.min(1, maxEdge / Math.max(crop.sw, crop.sh));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(crop.sw * scale));
      canvas.height = Math.max(1, Math.round(crop.sh * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      if (!blob) throw new Error('Could not encode photo');
      const file = new File([blob], `recipe-photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
      onCapture(file);
      if (continuous) setCapturing(false);
    } catch (err) {
      console.error('Error capturing recipe photo:', err);
      setError('Could not capture that photo. Try again, or use Upload photos instead.');
      setCapturing(false);
    }
  };

  const guideStyle = {
    left: `${CAMERA_GUIDE.left * 100}%`,
    top: `${CAMERA_GUIDE.top * 100}%`,
    width: `${(CAMERA_GUIDE.right - CAMERA_GUIDE.left) * 100}%`,
    height: `${(CAMERA_GUIDE.bottom - CAMERA_GUIDE.top) * 100}%`,
  };

  return createPortal(
    <div
      className="h-camera-back"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onCloseRef.current()}
    >
      <div
        className="h-camera-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={continuous ? 'Take recipe photos' : 'Take a recipe photo'}
      >
        <div className="h-camera-head">
          <div>
            <span className="h-eyebrow">{continuous ? 'Import many recipes' : 'Photo import'}</span>
            <h2>{continuousTitle}</h2>
          </div>
          <button
            type="button"
            className="h-camera-close"
            onClick={() => onCloseRef.current()}
            aria-label="Close camera"
          >
            <Icon name="x" />
          </button>
        </div>
        <p className="h-camera-hint">{continuousHint}</p>
        <div ref={stageRef} className="h-camera-stage">
          <video
            ref={videoRef}
            className="h-camera-video"
            autoPlay
            playsInline
            muted
            onLoadedMetadata={() => setReady(true)}
          />
          {!error && (
            <div className="h-camera-guide" style={guideStyle} aria-hidden="true">
              <span className="h-camera-corner h-camera-corner-tl" />
              <span className="h-camera-corner h-camera-corner-tr" />
              <span className="h-camera-corner h-camera-corner-bl" />
              <span className="h-camera-corner h-camera-corner-br" />
            </div>
          )}
          {starting && !error && (
            <div className="h-camera-status" role="status">
              Starting camera…
            </div>
          )}
          {!starting && continuous && maxReached && !error && (
            <div className="h-camera-status" role="status">
              Photo limit reached — tap Done.
            </div>
          )}
          {error && (
            <div className="h-camera-error" role="alert">
              {error}
            </div>
          )}
        </div>
        <div className="h-camera-controls">
          <button type="button" className="h-btn h-btn-ghost h-camera-cancel" onClick={() => onCloseRef.current()}>
            {continuous ? 'Done' : 'Cancel'}
          </button>
          <button
            type="button"
            className="h-camera-shutter"
            onClick={() => void handleCapture()}
            disabled={starting || !ready || capturing || maxReached || Boolean(error)}
            aria-label="Capture photo"
          />
          <span className="h-camera-count" aria-live="polite">
            {continuous ? (maxReached ? 'Limit reached' : `${captureCount} taken`) : ''}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
