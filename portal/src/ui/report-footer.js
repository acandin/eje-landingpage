import { PACKAGE_CODES, assert } from '../core/types.js';

export const STANDARD_EJE_REPORT_FOOTER = 'AI-supported · professionally reviewed and approved by Andy Candin · training/development purpose · no medical/veterinary diagnosis · no promised sporting outcome · no sole/material selection-use · adapt to the individual training context.';

const INDIVIDUAL_REPORT_PACKAGES = new Set([
  PACKAGE_CODES.ENTRY_49,
  PACKAGE_CODES.PROGRESS_149,
  PACKAGE_CODES.DEVELOPMENT_399,
]);

export function reportFooterForPackage(packageCode) {
  assert(INDIVIDUAL_REPORT_PACKAGES.has(packageCode), `No standard individual-report footer exists for ${packageCode}`);
  return STANDARD_EJE_REPORT_FOOTER;
}
