import type { TeamInfo } from './types.js';

export const TEAM_INDIA: TeamInfo = {
  code: 'IND',
  name: 'India',
  shortName: 'IND',
  color: '#1d4ed8',
  accentColor: '#38bdf8',
  players: [
    'Y. Jaiswal',
    'R. Sharma (c)',
    'V. Kohli',
    'S. Yadav',
    'H. Pandya',
    'R. Pant (wk)',
    'R. Jadeja',
    'A. Patel',
    'J. Bumrah',
    'A. Singh',
    'K. Yadav',
  ],
  bowlers: ['J. Bumrah', 'A. Singh', 'H. Pandya', 'A. Patel', 'K. Yadav'],
};

export const TEAM_AUSTRALIA: TeamInfo = {
  code: 'AUS',
  name: 'Australia',
  shortName: 'AUS',
  color: '#ca8a04',
  accentColor: '#facc15',
  players: [
    'T. Head',
    'M. Marsh (c)',
    'S. Smith',
    'G. Maxwell',
    'M. Stoinis',
    'J. Inglis (wk)',
    'T. David',
    'P. Cummins',
    'M. Starc',
    'A. Zampa',
    'J. Hazlewood',
  ],
  bowlers: ['M. Starc', 'P. Cummins', 'J. Hazlewood', 'A. Zampa', 'G. Maxwell'],
};

export const DEMO_MATCH_ID = 'demo';
export const DEMO_MATCH_TITLE = 'IND vs AUS · T10 Blitz Live';
export const DEMO_MATCH_VENUE = 'Wankhede Stadium, Mumbai';
export const DEMO_DEFAULT_OVERS = 10;

export const WICKET_TYPES = [
  'caught',
  'bowled',
  'lbw',
  'run out',
  'stumped',
  'caught & bowled',
] as const;

export function getTeamsForInnings(
  teamA: TeamInfo,
  teamB: TeamInfo,
  battingFirst: 'A' | 'B',
  innings: 1 | 2
): { battingTeam: TeamInfo; bowlingTeam: TeamInfo } {
  const firstBatting = battingFirst === 'A' ? teamA : teamB;
  const firstBowling = battingFirst === 'A' ? teamB : teamA;
  return innings === 1
    ? { battingTeam: firstBatting, bowlingTeam: firstBowling }
    : { battingTeam: firstBowling, bowlingTeam: firstBatting };
}
