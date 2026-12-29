import { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  Flashlight,
  FlashlightOff,
  QrCode,
  RefreshCw,
  ScanEye,
  Upload,
  X,
} from 'lucide-react';
import type { UseCameraStreamReturn } from '../hooks/useCameraStream';
import type { UseLiveVisualAssistantReturn } from '../hooks/useLiveVisualAssistant';
import { fileToBase64Payload } from '../services/VisualAnalysisService';
import {
  detectBarcodeFromDataUrl,
  detectBarcodeFromElement,
  isBarcodeDetectorSupported,
} from '../utils/barcodeScanner';
import { getStrings, type AppLanguage } from '../utils/i18n';
import { derivePipState, VISION_MODE_META, type VisionMode } from '../utils/voxsightLogic';
import {
  AnalysisScanOverlay,
  IllustrationFrame,
  VOXSIGHT_ART,
} from './IllustratedGraphics';
import { LiveCamera } from './LiveCamera';
import { PIP_DIALOGUE, PipMascot } from './PipMascot';

interface CameraWorkspaceProps {
  camera: UseCameraStreamReturn;
  live?: UseLiveVisualAssistantReturn;
  activeMode: VisionMode;
  language: AppLanguage;
  isAnalyzing: boolean;
  aiConfigured: boolean | null;
  analysisError: string | null;
  pipAnimations?: boolean;
  nightMode?: boolean;
  onClearError: () => void;
  onAnalyzeImage: (payload: {
    base64: string;
    mimeType: string;
    previewUrl: string;
    sourceLabel: 'Live camera frame' | 'Uploaded photo';
    question?: string;
    barcodeValue?: string;
    signature?: number[];
  }) => Promise<void>;
  onStartLiveAssistance?: () => void;
  onPauseLiveAnalysis?: () => void;
  onResumeLiveAnalysis?: () => void;
  onWhatCanYouSee?: () => void;
  onCheckSceneChanges?: () => void;
  onToggleFlashlight?: () => Promise<void>;
  onAnnounce: (message: string) => void;
  compact?: boolean;
  enableBarcode?: boolean;
}

export function CameraWorkspace({
  camera,
  live,
  activeMode,
  language,
  isAnalyzing,
  aiConfigured,
  analysisError,
  pipAnimations = true,
  nightMode = false,
  onClearError,
  onAnalyzeImage,
  onStartLiveAssistance,
  onPauseLiveAnalysis,
  onResumeLiveAnalysis,
  onWhatCanYouSee,
  onCheckSceneChanges,
  onToggleFlashlight,
  onAnnounce,
  compact = false,
  enableBarcode = false,
}: CameraWorkspaceProps) {
  const t = getStrings(language);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedImage, setSelectedImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    fileName: string;
  } | null>(null);
  const [question, setQuestion] = useState('');
  const [barcodeValue, setBarcodeValue] = useState<string | null>(null);
  const [barcodeNotice, setBarcodeNotice] = useState<string | null>(null);
  const [isScanningCode, setIsScanningCode] = useState(false);

  const modeMeta = VISION_MODE_META[activeMode];
  const modeTitle = language === 'hi' ? modeMeta.labelHi : modeMeta.label;
  const modeDesc = language === 'hi' ? modeMeta.descriptionHi : modeMeta.description;
  const modeHint = language === 'hi' ? modeMeta.promptHintHi : modeMeta.promptHint;
  const barcodeSupported = isBarcodeDetectorSupported();

  const modeBadgeClass =
    activeMode === 'reading'
      ? 'bg-[#FAD5DC] text-[#6E2230]'
      : activeMode === 'shopping'
        ? 'bg-[#E2D6FA] text-[#352166]'
        : activeMode === 'clothing'
          ? 'bg-[#FCD8D4] text-[#7A2D26]'
          : activeMode === 'currency'
            ? 'bg-[#FBE6A6] text-[#5B410B]'
            : 'bg-[#FDE0BA] text-[#663411]';

  const handleToggleCamera = async () => {
    onClearError();
    camera.clearError();
    setBarcodeNotice(null);
    if (camera.isActive) {
      live?.stopAll();
      camera.stopCamera();
      onAnnounce(language === 'hi' ? 'कैमरा अब बंद है।' : PIP_DIALOGUE.cameraOff);
    } else {
      setSelectedImage(null);
      setBarcodeValue(null);
      const ok = await camera.startCamera();
      if (ok) {
        onAnnounce(
          language === 'hi'
            ? 'आपका कैमरा अब चालू है। आप मुझसे पूछ सकते हैं कि मुझे क्या दिख रहा है।'
            : 'Your camera is now on. You can ask me to describe what I see.'
        );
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
    setBarcodeValue(null);
    setBarcodeNotice(null);
    if (camera.isActive) camera.stopCamera();

    try {
      const encoded = await fileToBase64Payload(file);
      setSelectedImage({ ...encoded, fileName: file.name });
      onAnnounce(`Photo ${file.name} loaded. Select Analyze Photo when ready.`);
    } catch (err) {
      onAnnounce(err instanceof Error ? err.message : 'Unable to read photo file.');
    }
  };

  const handleScanBarcode = async () => {
    setBarcodeNotice(null);
    if (!barcodeSupported) {
      const msg =
        'Native browser Barcode/QR detection is not available in this browser. Upload or capture the packaging photo and press Analyze Photo to read printed text instead.';
      setBarcodeNotice(msg);
      onAnnounce(msg);
      return;
    }

    setIsScanningCode(true);
    try {
      const found =
        camera.isActive && camera.videoRef.current
          ? await detectBarcodeFromElement(camera.videoRef.current)
          : selectedImage
            ? await detectBarcodeFromDataUrl(selectedImage.previewUrl)
            : null;

      if (found) {
        setBarcodeValue(found.value);
        const msg = `Detected ${found.format.replace(/_/g, ' ')} code: ${found.value}. Press Analyze Photo to read product packaging alongside this code.`;
        setBarcodeNotice(msg);
        onAnnounce(msg);
      } else {
        const msg =
          'No barcode or QR code was detected clearly in the frame. Hold steady under bright light or press Analyze Photo to read packaging text.';
        setBarcodeNotice(msg);
        onAnnounce(msg);
      }
    } finally {
      setIsScanningCode(false);
    }
  };

  const handleCaptureAndAnalyze = async () => {
    onClearError();
    if (camera.isActive) {
      const frame = camera.captureFrame();
      if (!frame) {
        onAnnounce('Camera feed is still warming up. Try again in a moment.');
        return;
      }
      await onAnalyzeImage({
        ...frame,
        sourceLabel: 'Live camera frame',
        question: question.trim() || undefined,
        barcodeValue: barcodeValue ?? undefined,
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
        barcodeValue: barcodeValue ?? undefined,
      });
      return;
    }

    onAnnounce('Start your camera or upload a photo first.');
  };

  const canAnalyze = (camera.isActive || Boolean(selectedImage)) && !isAnalyzing;
  const combinedError = analysisError || camera.error;

  const statusText = camera.isActive
    ? live?.isLiveAnalysisActive
      ? language === 'hi'
        ? 'लाइव सहायता — AI सक्रिय'
        : 'Live assistance — AI active'
      : language === 'hi'
        ? 'लाइव प्रीव्यू — AI रुका है'
        : 'Live preview — AI paused'
    : selectedImage
      ? language === 'hi'
        ? 'फ़ोटो लोड हो गई'
        : 'Photo loaded'
      : language === 'hi'
        ? 'कैमरा बंद है'
        : 'Camera off';

  const pipState = derivePipState({
    isError: Boolean(combinedError),
    isThinking: isAnalyzing || Boolean(live?.isSamplingFrame),
    isSuccess: Boolean(camera.isActive && !isAnalyzing && !combinedError),
  });

  return (
    <section
      aria-labelledby="camera-workspace-heading"
      data-mode={activeMode}
      className="vx-card-everyday rounded-[30px] overflow-hidden flex flex-col"
    >
      {/* Joyful tinted header with mode icon badge & status pill */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 sm:px-6 pt-5 pb-4">
        <div className="flex items-start gap-3 min-w-0">
          <span
            aria-hidden="true"
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${modeBadgeClass}`}
          >
            <ScanEye className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 id="camera-workspace-heading" className="text-lg sm:text-xl font-bold text-[#2D221D]">
              {modeTitle}
            </h2>
            <p className="text-sm vx-text-secondary mt-0.5 leading-snug">{modeDesc}</p>
          </div>
        </div>
        <div className="vx-status-pill self-start sm:self-center inline-flex items-center gap-2 min-h-[34px] px-3.5 rounded-full text-xs sm:text-sm font-semibold shrink-0 whitespace-nowrap shadow-2xs">
          <span
            aria-hidden="true"
            className={`inline-block w-2.5 h-2.5 rounded-full ${
              camera.isActive && live?.isLiveAnalysisActive
                ? 'bg-[#2E7D32] animate-pulse'
                : camera.isActive || selectedImage
                  ? 'bg-[#C47C20]'
                  : 'bg-[#A68BB8]'
            }`}
          />
          <span>{statusText}</span>
        </div>
      </div>

      {/* Sunlit framed viewport */}
      <div
        className={`relative mx-4 sm:mx-5 rounded-[24px] overflow-hidden bg-[#F3ECDC] ring-2 ring-white/80 shadow-inner ${
          compact ? 'h-[240px] sm:h-[260px]' : 'h-[300px] sm:h-[360px] xl:h-[390px]'
        }`}
      >
        <video
          ref={camera.videoRef}
          playsInline
          muted
          autoPlay
          aria-label="Live camera viewfinder preview"
          className={`absolute inset-0 w-full h-full object-cover bg-[#40392F] ${
            camera.isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {!camera.isActive && selectedImage && (
          <>
            <img
              src={selectedImage.previewUrl}
              alt={`Selected photo ready for ${modeTitle}: ${selectedImage.fileName}`}
              className="absolute inset-0 w-full h-full object-contain bg-[#EFE8DA]"
              referrerPolicy="no-referrer"
            />
            <div className="absolute top-3 right-3 z-10">
              <button
                type="button"
                onClick={() => {
                  setSelectedImage(null);
                  setBarcodeValue(null);
                  setBarcodeNotice(null);
                  onAnnounce('Uploaded photo cleared.');
                }}
                aria-label={`Remove uploaded photo ${selectedImage.fileName}`}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-2xl bg-[#FFFFFF]/95 border border-[#D4C9B6] text-sm font-bold text-[#39483B] hover:bg-[#EFE8DA] cursor-pointer shadow-xs"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-3 bg-[#FFFFFF]/95 px-4 py-2 rounded-2xl border border-[#E1D8C8]">
              <span className="text-sm font-semibold text-[#39483B] truncate">
                Source: {selectedImage.fileName}
              </span>
              <span className="text-xs vx-text-muted shrink-0">In memory only</span>
            </div>
            <AnalysisScanOverlay active={isAnalyzing} />
          </>
        )}

        {!camera.isActive && !selectedImage && (
          <div className="vx-everyday-viewport-empty absolute inset-0 flex items-center justify-center p-3 sm:p-5">
            <IllustrationFrame
              src={VOXSIGHT_ART.emptyCalm}
              alt=""
              className="absolute inset-0 w-full h-full opacity-25"
              imgClassName="w-full h-full object-cover"
            />
            <div className="relative z-10 text-center w-full max-w-[300px] sm:max-w-md px-4 sm:px-6 py-4 sm:py-5 rounded-[24px] sm:rounded-[28px] bg-[#FFFFFF]/90 backdrop-blur-sm border border-white/95 shadow-md">
              <div className="flex items-center justify-center mb-2.5">
                <span className="inline-flex items-center justify-center rounded-full p-2.5 bg-[#FCE9CD]/75 ring-4 ring-[#FFFFFF]/80 shadow-xs">
                  <PipMascot
                    state={pipState}
                    size="md"
                    animate={pipAnimations}
                    nightMode={nightMode}
                    label="Pip waiting calmly with the camera off"
                  />
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-[#2D221D]">
                {PIP_DIALOGUE.cameraOff}
              </h3>
              <p className="mt-1.5 text-sm vx-text-secondary leading-relaxed">
                {t.cameraOffBody}
              </p>
              {aiConfigured === false && (
                <p className="mt-2 text-xs font-semibold text-[#5B4917]">
                  Server GEMINI_API_KEY is not configured — live AI analysis is unavailable.
                </p>
              )}
            </div>
          </div>
        )}

        {camera.isActive && (
          <>
            <div className="pointer-events-none absolute inset-6" aria-hidden="true">
              <span className="absolute top-0 left-0 w-9 h-9 border-t-2 border-l-2 border-[#EBD99B] rounded-tl-xl" />
              <span className="absolute top-0 right-0 w-9 h-9 border-t-2 border-r-2 border-[#EBD99B] rounded-tr-xl" />
              <span className="absolute bottom-0 left-0 w-9 h-9 border-b-2 border-l-2 border-[#EBD99B] rounded-bl-xl" />
              <span className="absolute bottom-0 right-0 w-9 h-9 border-b-2 border-r-2 border-[#EBD99B] rounded-br-xl" />
            </div>
            <AnalysisScanOverlay active={isAnalyzing} />
            <div className="pointer-events-none absolute bottom-3 left-3 bg-[#FFFFFF]/92 border border-[#E1D8C8] rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-xs">
              <PipMascot state={pipState} size="xs" animate={pipAnimations} nightMode={nightMode} />
              <span className="text-xs font-bold text-[#39483B]">
                {live?.isSamplingFrame ? PIP_DIALOGUE.thinking : 'Camera active — ready when you are'}
              </span>
            </div>
          </>
        )}

        {isAnalyzing && (
          <div
            role="status"
            aria-live="assertive"
            className="absolute inset-0 z-20 bg-[#FAF7F0]/92 backdrop-blur-[3px] flex flex-col items-center justify-center px-6 text-center gap-2"
          >
            <PipMascot
              state="thinking"
              size="lg"
              animate={pipAnimations}
              nightMode={nightMode}
              label="Pip taking a closer look"
            />
            <p className="text-lg font-extrabold text-[#39483B]">
              {language === 'hi'
                ? `${modeTitle} से फ़ोटो की जांच हो रही है...`
                : PIP_DIALOGUE.thinking}
            </p>
            <p className="text-sm vx-text-secondary">
              {language === 'hi'
                ? 'विवरण तैयार होते ही बोलकर सुनाया जाएगा।'
                : 'Spoken summary will play as soon as it is ready.'}
            </p>
          </div>
        )}
      </div>

      {live && (
        <LiveCamera
          cameraActive={camera.isActive}
          live={live}
          language={language}
          onStartLive={() => onStartLiveAssistance?.()}
          onPauseLive={() => onPauseLiveAnalysis?.()}
          onResumeLive={() => onResumeLiveAnalysis?.()}
          onWhatCanYouSee={() => onWhatCanYouSee?.()}
          onCheckChanges={() => onCheckSceneChanges?.()}
        />
      )}

      {/* Notices & errors */}
      {camera.torchMessage && (
        <div
          role="status"
          aria-live="polite"
          className="mx-5 sm:mx-6 mt-4 p-3.5 rounded-2xl bg-[#F9F2DC] border border-[#DEC981] text-sm font-semibold text-[#5B4917]"
        >
          {camera.torchMessage}
        </div>
      )}

      {barcodeNotice && (
        <div
          role="status"
          className="mx-5 sm:mx-6 mt-4 p-3.5 rounded-2xl bg-[#F8EEE8] border border-[#D9B29E] text-sm text-[#8A4F36]"
        >
          {barcodeNotice}
        </div>
      )}

      {combinedError && (
        <div
          role="alert"
          className="mx-5 sm:mx-6 mt-4 p-4 rounded-2xl bg-[#FAEEEA] border border-[#D9AB9F] flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-[#843D2D] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#843D2D]">Action required</p>
            <p className="text-sm text-[#843D2D] mt-0.5 leading-relaxed">{combinedError}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              onClearError();
              camera.clearError();
            }}
            aria-label="Dismiss error message"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#843D2D] hover:bg-[#F7DFE3] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Warm sunlit question & action dock */}
      <div className="p-5 sm:p-6 space-y-4">
        <div>
          <label
            htmlFor={`vision-question-${activeMode}`}
            className="block text-sm font-semibold vx-text-secondary mb-1.5"
          >
            {language === 'hi'
              ? 'इस फ़ोटो के लिए वैकल्पिक सवाल'
              : 'Optional specific question for this photo'}
          </label>
          <input
            id={`vision-question-${activeMode}`}
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={modeHint}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canAnalyze) {
                e.preventDefault();
                void handleCaptureAndAnalyze();
              }
            }}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FFFFFF]/90 border border-[#E8D2BD] text-sm sm:text-base text-[#17161C] placeholder:text-[#7B7487] shadow-2xs"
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

        <div
          className={
            compact ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'flex flex-wrap items-center gap-2.5'
          }
        >
          <button
            type="button"
            onClick={() => void handleToggleCamera()}
            disabled={camera.isStarting || isAnalyzing}
            aria-pressed={camera.isActive}
            className={`vx-btn-press inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full font-semibold text-sm sm:text-[15px] cursor-pointer whitespace-nowrap disabled:opacity-60 ${
              camera.isActive
                ? 'bg-[#FFFFFF] text-[#17161C] border border-[#E2D2C0] hover:bg-[#FCF0E2]'
                : 'bg-[#17161C] text-white hover:bg-[#2B2934] shadow-md'
            }`}
          >
            {camera.isActive ? (
              <>
                <CameraOff className="w-4 h-4" aria-hidden="true" />
                <span>{t.stopCamera}</span>
              </>
            ) : (
              <>
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>{camera.isStarting ? 'Starting...' : t.startCamera}</span>
              </>
            )}
          </button>

          {camera.isActive && (
            <button
              type="button"
              onClick={() => void camera.toggleFacingMode()}
              disabled={isAnalyzing}
              aria-label={`Switch camera lens. Currently ${camera.facingMode === 'environment' ? 'rear' : 'front'}.`}
              className="vx-btn-press inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full bg-[#FFFFFF]/90 border border-[#E8D2BD] text-sm font-semibold text-[#17161C] hover:bg-[#FCF0E2] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4 text-[#6B4A2E]" aria-hidden="true" />
              <span>{camera.facingMode === 'environment' ? 'Rear Lens' : 'Front Lens'}</span>
            </button>
          )}

          {camera.isActive && onToggleFlashlight && (
            <button
              type="button"
              onClick={() => void onToggleFlashlight()}
              aria-pressed={camera.isTorchOn}
              className={`vx-btn-press inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full border text-sm font-semibold cursor-pointer whitespace-nowrap ${
                camera.isTorchOn
                  ? 'bg-[#DCE6A8] border-[#C4D37E] text-[#17161C]'
                  : 'bg-[#FFFFFF]/90 border-[#E8D2BD] text-[#17161C] hover:bg-[#FCF0E2]'
              }`}
            >
              {camera.isTorchOn ? (
                <Flashlight className="w-4 h-4" aria-hidden="true" />
              ) : (
                <FlashlightOff className="w-4 h-4 text-[#72451A]" aria-hidden="true" />
              )}
              <span>{camera.isTorchOn ? 'Torch ON' : 'Flashlight'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isAnalyzing}
            className="vx-btn-press vx-upload-pill inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full border font-semibold text-sm sm:text-[15px] cursor-pointer whitespace-nowrap disabled:opacity-60 shadow-2xs"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>{t.uploadPhoto}</span>
          </button>

          {enableBarcode && (
            <button
              type="button"
              onClick={() => void handleScanBarcode()}
              disabled={(!camera.isActive && !selectedImage) || isScanningCode}
              className="vx-btn-press inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full bg-[#FBE6C4] border border-[#EBC790] font-semibold text-sm text-[#5B3A10] hover:bg-[#F7DAB0] cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed sm:col-span-2"
            >
              <QrCode className="w-4 h-4" aria-hidden="true" />
              <span>
                {isScanningCode
                  ? 'Scanning code...'
                  : barcodeSupported
                    ? t.scanBarcode
                    : 'Barcode / QR (Browser unsupported)'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCaptureAndAnalyze()}
            disabled={!canAnalyze}
            className={`vx-btn-press inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full font-bold text-sm sm:text-[15px] cursor-pointer whitespace-nowrap border ${
              canAnalyze
                ? 'vx-mic-butter border-transparent'
                : 'bg-[#FFFFFF]/72 border-[#E6D6C4] text-[#7D6C5E] cursor-not-allowed'
            } ${compact ? 'sm:col-span-2 w-full' : 'sm:ml-auto'}`}
          >
            <ScanEye className="w-4 h-4" aria-hidden="true" />
            <span>{camera.isActive ? t.captureAndAnalyze : t.analyzePhoto}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
