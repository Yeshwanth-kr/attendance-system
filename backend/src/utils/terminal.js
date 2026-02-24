const TERMINAL_DIRECTION_MAP = {
  in: 'IN',
  entry: 'IN',
  'display-in': 'IN',
  'display/in': 'IN',
  'terminal-in': 'IN',
  out: 'OUT',
  exit: 'OUT',
  'display-out': 'OUT',
  'display/out': 'OUT',
  'terminal-out': 'OUT'
};

export function normalizeTerminalId(value = '') {
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  if (TERMINAL_DIRECTION_MAP[normalized] === 'IN') {
    return 'in';
  }

  if (TERMINAL_DIRECTION_MAP[normalized] === 'OUT') {
    return 'out';
  }

  return null;
}

export function resolveDirection(terminalId) {
  const normalized = normalizeTerminalId(terminalId);
  if (!normalized) {
    return null;
  }

  return normalized === 'in' ? 'IN' : 'OUT';
}

export function directionEventName(direction) {
  return direction === 'IN' ? 'in-event' : 'out-event';
}

export function displayRoom(terminalId) {
  return `display:${terminalId}`;
}

export function terminalRoom(terminalId) {
  return `terminal:${terminalId}`;
}
