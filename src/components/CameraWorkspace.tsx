import { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  Loader2,
  RefreshCw,
  ScanEye,
  Upload,
  X,
} from 'lucide-react';
import type { UseCameraStreamReturn } from '../hooks/useCameraStream';
import { fileToBase64Payload } from '../services/visionApi';
import { VISION_MODE_META, type VisionMode } from '../utils/voxsightLogic';

const OPTICAL_STANDBY_IMAGE = '/src/assets/images/voxsight_optical_surface_1798306508449.jpg';

interface CameraWorkspaceProps {
  camera: UseCameraStreamReturn;
  activeMode: VisionMode;
  isAnalyzing: boolean;
  aiConfigured: boolean | null;
  analysisError: string | null;
  onClearError: () => void;
  onAnalyzeImage: (payload: {
    base64: string;
    mimeType: string;
    previewUrl: string;
    sourceLabel: 'Live camera frame' | 'Uploaded photo';
    question?: string;
  }) => Promise<void>;
  onAnnounce: (message: string) => void;
  compact?: boolean;
}

export function CameraWorkspace({
  camera,
  activeMode,
  isAnalyzing,
  aiConfigured,
  analysisError,
  onClearError,
  onAnalyzeImage,
  onAnnounce,
  compact = false,
}: CameraWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedImage, setSelectedImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    fileName: string;
  } | null>(null);
  const [question, setQuestion] = useState('');
  const [standbyImageFailed, setStandbyImageFailed] = useState(false);

  const modeMeta = VISION_MODE_META[activeMode];

  const handleToggleCamera = async () => {
    onClearError();
    camera.clearError();
    if (camera.isActive) {
      camera.stopCamera();
      onAnnounce('Camera turned off.');
    } else {
      setSelectedImage(null);
      const ok = await camera.startCamera();
      if (ok) {
        onAnnounce(`Live camera started. Mode is ${modeMeta.label}.`);
      } else {
        onAnnounce('Camera could not start. Check permissions or upload a photo.');
      }
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    onClearError();
    camera.clearError();
    if (camera.isActive) {
      camera.stopCamera();
    }
    try {
      const encoded = await fileToBase64Payload(file);
      setSelectedImage({
        ...encoded,
        fileName: file.name,
      });
      onAnnounce(`Photo ${file.name} loaded. Select Analyze Image to run real visual recognition.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to read photo file.';
      onAnnounce(msg);
    }
  };

  const handleCaptureAndAnalyze = async () => {
    onClearError();
    if (camera.isActive) {
      const frame = camera.captureFrame();
      if (!frame) {
        onAnnounce('Camera feed is still warming up. Please try again in a second.');
        return;
      }
      await onAnalyzeImage({
        ...frame,
        sourceLabel: 'Live camera frame',
        question: question.trim() || undefined,
      });
      return;
    }

    if (selectedImage) {
      await onAnalyzeImage({
        base64: selectedImage.base64,
        mimeType: selectedImage.mimeType,
        previewUrl: selectedImage.previewUrl,
        sourceLabel: 'Uploaded photo',
        question: question.trim() || undefined,
      });
      return;
    }

    onAnnounce('Start your camera or upload a photo first.');
  };

  const canAnalyze = (camera.isActive || Boolean(selectedImage)) && !isAnalyzing;
  const combinedError = analysisError || camera.error;

  return (
    <section
      aria-labelledby="camera-workspace-heading"
      className="vx-surface rounded-2xl overflow-hidden flex flex-col"
    >
      {/* Top workspace header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 px-5 sm:px-6 py-4 border-b vx-divider">
        <div className="min-w-0">
          <h2 id="camera-workspace-heading" className="text-lg font-semibold text-[#F1F5F9]">
            {modeMeta.label}
          </h2>
          <p className="text-sm vx-text-muted mt-0.5 leading-snug">{modeMeta.description}</p>
        </div>
        <div className="text-sm vx-text-secondary flex items-center gap-2 shrink-0 whitespace-nowrap pt-0.5">
          <span
            aria-hidden="true"
            className={`inline-block w-2.5 h-2.5 rounded-full ${
              camera.isActive ? 'bg-[#22D3EE]' : selectedImage ? 'bg-[#A78BFA]' : 'bg-slate-500'
            }`}
          />
          <span>
            {camera.isActive
              ? 'Camera live'
              : selectedImage
                ? 'Photo loaded'
                : 'Camera is off'}
          </span>
        </div>
      </div>

      {/* Viewport surface */}
      <div
        className={`relative w-full overflow-hidden bg-[#070B14] ${
          compact
            ? 'h-[240px] sm:h-[260px]'
            : 'h-[270px] sm:h-[310px] xl:h-[330px]'
        }`}
      >
        {/* Live video element */}
        <video
          ref={camera.videoRef}
          playsInline
          muted
          autoPlay
          aria-label="Live camera viewfinder preview"
          className={`absolute inset-0 w-full h-full object-cover ${
            camera.isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Selected photo preview */}
        {!camera.isActive && selectedImage && (
          <>
            <img
              src={selectedImage.previewUrl}
              alt={`Selected photo ready for ${modeMeta.label}: ${selectedImage.fileName}`}
              className="absolute inset-0 w-full h-full object-contain bg-[#070B14]"
              referrerPolicy="no-referrer"
            />
            <div className="absolute top-4 right-4 z-10">
              <button
                type="button"
                onClick={() => {
                  setSelectedImage(null);
                  onAnnounce('Uploaded photo cleared.');
                }}
                aria-label={`Remove uploaded photo ${selectedImage.fileName}`}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0B101B]/90 border border-slate-500/40 text-sm font-medium text-[#F1F5F9] hover:bg-[#192338] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Clear Photo</span>
              </button>
            </div>
            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3 bg-[#0B101B]/85 px-4 py-2.5 rounded-xl border border-slate-600/40">
              <span className="text-sm text-[#E2E8F0] truncate">
                Source: {selectedImage.fileName}
              </span>
              <span className="text-xs vx-text-muted shrink-0">Ready to analyze</span>
            </div>
          </>
        )}

        {/* Honest standby screen (never pretends to be live feed) */}
        {!camera.isActive && !selectedImage && (
          <div className="absolute inset-0 flex items-center justify-center">
            {!standbyImageFailed && (
              <img
                src={OPTICAL_STANDBY_IMAGE}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setStandbyImageFailed(true)}
                className="absolute inset-0 w-full h-full object-cover opacity-55"
              />
            )}
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#070B14]/95 via-[#0B101B]/75 to-[#0B101B]/60"
              aria-hidden="true"
            />
            <div className="relative z-10 text-center max-w-md px-6">
              <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-[#131B2C]/90 border border-[#A78BFA]/30 flex items-center justify-center">
                <CameraOff className="w-7 h-7 text-[#A78BFA]" aria-hidden="true" />
              </div>
              <h3 className="text-xl font-semibold text-[#F1F5F9]">Camera preview is off</h3>
              <p className="mt-2 text-base vx-text-secondary leading-relaxed">
                Start your device camera for live capture, or upload a real photo to run Gemini
                visual recognition.
              </p>
              <p className="mt-3 text-sm vx-text-muted">
                {aiConfigured === false
                  ? 'Note: Server GEMINI_API_KEY is missing, so AI analysis is unavailable until configured.'
                  : 'Real frames are only captured when you press Analyze.'}
              </p>
            </div>
          </div>
        )}

        {/* Subtle corner framing reticle only when camera is live */}
        {camera.isActive && (
          <div className="pointer-events-none absolute inset-6" aria-hidden="true">
            <span className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-[#22D3EE]/80 rounded-tl-lg" />
            <span className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-[#22D3EE]/80 rounded-tr-lg" />
            <span className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-[#22D3EE]/80 rounded-bl-lg" />
            <span className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-[#22D3EE]/80 rounded-br-lg" />
          </div>
        )}

        {/* Analyzing overlay */}
        {isAnalyzing && (
          <div
            role="status"
            aria-live="assertive"
            className="absolute inset-0 z-20 bg-[#070B14]/82 flex flex-col items-center justify-center px-6 text-center"
          >
            <Loader2 className="w-10 h-10 text-[#22D3EE] animate-spin mb-4" aria-hidden="true" />
            <p className="text-lg font-semibold text-[#F1F5F9]">
              Analyzing image with {modeMeta.shortLabel} mode
            </p>
            <p className="text-sm vx-text-secondary mt-1">
              Processing real image data on the server. Spoken summary will play when ready.
            </p>
          </div>
        )}
      </div>

      {/* Error banner */}
      {combinedError && (
        <div
          role="alert"
          className="mx-6 mt-5 p-4 rounded-xl bg-red-950/55 border border-red-400/45 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-red-200">Action required</p>
            <p className="text-sm text-red-100 mt-0.5 leading-relaxed">{combinedError}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              onClearError();
              camera.clearError();
            }}
            aria-label="Dismiss error message"
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-red-200 hover:bg-red-900/50 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Optional question + Primary controls */}
      <div className="p-5 sm:p-6 space-y-4">
        <div>
          <label
            htmlFor={`vision-question-${activeMode}`}
            className="block text-sm font-medium vx-text-secondary mb-1.5"
          >
            Optional specific question for this photo
          </label>
          <input
            id={`vision-question-${activeMode}`}
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={modeMeta.samplePromptHint}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canAnalyze) {
                e.preventDefault();
                void handleCaptureAndAnalyze();
              }
            }}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#0B101B] border border-slate-600/40 text-sm sm:text-base text-[#F1F5F9] placeholder:text-[#8FA2BC] focus:border-[#22D3EE]"
          />
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Upload photo for visual analysis"
        />

        <div className={compact ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'flex flex-wrap items-center gap-3'}>
          <button
            type="button"
            onClick={() => void handleToggleCamera()}
            disabled={camera.isStarting || isAnalyzing}
            aria-pressed={camera.isActive}
            className={`inline-flex items-center justify-center gap-2.5 min-h-[46px] px-5 rounded-xl font-semibold text-sm sm:text-base transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
              camera.isActive
                ? 'bg-[#192338] text-[#F1F5F9] border border-slate-500/50 hover:bg-[#22304B]'
                : 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
            }`}
          >
            {camera.isActive ? (
              <>
                <CameraOff className="w-5 h-5" aria-hidden="true" />
                <span>Stop Camera</span>
              </>
            ) : (
              <>
                <Camera className="w-5 h-5" aria-hidden="true" />
                <span>{camera.isStarting ? 'Starting Camera...' : 'Start Camera'}</span>
              </>
            )}
          </button>

          {camera.isActive && (
            <button
              type="button"
              onClick={() => void camera.toggleFacingMode()}
              disabled={isAnalyzing}
              aria-label={`Switch camera. Currently using ${camera.facingMode === 'environment' ? 'rear' : 'front'} camera`}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-xl bg-[#192338] border border-slate-600/40 text-sm font-semibold text-[#E2E8F0] hover:bg-[#22304B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>{camera.facingMode === 'environment' ? 'Rear Lens' : 'Front Lens'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isAnalyzing}
            className="inline-flex items-center justify-center gap-2.5 min-h-[46px] px-5 rounded-xl bg-[#192338] border border-slate-600/40 font-semibold text-sm sm:text-base text-[#F1F5F9] hover:bg-[#22304B] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <Upload className="w-5 h-5 text-[#A78BFA]" aria-hidden="true" />
            <span>Upload Photo</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCaptureAndAnalyze()}
            disabled={!canAnalyze}
            className={`inline-flex items-center justify-center gap-2.5 min-h-[46px] px-6 rounded-xl font-bold text-sm sm:text-base transition-colors cursor-pointer whitespace-nowrap border ${
              canAnalyze
                ? 'bg-[#22D3EE] border-[#22D3EE] text-[#05131B] hover:bg-[#67E8F9]'
                : 'bg-[#192338] border-slate-600/45 text-[#9CB0C9] cursor-not-allowed'
            } ${compact ? 'sm:col-span-2 w-full' : 'sm:ml-auto'}`}
          >
            <ScanEye className="w-5 h-5" aria-hidden="true" />
            <span>{camera.isActive ? 'Capture & Analyze' : 'Analyze Photo'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
