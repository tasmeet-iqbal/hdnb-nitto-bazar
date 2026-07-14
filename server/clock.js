'use strict';
// The one and only clock. FROZEN_NOW is a constant (2026-07-10 10:00:00) so the
// sandbox is time-stable and every demo write lands in July, structurally invisible
// to every June-filtered figure. No new Date() is needed anywhere in the codebase.

const FROZEN_NOW = '2026-07-10 10:00:00';
const FROZEN_DATE = '2026-07-10';
const ANALYSIS_MONTH = '2026-06';

function now() { return FROZEN_NOW; }
function today() { return FROZEN_DATE; }

module.exports = { FROZEN_NOW, FROZEN_DATE, ANALYSIS_MONTH, now, today };
