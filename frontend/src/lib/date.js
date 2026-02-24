const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric'
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false
});

function parseDateValue(value) {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed;
}

export function formatDate(value) {
  const parsed = parseDateValue(value);
  if (!parsed) {
    return '-';
  }

  return dateFormatter.format(parsed);
}

export function formatDateTime(value) {
  const parsed = parseDateValue(value);
  if (!parsed) {
    return '-';
  }

  return dateTimeFormatter.format(parsed);
}
