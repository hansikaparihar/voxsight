import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnalysisPrompt,
  filterShoppingItems,
  formatShoppingListSpeech,
  formatSpokenResult,
  isValidVisionMode,
  parseVoiceCommand,
  stripMarkdownForSpeech,
  validateImagePayload,
  type ShoppingItem,
} from './voxsightLogic';

test('isValidVisionMode accepts known modes and rejects unknown inputs', () => {
  assert.equal(isValidVisionMode('scene'), true);
  assert.equal(isValidVisionMode('medicine'), true);
  assert.equal(isValidVisionMode('currency'), true);
  assert.equal(isValidVisionMode('unknown'), false);
  assert.equal(isValidVisionMode(null), false);
});

test('validateImagePayload validates mime type, content length, and max size', () => {
  assert.deepEqual(validateImagePayload('A'.repeat(40), 'image/jpeg'), { valid: true });
  const badMime = validateImagePayload('A'.repeat(40), 'image/svg+xml');
  assert.equal(badMime.valid, false);
  const empty = validateImagePayload('short', 'image/png');
  assert.equal(empty.valid, false);
  const huge = validateImagePayload('A'.repeat(9 * 1024 * 1024), 'image/webp');
  assert.equal(huge.valid, false);
});

test('buildAnalysisPrompt incorporates user verbosity, allergens, currency, and custom question', () => {
  const prompt = buildAnalysisPrompt(
    'shopping',
    {
      verbosity: 'concise',
      readingPriority: 'safety',
      preferredCurrency: 'EUR',
      allergenAlerts: ['Peanuts', 'Gluten'],
      describeColors: true,
    },
    'Does this cereal contain nuts?'
  );
  assert.match(prompt, /Smart Shopping/i);
  assert.match(prompt, /EUR/);
  assert.match(prompt, /Peanuts, Gluten/);
  assert.match(prompt, /Does this cereal contain nuts\?/);
  assert.match(prompt, /under 2 short sentences/i);
});

test('stripMarkdownForSpeech and formatSpokenResult produce clean audio prose', () => {
  assert.equal(stripMarkdownForSpeech('**Caution:** *Slippery* `floor`'), 'Caution: Slippery floor');
  const spoken = formatSpokenResult({
    title: 'Ibuprofen 200 mg bottle',
    spokenSummary: 'Front label reads **Ibuprofen tablets**.',
    warnings: ['Verify dosage with a pharmacist.'],
    confidenceNote: 'Expiry date on the side is blurry.',
  });
  assert.equal(spoken.includes('*'), false);
  assert.match(spoken, /Ibuprofen 200 mg bottle\./);
  assert.match(spoken, /Warning: Verify dosage with a pharmacist\./);
  assert.match(spoken, /Expiry date on the side is blurry\./);
});

test('filterShoppingItems filters by status and case-insensitive search', () => {
  const items: ShoppingItem[] = [
    {
      id: '1',
      name: 'Organic Oat Milk',
      quantity: '2',
      category: 'Dairy Free',
      notes: 'Unsweetened',
      checked: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: '2',
      name: 'Wholemeal Bread',
      quantity: '1',
      category: 'Bakery',
      notes: '',
      checked: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  assert.equal(filterShoppingItems(items, '', 'all').length, 2);
  assert.equal(filterShoppingItems(items, '', 'pending').length, 1);
  assert.equal(filterShoppingItems(items, '', 'checked').length, 1);
  assert.equal(filterShoppingItems(items, 'unsweetened', 'all')[0].id, '1');
  assert.equal(filterShoppingItems(items, 'bakery', 'pending').length, 0);
});

test('parseVoiceCommand maps natural spoken instructions deterministically', () => {
  assert.deepEqual(parseVoiceCommand('Read this medicine label'), {
    type: 'navigate',
    view: 'medicine',
    visionMode: 'medicine',
  });
  assert.deepEqual(parseVoiceCommand('Repeat last instruction'), {
    type: 'action',
    action: 'repeat-audio',
  });
  assert.deepEqual(parseVoiceCommand('Stop camera please'), {
    type: 'action',
    action: 'stop-camera',
  });
  assert.deepEqual(parseVoiceCommand('What color is my shirt?'), {
    type: 'navigate',
    view: 'assistant',
    visionMode: 'colors',
  });
  assert.deepEqual(parseVoiceCommand('Check this currency bill'), {
    type: 'navigate',
    view: 'assistant',
    visionMode: 'currency',
  });
  assert.deepEqual(parseVoiceCommand('Open my settings'), {
    type: 'navigate',
    view: 'settings',
  });
  assert.deepEqual(parseVoiceCommand('Is there a mug on the far left?'), {
    type: 'question',
    question: 'Is there a mug on the far left?',
  });
});

test('formatShoppingListSpeech handles empty, pending, and completed lists', () => {
  assert.equal(formatShoppingListSpeech([]), 'Your shopping list is empty.');
  const sample: ShoppingItem[] = [
    {
      id: '1',
      name: 'Apples',
      quantity: '4',
      category: 'Produce',
      notes: '',
      checked: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: '2',
      name: 'Tea',
      quantity: '1 box',
      category: 'Pantry',
      notes: '',
      checked: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  assert.equal(
    formatShoppingListSpeech(sample),
    'You have 1 pending item on your shopping list: 4 Apples.'
  );
  assert.equal(
    formatShoppingListSpeech([{ ...sample[1] }]),
    'All 1 items on your shopping list are checked off.'
  );
});
