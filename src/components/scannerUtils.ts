import type { FridgeSizeVariant, SerialUnitDto } from '../services/api/types';

const ARABIC_CHAR_PATTERN = /[\u0600-\u06FF]/;

export type SerialScanResolution =
  | { status: 'EMPTY' }
  | { status: 'ARABIC_KEYBOARD'; messageAr: string }
  | { status: 'ALREADY_IN_CART'; serial: string; messageAr: string }
  | { status: 'MATCHED'; unit: SerialUnitDto }
  | { status: 'NOT_FOUND'; normalizedSerial: string; messageAr: string };

export function detectArabicKeyboardInput(value: string): boolean {
  return ARABIC_CHAR_PATTERN.test(value);
}

export function normalizeSerialInput(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, '').trim().toUpperCase();
}

export function isScannerTerminatorKey(key: string): boolean {
  return key === 'Enter' || key === 'Tab';
}

export function resolveScannedSerial(
  rawInput: string,
  availableSerials: SerialUnitDto[],
  selectedSerials: string[],
): SerialScanResolution {
  if (detectArabicKeyboardInput(rawInput)) {
    return {
      status: 'ARABIC_KEYBOARD',
      messageAr: 'غيّر لغة الكيبورد إلى English لقراءة السيريال بشكل صحيح.',
    };
  }

  const normalized = normalizeSerialInput(rawInput);
  if (!normalized) {
    return { status: 'EMPTY' };
  }

  const selectedSet = new Set(selectedSerials.map((s) => s.trim().toUpperCase()));
  const matched = availableSerials.find((unit) => unit.serial.trim().toUpperCase() === normalized);

  if (matched) {
    if (selectedSet.has(matched.serial.trim().toUpperCase())) {
      return {
        status: 'ALREADY_IN_CART',
        serial: matched.serial,
        messageAr: `السيريال ${matched.serial} مضاف بالفعل في سلة البيع.`,
      };
    }
    return { status: 'MATCHED', unit: matched };
  }

  if (selectedSet.has(normalized)) {
    return {
      status: 'ALREADY_IN_CART',
      serial: normalized,
      messageAr: `السيريال ${normalized} مضاف بالفعل في سلة البيع.`,
    };
  }

  return {
    status: 'NOT_FOUND',
    normalizedSerial: normalized,
    messageAr: `السيريال ${normalized} غير متاح بالمعرض حالياً.`,
  };
}

export function filterShowroomSerials(
  availableSerials: SerialUnitDto[],
  query: string,
  sizeFilter: FridgeSizeVariant | 'ALL',
): SerialUnitDto[] {
  const normalizedQuery = detectArabicKeyboardInput(query)
    ? query.trim()
    : normalizeSerialInput(query);

  return availableSerials.filter((unit) => {
    if (sizeFilter !== 'ALL' && unit.sizeVariant !== sizeFilter) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      unit.serial.toUpperCase().includes(normalizedQuery) ||
      unit.productNameAr.includes(query.trim()) ||
      unit.sizeVariant.toUpperCase().includes(normalizedQuery)
    );
  });
}
