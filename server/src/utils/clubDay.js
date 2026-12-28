// Single source of truth for the club-wide "day" used by the gacha free pull.
// Change CLUB_TIMEZONE to move the daily renewal; everything else derives from it.
const CLUB_TIMEZONE = 'America/New_York';

const dateTimeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: CLUB_TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

const MS_PER_SECOND = 1000;

function getClubParts(date) {
  const parts = {};
  for (const { type, value } of dateTimeFormat.formatToParts(date)) {
    if (type !== 'literal') {
      parts[type] = Number(value);
    }
  }
  return parts;
}

function pad(value, length) {
  return String(value).padStart(length, '0');
}

// Returns the club-local calendar day as YYYY-MM-DD.
function getClubDayKey(date) {
  const { year, month, day } = getClubParts(date);
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

// Offset (ms) to add to a UTC instant to get the club wall-clock time, expressed as UTC.
function getClubOffsetMs(date) {
  const { year, month, day, hour, minute, second } = getClubParts(date);
  const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const instantWithoutMs = Math.floor(date.getTime() / MS_PER_SECOND) * MS_PER_SECOND;
  return wallClockAsUtc - instantWithoutMs;
}

// Converts a club wall-clock time (given as UTC fields) to the real instant.
// Two passes settle the offset when the guess lands on the far side of a DST change.
function clubWallClockToInstant(wallClockAsUtcMs) {
  const firstGuess = wallClockAsUtcMs - getClubOffsetMs(new Date(wallClockAsUtcMs));
  return new Date(wallClockAsUtcMs - getClubOffsetMs(new Date(firstGuess)));
}

// Returns the instant the next club day begins (strictly after `date`).
// Club days are 23 or 25 hours long across daylight-saving transitions.
function getNextClubMidnight(date) {
  const { year, month, day } = getClubParts(date);
  return clubWallClockToInstant(Date.UTC(year, month - 1, day + 1));
}

module.exports = {
  CLUB_TIMEZONE,
  getClubDayKey,
  getNextClubMidnight,
};
