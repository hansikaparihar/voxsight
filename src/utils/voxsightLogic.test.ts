import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnalysisPrompt,
  buildFollowUpPrompt,
  buildLiveFramePrompt,
  derivePipState,
  filterShoppingItems,
  formatShoppingListSpeech,
  formatSpokenResult,
  getTimeOfDayGreeting,
  isValidVisionMode,
  parseAuthVoiceCommand,
  parseOnboardingVoiceCommand,
  parseSpokenEmail,
  parseVoiceCommand,
  redactSensitiveText,
  splitTextIntoAudioChunks,
  validateEmailFormat,
  validateImagePayload,
  validatePasswordMatch,
  validatePasswordStrength,
  type ShoppingItem,
} from './voxsightLogic';
import { AudioResponseController } from '../services/AudioResponseController';
import { computeFrameDifferenceScore } from '../services/FrameCapture';
import { hasSignificantItemChange, LiveSceneContext } from '../services/LiveSceneContext';
import {
  checkTorchSupport,
  estimateLowLightFromSignature,
  getNightModeMessage,
  setTorchEnabled,
} from '../services/NightModeService';

test('isValidVisionMode accepts all 5 dedicated VOXSIGHT modes', () => {
  assert.equal(isValidVisionMode('everyday'), true);
  assert.equal(isValidVisionMode('reading'), true);
  assert.equal(isValidVisionMode('shopping'), true);
  assert.equal(isValidVisionMode('clothing'), true);
  assert.equal(isValidVisionMode('currency'), true);
  assert.equal(isValidVisionMode('scene'), false);
  assert.equal(isValidVisionMode(null), false);
});

test('validateImagePayload enforces format and size bounds', () => {
  assert.deepEqual(validateImagePayload('A'.repeat(40), 'image/jpeg'), { valid: true });
  assert.equal(validateImagePayload('A'.repeat(40), 'image/gif').valid, false);
  assert.equal(validateImagePayload('tiny', 'image/png').valid, false);
  assert.equal(validateImagePayload('A'.repeat(9 * 1024 * 1024), 'image/webp').valid, false);
});

test('buildAnalysisPrompt includes Indian currency uncertainty, Hindi directive, and barcode context', () => {
  const prompt = buildAnalysisPrompt(
    'currency',
    {
      language: 'hi',
      verbosity: 'detailed',
      readingPriority: 'text',
      allergenAlerts: [],
      describeColors: true,
      favoriteBrands: [],
      favoriteCategories: [],
      budgetRange: '',
    },
    { customQuestion: 'Which notes are here?' }
  );
  assert.match(prompt, /Hindi/);
  assert.match(prompt, /Indian Currency/i);
  assert.match(prompt, /NEVER claim a denomination is verified/i);
  assert.match(prompt, /Which notes are here\?/);

  const shopPrompt = buildAnalysisPrompt(
    'shopping',
    {
      language: 'en',
      verbosity: 'concise',
      readingPriority: 'safety',
      allergenAlerts: ['Peanuts'],
      describeColors: true,
      favoriteBrands: ['Amul'],
      favoriteCategories: ['Dairy'],
      budgetRange: '₹200–₹500',
    },
    { barcodeValue: '8901262010016' }
  );
  assert.match(shopPrompt, /Amul/);
  assert.match(shopPrompt, /8901262010016/);
  assert.match(shopPrompt, /Peanuts/);
});

test('buildFollowUpPrompt grounds answers strictly in the image and recent turns', () => {
  const p = buildFollowUpPrompt(
    'Where is my water bottle?',
    {
      language: 'en',
      verbosity: 'concise',
      readingPriority: 'objects',
      allergenAlerts: [],
      describeColors: true,
      favoriteBrands: [],
      favoriteCategories: [],
      budgetRange: '',
    },
    [{ role: 'assistant', text: 'I see a table with a water bottle and a notebook.' }]
  );
  assert.match(p, /strictly using what is visible/i);
  assert.match(p, /Where is my water bottle\?/);
  assert.match(p, /water bottle and a notebook/);
});

test('splitTextIntoAudioChunks creates manageable listenable chunks', () => {
  const longText =
    'Take one tablet after food every morning. Store below 25 degrees Celsius away from direct sunlight. Keep out of reach of children. Do not exceed the stated dose. Expiry date printed on the back flap reads November 2027. Check with your pharmacist if unsure.';
  const chunks = splitTextIntoAudioChunks(longText, 120);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((c) => c.length <= 125));
});

test('parseVoiceCommand maps all requested English and Hindi commands', () => {
  assert.deepEqual(parseVoiceCommand('Describe my surroundings.'), {
    type: 'action',
    action: 'what-around-me',
  });
  assert.deepEqual(parseVoiceCommand('What is around me?'), {
    type: 'action',
    action: 'what-around-me',
  });
  assert.deepEqual(parseVoiceCommand('Read this label'), {
    type: 'navigate',
    view: 'reading',
    visionMode: 'reading',
  });
  assert.deepEqual(parseVoiceCommand('Read that label.'), {
    type: 'navigate',
    view: 'reading',
    visionMode: 'reading',
  });
  assert.deepEqual(parseVoiceCommand('What object is in front of me?'), {
    type: 'action',
    action: 'what-in-front',
  });
  assert.deepEqual(parseVoiceCommand('What has changed?'), {
    type: 'action',
    action: 'check-scene-changes',
  });
  assert.deepEqual(parseVoiceCommand('Describe this place.'), {
    type: 'action',
    action: 'describe-place',
  });
  assert.deepEqual(parseVoiceCommand('Look again.'), {
    type: 'action',
    action: 'look-again',
  });
  assert.deepEqual(parseVoiceCommand('What colour is this?'), {
    type: 'navigate',
    view: 'clothing',
    visionMode: 'clothing',
  });
  assert.deepEqual(parseVoiceCommand('Read that again'), {
    type: 'action',
    action: 'repeat-audio',
  });
  assert.deepEqual(parseVoiceCommand('Speak more slowly'), {
    type: 'action',
    action: 'slow-down-speech',
  });
  assert.deepEqual(parseVoiceCommand('Change my language to Hindi'), {
    type: 'action',
    action: 'set-language-hi',
  });
  assert.deepEqual(parseVoiceCommand('Add this to my shopping list'), {
    type: 'action',
    action: 'add-last-to-shopping',
  });
  assert.deepEqual(parseVoiceCommand('Add rolled oats to my shopping list'), {
    type: 'add-item',
    itemName: 'rolled oats',
  });
  assert.deepEqual(parseVoiceCommand('Show me my saved products'), {
    type: 'action',
    action: 'show-saved-products',
  });
  assert.deepEqual(parseVoiceCommand('Is this a 500 rupee note?'), {
    type: 'navigate',
    view: 'currency',
    visionMode: 'currency',
  });
  assert.deepEqual(parseVoiceCommand('Where is the cup relative to the book?'), {
    type: 'followup',
    question: 'Where is the cup relative to the book?',
  });
});

test('redactSensitiveText prevents password leaks into transcripts or speech', () => {
  assert.equal(redactSensitiveText('my password is secret'), '[Sensitive detail omitted for privacy]');
  assert.equal(redactSensitiveText('describe my desk'), 'describe my desk');
});

test('formatSpokenResult and shopping helpers produce clean output', () => {
  const spoken = formatSpokenResult({
    title: 'Medicine box',
    spokenSummary: '**Paracetamol** 500 mg.',
    warnings: ['Verify with a pharmacist.'],
    confidenceNote: 'Side panel blurred.',
  });
  assert.equal(spoken.includes('*'), false);
  assert.match(spoken, /Medicine box\./);

  const items: ShoppingItem[] = [
    {
      id: '1',
      name: 'Rice',
      quantity: '1 kg',
      category: 'Pantry',
      notes: '',
      checked: false,
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];
  assert.equal(filterShoppingItems(items, 'rice', 'pending').length, 1);
  assert.match(formatShoppingListSpeech(items, 'hi'), /1 बाकी वस्तुएं/);
});

test('parseSpokenEmail and parseAuthVoiceCommand handle voice-guided login safely', () => {
  assert.equal(parseSpokenEmail('my email is john dot doe at gmail dot com'), 'john.doe@gmail.com');
  assert.equal(parseSpokenEmail('not an email address'), null);

  assert.deepEqual(parseAuthVoiceCommand('john dot doe at gmail dot com'), {
    type: 'email',
    value: 'john.doe@gmail.com',
  });
  assert.deepEqual(parseAuthVoiceCommand('my password is 123'), { type: 'password-blocked' });
  assert.deepEqual(parseAuthVoiceCommand('login'), { type: 'login' });
  assert.deepEqual(parseAuthVoiceCommand('create account'), { type: 'signup' });
  assert.deepEqual(parseAuthVoiceCommand('forgot password'), { type: 'forgot' });
  assert.deepEqual(parseAuthVoiceCommand('continue in local mode'), { type: 'local-mode' });
  assert.deepEqual(parseAuthVoiceCommand('stop listening'), { type: 'stop-listening' });
});

test('parseOnboardingVoiceCommand maps all 6 navigation commands and answers', () => {
  assert.deepEqual(parseOnboardingVoiceCommand('Next.'), { type: 'next' });
  assert.deepEqual(parseOnboardingVoiceCommand('go back'), { type: 'back' });
  assert.deepEqual(parseOnboardingVoiceCommand('Repeat'), { type: 'repeat' });
  assert.deepEqual(parseOnboardingVoiceCommand('skip'), { type: 'skip' });
  assert.deepEqual(parseOnboardingVoiceCommand('Change my answer'), { type: 'change' });
  assert.deepEqual(parseOnboardingVoiceCommand('Cancel'), { type: 'cancel' });
  assert.deepEqual(parseOnboardingVoiceCommand('Hindi'), { type: 'answer', value: 'Hindi' });
});

test('parseVoiceCommand maps voice-controlled camera, continuous listening, and logout confirmation', () => {
  assert.deepEqual(parseVoiceCommand('Turn on camera.'), {
    type: 'action',
    action: 'start-camera',
  });
  assert.deepEqual(parseVoiceCommand('Turn off camera.'), {
    type: 'action',
    action: 'stop-camera',
  });
  assert.deepEqual(parseVoiceCommand('Capture image.'), {
    type: 'action',
    action: 'capture-analyze',
  });
  assert.deepEqual(parseVoiceCommand('Analyse this image.'), {
    type: 'action',
    action: 'capture-analyze',
  });
  assert.deepEqual(parseVoiceCommand('Take another picture.'), {
    type: 'action',
    action: 'retake-photo',
  });
  assert.deepEqual(parseVoiceCommand('Read this'), {
    type: 'navigate',
    view: 'reading',
    visionMode: 'reading',
  });
  assert.deepEqual(parseVoiceCommand('Open shopping assistant'), {
    type: 'navigate',
    view: 'shopping',
    visionMode: 'shopping',
  });
  assert.deepEqual(parseVoiceCommand('Identify the colour'), {
    type: 'navigate',
    view: 'clothing',
    visionMode: 'clothing',
  });
  assert.deepEqual(parseVoiceCommand('Open my shopping list'), {
    type: 'action',
    action: 'read-shopping',
  });
  assert.deepEqual(parseVoiceCommand('Go home'), {
    type: 'navigate',
    view: 'home',
  });
  assert.deepEqual(parseVoiceCommand('Open settings'), {
    type: 'navigate',
    view: 'settings',
  });
  assert.deepEqual(parseVoiceCommand('Stop speaking'), {
    type: 'action',
    action: 'stop-audio',
  });
  assert.deepEqual(parseVoiceCommand('Speak slower'), {
    type: 'action',
    action: 'slow-down-speech',
  });
  assert.deepEqual(parseVoiceCommand('Stop listening'), {
    type: 'action',
    action: 'stop-listening',
  });
  assert.deepEqual(parseVoiceCommand('Log out'), {
    type: 'action',
    action: 'request-logout',
  });
  assert.deepEqual(parseVoiceCommand('Confirm log out'), {
    type: 'action',
    action: 'confirm-logout',
  });
  assert.deepEqual(parseVoiceCommand('What colour is it?'), {
    type: 'followup',
    question: 'What colour is it?',
  });
});

test('parseVoiceCommand maps live camera assistance, scene changes, switch camera, and go-back', () => {
  assert.deepEqual(parseVoiceCommand('Start live assistance.'), {
    type: 'action',
    action: 'start-live-assistance',
  });
  assert.deepEqual(parseVoiceCommand('Pause visual analysis.'), {
    type: 'action',
    action: 'pause-live-analysis',
  });
  assert.deepEqual(parseVoiceCommand('Resume visual analysis.'), {
    type: 'action',
    action: 'resume-live-analysis',
  });
  assert.deepEqual(parseVoiceCommand('What can you see?'), {
    type: 'action',
    action: 'analyze-latest-frame',
  });
  assert.deepEqual(parseVoiceCommand('Has anything changed?'), {
    type: 'action',
    action: 'check-scene-changes',
  });
  assert.deepEqual(parseVoiceCommand('Switch camera'), {
    type: 'action',
    action: 'switch-camera',
  });
  assert.deepEqual(parseVoiceCommand('Open reading assistant'), {
    type: 'navigate',
    view: 'reading',
    visionMode: 'reading',
  });
  assert.deepEqual(parseVoiceCommand('Go back'), {
    type: 'action',
    action: 'go-back',
  });
});

test('buildLiveFramePrompt, frame difference gating, LiveSceneContext, and AudioResponseController behave correctly', () => {
  const prompt = buildLiveFramePrompt({
    mode: 'everyday',
    prefs: {
      language: 'en',
      verbosity: 'concise',
      readingPriority: 'objects',
      allergenAlerts: [],
      describeColors: true,
      favoriteBrands: [],
      favoriteCategories: [],
      budgetRange: '',
    },
    previousSceneSummary: 'Table with a blue bottle and notebook.',
    previousDetectedItems: ['blue bottle', 'notebook'],
  });
  assert.match(prompt, /NOT native continuous video/i);
  assert.match(prompt, /blue bottle/);
  assert.match(prompt, /hasMeaningfulChange/i);

  assert.equal(computeFrameDifferenceScore([100, 100], [100, 100]), 0);
  assert.ok(computeFrameDifferenceScore([0, 0], [255, 255]) > 0.9);
  assert.equal(computeFrameDifferenceScore(null, [100, 100]), 1);

  assert.equal(hasSignificantItemChange(['cup', 'notebook'], ['Notebook', 'cup']), false);
  assert.equal(hasSignificantItemChange(['cup', 'notebook'], ['cup', 'notebook', 'blue bottle']), true);

  const ctx = new LiveSceneContext();
  ctx.addSnapshot({
    id: '1',
    mode: 'everyday',
    timestamp: '2026-01-01T00:00:00Z',
    sceneSummary: 'A table with a notebook.',
    detectedItems: ['notebook'],
    hasMeaningfulChange: true,
    changeDescription: '',
    confidenceNote: '',
    warnings: [],
  });
  assert.equal(ctx.getLatest()?.sceneSummary, 'A table with a notebook.');
  assert.match(ctx.buildRecentHistoryText(), /Snapshot 1: A table with a notebook\./);

  const audioCtrl = new AudioResponseController();
  assert.equal(
    audioCtrl.shouldSpeak({ text: 'Table visible.', priority: 'ambient' }, { isSpeaking: true, nowMs: 1000 }),
    false
  );
  assert.equal(
    audioCtrl.shouldSpeak({ text: 'Table visible.', priority: 'ambient' }, { isSpeaking: false, nowMs: 1000 }),
    true
  );
  assert.equal(
    audioCtrl.shouldSpeak({ text: 'Table visible.', priority: 'ambient' }, { isSpeaking: false, nowMs: 3000 }),
    false
  );
  assert.equal(
    audioCtrl.shouldSpeak({ text: 'Error occurred.', priority: 'critical' }, { isSpeaking: true, nowMs: 3100 }),
    true
  );
});

test('auth navigation voice commands and email/password validation work strictly', () => {
  assert.deepEqual(parseAuthVoiceCommand('Create an account'), { type: 'signup' });
  assert.deepEqual(parseAuthVoiceCommand('Go to signup'), { type: 'signup' });
  assert.deepEqual(parseAuthVoiceCommand('Go to login'), { type: 'go-login' });
  assert.deepEqual(parseAuthVoiceCommand('Log in'), { type: 'login' });
  assert.deepEqual(parseAuthVoiceCommand('Forgot password'), { type: 'forgot' });

  assert.equal(validateEmailFormat('reader@example.com'), true);
  assert.equal(validateEmailFormat('missing-at-sign'), false);

  assert.equal(validatePasswordStrength('short1').valid, false);
  assert.equal(validatePasswordStrength('onlyletters').valid, false);
  assert.equal(validatePasswordStrength('CalmVoice2026').valid, true);

  assert.equal(validatePasswordMatch('CalmVoice2026', 'CalmVoice2026'), true);
  assert.equal(validatePasswordMatch('CalmVoice2026', 'different'), false);
});

test('getTimeOfDayGreeting formats personalised English and Hindi greetings', () => {
  assert.equal(getTimeOfDayGreeting('Asha', 'en', 8), 'Good morning, Asha!');
  assert.equal(getTimeOfDayGreeting('', 'en', 9), 'Good morning!');
  assert.equal(getTimeOfDayGreeting('Asha', 'en', 14), 'Good afternoon, Asha!');
  assert.equal(getTimeOfDayGreeting('Asha', 'en', 19), 'Good evening, Asha!');
  assert.equal(getTimeOfDayGreeting('आशा', 'hi', 8), 'सुप्रभात, आशा!');
  assert.equal(getTimeOfDayGreeting('आशा', 'hi', 14), 'नमस्कार, आशा!');
  assert.equal(getTimeOfDayGreeting('आशा', 'hi', 20), 'शुभ संध्या, आशा!');
});

test('derivePipState follows priority order error > thinking > listening > speaking > success > idle', () => {
  assert.equal(derivePipState({}), 'idle');
  assert.equal(derivePipState({ isSuccess: true }), 'success');
  assert.equal(derivePipState({ isSpeaking: true, isSuccess: true }), 'speaking');
  assert.equal(derivePipState({ isListening: true, isSpeaking: true }), 'listening');
  assert.equal(derivePipState({ isThinking: true, isListening: true }), 'thinking');
  assert.equal(
    derivePipState({ isError: true, isThinking: true, isListening: true, isSpeaking: true }),
    'error'
  );
});

test('parseVoiceCommand handles Night Mode and flashlight activation/deactivation phrases', () => {
  assert.deepEqual(parseVoiceCommand('Pip, turn on night mode.'), {
    type: 'action',
    action: 'night-mode-on',
  });
  assert.deepEqual(parseVoiceCommand('Switch to night mode.'), {
    type: 'action',
    action: 'night-mode-on',
  });
  assert.deepEqual(parseVoiceCommand("I'm going outside, activate night mode."), {
    type: 'action',
    action: 'night-mode-on',
  });
  assert.deepEqual(parseVoiceCommand('Turn off night mode.'), {
    type: 'action',
    action: 'night-mode-off',
  });
  assert.deepEqual(parseVoiceCommand('Return to normal mode.'), {
    type: 'action',
    action: 'night-mode-off',
  });
  assert.deepEqual(parseVoiceCommand('Turn on flashlight'), {
    type: 'action',
    action: 'flashlight-on',
  });
  assert.deepEqual(parseVoiceCommand('Turn off torch'), {
    type: 'action',
    action: 'flashlight-off',
  });
  assert.deepEqual(parseVoiceCommand('नाइट मोड चालू करें'), {
    type: 'action',
    action: 'night-mode-on',
  });
  assert.deepEqual(parseVoiceCommand('नाइट मोड बंद करें'), {
    type: 'action',
    action: 'night-mode-off',
  });
});

test('Night Mode modifies Gemini prompts cautiously across still, live, and follow-up flows', () => {
  const basePrefs = {
    language: 'en' as const,
    verbosity: 'concise' as const,
    readingPriority: 'safety' as const,
    allergenAlerts: [],
    describeColors: true,
    favoriteBrands: [],
    favoriteCategories: [],
    budgetRange: '',
  };

  const normalStill = buildAnalysisPrompt('everyday', { ...basePrefs, nightMode: false });
  assert.doesNotMatch(normalStill, /NIGHT MODE IS ACTIVE/);

  const nightStill = buildAnalysisPrompt('everyday', {
    ...basePrefs,
    nightMode: true,
    lowLightHint: true,
  });
  assert.match(nightStill, /NIGHT MODE IS ACTIVE/);
  assert.match(nightStill, /poor lighting/i);
  assert.match(nightStill, /NEVER guess/i);
  assert.match(nightStill, /cannot identify confidently|unclear/i);
  assert.match(nightStill, /Frame luminance estimate indicates low light/i);

  const nightLive = buildLiveFramePrompt({
    mode: 'everyday',
    prefs: { ...basePrefs, nightMode: true, lowLightHint: true },
  });
  assert.match(nightLive, /NIGHT MODE IS ACTIVE/);
  assert.match(nightLive, /never claim to detect hazards/i);

  const nightFollowUp = buildFollowUpPrompt('What is near the doorway?', {
    ...basePrefs,
    nightMode: true,
  }, []);
  assert.match(nightFollowUp, /NIGHT MODE IS ACTIVE/);
});

test('NightModeService estimates low light and falls back honestly when torch is unsupported', async () => {
  assert.deepEqual(estimateLowLightFromSignature(null), {
    isLowLight: false,
    averageLuma: -1,
    level: 'unknown',
  });
  assert.equal(estimateLowLightFromSignature([18, 22, 20]).level, 'dark');
  assert.equal(estimateLowLightFromSignature([18, 22, 20]).isLowLight, true);
  assert.equal(estimateLowLightFromSignature([70, 80, 75]).level, 'dim');
  assert.equal(estimateLowLightFromSignature([150, 160, 170]).level, 'adequate');
  assert.equal(estimateLowLightFromSignature([150, 160, 170]).isLowLight, false);

  // No camera stream
  assert.equal(checkTorchSupport(null), 'no-camera');
  const noCamRes = await setTorchEnabled(null, true, 'en');
  assert.equal(noCamRes.ok, false);
  assert.equal(noCamRes.enabled, false);
  assert.equal(noCamRes.reason, 'no-camera');

  // Mock stream whose track does not expose torch capability
  const mockUnsupportedStream = {
    getVideoTracks: () => [
      {
        readyState: 'live',
        getCapabilities: () => ({ width: { min: 640, max: 1280 } }),
        applyConstraints: async () => {},
      },
    ],
  } as unknown as MediaStream;

  assert.equal(checkTorchSupport(mockUnsupportedStream), 'unsupported');
  const unsupportedRes = await setTorchEnabled(mockUnsupportedStream, true, 'en');
  assert.equal(unsupportedRes.ok, false);
  assert.equal(unsupportedRes.enabled, false);
  assert.equal(unsupportedRes.message, getNightModeMessage('flashlightUnsupported', 'en'));

  // Mock stream whose track supports hardware torch
  let lastConstraint: unknown = null;
  const mockSupportedStream = {
    getVideoTracks: () => [
      {
        readyState: 'live',
        getCapabilities: () => ({ torch: true }),
        applyConstraints: async (constraints: unknown) => {
          lastConstraint = constraints;
        },
      },
    ],
  } as unknown as MediaStream;

  assert.equal(checkTorchSupport(mockSupportedStream), 'supported');
  const onRes = await setTorchEnabled(mockSupportedStream, true, 'en');
  assert.equal(onRes.ok, true);
  assert.equal(onRes.enabled, true);
  assert.equal(onRes.message, 'The flashlight is on.');
  assert.deepEqual(lastConstraint, { advanced: [{ torch: true }] });

  const offRes = await setTorchEnabled(mockSupportedStream, false, 'en');
  assert.equal(offRes.ok, true);
  assert.equal(offRes.enabled, false);
  assert.equal(offRes.message, 'The flashlight is off.');
  assert.deepEqual(lastConstraint, { advanced: [{ torch: false }] });
});

test('parseVoiceCommand prioritizes commentary mute & audio behavior modes and handles natural interruptions', () => {
  assert.deepEqual(parseVoiceCommand('Mute commentary'), {
    type: 'action',
    action: 'mute-commentary',
  });
  assert.deepEqual(parseVoiceCommand('Unmute commentary'), {
    type: 'action',
    action: 'unmute-commentary',
  });
  assert.deepEqual(parseVoiceCommand('Minimal audio'), {
    type: 'action',
    action: 'audio-minimal',
  });
  assert.deepEqual(parseVoiceCommand('Balanced mode'), {
    type: 'action',
    action: 'audio-balanced',
  });
  assert.deepEqual(parseVoiceCommand('Descriptive audio'), {
    type: 'action',
    action: 'audio-descriptive',
  });
  assert.deepEqual(parseVoiceCommand('Hold on'), {
    type: 'action',
    action: 'stop-audio',
  });
  assert.deepEqual(parseVoiceCommand('Wait'), {
    type: 'action',
    action: 'stop-audio',
  });
  assert.deepEqual(parseVoiceCommand('Never mind'), {
    type: 'action',
    action: 'stop-audio',
  });
  assert.deepEqual(parseVoiceCommand('रुको'), {
    type: 'action',
    action: 'stop-audio',
  });
});

